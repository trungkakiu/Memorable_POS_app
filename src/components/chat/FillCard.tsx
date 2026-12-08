// Thẻ "điền giấy tờ" ngay trong chat: tóm tắt các ô đã điền, các ô còn thiếu, nút Tải về / Xem trước tệp đã điền.
import { KeyboardEvent, useState } from 'react'
import clsx from 'clsx'
import { Check, ChevronDown, Download, Eye, FileCheck2, Loader2, X } from 'lucide-react'
import { ApiError, deskApi, download, getToken } from '../../lib/api'
import { base64ToBytes } from '../../lib/preview'
import { FillChat, useChat } from '../../store/chat'
import { toast } from '../../store/ui'
import { PreviewModal } from '../FileViewer'
import { FillExtras } from './FillExtras'

const MIME_FILTER: Record<string, { name: string; extensions: string[] }> = { docx: { name: 'Word', extensions: ['docx'] }, xlsx: { name: 'Excel', extensions: ['xlsx'] }, csv: { name: 'CSV', extensions: ['csv'] } }

const NUMERIC = ['number', 'money']
type Miss = FillChat['missing'][number]
type Grp = { name: string; items: Miss[]; doneBefore: number; total: number }
/** Bỏ số thứ tự thừa ở đầu tiêu đề nhóm: "1. Chia theo nguyên nhân" -> "Chia theo nguyên nhân" */
const groupTitle = (n: string) => n.replace(/^\s*(?:\d+|[IVXivx]+|[a-zA-Z])[.)]\s+/, '').trim() || n
/** Gom các ô thiếu theo đề mục của mẫu (giữ thứ tự); mẫu không có đề mục thì một nhóm không tên */
const groupOf = (missing: Miss[], filled: FillChat['filled']): Grp[] => {
  const out: Grp[] = []
  for (const m of missing) { const n = m.group || ''; const g = out.find((x) => x.name === n); if (g) g.items.push(m); else out.push({ name: n, items: [m], doneBefore: 0, total: 0 }) }
  for (const g of out) { g.doneBefore = filled.filter((x) => (x.group || '') === g.name).length; g.total = g.doneBefore + g.items.length }
  return out
}
/** Đơn vị của ô số, nếu biết: "(người)" ở cuối nhãn, hoặc gợi ý ngắn như "triệu đồng" */
const unitOf = (m: Miss) => { const a = /\(([^()]{1,14})\)\s*$/.exec(m.label); if (a) return a[1]; const h = (m.hint || '').trim(); return h && h.length <= 14 && !/[.:;]/.test(h) ? h : '' }
const isTotal = (m: Miss) => /^(chung|tổng|tổng cộng|cộng|cả)(\s|$)/i.test(m.label.trim())
const toNum = (v: string) => { const t = v.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null }

/** Mọi nhóm còn ô trống đều mở sẵn (nhóm gập làm người dùng không thấy ô như "Ngày nghỉ việc"); chỉ mẫu rất dài (> OPEN_ALL_MAX ô thiếu) mới gập các nhóm sau nhóm đầu */
const OPEN_ALL_MAX = 24
/** Form điền ngay trong chat: ô nhập theo nhóm (mọi nhóm còn ô trống mở sẵn), thanh tiến độ mảnh, nút "Điền vào mẫu" dính đáy */
function FillForm({ msgId, f }: { msgId: number; f: FillChat }) {
  const busyChat = useChat((s) => s.busy)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [sent, setSent] = useState(false)
  const groups = groupOf(f.missing, f.filled)
  const [shut, setShut] = useState<Record<string, boolean>>(() => Object.fromEntries(groups.map((g, i) => [g.name, f.missing.length > OPEN_ALL_MAX && i > 0])))
  const typed = Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]))
  const n = Object.keys(typed).length
  const done = f.filled.length + n
  const submit = () => { setSent(true); void useChat.getState().fillContinue('', true, typed) }
  const next = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
    e.preventDefault()
    const all = Array.from((e.currentTarget.closest('form') as HTMLFormElement).querySelectorAll<HTMLElement>('.fill-fld input, .fill-fld textarea'))
    const i = all.indexOf(e.target as HTMLElement)
    all[i + 1]?.focus()
  }
  const sumOf = (g: Grp, self: Miss) => {
    let t = 0; let any = false
    for (const m of g.items) { if (m === self || !NUMERIC.includes(m.type || '') || isTotal(m)) continue; const v = toNum(vals[m.key] || ''); if (v !== null) { t += v; any = true } }
    return any ? t : null
  }
  return (
    <form className="fill-form" onSubmit={(e) => { e.preventDefault(); if (n && !busyChat) submit() }} onKeyDown={next}>
      <div className="fill-prog"><span className="progress" aria-hidden><i style={{ width: `${f.total ? Math.round((done / f.total) * 100) : 0}%` }} /></span><b>{done}/{f.total}</b></div>
      {groups.map((g) => {
        const open = !shut[g.name]
        const cnt = g.doneBefore + g.items.filter((m) => typed[m.key]).length
        const full = cnt >= g.total
        return (
          <fieldset key={g.name || '_'} className={clsx('fill-grp', full && 'ok')}>
            {g.name && <button type="button" className="fill-gh" aria-expanded={open} onClick={() => setShut((x) => ({ ...x, [g.name]: open }))}><b>{groupTitle(g.name)}</b><small>{full && <Check size={14} aria-label="Đã điền xong" />}{cnt}/{g.total}</small><ChevronDown size={18} className={clsx(open && 'rot')} aria-hidden /></button>}
            {open && <div className="fill-grid">{g.items.map((m) => {
              const num = NUMERIC.includes(m.type || '')
              const unit = num ? unitOf(m) : ''
              const sum = num && isTotal(m) ? sumOf(g, m) : null
              const val = vals[m.key] || ''
              const set = (v: string) => setVals((x) => ({ ...x, [m.key]: v }))
              const ph = m.example || (m.hint && m.hint !== unit ? m.hint : '')
              return (
                <label key={m.key} className={clsx('fill-fld', m.type === 'long_text' && 'wide', sent && !val.trim() && 'skip')}><span>{m.label}</span>
                  {m.type === 'long_text' ? <textarea rows={2} value={val} placeholder={ph} onChange={(e) => set(e.target.value)} />
                    : <span className="fill-in"><input className={clsx(num && 'num')} value={val} placeholder={ph} inputMode={num ? 'numeric' : m.type === 'phone' ? 'tel' : m.type === 'email' ? 'email' : undefined} type={m.type === 'email' ? 'email' : 'text'} enterKeyHint="next" onChange={(e) => set(e.target.value)} />{unit && <em>{unit}</em>}</span>}
                  {sum !== null && String(sum) !== val.trim() && <button type="button" className="fill-sum" onClick={() => set(String(sum))}>Tự tính: {sum.toLocaleString('vi-VN')}</button>}
                </label>)
            })}</div>}
          </fieldset>)
      })}
      <div className="fill-sticky">
        <button type="submit" className="rd-btn" disabled={busyChat || n === 0}>Điền vào mẫu</button>
        <div className="fill-alt">
          <button type="button" onClick={() => void useChat.getState().fillContinue('', true)} disabled={busyChat}>Để trống ô còn thiếu</button>
          <button type="button" className="sm" onClick={() => useChat.getState().fillCancel(msgId)} disabled={busyChat}>Bỏ qua</button>
        </div>
      </div>
    </form>)
}

