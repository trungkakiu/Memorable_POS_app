// Câu hỏi chưa có đáp án (/cau-hoi-chua-co-dap-an): câu hỏi trong chat mà tài liệu chưa trả lời được, gộp câu gần giống, xếp theo số lần hỏi.
// Dành cho quản trị, Giám đốc, kiểm duyệt viên. Mỗi câu có ba việc: Giao việc (tạo chỉ đạo bổ sung tài liệu), Có tài liệu, Bỏ qua.
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { CheckCircle2, FileText, Inbox, Loader2, MessageCircleQuestion, Send, XCircle } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import { assignGap, coverGap, dismissGap, Gap, GAP_CHANGED, GAP_STATUS_TEXT, gapAssignees, gapSummary, GapStatus, GapSummary, listGaps } from '../lib/gaps'
import { dt, num } from '../lib/format'
import PageHead from '../components/layout/PageHead'
import { Field, Modal } from '../components/ui'
import { ErrorBox } from '../components/shared'
import { toast } from '../store/ui'

const SCOPES = [{ v: '', l: 'Mọi kho' }, { v: 'process', l: 'Quy trình' }, { v: 'business', l: 'Nghiệp vụ' }, { v: 'document', l: 'Tài liệu văn bản' }]
const STATUSES: { v: GapStatus | ''; l: string }[] = [{ v: 'new', l: 'Mới' }, { v: 'assigned', l: 'Đã giao việc' }, { v: 'covered', l: 'Đã có tài liệu' }, { v: 'dismissed', l: 'Bỏ qua' }, { v: '', l: 'Tất cả' }]
const ROLE_TEXT: Record<string, string> = { reader: 'Người đọc', contributor: 'Đóng góp', moderator: 'Kiểm duyệt', admin: 'Quản trị', ceo: 'Giám đốc' }

const inDays = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA')

