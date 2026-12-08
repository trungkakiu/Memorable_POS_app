import RunbookCrumb from '../components/runbook/RunbookCrumb'
import { bookPath, useBookTree } from '../lib/runbookBooks'
import { ResubmitDialog, ReturnedBanner } from '../components/Submissions'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, ClipboardCopy, Clock, Download, Eye, FileText, FolderOpen, Frown, Info, ListChecks, Loader2, Lock, MessageCircleQuestion, Phone, Play, Printer,
  RotateCcw, GitCompare, MoreHorizontal, ShieldAlert, X, ShieldCheck, BookOpenText, SkipForward, Sparkles, Trash2, Undo2, User as UserIcon, Volume2, VolumeX, XCircle,
} from 'lucide-react'
import { LIBRARY_BROWSE } from '../lib/account'
import { hintFor } from '../lib/promptDraft'
import { ApiError, del, download, forgetAttachment, get, isAudioName, patch, post } from '../lib/api'
import { bytes as fmtBytes, cleanPreview, FILE_ICON, niceFileName, SEVERITY_LABEL } from '../lib/format'
import { KIND_LABEL, extOf, kindOf } from '../lib/preview'
import { can } from '../lib/permissions'
import type { Attachment, ItemDetail, ItemRow, ItemType, PromptVar, RelatedItem, RunbookStep } from '../lib/types'
import { AttachImage } from '../components/Attachments'
import { AnalyzeModal, useAiFeature } from '../components/AttachAi'
import { PreviewModal } from '../components/FileViewer'
import OriginalView, { hasOriginalView } from '../components/viewer/OriginalView'
import { Md } from '../components/shared'
import { ItemFeedbackBar, ReviewNote } from '../components/ItemFeedback'
import { MarkdownModal, useIsOfficial } from '../components/Knowledge'
import { INGEST_LABEL } from '../lib/format'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { confirmDialog, toast } from '../store/ui'
import { TYPE_ICON, friendlyDate, typePlain } from './common'
import BusinessView from '../components/business/BusinessView'
import { FavStar, MiniRow } from './Pages'
import { DOC_ACTIONS, runDocAction } from './aiAgent'
import { RunState, useReaderCtx, useWorkspace } from './workspace'
import { speak, stopSpeak, useCanSpeak } from '../field/speak'
import { useIsField } from '../lib/persona'
import { itemWords, useAutoRead } from '../lib/autoRead'
import { PendingVersionBand, RequiredBadge } from '../components/DocBands'
import SopReader from '../components/sop/SopReader'
import { friendlyName, plainLogins } from '../lib/friendlyName'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { useFieldWords } from '../lib/fieldWords'

// bài đã tự gỡ khỏi danh sách cá nhân trong phiên này (để câu báo không mất khi hiệu ứng chạy lại)
const forgotten = new Set<number>()
const arr = <T,>(v: unknown): T[] => { if (Array.isArray(v)) return v as T[]; if (typeof v === 'string') { try { const x = JSON.parse(v); return Array.isArray(x) ? x : [] } catch { return [] } } return [] }
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

// ====================================================================
//  Tệp đính kèm: thẻ lớn, xem trước và tải về chỉ một bấm
// ====================================================================
function ReaderFiles({ atts, onRemoved }: { atts: Attachment[]; onRemoved: (id: number) => void }) {
  const role = useAuth((s) => s.user?.role)
  const vision = useAiFeature('vision')
  const [view, setView] = useState<Attachment | null>(null)
  const [ask, setAsk] = useState<Attachment | null>(null)
  const [text, setText] = useState<Attachment | null>(null)
  async function dl(a: Attachment) { try { const r = await download(`/attachments/${a.id}/download`, undefined, a.filename); if (r.ok) toast.ok('Đã tải tệp về máy') } catch (e) { toast.error(e) } }
  async function rm(a: Attachment) {
    if (!(await confirmDialog('Gỡ tệp đính kèm', `Gỡ “${a.filename}” khỏi bài này? Bài vẫn được giữ, chỉ tệp này bị gỡ.`, { danger: true, okText: 'Gỡ tệp' }))) return
    try { await del(`/attachments/${a.id}`); forgetAttachment(a.id); toast.ok('Đã gỡ tệp'); onRemoved(a.id) } catch (e) { toast.error(e) }
  }
  const KIND_PLAIN: Record<string, string> = { image: 'Ảnh', pdf: 'Tệp PDF', text: 'Văn bản', md: 'Văn bản', csv: 'Bảng tính', docx: 'Tài liệu Word', xlsx: 'Bảng tính Excel', pptx: 'Bài thuyết trình', archive: 'Tệp nén', office: 'Tài liệu', other: 'Tệp' }
  return (
    <>
      <div className="grid md:grid-cols-2 gap-3">
        {atts.map((a) => {
          const image = kindOf(a.filename) === 'image'
          return (
            <div key={a.id} className="rd-card p-3.5 flex flex-col gap-3" style={{ boxShadow: 'none' }}>
              <div className="flex items-center gap-3.5">
                {image ? <button className="shrink-0 border-0 p-0 bg-transparent cursor-zoom-in" onClick={() => setView(a)} aria-label={`Xem ${a.filename}`}><AttachImage id={a.id} alt={a.filename} className="w-[72px] h-[72px] object-cover rounded-md border border-line" /></button>
                  : <span className="rd-ico md text-3xl" style={{ width: 56, height: 56 }}>{FILE_ICON[extOf(a.filename)] || '📎'}</span>}
                <div className="min-w-0 flex-1"><div className="font-bold leading-snug break-words" title={a.filename}>{niceFileName(a.filename)}</div><div className="text-[0.82em] text-muted mt-0.5">{KIND_PLAIN[kindOf(a.filename)] || KIND_LABEL[kindOf(a.filename)]} · {fmtBytes(a.filesize)}{a.page_count ? ` · ${a.page_count} trang` : ''}</div></div>
              </div>
              {(a.text_review === 'unreviewed' || a.text_review === 'verified' || a.ingest_status === 'pending' || a.ingest_status === 'processing' || a.ingest_status === 'failed') && (
                <div className="flex gap-2 flex-wrap">
                  {a.text_review === 'unreviewed' && <span className="rd-chip warn" title="Chữ này do máy đọc ra từ ảnh/tệp quét, chưa ai đối chiếu">Chữ do máy đọc, chưa kiểm tra</span>}
                  {a.text_review === 'verified' && <span className="rd-chip ok"><CheckCircle2 size={14} />Chữ đã được kiểm tra</span>}
                  {(a.ingest_status === 'pending' || a.ingest_status === 'processing') && <span className="rd-chip gray"><Loader2 size={13} className="animate-spin" />Hệ thống đang đọc tệp này</span>}
                  {a.ingest_status === 'failed' && <span className="rd-chip gray">{INGEST_LABEL.failed}</span>}
                </div>)}
              <div className="flex gap-2 flex-wrap">
                <button className="rd-btn secondary sm" onClick={() => setView(a)}><Eye size={17} />Xem</button>
                {a.download_locked ? <div className="rd-callout warn !p-2.5 !text-[0.9em]" role="note" data-testid="file-locked"><Lock size={17} className="shrink-0" aria-hidden /><div>{a.locked_message || 'Tệp này có thông tin đăng nhập nên chỉ người tải lên và quản trị viên tải được'}</div></div>
                  : <button className="rd-btn secondary sm" onClick={() => dl(a)}><Download size={17} />Tải về</button>}
                {(a.ingest_status === 'done' || a.text_extracted) && <button className="rd-btn secondary sm" onClick={() => setText(a)}><BookOpenText size={17} />Đọc chữ trong tệp</button>}
                {a.ai_readable && !isAudioName(a.filename) && vision && can(role, 'ask') && <button className="rd-btn secondary sm" onClick={() => setAsk(a)}><MessageCircleQuestion size={17} />Nhờ trợ lý xem</button>}
                {can(role, 'write') && <button className="rd-btn secondary sm" style={{ color: '#d92d20' }} onClick={() => void rm(a)}><Trash2 size={17} />Gỡ tệp</button>}
              </div>
            </div>)
        })}
      </div>
      {view && <PreviewModal src={{ type: 'att', id: view.id, name: view.filename, size: view.filesize, att: view }} onClose={() => setView(null)} />}
      {ask && <AnalyzeModal att={ask} onClose={() => setAsk(null)} />}
      {text && <MarkdownModal att={text} onClose={() => setText(null)} />}
    </>)
}

