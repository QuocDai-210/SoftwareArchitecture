# Vấn đáp Payment Service · Bài trình bày độc lập

**Thời lượng gợi ý:** 3–4 phút. Demo chính dùng COD. Chuẩn bị thêm một lượt Wallet nếu thầy muốn xem khoản giữ hoặc số dư. Các số tiền và mã chuyến trong bài nói lấy từ kết quả chạy thực tế.

## 1. Mở đầu

> “Thưa thầy, em phụ trách Payment Service. Em cần chứng minh ba điều: một chuyến phải thu bao nhiêu, ai xác nhận khoản thu và hệ thống ghi tiền như thế nào để tránh ghi trùng. Payment quản lý giao dịch, ví và sổ cái trong PayDB trên PostgreSQL. Nhóm hỗ trợ hai phương thức mô phỏng: COD và ví nội bộ. Em xin dùng một chuyến COD để đối chiếu từ báo giá đến bút toán.”

## 2. Demo chính trên Postman

1. Chọn environment **SwiftRide Local**, dùng Rider đang rảnh. Trong **Variables** của collection đặt `paymentMethod=Cod`. Khi dùng Runner, đặt `SIMULATION_AUTO_ACCEPT_DRIVERS=false`. Chạy riêng **7 - Sequential ride runner → Run folder → Iterations = 1**. Nếu đã có kết quả chạy trong buổi, dùng luôn lượt đó.
2. Mở **Wait for quote** cuối trước **Confirm quote**. Ghi `id` của chuyến và `quote.amount`. Nói: “Đây là giá [số tiền] VND mà khách đã xác nhận. Em sẽ dùng nó làm mốc kiểm tra bên Payment.”
3. Mở **Wait for COD record** cuối trước **Confirm COD**. Chỉ `tripId`, `amount`, `status=Pending`. Nói: “Khách đã xuống xe. Payment đã có khoản phải thu cho đúng chuyến, nhưng tài xế còn phải xác nhận đã nhận tiền.”
4. Mở **Confirm COD**. Chỉ `POST /payments/{{tripId}}/confirm-cash`, body `{"received":true}`, rồi mở response và chỉ `status=Settled`, `driverId`, `collectedBy`. Nói: “Request dùng token của tài xế được giao chuyến. Backend kiểm tra cả vai trò lẫn danh tính tài xế trước khi ghi thu.”
5. Mở **Wait for payment settlement** cuối cùng. Chỉ `Paid`. Nói: “Settled là trạng thái của giao dịch bên Payment. Sau sự kiện thanh toán thành công, Trip cập nhật chuyến thành Paid.”
6. Mở **Read ledger → Body**, tìm journal `Charge`, chỉ `lines` và số tiền từng phía. Sang **Test Results** để chỉ phép kiểm tra tổng Debit bằng tổng Credit. Nói: “Hai vế cân bằng. Em còn đối chiếu khoản thu với giá đã ghi ở bước 2, vì một bút toán có thể cân bằng dù cả hai vế cùng sai số tiền. Với COD, tài xế đã cầm tiền mặt nên hệ thống không cộng thêm cước vào ví tài xế.”

## 3. Nếu thầy hỏi “Ví khác COD ở bước nào?”

> “Ví khác ở hai thời điểm. Khi khách xác nhận giá, Payment giữ số tiền theo chuyến và báo giá. Chỉ khi giữ thành công hệ thống mới tiếp tục mời tài xế. Sau khi trả khách, Payment quyết toán khoản giữ và ghi thu nhập cho Driver. Vì vậy Runner bỏ qua bước xác nhận thu tiền mặt.”

**Cách chứng minh:** Đăng nhập Rider bằng **1 - Auth → Login rider**. Trong **5 - Wallet (simulated) → Wallet balance**, ghi số dư khả dụng ban đầu. Nếu phải nạp tiền mô phỏng, ghi số dư mốc **sau khi nạp**. Đổi biến collection thành `Wallet` rồi chạy lại thư mục 7. Mở **Read ledger** ở cuối chuyến. Đăng nhập lại đúng Rider rồi xem số dư cuối. Nếu tài khoản chỉ phát sinh chuyến này, chênh lệch số dư khả dụng trước và sau bằng giá đã xác nhận. Lượt Wallet có tripId riêng.

**Nếu muốn chỉ trực tiếp khoản đang giữ:** dùng request thủ công trong thư mục 1–4 thay cho Runner. Sau Confirm quote, đợi chuyến đến `AwaitingDriverAcceptance`, giữ token Rider và gọi **Wallet balance** trước khi Driver nhận. Đối chiếu `available` giảm và `held` tăng đúng giá so với trước chuyến. Runner đi liên tục nên đọc số dư sau khi Runner kết thúc sẽ thấy kết quả quyết toán.

## 4. Câu hỏi phản biện và đoạn code để mở

| Thầy hỏi | Trả lời |
|---|---|
| Nếu tài xế bấm xác nhận COD hai lần? | Trong `CashCollection.Confirm`, backend kiểm tra key, mở transaction, khóa giao dịch và kiểm tra Driver được gán. Chỉ khi `CollectCash` ghi nhận lần thu mới thì mới thêm journal và phát `PaymentSettled`. [CashCollection.cs](../backend/src/PaymentService/Application/Commands/CashCollection.cs) |
| Sổ cái cân bằng nghĩa là gì? | Trong từng journal, tổng Debit bằng tổng Credit. Domain còn kiểm tra có ít nhất hai dòng, số tiền VND nguyên và không âm. Phải kiểm tra thêm tripId và giá để chứng minh thu đúng chuyến. [Ledger.cs](../backend/src/PaymentService/Domain/Ledger.cs) |
| Design pattern nào dễ thấy nhất? | `PaymentMethodFactory` nhận các implementation đã đăng ký, tra theo phương thức và trả về implementation tương ứng. Có thể chỉ chỗ CashCollection gọi factory để chọn tài khoản ghi Debit. [PaymentMethodFactory.cs](../backend/src/PaymentService/Application/Methods/PaymentMethodFactory.cs) |
| Ví thiếu tiền hoặc chuyến bị hủy sau khi giữ thì sao? | Thiếu tiền thì giữ thất bại, không có lời mời Driver. Nếu tiền đã được giữ mà chuyến bị hủy theo luồng cho phép, Payment xử lý yêu cầu giải phóng khoản giữ. [WalletTripWorkflow.cs](../backend/src/PaymentService/Infrastructure/Messaging/WalletTripWorkflow.cs) |
| Rút tiền có chuyển sang ngân hàng không? | Bản này rút mô phỏng. Yêu cầu rút chuyển tiền khả dụng sang đang giữ; worker xử lý kết quả. Khi bị từ chối, tiền giữ được trả lại. Có thể mở thư mục 5 để đối chiếu lịch sử rút và số dư. [WalletWithdrawals.cs](../backend/src/PaymentService/Application/Wallets/WalletWithdrawals.cs) |

**Câu kết:** “Với chuyến vừa demo, em đã đối chiếu được cùng mã chuyến, cùng số tiền, đúng người thu và journal cân bằng. Đó là bốn bằng chứng em dùng để kết luận Payment đã ghi nhận đúng khoản thu.”
