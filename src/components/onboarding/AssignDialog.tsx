// Giao lộ trình cho người: chọn người (tài khoản mới tạo lên đầu, người khớp vai trò/khối của lộ trình được đánh dấu), hạn tùy chọn.
import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { Loader2, Search } from 'lucide-react'
import { Field, Modal } from '../ui'
import { ApiError } from '../../lib/api'
import { assignPath, AUD_TEXT, Learner, listLearners, PathSummary, ROLE_TEXT } from '../../lib/onboarding'
import { addDays, todayStr, ymd } from '../../lib/format'
import { toast } from '../../store/ui'

// Ngày tạo tài khoản thật (giờ máy người xem), thay cho nhãn "Mới vào" vốn hiện cho mọi tài khoản tạo trong 30 ngày
// Ngắn để dòng phụ không xuống 2 dòng ở điện thoại: "Tạo 09/11" (năm khác năm nay thì "Tạo 09/11/25")
const createdText = (d: string | null) => {
  if (!d) return ''
  const t = new Date(d); if (Number.isNaN(t.getTime())) return ''
  const same = t.getFullYear() === new Date().getFullYear()
  return `Tạo ${t.toLocaleDateString('vi-VN', same ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: '2-digit' })}`
}

export default function AssignDialog({ path, onClose, onDone }: { path: PathSummary; onClose: () => void; onDone: () => void }) {
  const [people, setPeople] = useState<Learner[] | null>(null)
  const [pick, setPick] = useState<number[]>([])
  const [q, setQ] = useState('')
  const [due, setDue] = useState(ymd(addDays(new Date(), path.due_days)))
  const [busy, setBusy] = useState(false)
  useEffect(() => { listLearners().then(setPeople).catch((e) => { setPeople([]); toast.error(e instanceof ApiError ? e.full : String(e)) }) }, [])
  const fits = (u: Learner) => (!path.roles?.length || path.roles.includes(u.role)) && (!path.audience || path.audience === u.audience)
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase()
    return (people || []).filter((u) => !k || u.name.toLowerCase().includes(k)).sort((a, b) => Number(fits(b)) - Number(fits(a)))
  }, [people, q]) // eslint-disable-line
  const toggle = (id: number) => setPick((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  async function submit() {
    setBusy(true)
    try {
      const r = await assignPath(path.id, pick, due || undefined)
      toast.ok(r.created.length ? `Đã giao cho ${r.created.length} người${r.skipped.length ? `, ${r.skipped.length} người đã có lộ trình này` : ''}` : 'Những người này đã có lộ trình này')
      onDone(); onClose()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }

  return (
    <Modal title={`Giao “${path.name}”`} onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={!pick.length || busy} onClick={() => void submit()}>{busy && <Loader2 size={16} className="animate-spin" />}Giao cho {pick.length || ''} người</button></>}>
      <div className="ob-as">
        <label className="search-box"><Search size={16} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên…" aria-label="Tìm người" /></label>
        <ul className="ob-as-list">
          {!people && <li className="ob-line"><Loader2 size={15} className="animate-spin" />Đang tải…</li>}
          {people && !shown.length && <li className="ob-line">Không có người phù hợp.</li>}
          {shown.map((u) => (
            <li key={u.id}>
              <label className={clsx('ob-as-row', pick.includes(u.id) && 'on')}>
                <input type="checkbox" checked={pick.includes(u.id)} onChange={() => toggle(u.id)} />
                <span className="ob-as-n"><b>{u.name}</b><small>{[ROLE_TEXT[u.role] || u.role, u.audience ? AUD_TEXT[u.audience] : '', createdText(u.created_at)].filter(Boolean).join(' · ')}</small></span>
                {fits(u) && <span className="ob-fit">Đúng vị trí</span>}
              </label>
            </li>))}
        </ul>
        <Field label="Hạn học xong"><input className="input" type="date" min={todayStr()} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </div>
    </Modal>)
}