// ====================================================================
//  Làm theo từng bước (có nhớ tiến độ để làm tiếp)
// ====================================================================
interface RunData { run_id: number; steps: RunState['steps']; verification?: string; rollback?: string }
function useNarrow() {
  const q = '(max-width: 767px)'
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [])
  return m
}
function RunWizard({ itemId, title, prerequisites, verification, rollback, contact, resume, incidentId, onExit }: { itemId: number; title: string; prerequisites?: string; verification: string; rollback: string; contact: string; resume?: RunState; incidentId?: number | null; onExit: () => void }) {
  const navTo = useNavigate()
  const fw = useFieldWords()
  const narrow = useNarrow()
  const [started, setStarted] = useState(!!resume && (resume.idx > 0 || Object.keys(resume.results || {}).length > 0))
  const [menu, setMenu] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [cured, setCured] = useState<null | boolean>(null)
  // Đang xử lý một sự cố đã báo: hỏi kết quả sau khi làm xong để đóng sự cố hoặc báo cần hỗ trợ
  const [outcome, setOutcome] = useState<null | 'fixed' | 'help' | 'saving'>(null)
  async function report(fixed: boolean) {
    if (!incidentId) return
    setOutcome('saving')
    try {
      await patch(`/incidents/${incidentId}`, fixed ? { status: 'resolved', conclusion: `Đã khắc phục theo hướng dẫn “${title}”.` } : { description: `Đã làm theo hướng dẫn “${title}” nhưng lỗi vẫn còn, cần bộ phận kỹ thuật hỗ trợ.` })
      setOutcome(fixed ? 'fixed' : 'help')
    } catch (e) { setOutcome(null); setErr((e as ApiError).full) }
  }
  const ws = useWorkspace()
  const [run, setRun] = useState<{ run_id: number; steps: RunState['steps'] } | null>(resume ? { run_id: resume.runId, steps: resume.steps } : null)
  const [idx, setIdx] = useState(resume?.idx ?? 0)
  const [res, setRes] = useState<RunState['results']>(resume?.results ?? {})
  const [sure, setSure] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [failed, setFailed] = useState(false)
  const [end, setEnd] = useState<{ duration_minutes: number | null } | null>(null)

  const persist = (r: { run_id: number; steps: RunState['steps'] }, i: number, results: RunState['results']) =>
    ws.saveRun({ itemId, title, runId: r.run_id, idx: i, total: r.steps.length, steps: r.steps, results, at: Date.now(), verification, rollback, contact })

  useEffect(() => {
    if (resume) return
    post<RunData>(`/items/${itemId}/runs`, incidentId ? { incident_id: incidentId } : {}).then((r) => { setRun({ run_id: r.run_id, steps: r.steps }); persist({ run_id: r.run_id, steps: r.steps }, 0, {}); void post('/usage-events', { event_type: 'run_runbook', item_id: itemId }).catch(() => undefined) })
      .catch((e) => setErr(e instanceof ApiError && e.status === 409 ? 'Hướng dẫn này chưa có bước nào.' : (e as ApiError).full))
  }, [itemId]) // eslint-disable-line

  async function finish() { setBusy(true); try { setEnd(await patch<{ duration_minutes: number | null }>(`/runs/${run!.run_id}`, { finish: true })); ws.clearRun(itemId) } catch (e) { setErr((e as ApiError).full) } finally { setBusy(false) } }
  async function mark(st: 'done' | 'skipped' | 'failed') {
    if (!run) return
    const step = run.steps[idx]; setBusy(true); setErr('')
    try {
      await patch(`/runs/${run.run_id}`, { step_index: step.index, step_status: st, confirmed_dangerous: step.dangerous && st === 'done' ? true : undefined, note: note.trim() || undefined })
      const results = { ...res, [idx]: st }; setRes(results); setNote(''); setSure(false)
      if (st === 'failed') { setFailed(true); persist(run, idx, results); return }
      if (idx + 1 >= run.steps.length) void finish(); else { setIdx(idx + 1); persist(run, idx + 1, results) }
    } catch (e) { setErr((e as ApiError).full) } finally { setBusy(false) }
  }
  // Bước nguy hiểm: bỏ qua phải xác nhận, không để chạm nhầm
  async function skipStep() {
    if (step?.dangerous && !(await confirmDialog('Bỏ qua bước nguy hiểm?', 'Đây là bước liên quan đến an toàn. Chỉ bỏ qua khi tổ trưởng đã đồng ý.'))) return
    await mark('skipped')
  }
  function next() { setFailed(false); if (!run) return; if (idx + 1 >= run.steps.length) void finish(); else { setIdx(idx + 1); persist(run, idx + 1, res) } }
  function restart() { ws.clearRun(itemId); setRun(null); setEnd(null); setRes({}); setIdx(0); setFailed(false); setOutcome(null); post<RunData>(`/items/${itemId}/runs`, incidentId ? { incident_id: incidentId } : {}).then((r) => { setRun({ run_id: r.run_id, steps: r.steps }); persist({ run_id: r.run_id, steps: r.steps }, 0, {}) }) }

  if (err && !run) return <div className="rd-callout bad"><Frown size={22} /><div><b className="block">Chưa bắt đầu được</b>{err}<div className="mt-3"><button className="rd-btn secondary sm" onClick={onExit}>Quay lại</button></div></div></div>
  if (!run) return <div className="rd-card p-10 flex flex-col items-center gap-3 text-muted"><Loader2 size={30} className="animate-spin text-brand-fg" />Đang chuẩn bị các bước…</div>

  if (end && narrow) {
    const vs = Object.values(res); const done = vs.filter((x) => x === 'done').length; const skipped = vs.filter((x) => x === 'skipped').length; const bad = vs.filter((x) => x === 'failed').length
    const answered = incidentId ? outcome === 'fixed' || outcome === 'help' : cured !== null
    return createPortal(
      <div className="rdm" role="dialog" aria-label="Kết thúc">
        <div className="rdm-top"><button className="rdm-x" onClick={onExit} aria-label="Đóng"><X size={22} /></button><b>Đã đi hết các bước</b></div>
        <div className="rdm-body">
          <div className="rdm-sum">Đã làm {done} · Bỏ qua {skipped} · Không được {bad}{end.duration_minutes != null && <> · Mất khoảng {end.duration_minutes} phút</>}</div>
          {verification && <div className="rdm-box"><b>Cách kiểm tra</b><div>{verification}</div></div>}
          <h2 className="rdm-q">Đã hoàn thành công việc?</h2>
          {!answered && (
            <div className="rdm-yn">
              <button className="rdm-btn ghost" disabled={outcome === 'saving'} onClick={() => (incidentId ? void report(false) : setCured(false))}>Chưa</button>
              <button className="rdm-btn main" disabled={outcome === 'saving'} onClick={() => (incidentId ? void report(true) : setCured(true))}>Hoàn thành</button>
            </div>)}
          {(outcome === 'fixed' || cured === true) && <div className="rdm-box ok"><b>Tốt rồi</b><div>{incidentId ? 'Sự cố đã được đóng.' : 'Cảm ơn bạn đã làm theo hướng dẫn.'}</div></div>}
          {(outcome === 'help' || cured === false) && (
            <div className="rdm-box warn"><b>Cần hỗ trợ thêm</b>{contact && <div>Hãy liên hệ: {plainLogins(contact)}</div>}{rollback && <div className="rdm-gap"><b>Nếu lỡ làm sai</b><div>{rollback}</div></div>}</div>)}
        </div>
        <div className="rdm-bar"><button className="rdm-btn ghost" onClick={restart}>Làm lại</button><button className="rdm-btn main" onClick={incidentId ? () => navTo('/su-co') : onExit}>Hoàn tất</button></div>
      </div>, document.body)
  }
  if (end) {
    const vs = Object.values(res); const done = vs.filter((x) => x === 'done').length; const skipped = vs.filter((x) => x === 'skipped').length; const bad = vs.filter((x) => x === 'failed').length
    return (
      <div className="flex flex-col gap-5">
        <div className={clsx('rd-callout !p-6', bad ? 'warn' : 'ok')}>
          {bad ? <AlertTriangle size={30} className="shrink-0" /> : <CheckCircle2 size={30} className="shrink-0" />}
          <div><b className="block text-[1.3em]">{bad ? 'Đã đi hết các bước — còn việc chưa làm được' : 'Bạn đã làm xong tất cả các bước!'}</b>
            <div className="mt-1">Đã làm: <b>{done}</b> · Bỏ qua: <b>{skipped}</b> · Không làm được: <b>{bad}</b>{end.duration_minutes != null && <> · Mất khoảng <b>{end.duration_minutes}</b> phút</>}</div></div>
        </div>
        {verification && <div className="rd-callout info"><CheckCircle2 size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Kiểm tra xem đã xử lý xong chưa</b><div className="whitespace-pre-wrap">{verification}</div></div></div>}
        {(bad > 0 && contact) && <div className="rd-callout warn"><Phone size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Cần hỗ trợ thêm? Hãy liên hệ</b>{plainLogins(contact)}</div></div>}
        {rollback && <div className="rd-callout warn"><Undo2 size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Nếu bạn lỡ làm sai — cách quay lại như cũ</b><div className="whitespace-pre-wrap">{rollback}</div></div></div>}
        {incidentId && (
          <div className="rd-card p-5 flex flex-col gap-3 border-2 !border-[#2e6b3f]">
            {outcome === 'fixed' ? <div className="flex gap-3 items-start"><CheckCircle2 size={24} className="text-emerald-600 shrink-0" /><div><b className="block text-[1.1em]">{fw('Tuyệt vời! Sự cố đã được đóng.')}</b>Cảm ơn bạn đã tự xử lý. Kết quả đã được ghi lại cho bộ phận kỹ thuật.</div></div>
              : outcome === 'help' ? <div className="flex gap-3 items-start"><Phone size={24} className="text-amber-600 shrink-0" /><div><b className="block text-[1.1em]">Đã báo bộ phận kỹ thuật</b>{fw('Sự cố vẫn mở')}, người phụ trách sẽ tiếp tục xử lý. Bạn theo dõi ở mục <b>{fw('Lỗi tôi đã báo')}</b>.</div></div>
                : (<>
                  <b className="text-[1.15em]">Lỗi đã hết chưa?</b>
                  <div className="text-muted text-[0.92em]">Câu trả lời của bạn giúp đóng {fw('sự cố #')}{incidentId} hoặc báo bộ phận kỹ thuật vào hỗ trợ.</div>
                  <div className="flex gap-3 flex-wrap">
                    <button className="rd-btn good" disabled={outcome === 'saving'} onClick={() => void report(true)}>{outcome === 'saving' ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={20} />}Đã hết lỗi</button>
                    <button className="rd-btn secondary" disabled={outcome === 'saving'} onClick={() => void report(false)}><Phone size={18} />Vẫn còn lỗi, cần hỗ trợ</button>
                  </div>
                </>)}
          </div>)}
        <div className="flex gap-3 flex-wrap"><button className="rd-btn" onClick={incidentId ? () => navTo('/su-co') : onExit}>{incidentId ? fw('Về trang xử lý sự cố') : 'Hoàn tất'}</button><button className="rd-btn secondary" onClick={restart}><RotateCcw size={18} />Làm lại từ đầu</button></div>
      </div>)
  }

  const step = run.steps[idx]
  if (narrow) {
    const total = run.steps.length
    const ok = async () => {
      if (step.dangerous && !(await confirmDialog('Làm bước nguy hiểm?', 'Đây là bước liên quan đến an toàn. Chỉ bấm Được khi bạn đã hiểu rõ và chắc chắn.', { okText: 'Chắc chắn' }))) return
      await mark('done')
    }
    return createPortal(
      <div className="rdm" role="dialog" aria-label="Làm theo từng bước">
        <div className="rdm-top">
          <button className="rdm-x" onClick={onExit} aria-label="Đóng, tiến độ được lưu"><X size={22} /></button>
          <b>{started ? `Bước ${idx + 1}/${total}` : 'Chuẩn bị'}</b>
          {started && <div className="rdm-more"><button className="rdm-x" onClick={() => setMenu((m) => !m)} aria-label="Thêm" aria-expanded={menu}><MoreHorizontal size={22} /></button>
            {menu && <div className="rdm-menu"><button onClick={onExit}>Tạm dừng, làm tiếp sau</button><button disabled={busy || failed} onClick={() => { setMenu(false); void skipStep() }}>Bỏ qua bước này</button></div>}</div>}
          <div className="rdm-prog" aria-hidden><span style={{ width: `${started ? ((idx + (res[idx] ? 1 : 0)) / total) * 100 : 0}%` }} /></div>
        </div>
        {!started ? (
          <>
            <div className="rdm-body">
              <h1 className="rdm-title">{title}</h1>
              {prerequisites ? <div className="rdm-box warn"><b>Cần chuẩn bị trước</b><div>{prerequisites}</div></div> : <div className="rdm-sum">Có {total} bước. Bấm Bắt đầu khi đã sẵn sàng.</div>}
            </div>
            <div className="rdm-bar"><button className="rdm-btn main" onClick={() => setStarted(true)}>Bắt đầu</button></div>
          </>
        ) : failed ? (
          <>
            <div className="rdm-body">
              <div className="rdm-box warn"><b>Hãy dừng lại ở đây</b><div>Đừng cố làm tiếp nếu chưa chắc chắn.{contact && <> Hãy liên hệ: {plainLogins(contact)}.</>}</div></div>
            </div>
            <div className="rdm-bar"><button className="rdm-btn ghost" onClick={next}>Vẫn tiếp tục</button><button className="rdm-btn main" onClick={() => void finish()}>Dừng và kết thúc</button></div>
          </>
        ) : (
          <>
            <div className="rdm-body">
              {step.dangerous && <div className="rdm-dg"><ShieldAlert size={16} />Bước nguy hiểm, làm thật cẩn thận</div>}
              <div className="rdm-act">{step.action}</div>
              {step.expected && <div className="rdm-box"><b>Làm đúng thì thấy</b><div>{step.expected}</div></div>}
              {noteOpen ? <input className="rdm-note" autoFocus placeholder="Ghi chú cho bước này" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
                : <button className="rdm-link" onClick={() => setNoteOpen(true)}>Thêm ghi chú</button>}
              {err && <div className="rdm-err">{err}</div>}
            </div>
            <div className="rdm-bar">
              <button className="rdm-btn ghost" disabled={busy} onClick={() => void mark('failed')}>Không được</button>
              <button className="rdm-btn main" disabled={busy} onClick={() => void ok()}>{busy ? <Loader2 size={20} className="animate-spin" /> : <Check size={22} />}Được</button>
            </div>
          </>)}
      </div>, document.body)
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-[1.1em] font-black">Làm theo từng bước <span className="text-muted font-bold">· bước {idx + 1}/{run.steps.length}</span></div>
        <button className="rd-btn secondary sm" onClick={onExit} title="Tiến độ được lưu, bạn có thể làm tiếp sau">Tạm dừng, làm tiếp sau</button>
      </div>
      <div className="rd-stepper" aria-hidden>{run.steps.map((_, i) => <span key={i} className={clsx('dot', res[i] === 'done' && 'done', res[i] === 'skipped' && 'skip', res[i] === 'failed' && 'fail', i === idx && !res[i] && 'now')} />)}</div>
      <div className={clsx('rd-step-card', step.dangerous && 'danger')}>
        <div className="flex flex-col gap-3 min-w-0">
          <div className="flex items-center gap-2 flex-wrap"><span className="rd-badge">Bước {idx + 1}/{run.steps.length}</span>{step.dangerous && <div className="rd-chip bad"><ShieldAlert size={16} />Bước nguy hiểm — hãy làm thật cẩn thận</div>}</div>
          <div className="act">{step.action}</div>
          {step.expected && <div className="exp"><b>Làm đúng thì bạn sẽ thấy:</b> {step.expected}</div>}
        </div>
      </div>
      {failed ? (
        <div className="flex flex-col gap-4">
          <div className="rd-callout warn"><AlertTriangle size={24} className="shrink-0" /><div><b className="block mb-1">Không sao — hãy dừng lại ở đây</b>Đừng cố làm tiếp nếu bạn chưa chắc chắn.{contact && <> Hãy liên hệ: <b>{plainLogins(contact)}</b>.</>}</div></div>
          <div className="flex gap-3 flex-wrap"><button className="rd-btn secondary" onClick={next}>Vẫn muốn tiếp tục</button><button className="rd-btn" onClick={() => void finish()}>Dừng và kết thúc</button></div>
        </div>
      ) : (
        <>
          {step.dangerous && <label className="flex items-start gap-3 cursor-pointer rd-callout bad !py-4 font-semibold select-none"><input type="checkbox" className="w-6 h-6 accent-[#d92d20] mt-0.5" checked={sure} onChange={(e) => setSure(e.target.checked)} />Tôi hiểu đây là bước nguy hiểm và chắc chắn muốn thực hiện.</label>}
          <input className="w-full border-2 border-line rounded-md px-4 h-[52px] text-[1em] font-[inherit] focus:outline-none focus:border-[#2e6b3f]" placeholder="Ghi chú cho bước này (không bắt buộc)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          {err && <div className="text-red-700 font-semibold">{err}</div>}
          <div className="flex gap-3 flex-wrap">
            <button className="rd-btn good lg" disabled={busy || (step.dangerous && !sure)} onClick={() => void mark('done')}>{busy ? <Loader2 size={20} className="animate-spin" /> : <Check size={22} />}Xong, sang bước tiếp theo</button>
            <button className="rd-btn secondary lg" disabled={busy} onClick={() => void skipStep()}><SkipForward size={20} />Bỏ qua bước này</button>
            <button className="rd-btn secondary lg" style={{ color: '#d92d20', borderColor: '#fda29b' }} disabled={busy} onClick={() => void mark('failed')}><XCircle size={20} />Tôi không thực hiện được</button>
          </div>
        </>)}
    </div>)
}

