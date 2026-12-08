// Tài liệu chưa có người phụ trách (người giữ đã khóa, xóa hoặc lâu không đăng nhập): danh sách theo lĩnh vực, gợi ý người nhận, nút giao người mới.
// Dùng ở Việc cần sửa của Admin và trang Người chủ chốt của Giám đốc. Mọi số lấy từ /people-hygiene/orphans, không dùng AI.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserCog } from 'lucide-react'
import { ApiError, post, useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { Modal } from '../ui'
import { confirmDialog, toast } from '../../store/ui'

export interface OrphanSpace {
  space_id: number | null; name: string; documents: number
  items: { id: number; title: string; owner_name: string; reason_text: string }[]
  owners: { name: string; reason_text: string; documents: number }[]
  suggestion: { user_id: number; name: string; reason: string } | null
}
export interface OrphanData { days: number; total: number; spaces_count: number; spaces: OrphanSpace[]; candidates: { id: number; name: string; role: string }[] }

const ROLE_VN: Record<string, string> = { contributor: 'Người đóng góp', moderator: 'Kiểm duyệt viên' }

function AssignDialog({ space, data, onClose, onDone }: { space: OrphanSpace; data: OrphanData; onClose: () => void; onDone: () => void }) {
  const [to, setTo] = useState<number | ''>(space.suggestion?.user_id ?? '')
  const [busy, setBusy] = useState(false)
  const who = data.candidates.find((c) => c.id === to)
  async function go() {
    if (!who) return
    if (!(await confirmDialog('Giao người phụ trách mới?', `${num(space.documents)} tài liệu của lĩnh vực "${space.name}" sẽ do ${who.name} phụ trách. Việc này được ghi vào nhật ký thao tác.`, { okText: 'Giao' }))) return
    setBusy(true)
    try {
      const r = await post<{ moved: number }>('/people-hygiene/orphans/reassign', { space_id: space.space_id ?? 0, to_user_id: who.id })
      toast.ok(`Đã giao ${num(r.moved)} tài liệu cho ${who.name}`)
      onDone()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) } finally { setBusy(false) }
  }
  return (
    <Modal title={`Giao người phụ trách: ${space.name}`} size="sm" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !who} onClick={() => void go()}>{busy ? 'Đang giao...' : 'Giao'}</button></>}>
      <div className="grid gap-3">
        <p className="m-0 text-sm">{num(space.documents)} tài liệu đang hiệu lực chưa có người phụ trách ({space.owners.map((o) => `${o.name}: ${o.reason_text.toLowerCase()}`).join('; ')}).</p>
        {space.suggestion && <p className="m-0 text-sm text-muted">Gợi ý: <b>{space.suggestion.name}</b>. {space.suggestion.reason}.</p>}
        <label className="grid gap-1 text-sm font-semibold">Người phụ trách mới
          <select className="select" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Chọn người nhận</option>
            {data.candidates.map((c) => <option key={c.id} value={c.id}>{c.name} ({ROLE_VN[c.role] || c.role})</option>)}
          </select>
        </label>
      </div>
    </Modal>)
}

export default function OrphanDocs({ reloadKey = 0, onChanged, max = 5 }: { reloadKey?: number; onChanged?: () => void; max?: number }) {
  const { data, loading, error, reload } = useGet<OrphanData>('/people-hygiene/orphans', { k: reloadKey })
  const [pick, setPick] = useState<OrphanSpace | null>(null)
  if (error) return <div className="fx-none">Chưa lấy được danh sách tài liệu chưa có người phụ trách.</div>
  if (loading && !data) return <div className="fx-none">Đang tải...</div>
  if (!data || !data.total) return <div className="fx-none ok">Mọi tài liệu đang hiệu lực đều có người phụ trách.</div>
  return (
    <>
      <p className="fx-sum">Người giữ đã bị khóa, bị xóa hoặc không đăng nhập hơn {num(data.days)} ngày.</p>
      <ul className="fx-list">
        {data.spaces.slice(0, max).map((s) => (
          <li key={s.space_id ?? 0}>
            <div className="fx-row"><b title={s.name}>{s.name}</b><em>{num(s.documents)} tài liệu</em></div>
            <p className="fx-sub">{s.owners.slice(0, 2).map((o) => `${o.name} (${o.reason_text.toLowerCase()})`).join(' · ')}{s.owners.length > 2 ? ` · và ${s.owners.length - 2} người khác` : ''}</p>
            <p className="fx-sub">{s.items.slice(0, 2).map((i, k) => <span key={i.id}>{k ? ' · ' : ''}<Link to={`/items/${i.id}`}>{i.title}</Link></span>)}{s.documents > 2 ? ` · và ${num(s.documents - 2)} tài liệu khác` : ''}</p>
            {s.suggestion && <p className="fx-hint">Gợi ý nhận thay: {s.suggestion.name}. {s.suggestion.reason}.</p>}
            <button type="button" className="fx-btn primary" onClick={() => setPick(s)}><UserCog size={15} aria-hidden />Giao người phụ trách mới</button>
          </li>))}
      </ul>
      {data.spaces.length > max && <p className="fx-sub">Còn {num(data.spaces.length - max)} lĩnh vực khác.</p>}
      {pick && <AssignDialog space={pick} data={data} onClose={() => setPick(null)} onDone={() => { setPick(null); void reload(); onChanged?.() }} />}
    </>)
}

/** Tổng số tài liệu mồ côi cho tiêu đề khối. */
export function useOrphanCount(reloadKey = 0) {
  const { data, error } = useGet<OrphanData>('/people-hygiene/orphans', { k: reloadKey })
  return { data, error, count: data ? data.total : null }
}
