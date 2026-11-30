# Hướng dẫn kiểm thử bằng Postman

Nhập `SwiftRide.postman_collection.json` và `SwiftRide.local.postman_environment.json` từ thư mục
`postman/`. Chọn môi trường `SwiftRide Local`, rồi thay hai giá trị mật khẩu mẫu bằng
`RIDER_PASSWORD` và `DRIVER_PASSWORD` trong file `.env` trên máy. Không lưu mật khẩu thật vào bản
export dùng chung hoặc commit lên Git.

Địa chỉ API gốc: `http://localhost:8080`.

## Chạy luồng tự động bằng Collection Runner

Chỉ chạy thư mục **7 - Sequential ride runner**. Đặt biến `paymentMethod` của collection thành
`Wallet` hoặc `Cod`; trong environment, chọn Rider đang không có chuyến hoạt động. Runner tự đăng
nhập Driver được ghép, kiểm tra lặp báo giá, lời mời, nhận chuyến, đến nơi và thanh toán. Mỗi lần
kiểm tra cách nhau một giây; mỗi bước chờ tối đa 60 giây. Đặt
`SIMULATION_AUTO_ACCEPT_DRIVERS=false` khi chạy Runner. Không chạy toàn bộ collection cùng lúc:
các thư mục 1–6 là bộ request thao tác thủ công, gồm những luồng thay thế nhau.

## Thao tác Rider và Driver bằng request riêng

1. Gửi **Login rider**. Script của response lưu `riderToken` và đặt token đó làm bearer token
   đang dùng.
2. Lấy báo giá tuyến đường, rồi gửi **Create COD trip** hoặc **Create wallet trip**. Collection lưu
   ID chuyến và suy ra username của Driver đã seed từ ID Driver được ghép.
3. Gửi lại **Read trip** cho đến khi chuyến có báo giá còn hiệu lực. Gửi **Confirm quote** với
   phiên bản và quote ID hiện tại.
4. Gửi **Login driver** bằng `driverUsername` đã xác định. Gửi lại **Driver offers** đến khi thấy
   chuyến, nhận lời mời rồi thực hiện các bước hành trình theo thứ tự. Mỗi response cập nhật
   phiên bản chuyến cho lệnh tiếp theo.
5. Với COD, xác nhận đã thu tiền mặt sau khi trả khách. Với Wallet, Payment tự quyết toán khoản
   giữ và cộng tiền vào ví Driver. Trước các request ví chỉ dành cho Rider, đăng nhập Rider lại.
6. Nạp ví, gửi yêu cầu rút mô phỏng, chờ worker xử lý một lúc rồi tải lại lịch sử rút và số dư ví.

Mỗi request tạo `Idempotency-Key` riêng; chỉ dùng lại key khi thử gửi lại chính request có cùng
nội dung. Collection không mở các route nội bộ của service. Phiên bản cũ, thao tác sai chủ sở hữu
hoặc số dư không đủ phải bị từ chối và không làm thay đổi dữ liệu nghiệp vụ.

## Kiểm tra nhanh API bằng script

Khi hệ thống đang chạy, thực hiện lần lượt từ thư mục gốc dự án:

```powershell
py -3 scripts/check-simulation.py --rider rider098 --method Wallet
py -3 scripts/check-simulation.py --rider rider097 --method Cod
```

Các lệnh này tạo chuyến demo được giữ lại, dùng tài khoản seed của Driver được ghép, chờ xe mô
phỏng đến nơi và kiểm tra số dư cuối của Rider và Driver. Chuyến ví dùng đúng giá demo trên quote;
COD không được cộng tiền vào ví Driver. Mỗi bước chờ tối đa 60 giây. Chọn Rider không có chuyến
đang chạy và đủ số dư. Script không reset database hoặc volume. Kiểm tra nhanh này bổ sung cho
Postman; kết quả đạt không chứng minh đã vượt qua ca đồng thời hoặc phục hồi broker.

Nếu muốn Driver tự nhận chuyến trong buổi demo, đặt `SIMULATION_AUTO_ACCEPT_DRIVERS=true` trong
`.env` và tạo lại Trip bằng `docker compose up -d trip`. Worker nhận lời mời đang có bằng cùng
quy trình xác nhận reservation. Đặt lại `false` khi thử Driver nhận/từ chối thủ công hoặc chạy
script kiểm tra nhanh ở trên. Xe vẫn di chuyển theo API mô phỏng; tự nhận chuyến không bỏ qua
kiểm tra xe đã đến điểm đón/trả.

Để kiểm tra tình huống thiếu tiền một cách xác định, chạy:

```powershell
py -3 scripts/check-simulation.py --rider rider096 --scenario insufficient
```

Script rút toàn bộ số dư khả dụng giả lập của Rider này, kiểm tra việc gửi lại cùng yêu cầu rút,
rồi xác nhận báo giá thanh toán bằng ví. Kết quả cần có: không mời Driver, không còn tiền bị giữ
và hủy được chuyến. Sau kiểm tra, Rider này cố ý còn số dư 0; dùng API nạp nội bộ nếu muốn cấp
tiền lại. Không chọn Rider đang có chuyến hoạt động hoặc khoản tiền đang giữ.

Để kiểm tra trả khoản giữ cũ và giữ lại tiền sau khi Driver từ chối, chạy:

```powershell
py -3 scripts/check-simulation.py --rider rider091 --method Wallet --scenario rematch
```

Script kiểm tra khoản giữ đầu được trả, Driver đã từ chối bị loại, báo giá mới tạo khoản giữ
mới và Driver thay thế hoàn tất chuyến. Khoản giữ được định danh theo chuyến và quote; message
đến muộn của quote cũ không thể giải phóng khoản giữ mới. Migration bổ sung ghi nhận các khoản
giữ đã đóng, kể cả tình huống yêu cầu trả đến trước yêu cầu giữ, mà không đổi số dư hay xóa dữ liệu.

