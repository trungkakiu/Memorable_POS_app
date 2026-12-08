// Phần chỉ đọc của hai danh mục: nói đúng những gì hệ thống đang làm mà không có khóa cài đặt nào để đổi.
import { Link } from 'react-router-dom'

/** Theo services/freshnessJob.js và services/executive/alerts.js ở máy chủ. */
export function NotifyInfo() {
  return (
    <section className="st-group">
      <h3>Thông báo hệ thống tự gửi</h3>
      <p className="st-group-sub">Các ngưỡng này cố định trong máy chủ, chưa có khóa cài đặt để đổi ở đây.</p>
      <ul className="st-info">
        <li><b>Chủ bài:</b> nhắc 14 ngày trước hạn rà soát và khi bài quá hạn. Chỉ gửi khi tác vụ Kiểm tra lại định kỳ chạy.</li>
        <li><b>Kiểm duyệt viên:</b> báo khi bài quá hạn trên 30 ngày, cũng theo tác vụ đó.</li>
        <li><b>Giám đốc, ngay khi xảy ra:</b> sự cố mới ở mức nghiêm trọng, chi phí AI lần đầu qua 80% và 100% ngân sách tháng.</li>
        <li><b>Giám đốc, hằng ngày nếu có vấn đề:</b> bài chờ duyệt quá hạn, sự cố chưa ai nhận quá 24 giờ, tệp đọc lỗi.</li>
        <li><b>Giám đốc, hằng tuần:</b> một bản tóm tắt ngắn. Muốn tắt nhóm thông báo cho Giám đốc phải đặt EXECUTIVE_ALERTS=false trong cấu hình máy chủ.</li>
      </ul>
    </section>)
}

export function SecurityInfo() {
  return (
    <section className="st-group">
      <h3>Tài khoản</h3>
      <ul className="st-info">
        <li>Tạo, khóa tài khoản, đổi vai trò và đặt lại mật khẩu ở trang <Link to="/users">Người dùng và vai trò</Link>.</li>
        <li>Mọi thao tác quan trọng được ghi ở trang <Link to="/audit">Nhật ký kiểm toán</Link>.</li>
        <li><b>Xác thực hai bước:</b> hệ thống chưa có chức năng này, nên không có gì để bật ở đây.</li>
      </ul>
    </section>)
}
