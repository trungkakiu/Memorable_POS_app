// Câu hỏi chờ trả lời (/hoi-nguoi-biet): câu đồng nghiệp hỏi mà tài liệu chưa có lời đáp.
// Trả lời ngay trên trang; mặc định biến câu trả lời thành tài liệu nháp để lần sau trợ lý trả lời được.
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { CheckCircle2, FileText, Loader2, MessageCircleQuestion, Send, UserRoundCog, XCircle } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import { answerQuestion, assignedOpenQuestions, closeQuestion, KQ_CHANGED, KQ_STATUS_TEXT, KqScope, KqStatus, KQuestion, kqChanged, listQuestions, reassignQuestion, waitText } from '../lib/askExpert'
import { can } from '../lib/permissions'
import { dt } from '../lib/format'
import PageHead from '../components/layout/PageHead'
import { Field, Modal, MoreMenu } from '../components/ui'
import { ErrorBox, Md } from '../components/shared'
import { AdmEmpty } from '../components/admin/AdmEmpty'
import { AdmKpiRow } from '../components/admin/AdmKpiRow'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import { friendlyName } from '../lib/friendlyName'
import { QuestionPhotos } from '../components/chat/QuestionPhotos'
import { isAdmRole } from '../lib/admSkin'

type Tab = 'assigned' | 'mine' | 'all'
const STATUS_OPTS: { v: KqStatus | ''; l: string }[] = [{ v: 'open', l: 'Đang chờ' }, { v: 'answered', l: 'Đã trả lời' }, { v: '', l: 'Tất cả' }]