Kiểm tra sự cố và khởi động lại; chạy tuần tự khi không ai khác dùng bản demo trên máy:

```powershell
py -3 scripts/check-simulation.py --rider rider089 --scenario broker-recovery
py -3 scripts/check-simulation.py --rider rider088 --scenario restart
```

`broker-recovery` chỉ dừng rồi khởi động lại RabbitMQ của dự án, kiểm tra yêu cầu giữ tiền còn
chờ trong lúc broker ngừng, sau đó hủy chuyến và xác nhận ví được hoàn lại. `restart` tạm dừng
tuyến đến điểm đón, chỉ khởi động lại Matching, kiểm tra tiến độ vẫn còn, rồi tiếp tục tuyến và
hoàn tất thanh toán. Không xóa volume. Những kịch bản thông thường không bật/tắt service.

## Kiểm tra thao tác đồng thời và phân quyền

```powershell
py -3 scripts/check-wallet-concurrency.py --rider rider094
```

Script kiểm tra tài khoản/token sai; Rider truy cập route Driver hoặc nội bộ; Driver truy cập
API nạp ví Rider; bốn request nạp và rút gửi đồng thời cùng key; và cùng key nhưng nội dung
khác nhau. Script tạo journal/lịch sử mô phỏng thật, nhưng nếu đạt thì số dư khả dụng của Rider
được chọn không đổi. Dùng `WALLET_WITHDRAWAL_OUTCOME=Completed` mặc định và Rider không có
chuyến hoạt động.

## Fixture lỗi COD có kết quả xác định

Đặt `PAYMENT_SIMULATION_OUTCOME=Declined` hoặc `Timeout` trong `.env` trên máy, rồi tạo lại Payment
bằng `docker compose up -d payment`. Hoàn tất một chuyến COD thủ công: chuyến phải vào
`PaymentReview`, chưa có journal thu tiền mặt và chưa ở trạng thái `Paid`. Với `Timeout`, broker
thử lại hữu hạn trước khi báo lỗi. Khôi phục `PAYMENT_SIMULATION_OUTCOME=Pending` và tạo lại
Payment. Sau đó dùng token Driver của chuyến gọi `POST /trips/{id}/retry-payment` với
`expectedVersion` mới nhất. Chờ giao dịch chuyển sang pending rồi xác nhận thu tiền mặt giả lập.
Việc gửi lại nỗ lực thanh toán cũ không được xóa kết quả từ chối; một lần thử lại mới, đúng quyền,
có thể tiếp tục xử lý. Đây là cấu hình fixture trên máy, không phải tham số request Rider được gửi.

Ở giai đoạn tạo lỗi, lệnh
`py -3 scripts/check-simulation.py --rider rider092 --method Cod --scenario payment-review`
chạy chuyến đến `PaymentReview` và in ID chuyến cùng Driver được ghép. Sau khi khôi phục fixture
bình thường, dùng request trong **8 - Recovery toolbox**. Driver được giữ trạng thái bận cho đến
khi thử lại hợp lệ và xác nhận thu tiền xong.

## Kiểm tra hồi quy chuyến ví giá 0

Sau khi build image hiện tại và bật hệ thống API, chạy đoạn sau. Cấu hình giá tạm thời áp dụng
khuyến mãi 100%; khối `finally` khôi phục cấu hình ban đầu. Ca đầu hoàn thành chuyến Wallet
miễn phí; ca sau từ chối bốn lời mời và kiểm tra bồi thường. Cả hai ca đều xác nhận giá trên
quote bằng 0 và số dư không đổi.

```powershell
$previousPromotion = $env:PRICING_PROMOTION
try {
    $env:PRICING_PROMOTION = '0'
    docker compose up --no-build -d --no-deps --wait matching
    if ($LASTEXITCODE -ne 0) { throw 'Matching startup failed' }
    py -3 scripts/check-simulation.py --rider rider096 --expected-amount 0
    if ($LASTEXITCODE -ne 0) { throw 'Free ride failed' }
    py -3 scripts/check-simulation.py --rider rider078 --scenario rematch --rejections 4 --expected-amount 0
    if ($LASTEXITCODE -ne 0) { throw 'Free ride compensation failed' }
} finally {
    $env:PRICING_PROMOTION = $previousPromotion
    docker compose up --no-build -d --no-deps --wait matching
}
```

Khoản giữ và quyết toán chuyến giá 0 vẫn lưu đúng quote, journal và lịch sử ví. Nạp/rút vẫn yêu
cầu từ 10.000 đến 5.000.000 VND. Migration bổ sung giữ lịch sử cũ và chỉ cho phép bút toán giá
trị 0 ở nghiệp vụ giữ tiền chuyến, giải phóng khoản giữ, quyết toán và thu nhập.

## Kiểm tra phục hồi tiến độ mô phỏng đã lưu

`SimulationRecoveryTests` dùng container MongoDB tạm, giới hạn 384 MB. Test lưu tiến độ xe đến
nơi nhưng chưa ghi vị trí Driver, tạo lại repository/workflow rồi kiểm tra quá trình phục hồi ghi
vị trí cuối mà không chạy thêm tiến độ. Test cũng kiểm tra mô phỏng đang tạm dừng, document cũ
và phản hồi xác nhận đã lỗi thời. Container tạm không dùng volume của dự án và được dừng sau
kiểm thử. Chạy test đã build riêng, không chạy song song với build:

```powershell
dotnet test backend/tests/SwiftRide.Checks -c Release --no-build --no-restore --filter 'FullyQualifiedName~SimulationRecoveryTests'
```
