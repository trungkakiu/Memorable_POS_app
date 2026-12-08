import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowLeft, Check, CircleDashed, FilePlus2, Loader2, Microscope, Square, Trash2, UserCheck, XCircle } from 'lucide-react'
import { get } from '../lib/api'
import { dt } from '../lib/format'
import { actOnResearch, cancelResearch, deleteResearch, getResearch, isRunning, KIND_TEXT, listResearch, researchError, ResearchRecommendation, ResearchReport, ResearchSource, startResearch, STATUS_TEXT, STATUS_TONE } from '../lib/research'
import { confirmDialog, toast } from '../store/ui'
import { Empty, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'

const EXAMPLES = ['Vì sao tháng 10 có nhiều sự cố đóng gói?', 'Tổng hợp mọi quy định về an toàn thực phẩm của công ty', 'Những quy trình nào đang phụ thuộc vào một người duy nhất?']

/** Hỏi lại tiến độ mỗi 3 giây trong lúc báo cáo còn chạy. */
function useReport(id: number | null) {
  const [r, setR] = useState<ResearchReport | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(async () => {
    if (!id) { setR(null); return null }
    try { const x = await getResearch(id); setR(x); setErr(null); return x } catch (e) { setErr(researchError(e)); return null }
  }, [id])
  useEffect(() => {
    setR(null); setErr(null)
    if (!id) return
    let stop = false; let t: ReturnType<typeof setTimeout>
    const tick = async () => { const x = await load(); if (!stop && x && isRunning(x)) t = setTimeout(tick, 3000) }
    void tick()
    return () => { stop = true; clearTimeout(t) }
  }, [id, load])
  return { r, err, reload: load }
}

function Steps({ r }: { r: ResearchReport }) {
  return (
    <ol className="rs-steps" aria-label="Các bước nghiên cứu">
      {r.steps.map((s) => (
        <li key={s.key} className={clsx('rs-step', s.status)}>
          <span className="rs-dot" aria-hidden>
            {s.status === 'done' ? <Check size={14} /> : s.status === 'running' ? <Loader2 size={14} className="animate-spin" /> : s.status === 'failed' ? <XCircle size={14} /> : <CircleDashed size={14} />}
          </span>
          <span className="rs-step-t">{s.label}{s.detail && <small>{s.detail}</small>}</span>
        </li>))}
      {r.status === 'queued' && r.steps.length <= 1 && <li className="rs-step pending"><span className="rs-dot"><CircleDashed size={14} /></span><span className="rs-step-t">Các bước tiếp theo sẽ hiện sau khi lập kế hoạch</span></li>}
    </ol>)
}

function Chips({ refs, sources }: { refs: string[]; sources: ResearchSource[] }) {
  const nav = useNavigate()
  const by = new Map(sources.map((s) => [s.ref, s]))
  return (
    <span className="rs-chips">
      {refs.map((x) => {
        const s = by.get(x)
        return s?.link
          ? <button key={x} type="button" className="rs-chip" title={`${KIND_TEXT[s.kind]}: ${s.title}`} onClick={() => nav(s.link!)}>{x}</button>
          : <span key={x} className="rs-chip" title={s ? s.title : undefined}>{x}</span>
      })}
    </span>)
}

function People({ onPick }: { onPick: (id: number) => void }) {
  const [list, setList] = useState<{ id: number; name: string }[]>([])
  useEffect(() => { get<{ id: number; name: string }[]>('/executive/assignees').then(setList).catch(() => setList([])) }, [])
  return (
    <select className="select" defaultValue="" onChange={(e) => onPick(Number(e.target.value))} aria-label="Người nhận chỉ đạo">
      <option value="" disabled>Chọn người nhận</option>
      {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>)
}

const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)

function Recommendation({ r, i, rec }: { r: ResearchReport; i: number; rec: ResearchRecommendation }) {
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ link: string | null } | null>(null)
  const [who, setWho] = useState(0)
  const [due, setDue] = useState(inDays(7))
  async function go() {
    setBusy(true)
    try {
      const a = await actOnResearch(r.id, { index: i, ...(rec.kind === 'directive' ? { assignee_id: who, due_date: due } : {}) })
      setDone({ link: a.status === 'done' ? a.link : '/ai-de-xuat' })
      toast.ok(rec.kind === 'directive' ? 'Đã gửi đề xuất giao chỉ đạo. Bạn đồng ý ở mục Việc AI đề xuất.' : 'Đã soạn tài liệu nháp cho bạn.')
    } catch (e) { toast.error(researchError(e)) } finally { setBusy(false) }
  }
  return (
    <li className="rs-rec">
      <div className="rs-rec-h"><b>{rec.title}</b><Chips refs={rec.evidence} sources={r.sources} /></div>
      {rec.detail && <p>{rec.detail}</p>}
      {rec.can_act && !done && rec.kind === 'draft' && <button className="btn outline" disabled={busy} onClick={() => void go()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <FilePlus2 size={15} />}Soạn thành tài liệu nháp</button>}
      {rec.can_act && !done && rec.kind === 'directive' && (
        <div className="rs-act">
          <People onPick={setWho} />
          <input type="date" className="input" value={due} min={inDays(0)} onChange={(e) => setDue(e.target.value)} aria-label="Hạn hoàn thành" />
          <button className="btn outline" disabled={busy || !who || !due} onClick={() => void go()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <UserCheck size={15} />}Đề xuất giao chỉ đạo</button>
        </div>)}
      {done && <div className="rs-done"><Check size={15} />Đã gửi.{done.link && <button className="aa-link" onClick={() => nav(done.link!)}>Xem</button>}</div>}
    </li>)
}