export default function AskExperts() {
  const user = useAuth((s) => s.user)!
  const mod = can(user.role, 'moderate')
  const selfWrap = isAdmRole(user.role) && user.role !== 'moderator' // đường dẫn chỉ bọc khung quản trị cho kiểm duyệt viên
  const [sp, setSp] = useSearchParams()
  const tab: Tab = (['assigned', 'mine', 'all'] as Tab[]).includes(sp.get('tab') as Tab) && (sp.get('tab') !== 'all' || mod) ? sp.get('tab') as Tab : 'assigned'
  const [status, setStatus] = useState<KqStatus | ''>(tab === 'mine' ? '' : 'open')
  const [rows, setRows] = useState<KQuestion[] | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [assignedOpen, setAssignedOpen] = useState<number | null>(null)
  const [answering, setAnswering] = useState<number | null>(null)
  // Số đầu trang: câu đang chờ và câu đã trả lời của phạm vi đang xem (câu giao cho tôi đã gộp trùng ở máy chủ)
  const [stat, setStat] = useState<{ open: KQuestion[]; answered: KQuestion[] } | null>(null)
  const [field, setField] = useState('')

  const load = () => {
    setErr(null)
    // "Giao cho tôi · Đang chờ" dùng chung nguồn với huy hiệu thanh bên: một lần gọi cho cả trang
    const shared = tab === 'assigned' && status === 'open'
    ;(shared ? assignedOpenQuestions() : listQuestions(tab as KqScope, status)).then(setRows).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e : String(e)) })
    assignedOpenQuestions().then((r) => setAssignedOpen(r.length)).catch(() => undefined)
    Promise.all([tab === 'assigned' ? assignedOpenQuestions() : listQuestions(tab as KqScope, 'open'), listQuestions(tab as KqScope, 'answered')])
      .then(([open, answered]) => setStat({ open, answered })).catch(() => setStat({ open: [], answered: [] }))
  }
  useEffect(() => { setRows(null); setStat(null); setField(''); load() }, [tab, status]) // eslint-disable-line
  useEffect(() => { window.addEventListener(KQ_CHANGED, load); return () => window.removeEventListener(KQ_CHANGED, load) }) // eslint-disable-line
  const go = (t: Tab) => { setSp(t === 'assigned' ? {} : { tab: t }, { replace: true }); setStatus(t === 'mine' ? '' : 'open'); setAnswering(null) }

  // Câu đầu tiên đang chờ của tab "Giao cho tôi" mở sẵn ô trả lời khi chỉ có một câu
  const autoOpen = tab === 'assigned' && rows?.filter((r) => r.status === 'open').length === 1 ? rows.find((r) => r.status === 'open')!.id : null
  const tabs: { v: Tab; l: string; n?: number | null }[] = [
    { v: 'assigned', l: mod ? 'Chờ trả lời' : 'Giao cho tôi', n: assignedOpen },
    { v: 'mine', l: 'Tôi đã hỏi' },
    ...(mod ? [{ v: 'all' as Tab, l: 'Tất cả' }] : []),
  ]
  const empty = tab === 'assigned' ? (status === 'open' ? 'Không có câu hỏi nào đang chờ bạn trả lời' : 'Chưa có câu hỏi nào giao cho bạn')
    : tab === 'mine' ? 'Bạn chưa hỏi người biết câu nào' : 'Không có câu hỏi nào'
  const emptyHint = tab === 'mine' ? 'Khi trợ lý chưa có tài liệu trả lời, bấm “Hỏi người biết” để chuyển câu hỏi cho người phụ trách.' : 'Câu đồng nghiệp hỏi mà tài liệu chưa có lời đáp sẽ hiện ở đây. Trả lời một lần, lần sau trợ lý trả lời được.'
  const spaceOf = (q: KQuestion) => q.space?.name || 'Chưa gán lĩnh vực'
  const open = stat?.open || []
  const askCount = (q: KQuestion) => q.repeat_count ?? 1
  const asks = open.reduce((n, q) => n + askCount(q), 0)
  const maxWait = open.reduce((m, q) => Math.max(m, q.waiting_hours ?? 0), 0)
  const late = open.filter((q) => (q.waiting_hours ?? 0) >= 48).length
  const weekAgo = Date.now() - 7 * 86400000
  const done7 = (stat?.answered || []).filter((q) => q.answered_at && new Date(q.answered_at).getTime() >= weekAgo).length
  const fields = Object.entries(open.reduce<Record<string, number>>((m, q) => { m[spaceOf(q)] = (m[spaceOf(q)] || 0) + askCount(q); return m }, {})).sort((a, b) => b[1] - a[1])
  // Nhiều lượt hỏi nhất lên đầu, rồi câu chờ lâu nhất
  const shown = (rows || []).filter((q) => !field || spaceOf(q) === field)
    .sort((a, b) => (a.status === 'open' && b.status === 'open') ? askCount(b) - askCount(a) || (b.waiting_hours ?? 0) - (a.waiting_hours ?? 0) : 0)

  return (
    <div className={clsx('flex flex-col gap-4 adm-w-table', selfWrap && 'adm-ui adm-pg')}>
      <PageHead title="Câu hỏi chờ trả lời" desc="Câu đồng nghiệp đã hỏi mà tài liệu chưa có lời đáp. Trả lời một lần, lần sau trợ lý trả lời được." />
      <AdmKpiRow loading={!stat} items={stat ? [
        { label: 'Chờ trả lời', value: open.length, tone: open.length > 0 ? 'warn' : undefined, sub: asks > open.length ? `${asks} lượt hỏi` : open.length ? 'cần người biết' : 'không tồn' },
        { label: 'Chờ lâu nhất', value: open.length ? (waitText(maxWait).replace(/^chờ /, '') || 'vừa hỏi') : '-', sub: late > 0 ? `${late} câu quá 2 ngày` : 'chưa quá 2 ngày', tone: late > 0 ? 'bad' : undefined },
        { label: 'Lĩnh vực có câu chờ', value: fields.length, sub: fields[0] ? `nhiều nhất: ${fields[0][0]}` : 'không có' },
        { label: 'Đã trả lời 7 ngày', value: done7, sub: 'một lần, dùng mãi' },
      ] : []} />
      <div className="ax-bar">
        <div className="page-tabs" role="tablist">
          {tabs.map((t) => <button key={t.v} role="tab" aria-selected={tab === t.v} className={clsx(tab === t.v && 'on')} onClick={() => go(t.v)}>{t.l}{t.n ? <b className="ax-n">{t.n}</b> : null}</button>)}
        </div>
        <select className="select !w-auto" aria-label="Lọc trạng thái" value={status} onChange={(e) => setStatus(e.target.value as KqStatus | '')}>
          {STATUS_OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}<option value="closed">Đã đóng</option>
        </select>
      </div>
      <div className={clsx('p1-main', fields.length > 0 && 'p1-cols')}>
        <div className="p1-col">
          <ErrorBox error={err} onRetry={load} />
          {!rows && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
          {rows && rows.length === 0 && !err && <AdmEmpty title={empty} hint={emptyHint} stats={stat ? [{ value: done7, label: 'đã trả lời 7 ngày' }, { value: stat.answered.length, label: 'đã trả lời tổng cộng' }] : undefined} />}
          <div className="flex flex-col gap-3">
            {shown.map((q) => (
              <QuestionCard key={q.id} q={q} tab={tab} meId={user.id} mod={mod}
                composing={answering === q.id || (answering === null && autoOpen === q.id)} onCompose={(on) => setAnswering(on ? q.id : -1)} onChanged={() => { kqChanged() }} />))}
          </div>
        </div>
        {fields.length > 0 && (
          <section className="adm-sec p1-aside" aria-label="Theo lĩnh vực">
            <h2 className="hm-h">Câu chờ theo lĩnh vực</h2>
            <ul className="p1-rows">
              <li className="!p-0"><button type="button" className={clsx('p1-rows-b', !field && 'on')} onClick={() => setField('')}><span className="p1-rows-l">Tất cả lĩnh vực</span><span className="p1-rows-v">{asks} lượt hỏi</span></button></li>
              {fields.map(([name, n]) => <li key={name} className="!p-0"><button type="button" className={clsx('p1-rows-b', field === name && 'on')} onClick={() => setField(field === name ? '' : name)}><span className="p1-rows-l">{name}</span><span className="p1-rows-v">{n} lượt hỏi</span></button></li>)}
            </ul>
          </section>)}
      </div>
    </div>)
}

