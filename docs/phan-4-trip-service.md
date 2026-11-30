# Phần 4 · Vấn đáp Trip Service

**Mục tiêu trong 4 phút:** dùng chuyến A để giải thích vòng đời đến `Paid`. Dùng chuyến B để chứng minh hệ thống nhận ra yêu cầu tạo lặp, chặn lệnh hủy dùng dữ liệu cũ và ghi nhận hủy đúng. Mỗi Runner tự tạo chuyến và truyền ID cho các bước sau.

## Chuẩn bị trước khi trình bày

1. Mở Docker Desktop. Từ thư mục gốc, nếu hệ thống đang tắt, chạy `powershell -ExecutionPolicy Bypass -File .\scripts\manage.ps1 up`. Kiểm tra `http://localhost:8080/health/ready` trả về trạng thái ready.
2. Import [collection](../postman/SwiftRide.postman_collection.json) và [environment](../postman/SwiftRide.local.postman_environment.json). Chọn **SwiftRide Local** ở góc phải. Điền mật khẩu Rider và Driver từ cấu hình local trước khi chiếu. Chọn Rider đang rảnh.
3. Giữ `SIMULATION_AUTO_ACCEPT_DRIVERS=false` khi chạy Runner. Trong Variables của collection, đặt `paymentMethod=Cod`. Bật lưu response để có thể mở Body khi giải thích.
4. Chạy riêng từng thư mục bằng **Run folder → Iterations = 1 → Start run**. Chờ thư mục 7 kết thúc rồi mới chạy thư mục 9. Giữ cả hai tab kết quả để chuyển nhanh giữa A và B.

## Mở đầu · 30 giây

> “Thưa thầy, em phụ trách Trip Service. Khi khách đặt xe, Trip cấp mã chuyến và lưu người đặt, trạng thái, phiên bản cùng lịch sử thay đổi. Matching tìm ứng viên và tính giá. Payment ghi nhận tiền. Câu hỏi của phần em là: với đúng một mã chuyến, làm sao biết chuyến đang ở đâu và lệnh tiếp theo có được phép hay không? Em xin trình bày một chuyến đi thành công và một chuyến bị hủy.”

## Chuyến A · Thư mục 7 – Sequential ride runner

| Mở kết quả | Chỉ trên màn hình và nói |
|---|---|
| **Create trip** | “API trả 201 và cấp mã chuyến A.” Chỉ trường `id`. Ở request GET tiếp theo, chỉ cùng mã trên URL. |
| **Wait for quote** cuối trước **Confirm quote** | “Lúc tạo chuyến hệ thống đã cấp ID. Đến lần đọc này, báo giá mới sẵn sàng. Rider xác nhận giá [đọc quote.amount] bằng đúng quoteId và version vừa đọc.” |
| **Wait for acceptance** | “Driver được gán đã nhận cuốc. Bằng chứng là trạng thái DriverAccepted.” |
| **Wait for payment settlement** cuối cùng | Mở `history` và đọc các mốc `DriverAccepted → EnRoute → PickedUp → DroppedOff → PaymentPending → Paid`. “Trả khách xong, chuyến còn chờ kết quả thanh toán. Đây là lịch sử của cùng chuyến A.” |
| **Read ledger** | Chỉ journal của A, đối chiếu số tiền với báo giá. “Trip ghi trạng thái Paid. Bút toán làm bằng chứng cho khoản tiền thuộc Payment Service.” |

**Câu chuyển:** “Vừa rồi là kết quả của một chuyến thành công. Với chuyến B, em sẽ thử hai việc người dùng thực sự có thể làm: bấm đặt lại khi mạng chậm và hủy từ một màn hình đã mở trước đó.”

## Chuyến B · Thư mục 9 – Trip Service cancellation runner

Runner tự đăng nhập lại Rider và tạo chuyến COD riêng. Mở lần lượt các cặp response dưới đây.

| Bước | Lời trình bày |
|---|---|
| **02 Create COD → 03 Replay same booking** | “Lần đầu trả 201, gửi lại trả 200. Em đối chiếu trường id: cả hai đều là B. Cùng Rider, cùng Idempotency-Key và cùng nội dung dẫn về đúng chuyến đã tạo.” |
| **04 Wait for quote → 05 Reject stale version → 06 Verify unchanged** | “Sau khi có báo giá, version đã tăng. Em gửi lệnh hủy với version lúc tạo nên nhận 409. Lần GET tiếp theo cho thấy chuyến vẫn chờ xác nhận giá.” |
| **07 Cancel current version → 08 Verify history** | “Em hủy bằng phiên bản hiện tại. Lệnh trả 200. Đọc lại cùng chuyến B, status và dòng cuối history đều là Cancelled.” |
| **09 Verify no payment** | “Chuyến COD này hủy trước lúc xác nhận giá. Gọi Payment bằng đúng B trả 404 với chi tiết ‘Chưa có giao dịch.’” Chỉ URL và nội dung phản hồi để giải thích vì sao phép thử đạt. |

**Kết luận:** “Chuyến A cho thấy Trip quản lý hành trình đến Paid. Chuyến B cho thấy việc gửi lặp, xung đột phiên bản và hủy được xử lý riêng. Em có thể mở lại mã chuyến và lịch sử để kiểm chứng từng kết quả.”

## Khi thầy hỏi code

- **“Hai cơ chế chống lỗi khác nhau ở đâu?”** `Idempotency-Key` giúp nhận diện cùng lệnh tạo gửi lại. `expectedVersion` giúp phát hiện lệnh sửa dựa vào phiên bản đã cũ. Mở `Create` và `Cancel` trong [TripCommands.cs](../backend/src/TripService/Application/Commands/TripCommands.cs). Unique index theo Rider và key cùng cấu hình concurrency token cho version nằm trong [TripDb.cs](../backend/src/TripService/Infrastructure/Persistence/TripDb.cs).
- **“Ai chặn một chuyến nhảy từ DriverAccepted sang Paid?”** Mở `Trip.Move`: gọi `TripState.For(Status).Ensure(next)` trước khi cập nhật trạng thái, tăng version và thêm history. Chỉ hàng `DriverAccepted` trong bảng chuyển trạng thái: hai đích hợp lệ là `EnRoute` và `Cancelled`. [Trip.cs](../backend/src/TripService/Domain/Trip.cs) · [TripState.cs](../backend/src/TripService/Domain/TripState.cs)
- **“Design pattern và SOLID thể hiện ở đâu?”** Giải thích cách Trip biểu diễn luật chuyển bằng bảng trạng thái. Để minh họa đảo ngược phụ thuộc, chỉ `ITripReader` và `ITripWriter` trong constructor của TripCommands; logic đặt/hủy làm việc qua các interface này, repository phụ trách lưu trữ. [TripRepository.cs](../backend/src/TripService/Infrastructure/Persistence/TripRepository.cs)
- **“Nếu thanh toán bằng ví thì sao?”** Khi Rider xác nhận giá, Trip yêu cầu Payment giữ tiền và chờ kết quả trước khi mời Driver. Khi hoàn thành, Payment quyết toán khoản giữ và ghi thu nhập Driver. Muốn minh họa, chọn Rider đủ số dư, đổi biến collection thành `Wallet` và chạy thư mục 7. Thư mục 9 vẫn dùng COD để kiểm tra nhánh hủy sớm.

**Bàn giao cho bạn trình bày Payment:** “Em vừa chứng minh trạng thái cuối của Trip. Mời bạn dùng cùng tripId và giá đã xác nhận để chỉ bản ghi thanh toán, ai xác nhận thu COD và các dòng Debit/Credit trong journal.”