export function FillCard({ msgId, f }: { msgId: number; f: FillChat }) {
  const busyChat = useChat((s) => s.busy)
  const [all, setAll] = useState(false)
  const [work, setWork] = useState<null | 'dl' | 'view'>(null)
  const [view, setView] = useState<{ name: string; bytes: Uint8Array } | null>(null)
  const multi = (f.results?.length || 0) > 1 // nhiều tệp một lúc: chỉ hiện danh sách tệp gọn, không phơi chi tiết người đầu tiên
  const shown = all ? f.filled : f.filled.slice(0, 6)
  async function save() {
    if (!f.run || work) return
    setWork('dl')
    try {
      const r = await download(`/fill/runs/${f.run.id}/download`, undefined, f.run.filename, MIME_FILTER[f.kind] ? [MIME_FILTER[f.kind]] : undefined)
      if (!r.canceled) toast.ok('Đã lưu tệp đã điền')
    } catch (e) { toast.error(e) } finally { setWork(null) }
  }
  async function preview() {
    if (!f.run || work) return
    setWork('view')
    try {
      const b = await deskApi().blob({ path: `/fill/runs/${f.run.id}/download`, token: getToken() })
      if (!b.ok || !b.data?.ok || !b.data.base64) throw new ApiError(b.data?.error || b.error || 'Không tạo được tệp', b.data?.status || 0)
      setView({ name: f.run.filename, bytes: base64ToBytes(b.data.base64) })
    } catch (e) { toast.error(e) } finally { setWork(null) }
  }
  return (
    <div className="fill-card" role="group" aria-label="Kết quả điền giấy tờ">
      <div className="fill-head"><FileCheck2 size={20} /><div className="min-w-0 flex-1"><b className="truncate block">{multi ? `Đã tạo ${f.results!.length} tệp` : f.run?.filename || f.templateName}</b>{multi ? <small>{f.templateName}{f.masked ? ' · thông tin cá nhân đã được che khi gửi AI' : ''}</small> : (f.status === 'done' || !!f.masked) && <small>{f.status === 'done' ? `Đã điền ${f.filled.length}/${f.total} ô` : ''}{f.status === 'done' && f.masked ? ' · ' : ''}{f.masked ? 'thông tin cá nhân đã được che khi gửi AI' : ''}</small>}</div></div>
      {f.status === 'need_info' && <FillForm msgId={msgId} f={f} />}
      {!multi && f.status !== 'need_info' && f.filled.length > 0 && (
        <dl className="fill-list">
          {shown.map((x) => <div key={x.key}><dt>{x.group ? `${groupTitle(x.group)} › ${x.label}` : x.label}</dt><dd>{x.value}</dd></div>)}
        </dl>)}
      {!multi && f.status !== 'need_info' && f.filled.length > 6 && <button type="button" className="fill-more" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem cả ${f.filled.length} ô`}</button>}
      <FillExtras msgId={msgId} f={f} />
      <div className="fill-actions">
        {!multi && f.status === 'done' && f.run && <>
          <button type="button" className="rd-btn sm" onClick={() => void save()} disabled={!!work}>{work === 'dl' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}Tải về</button>
          <button type="button" className="rd-btn secondary sm" onClick={() => void preview()} disabled={!!work}>{work === 'view' ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}Xem trước</button>
        </>}
      </div>
      {view && <PreviewModal src={{ type: 'local', name: view.name, bytes: view.bytes }} onClose={() => setView(null)} />}
    </div>)
}
