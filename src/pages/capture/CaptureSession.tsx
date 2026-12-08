// Một phiên rút tri thức (/rut-tri-thuc/:id), dùng ở cả giao diện Quản lý, Văn phòng và Sản xuất.
// Người được phỏng vấn: trả lời từng câu bằng chữ, tự lưu khi rời ô; ghi âm chỉ lưu tệp. Nút chính: "Gửi câu trả lời".
// Người tạo / quản lý: đọc câu trả lời; nút chính theo trạng thái: "Soạn tài liệu" rồi "Mở tài liệu".
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import clsx from 'clsx'
import { CheckCircle2, FileText, Loader2, Mic, NotebookPen, Send, XCircle } from 'lucide-react'
import { ApiError, fromBrowserFile, get } from '../../lib/api'
import { pauseText, type AiStatus } from '../../components/settings/AiStatusLine'
import { dt } from '../../lib/format'
import PageHead from '../../components/layout/PageHead'
import { ErrorBox } from '../../components/shared'
import { Field, Modal, MoreMenu } from '../../components/ui'
import { toast } from '../../store/ui'
import { CAPTURE_STATUS_TEXT, captureChanged, closeCapture, draftCapture, getCapture, saveAnswers, uploadAnswerAudio, type CaptureDetail, type CaptureQuestion } from '../../components/capture/api'
import { friendlyName } from '../../lib/friendlyName'

