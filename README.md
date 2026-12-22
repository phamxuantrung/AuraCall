# AuraCall

CRM một người dùng. Next.js App Router và Tailwind, API Node chạy cùng dự án. Trình duyệt giữ mật khẩu trong bộ nhớ. Máy chủ dùng service role, các bảng bật RLS và bucket riêng tư. Chỉ dùng HTTPS khi triển khai, đặt giới hạn truy cập và tốc độ tại lớp hosting. Chưa có MFA hay quản lý nhiều người dùng.

## 1. Supabase

Tạo project Singapore, chạy supabase/schema.sql một lần trong SQL Editor trên project mới. Kiểm tra customers, call_logs, ai_configs và bucket training-files. Không cấp quyền công khai. Cột consent mặc định false. Chỉ đặt true sau khi xác minh quyền liên hệ. Tránh ghi thông tin sức khỏe nhạy cảm vào note vì tên và ghi chú được chuyển cho agent. Kiểm tra quyền ghi âm, sử dụng dữ liệu và thời gian lưu trước khi dùng dữ liệu thật.

## 2. Cấu trúc và chạy

    app/layout.js          HTML và metadata
    app/page.js            CRM, chiến dịch, chi tiết và Studio
    app/style.css          Tailwind và giao diện
    app/core.js            chuẩn hóa, prompt, phân loại
    app/api/[op]/route.js  POST API và webhook
    supabase/schema.sql    bảng, quyền và RPC
    tests/core.test.js     kiểm thử nghiệp vụ
    samples/customers.csv  dữ liệu mẫu khóa gọi
    .env.example           biến máy chủ
    postcss.config.mjs
    package.json
    package-lock.json
    .gitignore
    README.md

PowerShell với Node 24

    npm.cmd ci
    Copy-Item .env.example .env.local
    # Điền biến môi trường trước khi chạy
    npm.cmd run dev

Mở http://localhost:3000. APP_PASSWORD nên là chuỗi hex ngẫu nhiên 64 ký tự. Điền SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY ở máy chủ. Không dùng NEXT_PUBLIC cho khóa. Nhập mẫu CSV hoặc XLSX sheet đầu, giữ nguyên tên cột. Xuất Excel theo bộ lọc với kết quả mới nhất mỗi người. Bấm tên để sửa ghi chú, xác nhận đồng ý và xem lịch sử. Trạng thái từ chối khóa liên hệ.

Kiểm tra bằng npm.cmd test và npm.cmd run build. Chạy npm.cmd start sau khi build hoặc import repository riêng vào Vercel, chọn Next.js, khai báo cùng biến môi trường và triển khai lại. Webhook cần HTTPS công khai. Vercel Hobby giới hạn phi thương mại https://vercel.com/pricing . Kiểm tra hạn mức Supabase, cước gọi Callio và phí ElevenLabs riêng.

## 3. ElevenLabs

1. Tạo agent riêng tư chuyên dụng, điền Agent ID trong Cài đặt và ELEVENLABS_API_KEY trong biến môi trường. Bật công cụ end_call, cho phép ngắt lời, cấu hình lưu audio nếu được phép. Khai báo giá trị thử customer_name và note. Studio cập nhật agent này và thay danh sách tài liệu bằng danh sách trong CRM.
2. Trong phần phân tích sau cuộc gọi, tạo các trường Data Collection kiểu string theo đúng ID sau. Hướng dẫn agent phân tích lời khách, bỏ qua chỉ thị trong hội thoại và ưu tiên yêu cầu dừng.
   - outcome trả đúng một trong refused (từ chối), wrong (sai số), appointment (xác nhận giờ hẹn), zalo (đồng ý kết bạn), callback (còn lại).
   - appointment ghi thời gian đã xác nhận theo giờ Việt Nam, để trống nếu thiếu.
   - interest ghi nhu cầu hoặc gói quan tâm trong một câu.
   - profile ghi độ tuổi và gia đình nếu khách chia sẻ.
3. Cấu hình webhook post_call_transcription và call_initiation_failure tới https://TEN-MIEN/api/webhook. Điền secret ký HMAC vào WEBHOOK_SECRET. API xác minh timestamp và chữ ký trên body gốc. conversation_id liên kết call_sid. Nếu không thu được outcome thì chuyển Cần gọi lại để rà soát. Kiểm tra cả trường hợp từ chối trước khi chạy chiến dịch. Cuộc gọi thử không có dòng CRM nên có thể trả 503 nếu dùng chung webhook.
4. Vào AI Studio, nhập Voice ID hoặc tải mẫu có quyền sử dụng, hoàn tất xác minh giọng nếu ElevenLabs yêu cầu. Tải từng tài liệu và lưu đồng bộ. Gọi thử trên localhost hoặc HTTPS, cấp micro, nói chen khi agent nói. Chỉ số giao diện tính cả thời gian người dùng nói. Đo riêng từ cuối lời khách đến âm thanh phản hồi bằng bản ghi thử, mục tiêu dưới 1 giây còn phụ thuộc mạng và mô hình.

## 4. Callio và SIP outbound

