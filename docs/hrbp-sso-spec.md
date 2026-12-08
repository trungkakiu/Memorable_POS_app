# Đăng nhập bằng tài khoản HRBP (CVT7)

HRBP = `hrm-backend` của TDVN (đăng nhập bằng OTP Zalo hoặc tên đăng nhập + mật khẩu). **Máy chủ kho kiến thức** gọi API đăng nhập của HRM; ứng dụng này chỉ nói chuyện với máy chủ kho, không gọi thẳng HRM.

Màn đăng nhập (khi `MEMORABLE_HRBP_ENABLED=true`) có nút **Đăng nhập bằng HRBP** với hai cách:
- **Mã OTP Zalo:** `POST /auth/hrbp/otp/send {phone}` rồi `POST /auth/hrbp/otp/login {phone, otp}`.
- **Mật khẩu HRBP:** `POST /auth/hrbp/login {username, password}`.

Các điểm cuối trả cùng dạng `POST /user/login` (`{ token, user }`), `user` thêm `auth_source` và `profile` (mã nhân sự, phòng ban, chức danh, đơn vị, quản lý) để hiện thẻ "Hồ sơ nhân sự". Phía máy chủ (ghép tài khoản, gán khối/vai, khóa khi nghỉ việc, ngữ cảnh AI): xem `docs/HRBP_SSO.md` trong repo backend.

Tệp liên quan: `src/components/HrbpLogin.tsx`, `src/store/auth.ts` (`loginWithHrbp`, `hrbpSendOtp`), `src/pages/Login.tsx`, `src/components/HrProfileCard.tsx`.