export default function CaptureSession() {
  const { id } = useParams()
  const sid = Number(id)
  const nav = useNavigate()
  const [s, setS] = useState<CaptureDetail | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [draft, setDraft] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [busy, setBusy] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [closing, setClosing] = useState(false)
  const dirty = useRef<Set<number>>(new Set())

  const load = () => {
    setErr(null)
    getCapture(sid).then((r) => { setS(r); setDraft(Object.fromEntries(r.questions.map((q) => [q.id, q.answer || '']))) }).catch((e) => setErr(e instanceof ApiError ? e : String(e)))
  }
  useEffect(() => { if (Number.isFinite(sid)) load() }, [sid]) // eslint-disable-line

  async function persist(finish = false) {
    if (!s) return
    const ids = finish ? s.questions.map((q) => q.id).filter((q) => dirty.current.has(q)) : [...dirty.current]
    if (!ids.length && !finish) return
    setSaving('saving')
    try {
      const r = await saveAnswers(s.id, ids.map((q) => ({ question_id: q, answer: draft[q] ?? '' })), finish)
      ids.forEach((q) => dirty.current.delete(q))
      setS(r); setSaving('saved')
      if (finish) { toast.ok('Đã gửi. Cảm ơn bạn đã chia sẻ kinh nghiệm!'); captureChanged() }
    } catch (e) { setSaving('idle'); toast.error(e instanceof ApiError ? e.full : String(e)) }
  }
  async function finish() { setBusy(true); await persist(true); setBusy(false) }

  if (err) return <div className="cap-page"><ErrorBox error={err} onRetry={load} /></div>
  if (!s) return <div className="cap-page"><div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div></div>

  const answering = s.can.answer
  const answered = answering ? s.questions.filter((q) => (draft[q.id] || '').trim()).length : s.answered
  const pct = s.total ? Math.round((answered / s.total) * 100) : 0
  const desc = answering
    ? `${friendlyName(s.creator?.name) || 'Ban lãnh đạo'} mời bạn chia sẻ kinh nghiệm. Trả lời bằng lời của bạn, ngắn cũng được; câu nào chưa rõ thì bỏ qua.`
    : `Mời ${s.expert?.name || 'người giữ kinh nghiệm'} chia sẻ${s.space ? ` · ${s.space.name}` : ''}`
  const meta = [CAPTURE_STATUS_TEXT[s.status], s.due_date ? `${s.overdue ? 'Quá hạn' : 'Hạn'} ${dt(s.due_date, false)}` : '', s.work_type_label || ''].filter(Boolean).join(' · ')

  // Hành động chính theo trạng thái (người tạo / quản lý)
  const headAction = s.item_id
    ? <button className="btn" onClick={() => nav(`/items/${s.item_id}`)}><FileText size={15} />Mở tài liệu</button>
    : s.can.draft && s.status === 'answered' && !answering
      ? <button className="btn" onClick={() => setDrafting(true)}><NotebookPen size={15} />Soạn tài liệu</button>
      : null
  const more = s.can.close || (s.can.draft && s.status === 'in_progress' && s.answered > 0 && !answering)
  return (
    <div className="cap-page">
      <PageHead title={s.topic} desc={desc} meta={meta}
        actions={(headAction || more) ? <>{headAction}{more && <MoreMenu label="" triggerClass="btn ghost icon" items={[
          { label: 'Soạn tài liệu từ câu đã có', icon: <NotebookPen size={15} />, hidden: !(s.can.draft && s.status === 'in_progress' && s.answered > 0 && !answering), onClick: () => setDrafting(true) },
          { label: 'Đóng phiên', icon: <XCircle size={15} />, hidden: !s.can.close, danger: true, onClick: () => setClosing(true) },
        ]} />}</> : undefined} />

      <div className="cap-progress" aria-label={`Đã trả lời ${answered} trên ${s.total} câu`}>
        <span className="cap-bar"><i style={{ width: `${pct}%` }} /></span><b>{answered}/{s.total} câu</b>
        {answering && <small className={clsx('cap-save', saving)}>{saving === 'saving' ? 'Đang lưu…' : saving === 'saved' ? 'Đã lưu' : 'Tự lưu khi bạn rời ô trả lời'}</small>}
      </div>

      {s.status === 'answered' && answering && (
        <div className="cap-note ok"><CheckCircle2 size={18} className="shrink-0" /><span>Bạn đã gửi câu trả lời. Vẫn sửa được cho tới khi tài liệu được soạn.</span>
          {s.can.draft && <button className="btn outline sm" onClick={() => setDrafting(true)}><NotebookPen size={14} />Soạn tài liệu ngay</button>}</div>)}
      {s.status === 'drafted' && <div className="cap-note ok"><CheckCircle2 size={18} className="shrink-0" /><span>Đã soạn thành tài liệu{s.draft_source === 'ai' ? ' (AI sắp xếp)' : ''}. Người duyệt kiểm tra trước khi xuất bản.</span></div>}

      <ol className="cap-qs">
        {s.questions.map((q) => (
          <QuestionItem key={q.id} q={q} n={q.position} sessionId={s.id} editable={answering}
            value={draft[q.id] ?? ''} onChange={(v) => { dirty.current.add(q.id); setSaving('idle'); setDraft((d) => ({ ...d, [q.id]: v })) }}
            onBlur={() => void persist(false)}
            onAudio={(nq) => setS((cur) => cur && ({ ...cur, questions: cur.questions.map((x) => (x.id === nq.id ? { ...x, audio: nq.audio } : x)) }))} />))}
      </ol>

      {answering && (
        <div className="cap-foot">
          <button className="btn cap-main" disabled={busy || answered === 0} onClick={() => void finish()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}{s.status === 'answered' ? 'Gửi lại câu trả lời' : 'Gửi câu trả lời'}</button>
          {answered === 0 && <span className="text-xs text-muted">Trả lời ít nhất một câu để gửi</span>}
        </div>)}

      {drafting && <DraftDialog s={s} onClose={() => setDrafting(false)} onDone={(r) => { setDrafting(false); setS(r); captureChanged() }} />}
      {closing && <CloseDialog s={s} onClose={() => setClosing(false)} onDone={(r) => { setClosing(false); setS(r); captureChanged() }} />}
    </div>)
}

function QuestionItem({ q, n, sessionId, editable, value, onChange, onBlur, onAudio }: {
  q: CaptureQuestion; n: number; sessionId: number; editable: boolean; value: string
  onChange: (v: string) => void; onBlur: () => void; onAudio: (q: CaptureQuestion) => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [up, setUp] = useState(false)
  async function pick(f: File | undefined) {
    if (!f) return
    setUp(true)
    try { onAudio(await uploadAnswerAudio(sessionId, q.id, await fromBrowserFile(f))); toast.ok('Đã lưu ghi âm') } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setUp(false); if (fileRef.current) fileRef.current.value = '' }
  }
  const done = !!value.trim()
  return (
    <li className={clsx('cap-q', done && 'done')}>
      <div className="cap-q-head"><span className="cap-qn" aria-hidden>{n}</span><p>{q.question}</p></div>
      {editable ? (
        <>
          <textarea className="textarea" rows={3} maxLength={20000} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} placeholder="Gõ câu trả lời của bạn…" aria-label={`Trả lời câu ${n}`} />
          <div className="cap-q-tools">
            <input ref={fileRef} type="file" accept="audio/*" capture className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            <button type="button" className="btn ghost sm" disabled={up} onClick={() => fileRef.current?.click()}>{up ? <Loader2 size={14} className="animate-spin" /> : <Mic size={14} />}{q.audio ? 'Thay ghi âm' : 'Gửi ghi âm'}</button>
            {q.audio && <span className="text-xs text-muted">Đã lưu ghi âm. Hệ thống sẽ chép lời khi có dịch vụ chép lời; tạm thời bạn gõ ý chính vào ô trên.</span>}
          </div>
        </>
      ) : (
        <div className={clsx('cap-a', !q.answer && 'none')}>{q.answer || 'Chưa trả lời'}{q.audio && <small>Có ghi âm (chờ chép lời)</small>}</div>
      )}
    </li>)
}