function QuestionCard({ q, tab, meId, mod, composing, onCompose, onChanged }: { q: KQuestion; tab: Tab; meId: number; mod: boolean; composing: boolean; onCompose: (on: boolean) => void; onChanged: () => void }) {
  const nav = useNavigate()
  // Kiểm duyệt viên trả lời thay được, trừ câu chính mình hỏi (tab Tôi đã hỏi)
  const canAnswer = q.status === 'open' && (q.assignee?.id === meId || (mod && q.asker?.id !== meId))
  // Người hỏi hoặc kiểm duyệt viên đóng được; người được giao không tự đóng câu giao cho mình
  const canClose = q.status === 'open' && (q.asker?.id === meId || (mod && q.assignee?.id !== meId))
  const [reassign, setReassign] = useState(false)
  const [closing, setClosing] = useState(false)
  const meta = [
    tab !== 'mine' && q.asker ? `${q.asker.name} hỏi` : '',
    tab !== 'assigned' && q.assignee ? `${q.status === 'answered' ? 'Trả lời bởi' : 'Giao cho'} ${friendlyName(q.assignee.name)}` : '',
    q.space?.name || '',
    q.status === 'open' ? waitText(q.waiting_hours) : q.status === 'answered' && q.answered_at ? dt(q.answered_at) : dt(q.created_at, false),
  ].filter(Boolean).join(' · ')
  const late = q.status === 'open' && (q.waiting_hours ?? 0) >= 48
  return (
    <article className={clsx('ax-q', q.status)}>
      <div className="ax-q-head">
        <span className="ax-q-ic" aria-hidden><MessageCircleQuestion size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="ax-q-text">{q.question}{(q.repeat_count ?? 1) > 1 && <span className="ax-q-rep" title="Nhiều người hỏi cùng một câu; trả lời một lần là trả lời tất cả"> ×{q.repeat_count} lượt hỏi</span>}</p>
          <div className={clsx('ax-q-meta', late && 'late')}>{q.status !== 'open' && <span className="ax-q-st">{KQ_STATUS_TEXT[q.status]}</span>}{meta}</div>
          <QuestionPhotos qid={q.id} photos={q.photos} />
        </div>
        <div className="ax-q-act">
          {canAnswer && !composing && <button className="btn sm" onClick={() => onCompose(true)}><Send size={14} />Trả lời</button>}
          <MoreMenu label="" triggerClass="btn ghost sm icon" items={[
            { label: 'Giao người khác', icon: <UserRoundCog size={15} />, hidden: !(mod && q.status === 'open'), onClick: () => setReassign(true) },
            { label: 'Đóng câu hỏi', icon: <XCircle size={15} />, hidden: !canClose, danger: true, onClick: () => setClosing(true) },
          ]} />
        </div>
      </div>
      {q.status === 'answered' && q.answer && (
        <div className="ax-q-answer">
          <Md>{q.answer}</Md>
          {q.item_id && q.item_viewable && <button className="btn ghost sm !px-0 w-fit" onClick={() => nav(`/items/${q.item_id}`)}><FileText size={14} />Mở tài liệu từ câu trả lời này</button>}
          {q.item_id && !q.item_viewable && <span className="text-xs text-muted">Câu trả lời đang được soạn thành tài liệu, mở được khi đã duyệt.</span>}
        </div>)}
      {q.status === 'closed' && q.close_reason && <p className="ax-q-reason m-0 text-sm text-ink-2">Lý do đóng: {q.close_reason}</p>}
      {canAnswer && composing && <AnswerBox q={q} onCancel={() => onCompose(false)} onDone={onChanged} />}
      {reassign && <ReassignDialog q={q} onClose={() => setReassign(false)} onDone={() => { setReassign(false); onChanged() }} />}
      {closing && <CloseDialog q={q} onClose={() => setClosing(false)} onDone={() => { setClosing(false); onChanged() }} />}
    </article>)
}

