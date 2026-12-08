import { FlaskConical } from 'lucide-react'

/** Công tắc "Hiện dữ liệu thử" cho thanh công cụ của khối. `hidden` là số mục thử đang bị ẩn (để người dùng biết còn gì khác). */
// Ẩn ở MỌI màn hình theo chủ sản phẩm 21/11/2026: dữ liệu thử luôn ẩn (mặc định cũ). Bật lại = đổi SHOW_TEST_TOGGLE thành true.
const SHOW_TEST_TOGGLE = false
export default function TestToggle({ show, onChange, hidden }: { show: boolean; onChange: (v: boolean) => void; hidden?: number }) {
  if (!SHOW_TEST_TOGGLE) return null
  return (
    <label className="tt-toggle" title="Dữ liệu do người kiểm thử tạo (tài khoản kho-*, nt-*, qa-*, tiêu đề [QA…]). Mặc định ẩn.">
      <input type="checkbox" checked={show} onChange={(e) => onChange(e.target.checked)} />
      <FlaskConical size={14} aria-hidden />
      <span>Hiện dữ liệu thử{!show && !!hidden && <small> ({hidden} đang ẩn)</small>}</span>
    </label>)
}