function DraftDialog({ s, onClose, onDone }: { s: CaptureDetail; onClose: () => void; onDone: (r: CaptureDetail) => void }) {
  const nav = useNavigate()
  const [ai, setAi] = useState(true)
  const [busy, setBusy] = useState(false)
  // AI tắt, tạm dừng (tài khoản nhà cung cấp hết hạn mức) hoặc quản trị tắt riêng tính năng này: bỏ chọn sẵn và nói lý do
  const [noAi, setNoAi] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    get<AiStatus>('/ai/status').then((st) => {
      const why = !st.ready ? 'AI chưa bật nên hệ thống sẽ ghép nguyên câu hỏi và câu trả lời.'
        : st.paused?.paused ? `${pauseText(st.paused)}. Hệ thống sẽ ghép nguyên câu hỏi và câu trả lời.`
        : st.features_off?.includes('capture_draft') ? 'Quản trị đã tắt AI soạn tài liệu từ phiên nên hệ thống sẽ ghép nguyên câu hỏi và câu trả lời.' : null
      if (!live) return
      setNoAi(why)
      if (why) setAi(false)
    }).catch(() => undefined)
    return () => { live = false }
  }, [])
  async function go() {
    setBusy(true)
    try {
      const r = await draftCapture(s.id, ai)
      toast.ok(r.published ? 'Đã soạn và xuất bản tài liệu' : r.item_status === 'pending' ? 'Đã soạn tài liệu và gửi duyệt' : 'Đã soạn tài liệu (bản nháp)')
      if (r.warnings?.length) toast.warn(r.warnings.join(' · '))
      onDone(r)
      if (r.item_id) nav(`/items/${r.item_id}`)
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Soạn tài liệu từ câu trả lời" size="sm" onClose={onClose} closable={!busy}
      footer={<><button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button><button className="btn" disabled={busy} onClick={() => void go()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <NotebookPen size={15} />}Soạn tài liệu</button></>}>
      <div className="flex flex-col gap-3 text-sm">
        <p className="m-0">Tạo bản nháp từ {s.answered} câu đã trả lời, đứng tên <b>{s.expert?.name}</b>, rồi gửi duyệt như tài liệu thường.</p>
        <label className={clsx('check', noAi && 'opacity-60')}><input type="checkbox" checked={ai} disabled={!!noAi} onChange={(e) => setAi(e.target.checked)} />Để AI sắp xếp thành quy trình (mục đích, các bước, lưu ý, lỗi thường gặp)</label>
        <p className="m-0 text-xs text-muted">{noAi || 'AI chỉ dùng điều có trong câu trả lời và có tính phí nhỏ. AI tắt hoặc lĩnh vực Hạn chế thì hệ thống ghép nguyên câu hỏi và câu trả lời.'}</p>
      </div>
    </Modal>)
}

function CloseDialog({ s, onClose, onDone }: { s: CaptureDetail; onClose: () => void; onDone: (r: CaptureDetail) => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true)
    try { onDone(await closeCapture(s.id, reason.trim() || undefined)); toast.ok('Đã đóng phiên') } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Đóng phiên" size="sm" onClose={onClose} closable={!busy}
      footer={<><button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button><button className="btn danger" disabled={busy} onClick={() => void go()}>Đóng phiên</button></>}>
      <Field label="Lý do (không bắt buộc)"><textarea className="textarea" rows={3} maxLength={300} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: đã có tài liệu, đổi người" /></Field>
    </Modal>)
}
