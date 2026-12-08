// Bốn nút đầu vào tri thức ở trang chủ: Nghiệp vụ · Tài liệu / Bài viết · Hướng dẫn xử lý lỗi · Mẫu câu hỏi (khớp 4 loại tri thức).
// Kéo thả tệp lên nút Tài liệu cũng được. `compact`: một hàng bốn nút (trang chủ Admin, Giám đốc, Văn phòng).
// "Bảng tra cứu" và "Quy trình" nằm trong tấm "Tải lên nghiệp vụ" của nút Nghiệp vụ.
import { DragEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Briefcase, FileText, Sparkles, TriangleAlert } from 'lucide-react'
import { LocalFile, fromBrowserFile } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import UploadHub, { type HubStart } from '../upload/UploadHub'

type CardKey = 'bizmenu' | 'docmenu' | 'runbook' | 'prompt'
const CARDS: { key: CardKey; name: string; short?: string; desc: string; Icon: typeof FileText }[] = [
  { key: 'bizmenu', name: 'Nghiệp vụ', desc: 'Quy trình, bảng tra cứu', Icon: Briefcase },
  { key: 'docmenu', name: 'Tài liệu /|Bài viết', short: 'Tài liệu', desc: 'Tải tệp hoặc viết', Icon: FileText },
  { key: 'runbook', name: 'Hướng dẫn|xử lý lỗi', short: 'Xử lý lỗi', desc: 'Khi gặp lỗi', Icon: TriangleAlert },
  { key: 'prompt', name: 'Mẫu câu hỏi', desc: 'Câu hỏi soạn sẵn', Icon: Sparkles },
]

export default function UploadButtons({ compact = false, list = false, big = false, onPicked, onOpen }: { compact?: boolean; list?: boolean; big?: boolean | 'mini'; onPicked?: () => void; onOpen?: (kind: HubStart) => void } = {}) {
  const role = useAuth((s) => s.user?.role)
  const nav = useNavigate()
  const [incoming, setIncoming] = useState<{ files?: LocalFile[]; kind: HubStart } | null>(null)
  const [dropOn, setDropOn] = useState(false)
  if (!can(role, 'upload')) return null

  function pick(key: CardKey) {
    if (key === 'prompt') { onPicked?.(); return nav('/items/new?type=prompt') } // mở thẳng trang Mẫu câu hỏi mới (PromptEditor)
    if (onOpen) return onOpen(key) // cha tự đóng tấm và hiện cửa sổ đăng ở trên cùng
    setIncoming({ kind: key })
  }
  async function drop(e: DragEvent) {
    e.preventDefault(); setDropOn(false)
    const list = Array.from(e.dataTransfer.files)
    if (!list.length) return
    try { setIncoming({ files: await Promise.all(list.map(fromBrowserFile)), kind: 'document' }) }
    catch { toast.warn('Không đọc được một số mục. Hiện chỉ kéo thả được tệp, chưa kéo được cả thư mục.') }
  }

  // Dạng danh sách trong tấm Mở rộng của khung chat (23/11/2026: đang trò chuyện vẫn đăng tài liệu được)
  if (list) return (
    <>
      {CARDS.map(({ key, name, Icon }) => <button key={key} type="button" role="menuitem" className="sh-act" onClick={() => pick(key)}><Icon size={19} />{name.replace('|', ' ')}</button>)}
      {incoming && <UploadHub start={incoming.kind} files={incoming.files} onClose={() => { setIncoming(null); onPicked?.() }} />}
    </>)
  // Dạng thẻ lớn lưới 2×2 (trang Đóng góp tài liệu): thả tệp vào bất kỳ đâu trong lưới là mở luồng Tài liệu với tệp đó
  if (big) return (
    <>
      <div className={clsx('up-big', big === 'mini' && 'mini', dropOn && 'drop')} role="group" aria-label="Tải lên"
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropOn(true) } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn(false) }}
        onDrop={(e) => { if (e.dataTransfer.types.includes('Files')) void drop(e) }}>
        {CARDS.map(({ key, name, Icon }) => (
          <button key={key} type="button" className="up-row-btn up-big-btn" onClick={() => pick(key)} aria-label={name.replace('|', ' ')}>
            <span className="up-big-ico" aria-hidden><Icon /></span>
            <span className="up-big-t"><b>{name.replace('|', ' ')}</b></span>
          </button>))}
      </div>
      {incoming && <UploadHub start={incoming.kind} files={incoming.files} onClose={() => setIncoming(null)} />}
    </>)
  return (
    <>
      <div className={compact ? 'up-row' : 'dv-up'} role="group" aria-label="Tải lên">
        {CARDS.map(({ key, name, short, desc, Icon }) => {
          const isDoc = key === 'docmenu'
          const long = name.split('|').map((w, i) => <span key={i}>{i > 0 && ' '}<span className="up-w">{w}</span></span>)
          const label = short ? <><span className="up-long">{long}</span><span className="up-short">{short}</span></> : name
          return (
            <button key={key} type="button" className={clsx(compact ? 'up-row-btn' : 'dv-up-card', isDoc && dropOn && 'drop')} onClick={() => pick(key)} aria-label={name.replace('|', ' ')}
              onDragOver={isDoc ? (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropOn(true) } } : undefined}
              onDragLeave={isDoc ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn(false) } : undefined}
              onDrop={isDoc ? (e) => { if (e.dataTransfer.types.includes('Files')) void drop(e) } : undefined}>
              {compact
                ? <><span className="up-row-ico" aria-hidden><Icon /></span><span className="up-row-t"><b>{label}</b><small className="up-desc">{desc}</small></span></>
                : <><Icon className="dv-up-ico" aria-hidden /><span className="dv-up-name">{label}</span><span className="dv-up-desc">{desc}</span></>}
            </button>)
        })}
      </div>
      {incoming && <UploadHub start={incoming.kind} files={incoming.files} onClose={() => setIncoming(null)} />}
    </>
  )
}