function AnswerBox({ q, onCancel, onDone }: { q: KQuestion; onCancel: () => void; onDone: () => void }) {
  const [text, setText] = useState('')
  const [makeDoc, setMakeDoc] = useState(true)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const t = text.trim()
  async function send() {
    setBusy(true)
    try {
      const r = await answerQuestion(q.id, { answer: t, make_doc: makeDoc, ...(makeDoc && title.trim() ? { title: title.trim().slice(0, 255) } : {}) })
      toast.ok(!r?.item_id ? 'Đã gửi câu trả lời cho người hỏi' : r.published ? 'Đã trả lời người hỏi và xuất bản tài liệu' : 'Đã trả lời người hỏi và tạo tài liệu để duyệt')
      // Gửi duyệt lỗi thì nháp vẫn giữ: báo lý do cho người trả lời
      if (r?.warnings?.length) toast.warn(`Tài liệu đang ở bản nháp: ${r.warnings.join(' · ')}`)
      onDone()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <div className="ax-answer">
      <textarea className="textarea" rows={4} maxLength={20000} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Trả lời ngắn gọn, đúng việc. Có số liệu, bước làm thì ghi rõ." aria-label="Câu trả lời" />
      <label className="check text-sm"><input type="checkbox" checked={makeDoc} onChange={(e) => setMakeDoc(e.target.checked)} />Biến thành tài liệu (nháp, gửi duyệt như bình thường)</label>
      {makeDoc && <input className="input" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`Tiêu đề tài liệu (bỏ trống thì dùng câu hỏi)`} aria-label="Tiêu đề tài liệu" />}
      <div className="flex gap-2 flex-wrap items-center">
        <button className="btn" disabled={busy || t.length < 5} onClick={() => void send()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}Gửi câu trả lời</button>
        <button className="btn outline" disabled={busy} onClick={onCancel}>Hủy</button>
        {t.length > 0 && t.length < 5 && <span className="text-xs text-muted">Ít nhất 5 ký tự</span>}
      </div>
    </div>)
}

function ReassignDialog({ q, onClose, onDone }: { q: KQuestion; onClose: () => void; onDone: () => void }) {
  const [people, setPeople] = useState<{ id: number; name: string }[] | null>(null)
  const [to, setTo] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { get<{ id: number; name: string }[]>('/incidents/assignees').then(setPeople).catch(() => setPeople([])) }, [])
  async function save() {
    if (!to) return
    setBusy(true)
    try { await reassignQuestion(q.id, Number(to)); toast.ok('Đã giao cho người khác'); onDone() } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Giao câu hỏi cho người khác" size="sm" onClose={onClose} closable={!busy}
      footer={<><button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !to} onClick={() => void save()}>Giao</button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm text-ink-2 line-clamp-3">{q.question}</p>
        <Field label="Người trả lời">
          {people === null ? <Loader2 size={16} className="animate-spin" /> : (
            <select className="select" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Chọn người…</option>
              {people.filter((p) => p.id !== q.assignee?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>)}
        </Field>
      </div>
    </Modal>)
}

function CloseDialog({ q, onClose, onDone }: { q: KQuestion; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try { await closeQuestion(q.id, reason.trim() || undefined); toast.ok('Đã đóng câu hỏi'); onDone() } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Đóng câu hỏi" size="sm" onClose={onClose} closable={!busy}
      footer={<><button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button><button className="btn danger" disabled={busy} onClick={() => void save()}>Đóng câu hỏi</button></>}>
      <Field label="Lý do (không bắt buộc)"><textarea className="textarea" rows={3} maxLength={300} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: đã có tài liệu, câu hỏi trùng" /></Field>
    </Modal>)
}