export default function KnowledgeGaps() {
  const [status, setStatus] = useState<GapStatus | ''>('new')
  const [scope, setScope] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [rows, setRows] = useState<Gap[] | null>(null)
  const [sum, setSum] = useState<GapSummary | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [dlg, setDlg] = useState<{ kind: 'assign' | 'cover'; gap: Gap } | null>(null)

  const load = () => {
    setErr(null)
    listGaps({ status, scope, from, to }).then((r) => setRows(r.items)).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e : String(e)) })
    gapSummary().then(setSum).catch(() => undefined)
  }
  useEffect(() => { setRows(null); load() }, [status, scope, from, to]) // eslint-disable-line
  useEffect(() => { window.addEventListener(GAP_CHANGED, load); return () => window.removeEventListener(GAP_CHANGED, load) }) // eslint-disable-line

  async function dismiss(g: Gap) {
    try { await dismissGap(g.id); toast.ok('Đã bỏ qua câu hỏi') } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Câu hỏi chưa có đáp án" desc="Câu hỏi trong chat mà tài liệu chưa trả lời được. Câu gần giống được gộp, hỏi nhiều nhất xếp trên." />
      <div className="gp-sum">
        <div><b>{sum ? num(sum.new) : '-'}</b><span>Câu mới</span></div>
        <div><b>{sum ? num(sum.open) : '-'}</b><span>Đang mở</span></div>
        <div><b>{sum ? num(sum.asks_7d) : '-'}</b><span>Lượt hỏi 7 ngày</span></div>
      </div>
      <div className="gp-filters">
        <select className="select !w-auto" aria-label="Trạng thái" value={status} onChange={(e) => setStatus(e.target.value as GapStatus | '')}>
          {STATUSES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <select className="select !w-auto" aria-label="Kho" value={scope} onChange={(e) => setScope(e.target.value)}>
          {SCOPES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <label className="gp-date">Từ<input className="input" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="gp-date">Đến<input className="input" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <button className="btn ghost sm" onClick={() => { setFrom(''); setTo('') }}>Xóa ngày</button>}
      </div>
      <ErrorBox error={err} onRetry={load} />
      {!rows && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {rows && rows.length === 0 && !err && <div className="ls-empty-line"><Inbox size={16} />Không có câu hỏi nào trong mục này.</div>}
      <div className="flex flex-col gap-3">
        {rows?.map((g) => (
          <article key={g.id} className={clsx('ax-q gp-q', g.status)}>
            <div className="ax-q-head">
              <span className="ax-q-ic" aria-hidden><MessageCircleQuestion size={18} /></span>
              <div className="min-w-0 flex-1">
                <p className="ax-q-text">{g.question}</p>
                <div className="ax-q-meta">
                  <span className="gp-n">Hỏi {g.asks_in_range ?? g.asks} lần{g.people && g.people > 1 ? ` · ${g.people} người` : ''}</span>
                  {g.scope_label && <span>{g.scope_label}{g.collection ? ` · ${g.collection.name}` : ''}</span>}
                  <span>{g.asker_role ? ROLE_TEXT[g.asker_role] || '' : ''}{g.asker_audience === 'field' ? ' · Sản xuất' : g.asker_audience === 'office' ? ' · Văn phòng' : ''}</span>
                  <span>Gần nhất {dt(g.last_asked_at, false)}</span>
                  {g.status !== 'new' && <span className="ax-q-st">{GAP_STATUS_TEXT[g.status]}</span>}
                </div>
              </div>
            </div>
            {g.status !== 'covered' && g.status !== 'dismissed' && (
              <div className="gp-act">
                {g.status === 'new' && <button className="btn sm" onClick={() => setDlg({ kind: 'assign', gap: g })}><Send size={14} />Giao việc</button>}
                <button className="btn outline sm" onClick={() => setDlg({ kind: 'cover', gap: g })}><FileText size={14} />Có tài liệu</button>
                <button className="btn ghost sm" onClick={() => void dismiss(g)}><XCircle size={14} />Bỏ qua</button>
              </div>)}
            {g.status === 'covered' && g.item_id && <a className="btn ghost sm !px-0 w-fit" href={`#/items/${g.item_id}`}><FileText size={14} />Mở tài liệu</a>}
          </article>))}
      </div>
      {dlg?.kind === 'assign' && <AssignDialog gap={dlg.gap} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'cover' && <CoverDialog gap={dlg.gap} onClose={() => setDlg(null)} />}
    </div>)
}

function AssignDialog({ gap, onClose }: { gap: Gap; onClose: () => void }) {
  const [people, setPeople] = useState<{ id: number; name: string; role: string }[] | null>(null)
  const [who, setWho] = useState<number | ''>('')
  const [title, setTitle] = useState(gap.suggested_title)
  const [due, setDue] = useState(inDays(7))
  const [busy, setBusy] = useState(false)
  useEffect(() => { gapAssignees().then(setPeople).catch(() => setPeople([])) }, [])
  async function save() {
    if (!who) return
    setBusy(true)
    try { await assignGap(gap.id, { assignee_id: Number(who), title: title.trim() || undefined, due_date: due }); toast.ok('Đã giao việc'); onClose() } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Giao việc" size="sm" onClose={onClose} closable={!busy}
      footer={<><button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !who || !due} onClick={() => void save()}>Giao việc</button></>}>
      <div className="flex flex-col gap-3">
        <Field label="Người nhận">
          {people === null ? <Loader2 size={16} className="animate-spin" /> : (
            <select className="select" value={who} onChange={(e) => setWho(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Chọn người…</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({ROLE_TEXT[p.role] || p.role})</option>)}
            </select>)}
        </Field>
        <Field label="Việc cần làm"><input className="input" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Hạn"><input className="input" type="date" min={inDays(0)} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </div>
    </Modal>)
}

interface ItemHit { id: number; title: string; space?: { name: string } }

function CoverDialog({ gap, onClose }: { gap: Gap; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ItemHit[] | null>(null)
  const [pick, setPick] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => { get<{ items: ItemHit[] }>('/items', { q: q.trim() || undefined, limit: 8, sort: 'updated' }).then((r) => setHits(r.items)).catch(() => setHits([])) }, 250)
    return () => clearTimeout(t)
  }, [q])
  async function save() {
    if (!pick) return
    setBusy(true)
    try { await coverGap(gap.id, pick); toast.ok('Đã ghi nhận có tài liệu'); onClose() } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Có tài liệu" size="sm" onClose={onClose} closable={!busy}
      footer={<><button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !pick} onClick={() => void save()}><CheckCircle2 size={15} />Lưu</button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm text-ink-2 line-clamp-2">{gap.question}</p>
        <Field label="Tài liệu trả lời câu này"><input className="input" autoFocus placeholder="Gõ tên tài liệu…" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
        <div className="gp-pick" role="listbox" aria-label="Tài liệu">
          {hits === null && <Loader2 size={16} className="animate-spin" />}
          {hits?.length === 0 && <span className="text-sm text-muted">Không thấy tài liệu nào.</span>}
          {hits?.map((h) => <button key={h.id} role="option" aria-selected={pick === h.id} className={clsx(pick === h.id && 'on')} onClick={() => setPick(h.id)}><FileText size={14} /><span>{h.title}</span>{h.space?.name && <small>{h.space.name}</small>}</button>)}
        </div>
      </div>
    </Modal>)
}
