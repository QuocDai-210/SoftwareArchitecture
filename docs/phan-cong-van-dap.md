# SwiftRide – kịch bản vấn đáp cho nhóm sáu người

**Nếu dùng bảng phân công của lớp trong ảnh:** thành viên 4 phụ trách **Trip Service, tiêu chí A và C**. Xem [bài ôn và demo Trip Service](#trip-service-phan-4). Mục 4 của lịch demo bên dưới được đánh số theo thứ tự nói của nhóm.

**Câu hỏi xuyên suốt buổi demo:** Với một chuyến cụ thể, làm sao biết đúng Rider đã đồng ý giá, đúng Driver đã đón và trả khách, và số tiền cuối cùng khớp với báo giá? Nhóm dùng **một chuyến COD mới**, một cửa sổ Postman và cùng một `tripId` để trả lời. Các phần trong ngoặc vuông dưới đây là giá trị phải lấy trên màn hình lúc chạy.

**Cách giới thiệu với thầy:** “Nhóm em có ba service nghiệp vụ: Trip, Matching/Pricing và Payment. Sáu thành viên trình bày các trách nhiệm bên trong ba service và cách chúng phối hợp qua Gateway trên cùng một chuyến.”

| Thời gian gợi ý | Người phụ trách (điền tên) | Khi chuyển lời, trên màn hình cần có |
|---|---|---|
| 0:00–2:00 | 1 · Gateway, kiến trúc và triển khai | Gateway sẵn sàng; Runner đã bắt đầu |
| 2:00–4:00 | 2 · TripService: danh tính Rider và tạo chuyến | Rider, phương thức Cod, tripId |
| 4:00–6:00 | 3 · MatchingService tính giá; TripService kiểm tra lệnh xác nhận | quoteId, số tiền VND, version dùng để xác nhận |
| 6:00–8:00 | 4 · MatchingService giữ chỗ; TripService quản lý lời mời | driverId được gán, trạng thái DriverAccepted |
| 8:00–10:00 | 5 · MatchingService mô phỏng di chuyển; TripService quản lý trạng thái chuyến | Hai chặng xe đã đến và lệnh trả khách thành công |
| 10:00–12:00 | 6 · PaymentService thu tiền, ghi sổ; TripService cập nhật kết quả | Paid, số tiền khớp và journal cân bằng |
| 12:00–15:00 | Người 6 chạy ca phụ, người liên quan trả lời | Chuyến ví thiếu tiền, bằng chứng hủy hoặc câu hỏi của thầy |

**Cách tập:** Mỗi người đọc phần của mình và tập nói trong hai phút với dữ liệu thật. Mỗi lượt gồm lời giải thích, một thao tác mở bằng chứng và một câu bàn giao. Chỉ mở file code khi cần giải thích quyết định kỹ thuật hoặc khi thầy hỏi. Một bạn giữ chuột xuyên suốt nếu dùng chung máy. Trước lượt đầu, đọc mục **Cách chạy Postman trước mặt thầy** bên dưới.

## 1. Kiến trúc và triển khai – một yêu cầu đi qua hệ thống nào?

**Mở sẵn:** [Sơ đồ các thành phần](architecture.md), [Docker Compose](../docker-compose.yml) và Postman. Trong PowerShell tại thư mục dự án, chạy `docker compose ps`. Trong Postman, mở một tab GET `{{baseUrl}}/health/ready` với environment SwiftRide Local. Khi nhận 200 và `status: ready`, bắt đầu chạy thư mục 7 theo hướng dẫn bên dưới. Nếu nhận 503, kiểm tra service đang chờ trước khi bắt đầu.

**Lời trình bày gợi ý.** “Thưa thầy, nhóm em sẽ theo một chuyến COD từ khi khách đặt đến khi đối soát tiền. Đây là điểm vào của client ở cổng 8080. Trip quyết định một chuyến đang ở trạng thái nào và lưu vào TripDB. Matching/Pricing tìm tài xế, báo giá và mô phỏng vị trí; dữ liệu tài xế nằm trong MongoDB. Payment sở hữu giao dịch và sổ cái ở PayDB. TripDB và PayDB cùng chạy trên PostgreSQL nhưng tách database và tài khoản. Khi Rider đọc chuyến, API trả trạng thái hiện tại. Với bước thanh toán cần phối hợp giữa Trip và Payment, các service còn trao đổi sự kiện qua RabbitMQ. Bây giờ nhóm dùng một mã chuyến để theo dõi kết quả xuyên suốt.”

**Nếu thầy hỏi**

- *Gateway biết hệ thống sẵn sàng bằng cách nào?* Mở [GatewayReadiness.cs](../backend/src/ApiGateway/Infrastructure/Health/GatewayReadiness.cs). Gateway gọi readiness của các service phụ thuộc. Một lần readiness thành công là bằng chứng tại thời điểm gọi; phần tiếp theo mới kiểm tra hành vi đặt xe.
- *Driver App ở đâu?* “PDF mục 3 mô tả cả Rider App và Driver App. Bản nhóm trình diễn có web Rider; phía Driver đã triển khai API và dùng Postman làm client thao tác. Nhóm chưa làm màn hình Driver riêng.” Trong demo đặt `SIMULATION_AUTO_ACCEPT_DRIVERS=false` để thầy thấy lệnh nhận cuốc thực sự được gửi.
- *Giới hạn tài nguyên kiểm tra thế nào?* Mở giới hạn từng service trong Compose. Nếu hỏi mức dùng tại lúc demo, chạy `docker compose stats --no-stream`; phân biệt số đo thời điểm đó với tổng các mức giới hạn khai báo. Observability là profile tùy chọn.

**Chuyển người 2:** “Gateway đã sẵn sàng. Mời bạn cho thấy ai gửi yêu cầu đầu tiên và hệ thống cấp mã chuyến ở đâu.”

## 2. Danh tính và tạo chuyến – ai được đặt xe?

**Trên màn hình:** Mở kết quả **Login Rider**, chỉ HTTP 200, `user.id` và `user.role`. Chuẩn bị sẵn chế độ xem không lộ token hoặc mật khẩu. Mở **Create trip**, chỉ `pickup`, `destination`, `method` trong request, sau đó chỉ `id`, `riderId`, `version` trong response 201. Ghi tripId vào ô tìm kiếm hoặc ghi chú cho cả nhóm.

**Lời trình bày gợi ý.** “Em đang dùng tài khoản Rider đã seed. Request đầu tiên xác thực người dùng. Postman lưu token để gửi ở các bước sau. Trong lệnh tạo chuyến, client gửi điểm đón, điểm đến và cách thanh toán. Backend lấy danh tính Rider từ người gọi đã xác thực. Đây là chuyến [tripId] của [riderId], trả về 201. Mọi thao tác tiếp theo đều phải quay lại đúng mã này. Ở bước tạo, nhóm còn xử lý trường hợp khách bấm đặt, mất kết nối rồi gửi lại cùng một lệnh.”

**Nếu thầy hỏi**

- *Gửi lại có tạo hai chuyến?* Trong [TripCommands.cs](../backend/src/TripService/Application/Commands/TripCommands.cs), tìm `ByBookingKey`. Service tra theo Rider và khóa đặt chuyến, đối chiếu hash nội dung. Gửi lại cùng khóa và cùng nội dung sẽ nhận chuyến đã lưu; đổi nội dung nhưng giữ khóa gây xung đột. Chạy Runner lần mới sẽ tạo một yêu cầu mới.
- *Phân biệt xác thực và phân quyền thế nào?* Chứng minh bằng một GET độc lập: tạo tab mới, gọi `{{baseUrl}}/drivers/me/offers`, chọn Authorization → Bearer Token → nhập `{{riderToken}}`. Với token Rider còn hạn, dự kiến 403 vì đây là quyền của Driver. Có thể đổi sang No Auth để minh họa trường hợp chưa xác thực. Thao tác này chỉ đọc, không can thiệp chuyến demo.

**Chuyển người 3:** “Em đã tạo chuyến [tripId]. Giá khách chấp nhận thuộc báo giá nào, và nếu giá đã cũ thì sao?”

## 3. Báo giá và xác nhận – khách đã đồng ý trả bao nhiêu?

**Trên màn hình:** Chọn **Wait for quote** cuối cùng trước **Confirm quote**. Chỉ `status=AwaitingRiderConfirmation`, `quote.id`, `quote.amount`, `quote.currency`, `quote.expiresAt` và `version`. Đọc thành tiếng số tiền, ghi lại cho người 6. Mở request **Confirm quote** để đối chiếu `quoteId` và `expectedVersion`.

**Lời trình bày gợi ý.** “Cùng một chuyến nhưng các lần đọc đầu có thể chưa có giá. Khi báo giá sẵn sàng, khách nhìn thấy [số tiền] VND. Giá dựa trên quãng đường và thời lượng của tuyến. Trong quote có breakdown để giải thích giá, có mã riêng và hạn dùng. Em gửi mã báo giá cùng phiên bản chuyến vừa đọc. Nếu một thao tác khác đã thay đổi chuyến, backend phát hiện phiên bản cũ; nếu báo giá đã hết hạn, backend sẽ từ chối xác nhận.”

**Nếu thầy hỏi**

- *Strategy có tác dụng gì trong đồ án?* Mở [cách ghép các chiến lược giá](../backend/src/MatchingService/Infrastructure/Composition/ServiceRegistration.cs) và [FareCalculator](../backend/src/MatchingService/Domain/FareCalculator.cs). Tính cước theo km và phút, nhân hệ số giá động, cộng phụ phí, nhân hệ số khuyến mãi, áp thuế rồi làm tròn đến đồng. Ví dụ minh họa với **5 km, 10 phút**, đơn giá mặc định **10.000/km, 500/phút**, hệ số 1, phụ phí 0, thuế 10%: **(50.000 + 5.000) × 1,1 = 60.500 đồng**. Trên máy phải dùng breakdown thực của chuyến.
- *Tại sao cần cả quoteId, version và thời hạn?* ID chọn đúng báo giá; version bảo vệ trạng thái chuyến mà Rider đã đọc; hạn 120 giây giới hạn thời gian chấp nhận giá. Mở [QuoteTrip.Execute](../backend/src/MatchingService/Application/Pricing/QuoteTrip.cs) và [Trip.ConfirmQuote](../backend/src/TripService/Domain/Trip.cs). Polling 60 giây của Postman là giới hạn chờ của bài test.

**Chuyển người 4:** “Rider đã chốt [số tiền] cho chuyến [tripId]. Tiếp theo, làm sao biết lời mời đến đúng một tài xế?”

## 4. Ghép xe và nhận lời mời – ai có quyền nhận cuốc này?

**Thứ tự trong code:** Khi chuyến ở `Requested`, [TripWorkflow.Step](../backend/src/TripService/Application/Workflows/TripWorkflow.cs) gọi Matching tìm ứng viên trước, rồi lấy báo giá nếu có ứng viên. Vì vậy Rider có thể thấy `driverId` khi chuyến mới có báo giá. Sau khi Rider xác nhận giá (và giữ tiền thành công nếu dùng ví), Trip mới yêu cầu Matching giữ chỗ và mở lời mời khi giữ chỗ thành công. Bằng chứng tài xế đã **nhận** cuốc là trạng thái `DriverAccepted` sau bước nhận.

**Trên màn hình:** Theo thứ tự **Wait for offer → Login assigned Driver → Read offers → Accept offer → Wait for acceptance**. Ở đầu chỉ `driverId`; ở giữa tìm đúng tripId trong danh sách lời mời; ở cuối chỉ `DriverAccepted`. Có thể dùng bảng thao tác bên dưới để nhớ các URL.

**Lời trình bày gợi ý.** “Matching đã tìm ứng viên quanh điểm đón. Từ thời điểm Rider xác nhận giá, hệ thống cần giữ chỗ trước khi mời Driver. Chuyến đang có lời mời cho [driverId]. Runner đăng nhập bằng tài khoản seed tương ứng. API danh sách lời mời có chữ `me` nên danh tính người đang gọi rất quan trọng. Em tìm thấy đúng [tripId], tài xế gửi lệnh nhận, rồi Trip trả trạng thái DriverAccepted. Đây là bước quyết định của tài xế trong demo.”

**Nếu thầy hỏi**

- *Tài xế gần nhất có luôn được mời?* Mở [MongoDriverRepository.Nearest và Reserve](../backend/src/MatchingService/Infrastructure/Persistence/MongoDriverRepository.cs) và [MatchingPolicy](../backend/src/MatchingService/Domain/MatchingPolicy.cs). Tìm trong bán kính 5 km, lọc xe khả dụng, đã duyệt, chưa bị đình chỉ, chưa bận, vị trí cập nhật trong 60 giây, không có giữ chỗ còn hiệu lực và chưa bị loại khỏi chuyến.
- *Hai Rider cùng thấy một tài xế thì sao?* Hai lượt tìm kiếm có thể thấy cùng ứng viên. Khi giữ chỗ, MongoDB dùng `FindOneAndUpdateAsync` với điều kiện tài xế còn đủ điều kiện. Lần cập nhật thành công gắn tripId, reservationId và hạn giữ chỗ; lượt cạnh tranh phải xử lý kết quả không giữ được. Bằng chứng thích hợp là ca hai chuyến tranh một Driver trong [hồ sơ nghiệm thu](scope-verification.md).
- *Từ chối lần ba đã thất bại chưa?* Trong [Trip.RejectDriver](../backend/src/TripService/Domain/Trip.cs), tăng `Rejections` rồi mới xét `> k`. Với k = 3, lần thứ tư mới vượt. Chuyến ví còn phải trả khoản đang giữ trước khi kết thúc. Khi được hỏi sâu có thể diễn tập riêng `py -3 scripts/check-simulation.py --rider rider091 --method Wallet --scenario rematch --rejections 4` với Rider rảnh, đủ số dư.

**Chuyển người 5:** “Tài xế đã nhận cuốc. Bây giờ cần chứng minh xe đến điểm đón trước khi xác nhận đón khách.”

## 5. Hành trình và phục hồi – điều gì cho phép đón hoặc trả khách?

**Trên màn hình:** Mở **Start pickup route**, rồi chọn **Wait for pickup arrival** cuối cùng trước **Pick up**. Chỉ `stage=EnRoute` và `arrived=true`. Làm tương tự với **Wait for destination arrival** trước **Drop off**, lúc này `stage=PickedUp`. Nếu còn một response trước đó có `arrived=false`, mở hai kết quả cạnh nhau.

**Lời trình bày gợi ý.** “Nhóm mô phỏng xe di chuyển. Tài xế gửi lệnh bắt đầu đi đón. Sau đó Postman đọc tiến độ; mỗi GET chỉ quan sát vị trí và chặng hiện tại. Khi xe tới điểm đón, tài xế mới gửi lệnh đón. Ở chặng thứ hai, cùng trường arrived nhưng đích bây giờ là điểm trả. Sau lệnh trả khách, phần di chuyển đã xong. Chuyến vẫn còn nghĩa vụ thanh toán.”

**Nếu thầy hỏi**

- *Ai kiểm soát thứ tự nếu người dùng gửi lệnh sớm?* Mở [TripWorkflow](../backend/src/TripService/Application/Workflows/TripWorkflow.cs), [SimulationWorkflow](../backend/src/MatchingService/Application/Simulation/SimulationWorkflow.cs) và ca kiểm tra trong [check-simulation.py](../scripts/check-simulation.py), tìm chuỗi `dropoff rejected before simulated arrival`. Chỉ ra sự khác nhau giữa điều kiện chờ của client và kiểm tra nghiệp vụ phía server.
- *Khởi động lại có mất tiến độ?* Ca `restart` trong script tạm dừng chặng đến điểm đón, khởi động lại Matching, đọc lại tiến độ rồi tiếp tục. Khi trình bày, đối chiếu tripId, stage và tiến độ trước/sau trong bằng chứng diễn tập. Nếu chưa chạy lại trên phiên bản đang chiếu, giới thiệu đây là ca kiểm thử sẵn có.
- *Nếu broker gián đoạn đúng khi yêu cầu giữ tiền?* Mở `ConfirmQuote` trong TripCommands và [cấu hình MassTransit Outbox](../backend/src/Shared/SwiftRide.Infrastructure/Messaging/MessageBusRegistration.cs). Trip cập nhật trạng thái và lưu yêu cầu phát sự kiện thông qua Outbox. Khi broker trở lại, thông điệp đang chờ có thể gửi tiếp. Phân biệt với ca restart Matching: một ca kiểm tra truyền thông điệp, ca kia kiểm tra dữ liệu hành trình.

**Chuyển người 6:** “Driver đã trả khách cho chuyến [tripId]. Mời bạn đối chiếu số tiền thực thu với giá người 3 vừa ghi.”

## 6. Thanh toán và đối soát – nhóm chứng minh đã thu đúng bằng cách nào?

**Trên màn hình:** Mở **Wait for COD record** có `status=Pending`. Đối chiếu `tripId`, `amount`, `currency` với phần 3. Mở **Confirm COD** để chỉ `received=true`; mở **Wait for payment settlement** có `Paid`; cuối cùng mở **Read ledger → Body** và **Test Results**.

**Lời trình bày gợi ý.** “Bản ghi thu tiền mặt đang chờ Driver xác nhận. Với chuyến [tripId], số phải thu là [amount] VND, khớp báo giá lúc Rider đồng ý. Sau khi Driver xác nhận đã thu, Trip chuyển Paid. Trong journal này, em chỉ một dòng Debit và một dòng Credit; script cộng theo từng phía và so sánh. COD do tài xế đã cầm tiền mặt nên hệ thống không cộng thêm cước vào ví Driver.”

**Nếu thầy hỏi**

- *Sổ cái cân bằng đã đủ chứng minh thu đúng giá chưa?* Hai vế đều ghi sai cùng một số thì journal vẫn cân. Phải đối chiếu thêm tripId và amount với quote. Mở [Ledger.Validate](../backend/src/PaymentService/Domain/Ledger.cs) để chỉ các quy tắc: tối thiểu hai dòng, số tiền nguyên không âm, tài khoản hợp lệ và tổng có dấu bằng 0.
- *Đổi sang Wallet khác ở đâu?* Xem [WalletTripWorkflow](../backend/src/PaymentService/Infrastructure/Messaging/WalletTripWorkflow.cs). Rider phải đủ tiền để giữ trước khi mời tài xế. Khi hoàn thành, khoản giữ được quyết toán và Driver nhận tiền ví. Nếu tìm lại xe, khoản giữ của quote cũ phải được trả. Nạp và rút trong bản demo là mô phỏng nội bộ.
- *Chứng minh nhánh thất bại bằng gì?* Người 6 chạy ca `insufficient` ở phần hướng dẫn bên dưới. Chỉ tripId **mới** in trên terminal. Script kiểm tra lịch sử không có `AwaitingDriverAcceptance`, Driver không có offer cho chuyến và ví có `available=0`, `held=0`. Cuối cùng script hủy và đợi `Cancelled`. Nếu thầy muốn xem trạng thái cuối trong Postman, đăng nhập đúng Rider của ca phụ, mở một tab GET riêng với `{{baseUrl}}/trips/<mã chuyến vừa in>` (thay cả phần trong dấu ngoặc) và Bearer Token `{{riderToken}}`.

**Kết thúc:** “Trên cùng chuyến COD, nhóm đã đối chiếu người đặt, tài xế nhận, báo giá và số tiền ghi sổ. Ở chuyến ví thứ hai, số dư thiếu đã chặn lời mời. Nhóm xin mở lại request hoặc đoạn code tương ứng với phần thầy muốn kiểm tra.” Chỉ dùng câu cuối về chuyến ví sau khi ca phụ đã chạy đạt.

<a id="trip-service-phan-4"></a>

## Bài riêng cho thành viên 4 theo bảng trong ảnh – Trip Service (A, C)

### 1. Mở lời và chỉ code trong 90 giây

> “Em phụ trách Trip Service. Service này giữ bản ghi của chuyến trong TripDB: ai đặt, điểm đón/trả, tài xế được gán, báo giá đã nhận, trạng thái, phiên bản và lịch sử. Khi Rider gửi yêu cầu đặt xe, Trip cấp một mã chuyến. Từ đó em dùng đúng mã này để theo dõi đến khi chuyến được thanh toán hoặc bị hủy. Matching tìm tài xế và tính giá; Payment ghi nhận tiền. Trip điều phối các bước và quyết định lệnh nào được phép ở trạng thái hiện tại.”
>
> “Em xin chứng minh bằng hai chuyến. Với chuyến A, em sẽ chỉ cùng một mã từ lúc tạo, khi tài xế nhận, đến lúc trả khách và thanh toán. Với chuyến B, em sẽ gửi lại lệnh đặt để chứng minh không tạo trùng, thử hủy bằng phiên bản cũ rồi hủy bằng phiên bản đúng. Cuối cùng em đọc lại cả Trip và Payment để kiểm tra kết quả.”

Mở sẵn ba tab trong IDE, mỗi tab trả lời một câu:

| Thầy hỏi | Mở ở đâu | Dòng logic cần chỉ |
|---|---|---|
| Client gọi vào đâu? | [TripEndpoints.cs](../backend/src/TripService/Api/Endpoints/TripEndpoints.cs), tìm `/trips/{id:guid}/cancel` | Endpoint lấy danh tính người gọi, nhận body và gọi `commands.Cancel`. Route tạo chuyến trả 201 khi tạo mới, 200 khi tìm lại được chuyến theo khóa. |
| Ai được phép sửa? | [TripCommands.cs](../backend/src/TripService/Application/Commands/TripCommands.cs), tìm `Cancel` | Lệnh kiểm tra người gọi, lý do hủy khi cần, phiên bản rồi mới đổi trạng thái và lưu. Với lệnh đón/trả, `Move` còn gọi Matching kiểm tra xe đã đến. |
| Ai quyết định bước tiếp theo hợp lệ? | [Trip.cs](../backend/src/TripService/Domain/Trip.cs), tìm `public void Move`, rồi mở [TripState.cs](../backend/src/TripService/Domain/TripState.cs) | `TripState.For(Status).Ensure(next)` tra các đích được phép. Sau khi qua kiểm tra, `Move` cập nhật trạng thái, thời gian, tăng version và thêm một dòng history. |

### 2. Demo chuyến A – đi đến Paid

**Chuẩn bị:** dùng hai file Postman đã liên kết trong mục “Cách chạy Postman trước mặt thầy”. Chọn **SwiftRide Local**, chọn Rider rảnh, điền mật khẩu local, đặt biến collection `paymentMethod=Cod`. Dùng chế độ Driver nhận thủ công `SIMULATION_AUTO_ACCEPT_DRIVERS=false`. Chạy **7 - Sequential ride runner** một lần. Bật lưu response của phiên chạy. Nếu nhóm đã có một lượt chạy ngay trong buổi demo, dùng kết quả lượt đó.

| Thứ tự | Mở kết quả trong Runner | Chỉ cho thầy |
|---|---|---|
| 1 | **Create trip** | HTTP 201. Ghi `id` làm **A**, chỉ `riderId`, `method`, `version`. Chỉ URL ở lần **Wait for quote** tiếp theo để thấy GET đọc lại đúng A. |
| 2 | **Wait for quote** cuối trước **Confirm quote** | `AwaitingRiderConfirmation`, `quote.id`, `quote.amount`, `version`. Ghi giá. Lệnh xác nhận gửi lại đúng quoteId và expectedVersion. |
| 3 | **Wait for offer**, **Read offers**, **Wait for acceptance** | Có lời mời cho đúng A, sau đó trạng thái mới thành `DriverAccepted`. Một driverId xuất hiện khi báo giá chỉ cho biết đã có ứng viên. |
| 4 | **Start pickup route**, **Pick up**, **Drop off** | Hai chặng là `EnRoute` và `PickedUp`. Khi trả khách, lệnh ghi `DroppedOff` vào history và chuyển ngay sang `PaymentPending` trước khi lưu. Response trả khách vì thế có thể hiện `PaymentPending` ngay. |
| 5 | **Confirm COD**, **Wait for payment settlement** cuối, **Read ledger** | Trip A ở `Paid`. Đối chiếu số tiền ở payment với quote của A và chỉ journal cân bằng. Mở `history` ở response GET cuối để tóm tắt vòng đời bằng một màn hình. |

**Nếu chỉ có một phút demo:** mở ba kết quả **Create trip → Wait for payment settlement → Read ledger**. Đọc ID A, chỉ `history` và `Paid`, sau đó đối chiếu tiền của A. Thầy hỏi chi tiết bước nào thì mở response của bước đó.

### 3. Demo chuyến B – tạo lại, thử version cũ, hủy và kiểm tra khoản thu

Dùng một **chuyến COD mới**, hủy lúc chờ Rider xác nhận giá. Kịch bản này kết thúc trước khi phát sinh thu tiền. Chuẩn bị sẵn các tab bên dưới trước giờ thi. Collection hiện có request tạo/đọc chuyến; với các tab tự tạo, chọn **Authorization → Bearer Token → `{{riderToken}}`**, body chọn **raw → JSON** khi dùng POST. Có thể giữ lại màn hình kết quả chuyến A trong tab Runner riêng.

1. **Đăng nhập lại Rider.** Chạy **1 - Auth → Login rider**. Runner ở chuyến A đã chuyển sang Driver. Chọn Rider rảnh và giữ cùng tài khoản cho cả ca B.
2. **Tạo đúng một chuyến.** Sao chép **3 - Rider trip → Create COD trip**. Trong bản sao, thay giá trị header `Idempotency-Key` từ `{{$guid}}` thành **một chuỗi cố định mới cho lần diễn tập này**, ví dụ `trip4-cancel-lan01`. Chọn Send, mong đợi **201**. Chép `id` ra giấy làm **B** và ghi phiên bản response làm **v0**. Mỗi lần diễn tập mới dùng khóa mới.
3. **Giả lập gửi lại vì mất phản hồi.** Bấm Send lần nữa trên đúng request ấy, giữ nguyên Rider, khóa và body. Mong đợi **200 và cùng ID B**; version hoặc trạng thái có thể đã tiến lên do worker. Nếu thầy hỏi về xung đột khóa, dùng một tab riêng với cùng khóa, đổi trường `pickup.label` thành chuỗi khác: mong đợi **409**. Tab thử lỗi dùng riêng, bỏ phần script lưu biến để response lỗi không ghi đè tripId.
4. **Lấy phiên bản hiện tại.** Mở **3 - Rider trip → Read trip (repeat until quote appears)**. Kiểm tra URL đúng B. Send lại đến khi có `status=AwaitingRiderConfirmation`, `quote.id` và phiên bản mới lớn hơn v0. Ghi phiên bản mới làm **v1**. Tiến hành hủy trong hạn báo giá; nếu trạng thái vừa đổi, GET lại trước khi gửi lệnh.
5. **Thử hủy bằng phiên bản cũ.** Tạo tab `POST {{baseUrl}}/trips/{{tripId}}/cancel`. Trong body dưới đây, thay `0` bằng **số v0 đã ghi**. Mong đợi **409**, chi tiết “Chuyến vừa thay đổi. Hãy tải lại.”. GET lại B, chỉ ra lệnh lỗi không thêm dòng `Cancelled` vào lịch sử.

   ```json
   {"expectedVersion": 0, "reason": "Rider huy truoc khi xac nhan gia"}
   ```

6. **Hủy hợp lệ.** Giữ URL, Rider và lý do. Thay expectedVersion bằng **số hiện tại** từ lần GET mới nhất. Send, mong đợi **200**, `status=Cancelled`. GET lại B và chỉ dòng cuối của `history`. Nếu thầy muốn xem kiểm tra trạng thái, thử hủy lần nữa bằng **version mới sau khi hủy**: dự kiến **409** vì `Cancelled` là trạng thái kết thúc. Hai lỗi 409 trong bài này có nguyên nhân khác nhau.
7. **Kiểm tra tiền của đúng chuyến.** Tạo tab `GET {{baseUrl}}/payments/{{tripId}}`, vẫn dùng token của Rider B. Mong đợi **404** với chi tiết **“Chưa có giao dịch.”**. Trước khi kết luận, chỉ URL có đúng B và cho xem GET Trip B vẫn trả 200/Cancelled. Đây là kết quả dự kiến khi hủy COD trước xác nhận giá. Quy tắc lấy payment nằm ở [PaymentQueries.Owned](../backend/src/PaymentService/Application/Queries/PaymentQueries.cs). Nếu thầy hỏi chuyến ví **đã giữ tiền**, cần kiểm tra thêm số dư khả dụng và số dư đang giữ sau khi xử lý hoàn giữ.

**Ví dụ script Postman cho riêng tab GET Trip B sau hủy**, dán vào **Scripts → Post-response**. Lưu mã B vào biến environment `tripId` khi tạo (request có sẵn đã làm việc này).

```javascript
pm.test("Đọc đúng chuyến đã hủy", () => {
  pm.response.to.have.status(200);
  const trip = pm.response.json();
  pm.expect(trip.id).to.equal(pm.environment.get("tripId"));
  pm.expect(trip.status).to.equal("Cancelled");
  pm.expect(trip.history.at(-1).status).to.equal("Cancelled");
});
```

### 4. Những câu thầy dễ hỏi tiếp

| Câu hỏi | Trả lời ngắn và mở bằng chứng |
|---|---|
| **Idempotency-Key khác expectedVersion chỗ nào?** | Khóa trả lời “Rider đã gửi lệnh **tạo** này chưa?”. Cùng Rider, cùng khóa, cùng nội dung thì dùng lại cùng chuyến. Version trả lời “lệnh **sửa** có dựa trên bản chuyến hiện tại không?”. Chỉ ID B ở hai lần tạo và 409 ở lần hủy dùng v0. |
| **Hai request đến đồng thời, cả hai đều vừa đọc đúng version thì sao?** | Kiểm tra `CheckVersion` bắt được dữ liệu cũ từ client. Ở tầng lưu trữ, EF còn dùng `Version` làm concurrency token; xung đột khi ghi được ánh xạ về 409. Riêng lệnh tạo có unique index trên cặp RiderId và IdempotencyKey. Mở [TripDb.cs](../backend/src/TripService/Infrastructure/Persistence/TripDb.cs) và [ApiPipeline.cs](../backend/src/Shared/SwiftRide.Infrastructure/Http/ApiPipeline.cs). |
| **Thấy HTTP 200 có chứng minh chuyến thành công không?** | GET 200 chỉ chứng minh đọc được tài nguyên. Để kết luận hoàn tất, chỉ đúng tripId, trạng thái Paid, các mốc trong history và khoản thu khớp giá chuyến. |
| **Tài xế từ chối lời mời có giống Rider hủy chuyến?** | Từ chối lời mời có thể dẫn tới tìm tài xế khác. Rider hủy thành công dẫn tới Cancelled. Tài xế đã nhận chỉ được hủy trước khi đón ở các trạng thái được phép và cần lý do. |
| **Design pattern hoặc SOLID của phần em ở đâu?** | Mở `TripState`: code biểu diễn luật chuyển trạng thái bằng bảng các đích được phép. Mở `TripCommands`: nghiệp vụ dùng các interface `ITripReader`, `ITripWriter`, còn repository thực hiện lưu PostgreSQL. Đây là ví dụ về quản lý trạng thái và nguyên tắc đảo ngược phụ thuộc. |
| **Vì sao em demo được nhận xe mà không tự tính cước hay ghi sổ?** | Trip có quyền quyết định vòng đời. Matching/Pricing cung cấp ứng viên, báo giá, tiến độ; Payment sở hữu giao dịch và journal. Em theo cùng tripId để đối chiếu dữ liệu giữa các service. |

**Bộ bằng chứng mang đi vấn đáp:** giữ một lượt Runner có `Paid` cho A; với B lưu kết quả hai lần tạo (201/200, cùng ID), lệnh dùng v0 (409), GET sau hủy (200/Cancelled) và GET payment (404 đúng chi tiết). Ghi mã chuyến thực của buổi chạy và ẩn token, mật khẩu khi chụp màn hình.

## Khi thầy hỏi riêng “Em hiểu phần nào trong hệ thống?”

Chọn một quyết định mình hiểu sâu. Trong 30–45 giây, nói được **bài toán**, **nơi code ra quyết định** và **một tình huống cho thấy quyết định đó có tác dụng**. Nếu thầy hỏi tiếp, mở đúng hàm rồi dùng kết quả Postman minh họa. Dùng “phần em tìm hiểu” hoặc “phần em phụ trách trình bày”; chỉ nhận là tác giả của phần mình thực sự viết.

**Ba khái niệm dễ nhầm.** Clean Code nói về cách viết để người sau đọc và sửa được. Ví dụ, tên `RejectDriver` chỉ rõ hành động nghiệp vụ. SOLID là các nguyên tắc phân trách nhiệm, thiết kế interface và quản lý phụ thuộc. Design pattern là một cách tổ chức các thành phần để giải quyết một vấn đề thiết kế lặp lại. Trong SwiftRide, câu “Matching dùng Strategy” nên đi kèm câu “vì bộ tính tổng cần áp dụng nhiều quy tắc giá qua cùng một hợp đồng”.

| Người | Câu trả lời có thể dùng và file để mở | Nếu thầy hỏi sâu |
|---|---|---|
| 1 · Gateway | “Em hiểu đường đi của request. Gateway dùng cấu hình route để chuyển request đến service sở hữu nghiệp vụ. Ví dụ, đọc lời mời của tài xế đi đến Trip vì Trip quản lý lời mời.” Mở [đăng ký route](../backend/src/ApiGateway/Composition/ServiceRegistration.cs), tìm `/drivers/me/offers`. | **Vì sao URL bắt đầu bằng drivers mà lại vào Trip?** Route cụ thể có ưu tiên cao hơn route tổng quát `/drivers/{**rest}`. Đây là ví dụ về **API Gateway**, một mẫu kiến trúc ở cấp hệ thống. |
| 2 · Trip | “Em hiểu quy tắc chuyển trạng thái. Từ DriverAccepted, Trip cho phép đi đón hoặc hủy. Nếu nhảy thẳng sang Paid, kiểm tra chuyển trạng thái sẽ từ chối.” Mở [TripState.Ensure](../backend/src/TripService/Domain/TripState.cs), chỉ hàng `DriverAccepted`. | **Code thể hiện State thế nào?** Bản này dùng bảng ánh xạ trạng thái sang tập trạng thái kế tiếp và dùng chung lớp `Allowed`. Nếu bổ sung một trạng thái, phải kiểm tra cả bảng chuyển lẫn workflow thực hiện hành động. |
| 3 · Giá | “Em hiểu cách thay đổi quy tắc giá. FareCalculator nhận IPricingStrategy; StandardPricing tính phần cơ sở. SurgePricing và PromoPricing bọc phép tính trước đó rồi áp quy tắc riêng.” Mở [FareCalculator](../backend/src/MatchingService/Domain/FareCalculator.cs) và [nơi ghép các lớp](../backend/src/MatchingService/Infrastructure/Composition/ServiceRegistration.cs). | **Strategy và Decorator xuất hiện ở đâu?** Strategy là hợp đồng thuật toán mà bộ tính tổng sử dụng. Cách Surge và Promo cùng triển khai hợp đồng đó, nhận một chiến lược bên trong rồi bổ sung phép tính thể hiện Decorator. Thứ tự bọc ảnh hưởng số tiền, vì vậy nhóm cấu hình thứ tự ở nơi đăng ký dependency. |
| 4 · Matching | “Em hiểu cách tìm xe và giữ chỗ. FindDriver yêu cầu IDriverReader tìm ứng viên; MongoDriverRepository thực hiện truy vấn vị trí. Bước giữ chỗ sau đó dùng cập nhật có điều kiện để hai chuyến cùng nhắm một xe chỉ có một lượt giữ thành công.” Mở [FindDriver](../backend/src/MatchingService/Application/Matching/FindDriver.cs) rồi [MongoDriverRepository.Reserve](../backend/src/MatchingService/Infrastructure/Persistence/MongoDriverRepository.cs). | **Repository và nguyên tắc D trong SOLID khác nhau thế nào?** Repository đóng gói thao tác lưu/truy vấn. Dependency Inversion thể hiện ở chiều phụ thuộc: nghiệp vụ gọi interface trong Application; lớp MongoDB ở Infrastructure triển khai interface. Chính phép cập nhật có điều kiện bảo vệ việc tranh xe. |
| 5 · Hành trình | “Em hiểu cách mô phỏng chịu được sự kiện giao lại. Khi nhận TripProgressed, SimulationWorkflow kiểm tra chặng và quyền sở hữu reservation. Nếu cùng chuyến đã xử lý phiên bản bằng hoặc mới hơn, hàm trả về trước khi khởi tạo tuyến.” Mở [SimulationWorkflow.Start](../backend/src/MatchingService/Application/Simulation/SimulationWorkflow.cs). | **Pub/Sub và xử lý lặp giải quyết điều gì?** Sự kiện cho phép Matching phản ứng với tiến độ Trip. Kiểm tra phiên bản giúp sự kiện cũ hoặc trùng không khởi tạo lại chặng đang chạy. Có thể chỉ ngay các câu lệnh trả về sớm như ví dụ Clean Code giúp nhìn rõ điều kiện dừng. |
| 6 · Payment | “Em hiểu cách chọn xử lý thanh toán. PaymentMethodFactory nhận các IPaymentMethod đã đăng ký, lập bảng theo phương thức, rồi trả implementation tương ứng. Với COD, người thu là Driver; với ví, Payment xử lý khoản giữ.” Mở [PaymentMethodFactory.Create](../backend/src/PaymentService/Application/Methods/PaymentMethodFactory.cs) và [Ledger.Validate](../backend/src/PaymentService/Domain/Ledger.cs). | **Factory ở đây có tạo một đối tượng mới mỗi lần không?** `Create` tra bảng và trả implementation đã được DI cung cấp. Factory giải quyết việc chọn implementation; Ledger chịu trách nhiệm kiểm tra bút toán. Để chứng minh thu đúng phải so cả số tiền và mã chuyến với quote. |

**Nếu thầy hỏi “Cho một ví dụ SOLID và Clean Code ngay trong phần em vừa demo”.** Người 3 có thể mở `FareCalculator.Calculate`: “Em giữ phần tính tổng, áp thuế và làm tròn ở đây. Khi cần một quy tắc tính giá mới, em có thể thêm lớp thực hiện IPricingStrategy rồi ghép ở cấu hình. Đó là một ví dụ của Open/Closed ở phạm vi bộ tính giá. Tên StandardPricing, SurgePricing, PromoPricing cũng giúp người đọc lần theo từng bước. Nếu đổi thứ tự, em phải thử lại bằng một quote có cả phụ phí và khuyến mãi.” Các bạn khác chọn ví dụ tương ứng trong hàng của mình.

## Cách chạy Postman trước mặt thầy

**Hai file để import:** [Collection gồm các request và test JavaScript](../postman/SwiftRide.postman_collection.json) và [environment SwiftRide Local](../postman/SwiftRide.local.postman_environment.json). Trong File Explorer mở thư mục `postman`, kéo hai **file JSON** vào cửa sổ Import của Postman. Sau khi nhập, bên trái phải thấy **Collections → SwiftRide Local Simulation** và **Environments → SwiftRide Local**.

1. **Chuẩn bị trước giờ.** Mở Docker Desktop, từ thư mục gốc chạy `powershell -ExecutionPolicy Bypass -File .\scripts\manage.ps1 up` nếu hệ thống đang tắt. Kiểm tra `docker compose ps`. Khi chạy Runner, đặt `SIMULATION_AUTO_ACCEPT_DRIVERS=false` trong .env; nếu vừa đổi, áp dụng bằng `docker compose up -d trip`. Chọn Rider không có chuyến đang hoạt động.
2. **Mở Postman.** Import hai file JSON trong `postman/`. Chọn environment **SwiftRide Local** ở góc trên phải. Điền riderPassword và driverPassword bằng giá trị local tương ứng trong .env trước khi chiếu. Trong **Variables của collection**, đặt `paymentMethod` là `Cod` cho lượt trình bày chính. Wallet cần Rider đủ số dư.
3. **Chạy một lượt.** Nhấp phải thư mục **7 - Sequential ride runner** → **Run folder** → **Functional**, **Local**, **Iterations = 1** → **Start run**. Để Runner tự đăng nhập đúng Driver. Trong lúc chờ, người 1 giới thiệu sơ đồ. Khi chạy xong, người 2–6 lần lượt mở kết quả từng bước như trên; tránh nhấn Send lần nữa vào lệnh tạo chuyến.
4. **Đọc kết quả.** Kiểm tra Failed và Errors bằng 0, có bước cuối Read ledger, chuyến đã Paid và journal cân bằng. Số test có thể thay đổi do các bước chờ gọi lặp. Ảnh có toàn màu xanh mà dừng trước bước quyết toán vẫn chưa đủ để kết luận chuyến hoàn thành.
5. **Trình diễn nhánh phụ.** Trong PowerShell ở thư mục gốc, chạy `py -3 scripts/check-simulation.py --rider rider096 --scenario insufficient`. Dành riêng rider096 cho ca này vì script rút số dư mô phỏng về 0 rồi thử xác nhận giá. Chỉ dòng PASS và tripId mới trên terminal. Nói rõ đây là ca kiểm tra bằng Python, còn chuyến COD vừa trình bày chạy bằng Postman. Trong lịch sử nhóm đã có kết quả PASS của ca này.
6. **Nếu bị hỏi sâu.** Để minh họa tài xế từ chối, chạy riêng `py -3 scripts/check-simulation.py --rider rider091 --method Wallet --scenario rematch` với tài khoản đủ tiền và rảnh. Đối chiếu Driver cũ/mới và hai khoản giữ theo hai quote. Các ca gián đoạn broker, restart và đồng thời có hướng dẫn trong `docs/postman-guide.md`; diễn tập tuần tự, lưu kết quả thực tế trước buổi báo cáo.

**Khi demo bị dừng:** Mở request cuối trong Run results, đọc HTTP status, response và tên assertion. Nếu dừng ở nhận cuốc, đối chiếu Driver được gán và chế độ tự nhận. Nếu dừng ở xác nhận giá, xem quote, version, hạn dùng và phương thức thanh toán. Ghi tripId trước khi chạy lại để tránh nhầm hai chuyến.

**Bằng chứng nên giữ cho báo cáo:** một ảnh tổng kết Runner, một ảnh trạng thái Paid cùng tripId, một ảnh ledger của chuyến và một ảnh ca thiếu tiền. Che token, mật khẩu và khóa API. Ghi nhánh hoặc commit của bản chạy cùng ngày kiểm thử. Kết quả Postman local được ghi riêng với trạng thái GitHub Actions.

## Phiếu thao tác tại máy cho sáu thành viên

**Trước khi bấm Start run**, người 1 kiểm tra `baseUrl=http://localhost:8080`, `riderUsername` là tài khoản rảnh, hai mật khẩu đã điền ở máy local. Bật **Persist responses for a session** để cả nhóm mở được Body sau khi chạy. Với lượt COD chọn đủ 18 request của thư mục 7. Các đường dẫn trong bảng bên dưới đều đứng sau `{{baseUrl}}`.

**Trong lúc trình bày**, mở tab kết quả → chọn **List** → bấm mũi tên ở dòng request → mở response **Body** hoặc **Test Results**. Muốn cho thầy xem JavaScript, mở chính request đó trong cây thư mục 7 → **Scripts → Post-response**. Script đã có sẵn khi import. Nếu thầy yêu cầu thao tác thủ công, dùng các request tương ứng trong thư mục 1–6 theo [hướng dẫn Postman](postman-guide.md); ở bước chờ, bấm Send lại request GET đến khi đạt trạng thái ghi trong bảng.

| Ai, bước Runner | Thao tác trên màn hình | Điều cần chỉ hoặc nói |
|---|---|---|
| 1 · Chuẩn bị | Mở PowerShell tại repo, chạy `docker compose ps`. Sang Postman chỉ environment đang chọn, mở thư mục 7 rồi Start run. | “Client gửi request đến Gateway ở cổng 8080. Bây giờ nhóm sẽ theo một mã chuyến qua ba service.” |
| 2 · 1–2 | Mở **Login Rider** rồi **Create trip**. Trong request tạo chuyến, mở Body để chỉ pickup, destination và method. Trong response, ghi lại `id`. | “Đăng nhập trả 200. Lệnh POST /trips trả 201 và cấp ID này. Những lần GET tiếp theo đọc đúng ID đó.” |
| 3 · 3–4 | Chọn **Wait for quote** cuối cùng trước **Confirm quote**. Chỉ `status=AwaitingRiderConfirmation`, `quote.id` và `version`. Mở body của POST `/trips/{{tripId}}/confirm-quote`. | “Client gửi lại đúng quoteId và expectedVersion vừa đọc.” Ghi giá báo để cuối buổi so với khoản thanh toán. |
| 4 · 5–9 | Mở **Wait for offer** có `AwaitingDriverAcceptance` → **Login assigned Driver** → **Read offers** (`GET /drivers/me/offers`). Tìm đúng mã chuyến. Mở **Accept offer** rồi **Wait for acceptance** cuối cùng. | “Driver được chọn từ kết quả ghép. Khi API đọc lại trả DriverAccepted thì bước nhận cuốc đã hoàn tất.” |
| 5 · 10–14 | Mở **Start pickup route**, rồi **Wait for pickup arrival** cuối cùng. Chỉ `stage=EnRoute` và `arrived=true`. Mở **Pick up**. Ở **Wait for destination arrival** cuối cùng chỉ `stage=PickedUp` và `arrived=true`, rồi mở **Drop off**. | “Cùng API GET /simulations/{{driverId}} nhưng stage cho biết xe đang đến đón hay đang chở khách. Runner đợi đúng chặng rồi mới gửi lệnh.” |
| 6 · 15–18 | Mở **Wait for COD record** có `Pending` → **Confirm COD** (body `{"received":true}`) → **Wait for payment settlement** có `Paid` → **Read ledger**. Mở Body để xem các dòng tiền rồi mở Test Results. | “Driver xác nhận đã thu. Chuyến đã Paid. Đây là bút toán của đúng chuyến và đây là phép kiểm tra tổng Nợ bằng tổng Có.” |

## Code Postman để giải thích trực tiếp

Các đoạn dưới trích từ collection. Trong **Body** sẽ thấy mẫu request được gửi đến API. Trong **Post-response**, JavaScript chạy sau khi Postman nhận phản hồi.

**Người 2–3 · Truyền dữ liệu giữa các request.** Trong **Create trip → Scripts → Post-response**, hai dòng sau lưu ID và version từ `payload` (JSON response). Các lần đọc chuyến sau đó cập nhật version; **Wait for quote** còn lưu ID báo giá.

```javascript
pm.environment.set("tripId", payload.id);
pm.environment.set("tripVersion", payload.version);
```

Mở **Confirm quote → Body → raw** và chỉ mẫu body sau. Postman thay hai biến bằng dữ liệu vừa lưu. Version được gửi dưới dạng số.

```json
{"expectedVersion":{{tripVersion}},"quoteId":"{{quoteId}}"}
```

**Người 4 · Tại sao đăng nhập đúng tài xế?** Trong **Wait for offer → Post-response**, collection dùng quy ước ID của bộ tài khoản seed để xác định username. **Login assigned Driver** sau đó gửi `{{driverUsername}}` và `{{driverPassword}}` đến `POST /auth/login`.

```javascript
if (payload.driverId) {
  const n = Number(payload.driverId.slice(-12));
  pm.environment.set("driverUsername", `driver${String(n).padStart(4, "0")}`);
}
```

**Người 5 · Vì sao Runner chờ dù API trả 200?** Đây là điều kiện trong **Wait for pickup arrival**. Script kiểm tra cả chặng đường và việc xe đã đến. Nếu chưa đạt, Runner gọi lại request sau khoảng một giây; quá 60 giây, script đánh dấu timeout và dừng lượt chạy.

```javascript
const ready = pm.response.code === 200
  && pm.response.json()?.stage === "EnRoute"
  && pm.response.json()?.arrived === true;
```

**Người 6 · Một test nghiệp vụ thực sự kiểm tra gì?** Trong **Read ledger → Post-response**, trình bày đoạn dưới và mở **Test Results** ngay sau đó. Nếu API trả 200 nhưng danh sách journal rỗng, phép kiểm tra thứ hai sẽ thất bại. Nếu tổng hai phía lệch nhau, kết quả chỉ rõ ID journal bị lệch. Việc đối chiếu số tiền với báo giá vẫn cần thực hiện riêng.

```javascript
pm.test("ledger is readable", () => pm.response.to.have.status(200));
const journals = pm.response.json();
pm.test("settlement has a journal", () => pm.expect(journals.length).to.be.above(0));
for (const journal of journals) {
  const debits = journal.lines.filter(x => x.side === "Debit").reduce((sum, x) => sum + x.amount, 0);
  const credits = journal.lines.filter(x => x.side === "Credit").reduce((sum, x) => sum + x.amount, 0);
  pm.test("journal balances: " + journal.id, () => pm.expect(debits).to.eql(credits));
}
```