export function ReportView({ r }: { r: ResearchReport }) {
  const nav = useNavigate()
  const rep = r.report
  return (
    <div className="rs-report">
      {rep && <>
        <section><h3>Tóm tắt</h3><p>{rep.summary}</p></section>
        {rep.findings.length > 0 && <section><h3>Phát hiện</h3>
          <ol className="rs-findings">{rep.findings.map((f, i) => <li key={i}><div className="rs-find-h"><b>{f.title}</b><Chips refs={f.evidence} sources={r.sources} /></div><p>{f.detail}</p></li>)}</ol></section>}
        {r.sources.length > 0 && <section><h3>Bằng chứng</h3>
          <ul className="rs-sources">{r.sources.map((s) => (
            <li key={s.ref}><span className="rs-chip static">{s.ref}</span><span className="rs-kind">{KIND_TEXT[s.kind]}</span>
              {s.link ? <button className="aa-link" onClick={() => nav(s.link!)}>{s.title}</button> : <span>{s.title}</span>}</li>))}</ul></section>}
        {rep.recommendations.length > 0 && <section><h3>Đề xuất</h3>
          <ul className="rs-recs">{rep.recommendations.map((x, i) => <Recommendation key={`${r.id}-${i}`} r={r} i={i} rec={x} />)}</ul></section>}
        {rep.gaps && <section><h3>Chưa trả lời được</h3><p>{rep.gaps}</p></section>}
        <p className="rs-foot">AI viết từ các nguồn ở trên, chỉ gồm thứ bạn được xem. Hãy mở nguồn để kiểm tra trước khi quyết định. Chi phí lượt này: {r.cost_usd.toFixed(3)} USD.</p>
      </>}
    </div>)
}

function Detail({ id, onBack, onChanged }: { id: number; onBack: () => void; onChanged: () => void }) {
  const { r, err, reload } = useReport(id)
  const [busy, setBusy] = useState(false)
  const prev = useRef<string | undefined>(undefined)
  useEffect(() => { if (r && prev.current && prev.current !== r.status) onChanged(); prev.current = r?.status }, [r?.status]) // eslint-disable-line
  if (err && !r) return <div className="flex flex-col gap-3"><button className="btn ghost self-start" onClick={onBack}><ArrowLeft size={15} />Quay lại</button><ErrorBox error={err} onRetry={() => void reload()} /></div>
  if (!r) return <Loading />
  return (
    <div className="rs-detail">
      <div className="rs-detail-top">
        <button className="btn ghost" onClick={onBack}><ArrowLeft size={15} />Quay lại</button>
        <Pill tone={STATUS_TONE[r.status]}>{STATUS_TEXT[r.status]}</Pill>
        {isRunning(r) && <button className="btn outline" disabled={busy} onClick={async () => { setBusy(true); try { await cancelResearch(r.id); await reload() } catch (e) { toast.error(researchError(e)) } finally { setBusy(false) } }}><Square size={14} />Dừng</button>}
      </div>
      <h2 className="rs-title">{r.title || r.question}</h2>
      <p className="rs-q">“{r.question}”</p>
      {isRunning(r) && <div className="rs-wait" role="status"><Loader2 size={16} className="animate-spin" />Đang nghiên cứu, thường mất vài phút. Bạn có thể rời trang, xong sẽ có thông báo.</div>}
      <Steps r={r} />
      {r.status === 'failed' && <div className="aa-err">{r.error || 'Không viết được báo cáo.'}</div>}
      {r.status === 'done' && <ReportView r={r} />}
    </div>)
}

