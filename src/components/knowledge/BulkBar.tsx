// Thanh thao tác hàng loạt của Kho tri thức (chỉ Quản trị viên). Điện thoại: dính đáy màn hình. Máy tính: dính đầu danh sách.
// Mỗi việc đều hỏi máy chủ trước ("sẽ áp cho N tài liệu"), xác nhận rồi mới làm, và có "Hoàn tác" (xem lib/bulkItems.ts).
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useMobile } from '../../lib/useMobile'
import Switch from './Switch'
import { Archive, ArchiveRestore, CalendarClock, FolderInput, Lock, LockOpen, Send, Tag, TagsIcon, X } from 'lucide-react'
import { Modal, MoreMenu } from '../ui'
import { useAuth } from '../../store/auth'
import { num } from '../../lib/format'
import { bulkWithConfirm, type BulkAction, type BulkSel } from '../../lib/bulkItems'

type Ask = null | 'space' | 'add_tags' | 'remove_tags' | 'due'

export interface BulkBarProps {
  sel: BulkSel
  /** Số tài liệu đang chọn (khi chọn theo bộ lọc là số khớp bộ lọc) */
  count: number
  /** "mọi tài liệu khớp bộ lọc" thay cho "N tài liệu" */
  byFilter?: boolean
  /** Mọi tài liệu đang chọn đều đã tắt khỏi trợ lý: nút chính thành "Bật lại" */
  allOff: boolean
  /** Đang xem mục đã lưu trữ: nút "Lưu trữ" thành "Khôi phục" */
  archivedView?: boolean
  onClear: () => void
  onDone: () => void
}

export default function BulkBar({ sel, count, byFilter, allOff, archivedView, onClear, onDone }: BulkBarProps) {
  const mobile = useMobile() // điện thoại: thanh dính đáy phải nằm ngoài khung trang (khung có hiệu ứng làm position:fixed lệch)
  const [ask, setAsk] = useState<Ask>(null)
  const [busy, setBusy] = useState(false)
  const run = async (action: BulkAction, value?: unknown) => {
    setBusy(true)
    try { if (await bulkWithConfirm(sel, action, value, onDone)) { onClear(); onDone() } } finally { setBusy(false) }
  }
  const bar = (
      <div className="bk-bar" role="region" aria-label="Thao tác với các tài liệu đã chọn">
        <div className="bk-count">
          <button type="button" className="bk-x" onClick={onClear} aria-label="Bỏ chọn"><X size={18} aria-hidden /></button>
          <span><b>Đã chọn {num(count)}</b>{byFilter ? <small> khớp bộ lọc</small> : null}</span>
        </div>
        <div className="bk-acts">
          <label className="bk-ai bk-main">Trợ lý dùng<Switch checked={!allOff} disabled={busy} label="Trợ lý dùng các tài liệu đã chọn" onChange={(next) => void run(next ? 'ai_on' : 'ai_off')} /></label>
          <button type="button" className="btn outline bk-second" disabled={busy} onClick={() => void run(archivedView ? 'restore' : 'archive')}>
            {archivedView ? <ArchiveRestore size={16} aria-hidden /> : <Archive size={16} aria-hidden />}{archivedView ? 'Khôi phục' : 'Lưu trữ'}
          </button>
          <MoreMenu label="" triggerClass="btn outline bk-more" items={[
            { label: 'Đổi lĩnh vực…', icon: <FolderInput size={15} />, onClick: () => setAsk('space') },
            { label: 'Gắn thẻ…', icon: <Tag size={15} />, onClick: () => setAsk('add_tags') },
            { label: 'Gỡ thẻ…', icon: <TagsIcon size={15} />, onClick: () => setAsk('remove_tags') },
            { label: 'Đặt hạn kiểm tra lại…', icon: <CalendarClock size={15} />, onClick: () => setAsk('due') },
            { label: 'Gửi duyệt lại', icon: <Send size={15} />, onClick: () => void run('resubmit_review') },
            { label: 'Chuyển sang Hạn chế', icon: <Lock size={15} />, danger: true, onClick: () => void run('set_sensitivity', 'restricted') },
            { label: 'Bỏ Hạn chế (về mức thường)', icon: <LockOpen size={15} />, onClick: () => void run('set_sensitivity', 'internal') },
          ]} />
        </div>
      </div>)
  return (
    <>
      {mobile ? createPortal(bar, document.body) : bar}
      {ask && <ValueModal kind={ask} onClose={() => setAsk(null)} onPick={(action, value) => { setAsk(null); void run(action, value) }} />}
    </>)
}

function ValueModal({ kind, onClose, onPick }: { kind: Exclude<Ask, null>; onClose: () => void; onPick: (a: BulkAction, v: unknown) => void }) {
  const { spaces, tags } = useAuth()
  const [space, setSpace] = useState('')
  const [chosen, setChosen] = useState<number[]>([])
  const [due, setDue] = useState('')
  const title = kind === 'space' ? 'Đổi sang lĩnh vực nào?' : kind === 'due' ? 'Hạn kiểm tra lại là ngày nào?' : kind === 'add_tags' ? 'Gắn những thẻ nào?' : 'Gỡ những thẻ nào?'
  const ready = kind === 'space' ? !!space : kind === 'due' ? !!due : chosen.length > 0
  const go = () => {
    if (kind === 'space') onPick('set_space', Number(space))
    else if (kind === 'due') onPick('set_review_due', due)
    else onPick(kind, chosen)
  }
  return (
    <Modal title={title} size="sm" onClose={onClose}
      footer={<><button type="button" className="btn outline" onClick={onClose}>Hủy</button><button type="button" className="btn" disabled={!ready} onClick={go}>Tiếp tục</button></>}>
      {kind === 'space' && (
        <select className="select" aria-label="Lĩnh vực mới" value={space} onChange={(e) => setSpace(e.target.value)} autoFocus>
          <option value="">Chọn lĩnh vực…</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>)}
      {kind === 'due' && <input className="input" type="date" aria-label="Hạn kiểm tra lại" value={due} onChange={(e) => setDue(e.target.value)} autoFocus />}
      {(kind === 'add_tags' || kind === 'remove_tags') && (
        <div className="bk-tags" role="group" aria-label="Thẻ">
          {tags.map((t) => (
            <label key={t.id} className={chosen.includes(t.id) ? 'on' : ''}>
              <input type="checkbox" checked={chosen.includes(t.id)} onChange={() => setChosen((c) => (c.includes(t.id) ? c.filter((x) => x !== t.id) : [...c, t.id].slice(0, 20)))} />#{t.name}
            </label>))}
        </div>)}
      <p className="bk-hint">Bước sau sẽ cho anh/chị xem trước số tài liệu bị ảnh hưởng, chưa thay đổi gì.</p>
    </Modal>)
}