// ====================================================================
//  Câu lệnh mẫu cho AI: điền thông tin rồi sao chép
// ====================================================================
// Hai đoạn chữ gần giống nhau (≥ 80% từ chung) thì coi là lặp
const wordsOf = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)
function similar(a?: string | null, b?: string | null) {
  if (!a || !b) return false
  const A = wordsOf(a), B = new Set(wordsOf(b))
  if (!A.length || !B.size) return false
  const common = A.filter((w) => B.has(w)).length
  return common / Math.max(A.length, B.size) >= 0.8 || (common / A.length >= 0.95 && A.length >= 3)
}

function PromptTool({ id, vars, guide, exIn, exOut, limits }: { id: number; vars: PromptVar[]; guide: string; exIn: string; exOut: string; limits: string }) {
  const [vals, setVals] = useState<Record<string, string | boolean>>({})
  const [out, setOut] = useState<{ text: string; missing_variables: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  async function make() {
    const values: Record<string, unknown> = {}
    vars.forEach((v) => { const r = vals[v.name]; if (r === undefined || r === '') return; values[v.name] = v.type === 'number' ? Number(r) : v.type === 'boolean' ? !!r : r })
    setBusy(true)
    try { setOut(await post<NonNullable<typeof out>>(`/items/${id}/prompt/render`, { values })); setCopied(false) } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  async function copy() { if (!out) return; await navigator.clipboard.writeText(out.text); setCopied(true); toast.ok('Đã sao chép — bạn có thể dán vào trợ lý AI'); void post('/usage-events', { event_type: 'copy_prompt', item_id: id }).catch(() => undefined) }
  const inp = 'w-full border-2 border-line rounded-md px-4 text-[1em] font-[inherit] focus:outline-none focus:border-[#2e6b3f] bg-card'
  return (
    <div className="flex flex-col gap-5">
      {guide && <p className="m-0 text-ink-2 whitespace-pre-wrap">{guide}</p>}
      <div className="flex flex-col gap-4">
        <div className="text-[1.05em] font-extrabold">{vars.length ? 'Điền thông tin của bạn' : 'Câu lệnh này không cần điền gì thêm'}</div>
        {vars.map((v) => (
          <label key={v.name} className="flex flex-col gap-1.5">
            <span className="font-bold">{v.description || hintFor(v.name).label}</span>
            {v.type === 'boolean' ? <span className="flex items-center gap-3"><input type="checkbox" className="w-6 h-6 accent-[#2e6b3f]" checked={!!vals[v.name]} onChange={(e) => setVals({ ...vals, [v.name]: e.target.checked })} />Có</span>
              : v.type === 'text' ? <textarea className={clsx(inp, 'py-3 min-h-[110px]')} placeholder={v.example ? `Ví dụ: ${v.example}` : ''} value={String(vals[v.name] ?? '')} onChange={(e) => setVals({ ...vals, [v.name]: e.target.value })} />
                : <input className={clsx(inp, 'h-[52px]')} type={v.type === 'number' ? 'number' : 'text'} placeholder={v.example ? `Ví dụ: ${v.example}` : ''} value={String(vals[v.name] ?? '')} onChange={(e) => setVals({ ...vals, [v.name]: e.target.value })} />}
          </label>))}
        <div><button className="rd-btn lg" disabled={busy} onClick={make}>{busy ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} />}Tạo câu lệnh cho tôi</button></div>
      </div>
      {out && (
        <div className="rd-card p-4 flex flex-col gap-3">
          {out.missing_variables.length > 0 && <div className="rd-callout warn !p-3"><AlertTriangle size={20} className="shrink-0" />Bạn chưa điền: <b>{out.missing_variables.join(', ')}</b></div>}
          <div className="text-[1.1em] font-black">Câu lệnh của bạn đã sẵn sàng</div>
          <pre className="m-0 whitespace-pre-wrap font-[inherit] bg-brand-50 border border-line rounded-md p-5 leading-relaxed max-h-[360px] overflow-auto">{out.text}</pre>
          <div><button className={clsx('rd-btn lg', copied && 'good')} onClick={() => void copy()}>{copied ? <Check size={22} /> : <ClipboardCopy size={22} />}{copied ? 'Đã sao chép!' : 'Sao chép câu lệnh'}</button></div>
        </div>)}
      {(exIn || exOut) && <details className="rd-fold"><summary>Xem ví dụ</summary><div className="flex flex-col gap-3 pt-2">{exIn && <div><b className="block mb-1">Ví dụ đầu vào tốt</b><div className="whitespace-pre-wrap text-ink-2">{exIn}</div></div>}
        {exOut && <div><b className="block mb-1">Kết quả mong đợi</b><div className="whitespace-pre-wrap text-ink-2">{exOut}</div></div>}</div></details>}
      {limits && <p className="m-0 text-muted"><b className="text-ink">Lưu ý: </b>{limits}</p>}
    </div>)
}

// ====================================================================
//  Trang đọc
// ====================================================================
export default function ReaderRead() {
  const fw = useFieldWords()
  const { books } = useBookTree()
  const { id } = useParams()
  const uid = useAuth((s) => s.user?.id)
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', role, stage, adminPreview) // cấp độ 1: chưa có trợ lý AI nên ẩn các nút hỏi
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const chat = useChat()
  const ws = useWorkspace()
  const setCtx = useReaderCtx((s) => s.setItem)
  const [it, setIt] = useState<ItemDetail | null>(null)
  const [err, setErr] = useState('')
  const [guided, setGuided] = useState(false)
  const [related, setRelated] = useState<{ id: number; title: string; type: ItemType; why?: string }[]>([])
  const saved = ws.runs[Number(id)]
  const official = useIsOfficial(Number(id))
  const [whole, setWhole] = useState<{ markdown: string } | 'loading' | null>(null)
  // Bản gốc (đúng bố cục tệp tải lên) hay dạng chữ: nhớ theo từng người
  const modeKey = `mem.readMode.${uid ?? 0}`
  const [mode, setModeState] = useState<'orig' | 'text'>(() => { try { return localStorage.getItem(modeKey) === 'text' ? 'text' : 'orig' } catch { return 'orig' } })
  const setMode = (m: 'orig' | 'text') => { setModeState(m); try { localStorage.setItem(modeKey, m) } catch { /* không lưu được thì thôi */ } }
  const [origId, setOrigId] = useState<number | null>(null)
  const [more, setMore] = useState(false)
  const [resub, setResub] = useState(false)
  // Khối Sản xuất: bớt nút phụ, thẻ chủ đề, mục lục; thêm Nghe đọc
  const field = useIsField()
  const canSpeak = useCanSpeak()
  const [reading, setReading] = useState(false)
  useEffect(() => () => stopSpeak(), [])

  useEffect(() => {
    stopSpeak(); setReading(false)
    setIt(null); setErr(''); setGuided(false); setRelated([]); setWhole(null)
    get<ItemDetail>(`/items/${id}`).then((d) => {
      setIt(d)
      ws.addRecent({ id: d.id, title: d.title, type: d.type })
      setCtx({ id: d.id, title: d.title, type: d.type, hasFiles: (d.attachments?.length ?? 0) > 0 })
      // Bài liên quan: chung nhóm/chủ đề hoặc nội dung gần giống; máy chủ cũ thì tìm theo tiêu đề
      get<{ related: RelatedItem[] }>(`/items/${d.id}/related`, { limit: 6 })
        .then((r) => setRelated((r.related || []).map((x) => ({ id: x.id, title: x.title, type: x.type, why: x.shared_tags.length ? `Cùng chủ đề: ${x.shared_tags.slice(0, 2).map((s) => s.name).join(', ')}` : x.semantic_score != null ? 'Nội dung gần giống' : undefined }))))
        .catch(() => get<{ results: ItemRow[] }>('/search', { q: d.title.slice(0, 80), limit: 6 }).then((r) => setRelated((r.results || []).filter((x) => x.id !== d.id).slice(0, 4))).catch(() => undefined))
      if (sp.get('resume') === '1' && useWorkspace.getState().runs[d.id]) setGuided(true)
      if (sp.get('run') === '1' && d.type === 'runbook') setGuided(true) // mở từ trang Xử lý sự cố: vào thẳng chế độ làm theo từng bước
    }).catch((e) => {
      if (e instanceof ApiError && e.status === 404) {
        // bài đã bị gỡ: dọn khỏi các danh sách cá nhân để không gặp lại lỗi này
        if (useWorkspace.getState().forgetItem(Number(id))) forgotten.add(Number(id))
        const n = forgotten.has(Number(id))
        setErr(`Bài này không còn trong thư viện (có thể đã bị gỡ hoặc bạn không còn quyền xem).${n ? ' Bài này đã được bỏ khỏi danh sách Đánh dấu sao và Đã xem của bạn.' : ''}`)
      } else setErr(e instanceof ApiError ? e.full : String(e))
    })
    void post('/usage-events', { event_type: 'view', item_id: Number(id) }).catch(() => undefined)
    return () => setCtx(null)
  }, [id]) // eslint-disable-line

  const x = useMemo(() => (it?.detail || {}) as Record<string, unknown>, [it])
  const content = it?.content?.trim() || ''
  useAutoRead(it?.status === 'draft' ? null : it?.id, it?.version?.id, itemWords(it)) // tự ghi nhận đã đọc khi mở đủ lâu (cả chế độ làm theo từng bước)
  const headings = useMemo(() => Array.from(content.matchAll(/^#{2,3}\s+(.+)$/gm)).map((m) => m[1].replace(/[*_`]/g, '').trim()).slice(0, 12), [content])
  if (err) return <div className="flex flex-col gap-4"><button className="rd-btn secondary sm w-fit" onClick={() => nav(-1)}><ArrowLeft size={16} />Quay lại</button><div className="rd-callout bad"><Frown size={24} /><div><b className="block">Không mở được bài</b>{err}</div></div></div>
  if (!it) return <div className="rd-card p-12 flex flex-col items-center gap-3 text-muted"><Loader2 size={34} className="animate-spin text-brand-fg" />Đang mở bài…</div>

  const Ico = TYPE_ICON[it.type]
  const old = it.freshness === 'overdue' || it.status === 'overdue'
  const unofficial = it.status !== 'approved' && !old
  const steps = arr<RunbookStep>(x.steps)
  const vars = arr<PromptVar>(x.variables)
  const atts = it.attachments || []
  const cs = it.content_state
  const origAtts = it.type === 'runbook' || it.type === 'prompt' || it.type === 'sop' ? [] : atts.filter((a) => !a.download_locked && hasOriginalView(a.filename))
  const origAtt = origAtts.find((a) => a.id === origId) || origAtts[0]
  const showOrig = !!origAtt && mode === 'orig' && !whole
  const emptyDoc = cs?.state === 'empty' && it.type !== 'runbook' && it.type !== 'prompt' && it.type !== 'sop'
  const textOnly = cs?.state === 'in_files' && atts.length === 0 // tệp gốc không mở được nhưng còn chữ đã đọc
  const ownerPending = it.status === 'pending' && !!uid && it.owner?.id === uid
  const copyAll = async () => { await navigator.clipboard.writeText(`${it.title}\n\n${it.summary ? it.summary + '\n\n' : ''}${content}`); toast.ok('Đã sao chép nội dung bài') }
  const jump = (h: string) => { const el = Array.from(document.querySelectorAll('.md-body h2, .md-body h3')).find((e) => (e.textContent || '').trim() === h); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  const ctx = { id: it.id, title: it.title, type: it.type }
  const startable = it.type === 'runbook' && steps.length > 0
  function readAloud() {
    if (reading) { stopSpeak(); setReading(false); return }
    const body = steps.length ? steps.map((s, i) => `Bước ${i + 1}. ${s.action}`).join('. ') : content
    if (speak([it!.title, it!.summary || '', body].filter(Boolean).join('. '), () => setReading(false))) setReading(true)
  }
  async function toggleWhole() {
    if (whole) { setWhole(null); return }
    setWhole('loading')
    try { const r = await get<{ markdown: string }>(`/items/${it!.id}/markdown`, { attachments: true }); setWhole({ markdown: r.markdown }) } catch (e) { setWhole(null); toast.error(e) }
  }

  // Bộ số liệu Nghiệp vụ: người đọc thấy cùng bảng, cột, số dòng và ngày số liệu như người kiểm duyệt (chỉ xem)
  if (it.data_kind === 'business') return <div className="max-w-[1100px] mx-auto w-full"><BusinessView it={it} canWrite={false} onChanged={() => undefined} /></div>

  // Khối Sản xuất đang làm theo từng bước: chỉ hiện các bước, không hiện phần mô tả dài phía trên
  if (field && guided && startable) return (
    <div className="flex flex-col gap-4 w-full">
      {it.type === 'runbook' && <RunbookCrumb bookId={x.book_id} />}
      <h1 className="doc !mb-0">{it.title}</h1>
      <RunWizard itemId={it.id} title={it.title} prerequisites={str(x.prerequisites)} verification={str(x.verification)} rollback={str(x.rollback)} contact={str(x.contact_info)} resume={sp.get('incident') ? undefined : saved} incidentId={Number(sp.get('incident')) || null} onExit={() => setGuided(false)} />
    </div>)

  return (
    <div className="flex flex-col gap-5 max-w-[900px] mx-auto w-full">
      {/* Hàng quay lại gọn một dòng: liên kết chữ, tên lĩnh vực co lại bằng dấu … */}
      <div className="rd-backrow">
        {sp.get('from') === 'lo-trinh'
          ? <button type="button" onClick={() => nav('/lo-trinh')}><ArrowLeft size={16} />Quay lại lộ trình</button>
          : <button type="button" onClick={() => nav(-1)}><ArrowLeft size={16} />Quay lại</button>}
        {it.space?.name && !field && (it.business ? <button type="button" className="sp" title={it.business.name} onClick={() => nav(`/nghiep-vu/${it.business!.id}`)}><span>{it.space.name} › {it.business.name}</span></button> : LIBRARY_BROWSE ? <button type="button" className="sp" title={it.space.name} onClick={() => nav(`/browse/space/${it.space!.id}`)}><span>{it.space.name}</span></button> : <span className="sp" title={it.space.name}><span>{it.space.name}</span></span>)}
      </div>
      {it.status === 'draft' && it.last_rejection && !!uid && it.owner?.id === uid && <ReturnedBanner reader rej={it.last_rejection} onResubmit={() => setResub(true)} />}
      {it.status === 'pending' && !!uid && it.owner?.id === uid && <div className="rd-callout info" role="status"><div className="min-w-0"><b className="block">Đang chờ duyệt</b>Bài của bạn đã gửi, người kiểm duyệt sẽ xem sớm.</div></div>}
      {resub && <ResubmitDialog itemId={it.id} title={it.title} summary={it.summary} onClose={() => setResub(false)} onDone={() => { setResub(false); void get<ItemDetail>(`/items/${it.id}`).then(setIt) }} />}
      <PendingVersionBand it={it} />
      <article className="rd-paper rd-read flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          {field && (<>
          <div className="flex gap-2.5 flex-wrap items-center"><span className="rd-chip"><Ico size={16} />{fw(typePlain(it.type, it.data_kind))}</span>
            {(it.require_ack || it.ack?.required) && <RequiredBadge />}
            {official && !old && !emptyDoc && <span className="rd-chip ok" title="Người kiểm duyệt đã xác nhận đây là bản công ty dùng chính thức"><ShieldCheck size={15} />Bản chính thức</span>}
            {emptyDoc && !old && <span className="rd-chip warn" title="Bài này không có chữ nào để đọc và không có tệp đọc được"><Info size={15} />Chưa có nội dung</span>}
            {!emptyDoc && !official && !old && !unofficial && it.trust_label === 'unreviewed' && <span className="rd-chip warn" title="Người đăng tự xuất bản, chưa qua người kiểm duyệt"><Info size={15} />Chưa được kiểm duyệt</span>}</div>
          {it.type === 'runbook' && <RunbookCrumb bookId={x.book_id} />}
          </>)}
          <div className="flex items-start gap-2"><h1 className="doc flex-1 min-w-0 !mb-0">{it.title}</h1>{!field && <FavStar it={ctx} />}</div>
          {field ? (
            <div className="flex flex-col gap-3">
              {startable && <button className="fd-btn primary lg" onClick={() => setGuided(true)}><Play size={26} />{saved ? 'Làm tiếp từng bước' : 'Bắt đầu làm theo từng bước'}</button>}
              <div className="grid grid-cols-2 gap-3">
              {canSpeak && <button className="fd-btn soft" onClick={readAloud}>{reading ? <VolumeX size={24} /> : <Volume2 size={24} />}{reading ? 'Dừng đọc' : 'Nghe đọc'}</button>}
              {aiAllowed && <button className="fd-btn soft" onClick={() => nav('/hoi')}><MessageCircleQuestion size={24} />Hỏi trợ lý</button>}
              </div>
            </div>
          ) : (<>
          <div className="rd-meta">
            <span>{it.type === 'runbook' ? 'Xử lý lỗi' : typePlain(it.type, it.data_kind)}</span>
            {it.type === 'runbook' && bookPath(books, Number(x.book_id) || null).book && <Link to={`/so-tay?sach=${bookPath(books, Number(x.book_id) || null).book!.id}`}>{bookPath(books, Number(x.book_id) || null).book!.title}</Link>}
            {str(x.affected_system) && <span>{str(x.affected_system)}</span>}
            {str(x.severity_level) && (x.severity_level === 'critical' || x.severity_level === 'high' ? <span className="hot"><i aria-hidden />Mức độ {SEVERITY_LABEL[str(x.severity_level)] || str(x.severity_level)}</span> : <span>Mức độ {(SEVERITY_LABEL[str(x.severity_level)] || str(x.severity_level)).toLowerCase()}</span>)}
            {emptyDoc && !old && <span className="warn">Chưa có nội dung</span>}
            {!emptyDoc && !official && !old && !unofficial && it.trust_label === 'unreviewed' && <span className="warn">Chưa được kiểm duyệt</span>}
            {it.updated_at && <span>Cập nhật {friendlyDate(it.updated_at)}</span>}
            {(it.require_ack || it.ack?.required) && <RequiredBadge />}
          </div>
          <div className="rd-actions">
            {aiAllowed && <button className="rd-btn secondary sm" onClick={() => chat.setOpen(true)}><MessageCircleQuestion size={17} />Hỏi về bài này</button>}
            <div className="relative">
              <button className="rd-btn secondary sm" onClick={() => setMore(!more)} aria-haspopup="menu" aria-expanded={more} aria-label="Thêm thao tác" title="Thêm"><MoreHorizontal size={20} /></button>
              {more && (<>
                <div className="fixed inset-0 z-40" onClick={() => setMore(false)} aria-hidden />
                <div className="absolute max-sm:right-0 sm:left-0 top-[calc(100%+6px)] z-50 w-[260px] max-w-[calc(100vw-32px)] bg-card border border-line rounded-lg shadow-[0_24px_50px_-18px_rgba(22, 52, 31,.5)] p-2 flex flex-col gap-1.5" role="menu">
                  {aiAllowed && <button className="rd-tool" role="menuitem" onClick={() => { setMore(false); chat.setOpen(true); void runDocAction(ctx, DOC_ACTIONS[0]) }}><Sparkles size={18} />Tóm tắt bài này</button>}
                  {(atts.length > 0 || textOnly) && <button className="rd-tool" role="menuitem" onClick={() => { setMore(false); void toggleWhole() }}><BookOpenText size={18} />{whole ? 'Trở về cách xem thường' : 'Xem cả nội dung tệp đính kèm'}</button>}
                  {aiAllowed && <button className="rd-tool" role="menuitem" onClick={() => { setMore(false); nav(`/compare?ids=${it.id}`) }}><GitCompare size={18} />So sánh với bài khác</button>}
                  <button className="rd-tool" role="menuitem" onClick={() => { setMore(false); void copyAll() }}><ClipboardCopy size={18} />Sao chép nội dung</button>
                  <button className="rd-tool" role="menuitem" onClick={() => { setMore(false); window.print() }}><Printer size={18} />In bài</button>
                </div></>)}
            </div>
          </div>
          </>)}
        </header>

        {old && <ReviewNote it={it} className="rd" />}
        {unofficial && !ownerPending && <div className="rd-callout info"><div className="min-w-0"><b className="block">{it.status === 'draft' ? 'Bản nháp' : it.status === 'pending' ? 'Đang chờ duyệt' : 'Chưa duyệt chính thức'}</b>{it.status === 'draft' ? 'Bài chưa được gửi duyệt.' : 'Hãy xem đây là bản tham khảo.'}</div></div>}
        {it.summary && !similar(it.summary, it.title) && !similar(it.summary, str(x.purpose)) && <p className="m-0 text-ink-2">{it.summary}</p>}
        {headings.length >= 3 && it.type !== 'runbook' && it.type !== 'sop' && !field && <div className="flex flex-col gap-2"><div className="text-[0.8em] font-bold tracking-wide text-muted flex items-center gap-1.5"><ListChecks size={14} />Trong bài này</div><div className="rd-toc">{headings.map((h) => <button key={h} onClick={() => jump(h)}>{h}</button>)}</div></div>}

        {origAtt && !whole && (
          <section className="flex flex-col gap-3" data-testid="orig-section">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex rounded-xl border border-line overflow-hidden" role="group" aria-label="Cách xem tài liệu">
                <button type="button" className={clsx('px-4 min-h-[44px] font-semibold', mode === 'orig' ? 'bg-brand-600 text-white' : 'bg-card')} aria-pressed={mode === 'orig'} onClick={() => setMode('orig')}>Bản gốc</button>
                <button type="button" className={clsx('px-4 min-h-[44px] font-semibold border-l border-line', mode === 'text' ? 'bg-brand-600 text-white' : 'bg-card')} aria-pressed={mode === 'text'} onClick={() => setMode('text')}>Dạng chữ</button>
              </div>
            </div>
            {mode === 'orig' && (<>
              {origAtts.length > 1 && <div className="flex gap-2 flex-wrap">{origAtts.map((a) => <button key={a.id} type="button" className={clsx('rd-btn sm', a.id === origAtt.id ? '' : 'secondary')} onClick={() => setOrigId(a.id)}>{niceFileName(a.filename)}</button>)}</div>}
              <OriginalView key={origAtt.id} src={{ type: 'att', id: origAtt.id, name: origAtt.filename, size: origAtt.filesize }} />
            </>)}
          </section>)}
        {whole && (
          <section className="flex flex-col gap-3">
            <div className="rd-callout info !py-3 text-[0.92em]"><BookOpenText size={20} className="shrink-0 mt-0.5" />Đây là toàn bộ bài và chữ trong các tệp đính kèm gộp thành một văn bản; mỗi nguồn được tách riêng và ghi rõ.</div>
            {whole === 'loading' ? <div className="flex items-center gap-3 text-muted"><Loader2 size={20} className="animate-spin" />Đang gộp nội dung…</div> : <Md>{whole.markdown}</Md>}
          </section>)}
        {atts.length > 0 && <section className="flex flex-col gap-3"><h2 className="rd-h2 !mb-0">Tệp đính kèm ({atts.length})</h2><ReaderFiles atts={atts} onRemoved={(aid) => setIt((cur) => (cur ? { ...cur, attachments: (cur.attachments || []).filter((x) => x.id !== aid) } : cur))} /></section>}

        {it.type === 'runbook' && (
          <>
            {!field && ((str(x.symptom) && !similar(str(x.symptom), it.title) && !similar(str(x.symptom), it.summary)) || str(x.prerequisites)) && (
              <details className="rd-fold"><summary>Trước khi làm: dấu hiệu và việc cần chuẩn bị</summary>
                <div className="flex flex-col gap-2 pt-2">
                  {str(x.symptom) && !similar(str(x.symptom), it.title) && !similar(str(x.symptom), it.summary) && <p className="m-0"><b>Dấu hiệu: </b><span className="whitespace-pre-wrap">{str(x.symptom)}</span></p>}
                  {str(x.prerequisites) && <p className="m-0"><b>Cần chuẩn bị: </b><span className="whitespace-pre-wrap">{str(x.prerequisites)}</span></p>}
                </div></details>)}
            {field && (str(x.symptom) || str(x.affected_system) || str(x.severity_level)) && (
              <section className="flex flex-col gap-3">
                <h2 className="rd-h2">Khi nào dùng hướng dẫn này?</h2>
                {str(x.symptom) && <div className="rd-callout info"><Eye size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Dấu hiệu nhận biết</b><div className="whitespace-pre-wrap">{str(x.symptom)}</div></div></div>}
                <div className="flex gap-2.5 flex-wrap">{str(x.affected_system) && <span className="rd-chip gray">Hệ thống liên quan: {str(x.affected_system)}</span>}
                  {str(x.severity_level) && <span className={clsx('rd-chip', x.severity_level === 'critical' || x.severity_level === 'high' ? 'bad' : 'warn')}>Mức độ: {SEVERITY_LABEL[str(x.severity_level)] || str(x.severity_level)}</span>}</div>
                {str(x.prerequisites) && <div className="rd-callout warn"><Info size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Cần chuẩn bị trước</b><div className="whitespace-pre-wrap">{str(x.prerequisites)}</div></div></div>}
              </section>)}
            {steps.length > 0 && (
              <section className="flex flex-col gap-4">
                {guided ? <RunWizard itemId={it.id} title={it.title} prerequisites={str(x.prerequisites)} verification={str(x.verification)} rollback={str(x.rollback)} contact={str(x.contact_info)} resume={sp.get('incident') ? undefined : saved} incidentId={Number(sp.get('incident')) || null} onExit={() => setGuided(false)} /> : (<>
                  {saved && (
                    <div className="rd-card rd-resume p-5 flex items-center gap-5 flex-wrap"><span className="rd-ico md g"><Play size={24} /></span>
                      <div className="flex-1 min-w-[220px]"><div className="font-black">Bạn đang làm dở hướng dẫn này</div><div className="text-[0.9em] text-muted mt-1">Đã làm {Object.keys(saved.results).length}/{saved.total} bước · {friendlyDate(new Date(saved.at).toISOString())}</div></div>
                      <button className="rd-btn" onClick={() => setGuided(true)}>Làm tiếp</button><button className="rd-btn secondary" onClick={() => ws.clearRun(it.id)}>Bỏ, làm lại từ đầu</button></div>)}
                  <div className="flex items-center justify-between gap-4 flex-wrap"><h2 className="rd-h2 !mb-0">Các bước thực hiện ({steps.length})</h2>
                    {!saved && <button className="rd-btn lg" onClick={() => setGuided(true)}><Play size={22} />Bắt đầu làm theo từng bước</button>}</div>
                  <ol className="rd-checklist m-0 p-0">{steps.map((s, i) => (
                    <li key={i} className={clsx(s.dangerous && 'danger')}><div className="min-w-0"><div className="font-bold leading-snug">{s.action}{s.dangerous && <span className="rd-chip bad ml-2"><ShieldAlert size={14} />Nguy hiểm</span>}</div>
                      {s.expected && <div className="text-muted text-[0.92em] mt-1">Làm đúng thì sẽ thấy: {s.expected}</div>}</div></li>))}</ol>
                  {str(x.verification) && <div className="rd-callout ok"><CheckCircle2 size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Làm xong, kiểm tra thế nào?</b><div className="whitespace-pre-wrap">{str(x.verification)}</div></div></div>}
                  {str(x.rollback) && <div className="rd-callout warn"><Undo2 size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Nếu lỡ làm sai</b><div className="whitespace-pre-wrap">{str(x.rollback)}</div></div></div>}
                  {str(x.contact_info) && <div className="rd-callout info"><Phone size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Cần giúp đỡ? Liên hệ</b>{str(x.contact_info)}</div></div>}
                </>)}
              </section>)}
          </>)}

        {it.type === 'prompt' && <section>
          <PromptTool id={it.id} vars={vars} guide={similar(str(x.usage_guide), it.summary) || similar(str(x.usage_guide), it.title) ? '' : str(x.usage_guide)} exIn={str(x.example_input)} exOut={str(x.example_output)} limits={str(x.limitations)} /></section>}

        {it.type === 'sop' && !whole && <SopReader item={{ id: it.id, title: it.title, detail: it.detail, version: it.version, effective_date: it.effective_date, owner: it.owner, is_official: official, require_ack: !!it.require_ack }} field={field} autoRun={(field && sp.get('run') === '1') || sp.get('lam-theo') === '1'} startAt={Number(sp.get('buoc')) || undefined} openFlow={sp.get('so-do') === '1'} />}
        {content && !whole && !showOrig && it.type !== 'sop' && !(it.type !== 'article' && (similar(content, it.title) || similar(content, it.summary))) && <section>{(it.type === 'runbook' || it.type === 'prompt') && <h2 className="rd-h2 mb-3">{it.type === 'prompt' ? 'Nội dung câu lệnh gốc' : 'Chi tiết thêm'}</h2>}<Md checklist={{ docId: it.id, version: it.version?.number }}>{content}</Md></section>}
        {!content && !whole && !showOrig && it.type !== 'runbook' && it.type !== 'prompt' && it.type !== 'sop' && (atts.length || textOnly
          ? (<section className="flex flex-col gap-3">
            <div className="rd-callout info items-center flex-wrap"><Info size={22} className="shrink-0" /><span className="flex-1 min-w-[200px]">{textOnly ? 'Nội dung bài này nằm trong tệp đính kèm. Tệp gốc hiện chưa mở được, nhưng chữ đã đọc từ tệp vẫn còn ở dưới đây.' : 'Nội dung bài này nằm trong tệp đính kèm.'}</span><button className="rd-btn sm" onClick={() => void toggleWhole()}><BookOpenText size={17} />Đọc toàn bộ nội dung từ tệp</button></div>
            {cs?.preview && <div className="rd-card p-4 flex flex-col gap-2"><div className="text-[0.8em] font-bold tracking-wide text-muted">XEM TRƯỚC{cs.preview_from ? ` · ${niceFileName(cs.preview_from)}` : ''}</div><div className="whitespace-pre-wrap text-[0.95em] line-clamp-[10]">{cleanPreview(cs.preview)}</div></div>}
          </section>)
          : <div className="rd-callout warn"><Info size={22} className="shrink-0 mt-0.5" /><div><b className="block mb-1">Bài này chưa có nội dung</b>Bài không có chữ nào và không có tệp đọc được, nên chưa có gì để đọc hay đối chiếu.{friendlyName(it.owner?.name) ? <> Hãy nhờ <b>{friendlyName(it.owner?.name)}</b> bổ sung.</> : null}</div></div>)}

        {!field && <details className="rd-fold rd-info"><summary>Thông tin</summary>
          <dl>
            {friendlyName(it.owner?.name) && <><dt>Phụ trách</dt><dd>{friendlyName(it.owner?.name)}</dd></>}
            {it.updated_at && <><dt>Cập nhật</dt><dd>{friendlyDate(it.updated_at)}</dd></>}
            {it.version?.number != null && <><dt>Phiên bản</dt><dd>{it.version.number}</dd></>}
            {official && <><dt>Mức tin cậy</dt><dd>Bản chính thức</dd></>}
            {(it.tags?.length ?? 0) > 0 && <><dt>Chủ đề</dt><dd>{[...(it.tags || [])].sort((a, b) => (a.kind === 'category' ? 0 : 1) - (b.kind === 'category' ? 0 : 1)).map((tg, i) => (
              LIBRARY_BROWSE ? <button key={tg.id} type="button" onClick={() => nav(`/browse/tag/${tg.id}`)}>{tg.name}{i < (it.tags?.length ?? 0) - 1 ? ',' : ''}</button> : <span key={tg.id}>{tg.name}{i < (it.tags?.length ?? 0) - 1 ? ', ' : ''}</span>))}</dd></>}
          </dl></details>}
      </article>

      {!field && <ItemFeedbackBar itemId={it.id} status={it.status} className="rd" />}

      {related.length > 0 && !field && (
        <section className="flex flex-col gap-2">
          <h2 className="rd-h2">Có thể bạn cũng cần xem</h2>
          <div className="rd-card p-2 grid md:grid-cols-2 gap-x-2">{related.map((r) => <div key={r.id}><MiniRow id={r.id} title={r.title} type={r.type} />{r.why && <div className="text-[0.78em] text-muted -mt-1.5 pb-1.5 pl-[62px]">{r.why}</div>}</div>)}</div>
        </section>)}
    </div>)
}