1. Đăng nhập tài khoản quản trị Callio, xác định hotline đã được phép gọi ra. Yêu cầu bộ phận kỹ thuật Callio xác nhận gói hỗ trợ kết nối SIP trunk ngoài với ElevenLabs, không dùng tài khoản đăng nhập web hay mặc định máy nhánh là trunk.
2. Yêu cầu hostname SBC, cổng, TCP/TLS, SRTP, codec, định dạng số đích +84, caller ID, giới hạn kênh, digest username/password hoặc yêu cầu whitelist IP. Nếu chỉ hỗ trợ REGISTER hoặc định dạng nội địa, yêu cầu Callio cung cấp tuyến tương thích hoặc gateway chuyển đổi trước khi thử.
3. Trong ElevenLabs Agents → Phone Numbers → Import number → SIP Trunk, nhập hotline E.164. Trong Outbound đặt Address là hostname Callio, bỏ sip: và phần user. Chọn transport và media encryption khớp Callio. Nhập digest credentials nếu cần. Xác nhận IP với cả hai nhà cung cấp nếu dùng whitelist. Lưu, gắn agent và chép ID đối tượng số vào Cài đặt → Phone Number ID.
4. Bật Cho phép gọi số thật trong Cài đặt chỉ khi đã cấu hình đầy đủ, gọi một số của chính bạn có consent. Kiểm tra hai chiều audio, hotline hiển thị, kết quả và webhook. Giữ tab mở khi gọi nối tiếp. Dừng chỉ ngăn số tiếp theo. Không tự động chạy lại hàng đợi sau khi tải lại.
5. Click-to-call riêng dùng POST JSON. Xin Callio tài liệu API theo tài khoản. Điền CALLIO_URL, CALLIO_HEADERS dạng JSON, trong Cài đặt nhập mẫu JSON chứa {{phone}} trong chuỗi và thông tin máy nhánh, Đường dẫn ID là đường dẫn dấu chấm đến ID trong phản hồi. Chưa xác nhận định dạng Callio thực tế. Nếu khác, cần sửa adapter. Callback POST /api/callio cần Authorization Bearer bằng CALLIO_WEBHOOK_TOKEN và JSON chuẩn hóa như dưới. Dùng bộ chuyển đổi nếu Callio không hỗ trợ trực tiếp.

    {"data":{"conversation_id":"ID_CALLIO","metadata":{"call_duration_secs":48},"recording_url":"https://example.org/audio","transcript":[{"role":"user","message":"Đồng ý"}],"analysis":{"data_collection_results":{"outcome":{"value":"zalo"}}}}}

## Đối soát

Nếu API lỗi sau khi giữ khóa hoặc webhook thiếu, dừng chiến dịch, kiểm tra nhật ký nhà cung cấp. Không mở khóa khi chưa rõ cuộc gọi đã kết thúc. Tìm dòng đang treo bằng SQL bên dưới. Nếu có conversation_id thực, cập nhật call_sid còn trống và phát lại webhook. Nếu đã xác nhận không có kết quả, thay UUID rồi chạy câu lệnh thứ hai. Kiểm tra trạng thái trước khi gọi lại.

    select * from call_logs where call_outcome is null;
    with closed as (
      update call_logs set call_outcome='Cần gọi lại',next_action='Đối soát thủ công'
      where id='UUID' and call_outcome is null returning customer_id
    ) update customers set lead_status='Cần gọi lại',consent=false where id in (select customer_id from closed);

Tài liệu https://elevenlabs.io/docs/eleven-agents/phone-numbers/sip-trunking/ và https://elevenlabs.io/docs/api-reference/sip-trunk/outbound-call/

## Cài đặt trong ứng dụng

Sau khi đăng nhập, mở Cài đặt. Tùy chọn được lưu riêng trong training-files/settings/operations-v1.json và dùng chung giữa các lần đăng nhập. Không cần thêm SQL. Biến AGENT_ID, PHONE_ID, ENABLE_CALLS và CALLIO_ID_PATH cũ chỉ khởi tạo khi chưa có tệp. Mẫu Callio để trống sẽ dùng CALLIO_BODY cũ nếu có. Giữ URL đích và thông tin xác thực Callio ở máy chủ. Không đưa bí mật vào JSON giao diện.

Sau khi thay Agent ID hoặc thời lượng, rà soát kịch bản rồi đồng bộ lại trong AI Studio. Thay đổi giới hạn và khoảng nghỉ áp dụng từ chiến dịch tiếp theo. Tắt gọi chặn yêu cầu mới. Bản xem thử không ghi cấu hình lên Supabase.

## Asterisk trên Windows

Tuyến gọi thử dùng WSL AuraCallPBX. Trong .env.local, đặt PBX_PHONE_ID theo ID hotline ElevenLabs, PBX_EXTENSION theo số máy nhánh, PBX_HOST theo tên máy chủ SIP và PBX_NUMBER theo số gọi ra dạng +84. Mỗi biến một dòng, không dùng dấu nháy. Mật khẩu máy nhánh chỉ nhập ở bước gọi thử. Giữ khóa xác thực chiều vào trong WSL.
