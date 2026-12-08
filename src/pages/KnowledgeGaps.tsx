// Câu hỏi chưa có đáp án (/cau-hoi-chua-co-dap-an): câu hỏi trong chat mà tài liệu chưa trả lời được, gộp câu gần giống, xếp theo số lần hỏi.
// Dành cho quản trị, Giám đốc, kiểm duyệt viên. Mỗi câu có ba việc: Giao việc (tạo chỉ đạo bổ sung tài liệu), Có tài liệu, Bỏ qua.
import { AdmRange } from '../components/admin/AdmRange'
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { CheckCircle2, FileText, Inbox, Loader2, MessageCircleQuestion, MessageSquareReply, Send, XCircle } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import { assignGap, coverGap, dismissGap, Gap, GAP_CHANGED, GAP_STATUS_TEXT, gapAssignees, gapSummary, GapStatus, GapSummary, listGaps } from '../lib/gaps'
import { dt, num } from '../lib/format'
import PageHead from '../components/layout/PageHead'
import { Field, Modal } from '../components/ui'
import { ErrorBox } from '../components/shared'
import { toast } from '../store/ui'
import { CeoMore } from '../components/ceo/CeoMore'
import GapAnswerSheet from '../components/gaps/GapAnswerSheet'
import PageGoal from '../components/admin/PageGoal'

const SCOPES = [{ v: '', l: 'Mọi kho' }, { v: 'process', l: 'Quy trình' }, { v: 'business', l: 'Nghiệp vụ' }, { v: 'document', l: 'Tài liệu văn bản' }]
const STATUSES: { v: GapStatus | ''; l: string }[] = [{ v: 'new', l: 'Mới' }, { v: 'assigned', l: 'Đã giao việc' }, { v: 'covered', l: 'Đã có tài liệu' }, { v: 'answered', l: 'Đã trả lời' }, { v: 'dismissed', l: 'Bỏ qua' }, { v: '', l: 'Tất cả' }]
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
  const [dlg, setDlg] = useState<{ kind: 'assign' | 'cover' | 'answer'; gap: Gap } | null>(null)

  const [leaving, setLeaving] = useState<Set<number>>(new Set())
  const cur = useRef<Gap[] | null>(null)
  cur.current = rows
  const load = () => {
    setErr(null)
    // Thẻ vừa xử lý mờ dần tại chỗ rồi mới rút khỏi danh sách; không đặt lại danh sách về rỗng nên vị trí cuộn được giữ.
    listGaps({ status, scope, from, to }).then((r) => {
      const ids = new Set(r.items.map((x) => x.id))
      const gone = (cur.current || []).filter((x) => !ids.has(x.id)).map((x) => x.id)
      if (!gone.length) { setRows(r.items); return }
      setLeaving(new Set(gone))
      window.setTimeout(() => { setRows(r.items); setLeaving(new Set()) }, 200)
    }).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e : String(e)) })
    gapSummary().then(setSum).catch(() => undefined)
  }
  useEffect(() => { setRows(null); load() }, [status, scope, from, to]) // eslint-disable-line
  useEffect(() => { window.addEventListener(GAP_CHANGED, load); return () => window.removeEventListener(GAP_CHANGED, load) }) // eslint-disable-line

  async function dismiss(g: Gap) {
    try { await dismissGap(g.id); toast.ok('Đã bỏ qua câu hỏi') } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) }
  }

  return (
    <div className="flex flex-col gap-4 adm-ui adm-ceo">
      <PageHead title="Câu hỏi chưa có đáp án" desc="Câu hỏi trong chat mà tài liệu chưa trả lời được. Câu gần giống được gộp, hỏi nhiều nhất xếp trên." />
      <PageGoal id="chua-co-dap-an" />
      <div className="gp-sum">
        <div><span>Câu mới</span><b>{sum ? num(sum.new) : '-'}</b></div>
        <div><span>Đang mở</span><b>{sum ? num(sum.open) : '-'}</b></div>
        <div><span>Lượt hỏi 7 ngày</span><b>{sum ? num(sum.asks_7d) : '-'}</b></div>
      </div>
      <div className="gp-filters">
        <select className="select !w-auto" aria-label="Trạng thái" value={status} onChange={(e) => setStatus(e.target.value as GapStatus | '')}>
          {STATUSES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <select className="select !w-auto" aria-label="Kho" value={scope} onChange={(e) => setScope(e.target.value)}>
          {SCOPES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <AdmRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b) }} />
      </div>
      <ErrorBox error={err} onRetry={load} />
      {!rows && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {rows && rows.length === 0 && !err && <div className="ls-empty-line"><Inbox size={16} />Không có câu hỏi nào trong mục này.</div>}
      <div className="flex flex-col gap-3">
        {rows?.map((g) => (
          <article key={g.id} className={clsx('ax-q gp-q', g.status, leaving.has(g.id) && 'leaving')}>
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
                <button className="btn sm" onClick={() => setDlg({ kind: 'answer', gap: g })}><MessageSquareReply size={14} />Trả lời</button>
                {g.status === 'new'
                  ? <button className="btn sm outline" onClick={() => setDlg({ kind: 'assign', gap: g })}><Send size={14} />Giao việc</button>
                  : <button className="btn sm outline" onClick={() => setDlg({ kind: 'cover', gap: g })}><FileText size={14} />Có tài liệu</button>}
                <CeoMore items={[
                  { label: 'Có tài liệu', icon: <FileText size={15} />, hidden: g.status !== 'new', onClick: () => setDlg({ kind: 'cover', gap: g }) },
                  { label: 'Bỏ qua', icon: <XCircle size={15} />, onClick: () => void dismiss(g) },
                ]} />
              </div>)}
            {g.status === 'answered' && <p className="m-0 text-sm text-ink-2 line-clamp-3">{g.answer}</p>}
            {(g.status === 'covered' || g.status === 'answered') && g.item_id && <a className="btn ghost sm !px-0 w-fit" href={`#/items/${g.item_id}`}><FileText size={14} />Mở tài liệu</a>}
          </article>))}
      </div>
      {dlg?.kind === 'assign' && <AssignDialog gap={dlg.gap} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'answer' && <GapAnswerSheet gapId={dlg.gap.id} onClose={() => setDlg(null)} />}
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
    <Modal title="Giao việc" size="sm" className="adm-ui adm-ceo" onClose={onClose} closable={!busy}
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
    <Modal title="Có tài liệu" size="sm" className="adm-ui adm-ceo" onClose={onClose} closable={!busy}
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