export default function ResearchPage() {
  const [sp, setSp] = useSearchParams()
  const openId = Number(sp.get('id')) || null
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [list, setList] = useState<ResearchReport[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const reload = useCallback(async () => { try { setList(await listResearch()); setErr(null) } catch (e) { setErr(researchError(e)) } }, [])
  useEffect(() => { void reload() }, [reload])
  const running = useMemo(() => (list || []).some(isRunning), [list])
  useEffect(() => { if (!running || openId) return; const t = setInterval(() => void reload(), 4000); return () => clearInterval(t) }, [running, openId, reload])

  async function start() {
    setBusy(true)
    try { const r = await startResearch(q.trim()); setQ(''); await reload(); setSp({ id: String(r.id) }) } catch (e) { toast.error(researchError(e)) } finally { setBusy(false) }
  }
  async function remove(r: ResearchReport) {
    if (!(await confirmDialog('Xóa báo cáo này?', 'Báo cáo bị xóa sẽ không khôi phục được.', { danger: true, okText: 'Xóa' }))) return
    try { await deleteResearch(r.id); await reload() } catch (e) { toast.error(researchError(e)) }
  }

  return (
    <div className="rs-page">
      <PageHeader title="Nghiên cứu sâu" subtitle="Đặt một câu hỏi lớn. Hệ thống lập kế hoạch, tìm trong tài liệu, kiến thức, sự cố và số liệu rồi viết báo cáo một trang, mỗi ý có nguồn." />
      {openId ? <Detail id={openId} onBack={() => setSp({})} onChanged={() => void reload()} /> : <>
        <section className="rs-ask">
          <label htmlFor="rs-q" className="rs-label">Câu hỏi cần nghiên cứu</label>
          <textarea id="rs-q" className="textarea" rows={3} maxLength={600} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ví dụ: Vì sao tháng 10 có nhiều sự cố đóng gói?" />
          <div className="rs-eg">{EXAMPLES.map((t) => <button key={t} type="button" onClick={() => setQ(t)}>{t}</button>)}</div>
          <div className="rs-ask-row">
            <button className="btn" disabled={busy || running || q.trim().length < 10} onClick={() => void start()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Microscope size={15} />}Bắt đầu nghiên cứu</button>
            <span className="rs-hint">{running ? 'Bạn đang có một báo cáo chạy dở. Mở nó ở danh sách bên dưới.' : 'Mất vài phút. Chỉ dùng tài liệu bạn được xem; mục Hạn chế không gửi cho AI.'}</span>
          </div>
        </section>
        <section className="rs-list">
          <h2 className="rs-h2">Báo cáo của tôi</h2>
          <ErrorBox error={err} onRetry={() => void reload()} />
          {!list && !err && <Loading />}
          {list && list.length === 0 && <Empty text="Chưa có báo cáo nào. Đặt câu hỏi đầu tiên ở trên." />}
          <ul>
            {(list || []).map((r) => (
              <li key={r.id} className="rs-row">
                <button type="button" className="rs-row-main" onClick={() => setSp({ id: String(r.id) })}>
                  <b>{r.title || r.question}</b>
                  <small>{dt(r.created_at)}{isRunning(r) ? ` · ${r.progress}%` : ''}</small>
                </button>
                <Pill sm tone={STATUS_TONE[r.status]}>{STATUS_TEXT[r.status]}</Pill>
                {!isRunning(r) && <button className="btn ghost icon" aria-label="Xóa báo cáo" onClick={() => void remove(r)}><Trash2 size={15} /></button>}
              </li>))}
          </ul>
        </section>
      </>}
    </div>)
}
