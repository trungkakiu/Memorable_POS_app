// Tấm chọn dùng chung (Nghiệp vụ, Tài liệu): điện thoại trượt từ dưới lên, máy tính là hộp nhỏ giữa màn hình.
// Mỗi lựa chọn: biểu tượng nhỏ cùng dòng với tên đậm, một dòng mô tả bên dưới. Nút Back Android đóng tấm (Modal lo).
import type { ReactNode } from 'react'
import { Modal } from '../ui'

export interface ChooseItem { key: string; name: string; desc?: string; icon: ReactNode; onPick: () => void; disabled?: boolean }

export default function ChooseSheet({ title, items, onClose, foot }: { title: string; items: ChooseItem[]; onClose: () => void; foot?: ReactNode }) {
  return (
    <Modal title={title} size="sm" className="pick" onClose={onClose}>
      <div className="pk-list" role="group" aria-label={title}>
        {items.map((it) => (
          <button key={it.key} type="button" className="pk-row" disabled={it.disabled} onClick={it.onPick}>
            <span className="pk-name"><span className="pk-ico" aria-hidden>{it.icon}</span>{it.name}</span>
            {it.desc && <span className="pk-desc">{it.desc}</span>}
          </button>))}
      </div>
      {foot}
    </Modal>)
}
