// Xem ngay tệp vừa chọn ở bước Kiểm tra, trước khi gửi duyệt hoặc lưu nháp. Đọc bằng chính tệp trên máy:
// PDF và ảnh qua URL tạm (thu hồi khi đóng), Word/Excel/văn bản được đọc thành chữ/bảng ngay trong ứng dụng. Không gọi máy chủ, không AI.
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect } from 'react'
import { FileViewer } from '../FileViewer'

export default function ViewNow({ name, bytes, onClose }: { name: string; bytes: Uint8Array; onClose: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onClose])
  return createPortal(
    <div className="vn-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="vn" role="dialog" aria-modal="true" aria-label={`Xem ${name}`}>
        <div className="vn-head"><b title={name}>{name}</b><button type="button" className="btn outline vn-close" onClick={onClose}><X size={20} aria-hidden />Đóng</button></div>
        <div className="vn-body"><FileViewer src={{ type: 'local', name, bytes }} height="calc(100dvh - 190px)" toolbar={false} /></div>
      </div>
    </div>, document.body)
}
