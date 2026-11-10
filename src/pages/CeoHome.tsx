// Trang chủ của Giám đốc trả lời một câu: tuần này tôi cần quyết gì.
// Thứ tự: lời chào, một dòng Bản tin tuần này (kèm số câu hỏi chờ trả lời và sự cố lặp lại), việc cần quyết, bốn con số kèm xu hướng, Cố vấn gọn, rồi một ô hỏi về tài liệu (ô hỏi duy nhất trên trang).
// Tình trạng hệ thống không hiện ở đây (đã có ở trang Admin); chỉ có một dòng cảnh báo khi hệ thống có lỗi thật.
import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BookCheck, Clock, HeartPulse, KeyRound, Megaphone, MessageCircleQuestion, Send, Upload } from 'lucide-react'
import { LocalFile, pickLocalFiles } from '../lib/api'
import { num } from '../lib/format'
import { can } from '../lib/permissions'
import { useSystemOverview, type Overview } from '../components/SystemHealth'
import MyPendingFiles from '../components/drive/MyPendingFiles'
import UploadDialog from '../components/drive/UploadDialog'
import { ChartSkeleton } from '../components/overview/charts'
import { BriefError, CeoFoot, CeoHead, CeoTile, Move, moneyShort, NoData, useBrief } from '../components/ceo/parts'
import { useDirectiveDialog } from '../components/ceo/DirectiveDialog'
import Advisor from '../components/ceo/Advisor'
import { WeeklyLine } from '../components/ceo/weekly/parts'
import type { Brief, DirectivePreset, Level } from '../components/ceo/types'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { toast } from '../store/ui'
import { greeting } from './Dashboard'
import { ACK_CHANGED, myPendingAcks, type PendingAck } from '../lib/docControl'

const LEVEL: Record<Level, string> = { high: 'Ưu tiên cao', medium: 'Nên xử lý', low: 'Theo dõi' }

function Decisions({ b, loading, onAssign }: { b: Brief | null; loading: boolean; onAssign: (p: DirectivePreset) => void }) {
  const rows = b?.decisions
  return (
    <section className="hm-sec ceo-dec-sec">
      <h2 className="hm-h">Việc cần quyết</h2>
      {!b && loading ? <div className="ceo-decisions" aria-hidden>{[0, 1, 2].map((i) => <ChartSkeleton key={i} height={150} />)}</div>
        : !rows ? <p className="ceo-none"><NoData /></p>
        : !rows.length ? <p className="ceo-none">{b?.key_people?.live_documents === 0 ? 'Kho chưa có tài liệu đã xuất bản nên chưa đủ dữ liệu để đề xuất.' : 'Tuần này chưa có việc cần quyết.'}</p>
        : (
          <div className="ceo-decisions">
            {rows.slice(0, 3).map((d) => (
              <article key={d.key} className={clsx('ceo-dec', d.level)}>
                <span className="ceo-dec-lv">{LEVEL[d.level]}</span>
                <h3>{d.title}</h3>
                <p>{d.why}</p>
                <div className="ceo-dec-act">
                  <button type="button" className="btn sm" onClick={() => onAssign(d.directive)}><Send size={14} />Giao việc</button>
                  <Link to={d.to} className="ov-link">Xem chi tiết</Link>
                </div>
              </article>))}
          </div>)}
    </section>)
}

/** Giờ tiết kiệm của kỳ trước, tính đúng như máy chủ (số câu × phút mỗi câu, làm tròn 1 chữ số). */
const prevHours = (b: Brief | null) => {
  const v = b?.value
  const q = v?.prev?.questions_answered
  return v && q != null ? Number(((q * v.assumptions.minutes_per_answer) / 60).toFixed(1)) : null
}

function Tiles({ b, loading }: { b: Brief | null; loading: boolean }) {
  const h = b?.health; const v = b?.value; const k = b?.key_people; const dr = b?.directives
  const risk = k && k.live_documents > 0 ? k.spaces_at_risk.length : null
  const ph = prevHours(b)
  const hoursBy = v?.hours_saved == null || ph == null ? null : Number((v.hours_saved - ph).toFixed(1))
  return (
    <div className="ceo-tiles">
      <CeoTile to="/suc-khoe" icon={<HeartPulse size={18} />} label="Sức khỏe tri thức" loading={loading}
        value={h?.score == null ? null : <>{num(h.score)}<small>/100</small></>} tone={h?.band === 'poor' ? 'bad' : h?.band === 'fair' ? 'warn' : undefined}
        note={h?.delta_7d == null ? (h?.score == null ? null : 'Chưa có số 7 ngày trước để so') : <Move by={h.delta_7d} text="điểm so với 7 ngày trước" />} />
      <CeoTile to="/gia-tri" icon={<Clock size={18} />} label={`Giờ tiết kiệm trong ${b?.days ?? 30} ngày`} basis="estimated" loading={loading}
        value={v?.hours_saved == null ? null : <>{num(v.hours_saved, 1)}<small> giờ</small></>}
        note={hoursBy != null ? <Move by={hoursBy} text="giờ so với kỳ trước" /> : v?.value_vnd == null ? null : `Tương đương ${moneyShort(v.value_vnd)}`} />
      <CeoTile to="/nguoi-chu-chot" icon={<KeyRound size={18} />} label="Lĩnh vực phụ thuộc một người" loading={loading}
        value={risk == null ? null : num(risk)} tone={risk ? 'bad' : undefined}
        note={risk == null ? null : risk ? 'Nghỉ một người là mất tài liệu' : 'Mỗi lĩnh vực có từ hai người giữ'} />
      <CeoTile to="/chi-dao" icon={<Megaphone size={18} />} label="Chỉ đạo đang mở" loading={loading}
        value={dr ? num(dr.open) : null} tone={dr?.overdue ? 'bad' : undefined}
        note={dr ? (dr.overdue ? <span className="ov-delta bad">{num(dr.overdue)} quá hạn</span> : `Xong ${num(dr.done_30d)} việc trong 30 ngày`) : null} />
    </div>)
}

/** Một dòng cảnh báo khi hệ thống có lỗi thật; ổn định hoặc chưa lấy được số thì không hiện gì. */
function SystemAlert({ data }: { data: Overview | null }) {
  if (!data) return null
  const issues = [
    data.server && !data.server.db_ok ? 'không đọc được dữ liệu' : '',
    data.ingest?.failed ? `${num(data.ingest.failed)} tệp đọc lỗi` : '',
    data.backlog?.incidents_unclaimed ? `${num(data.backlog.incidents_unclaimed)} sự cố chưa ai nhận` : '',
  ].filter(Boolean)
  if (!issues.length) return null
  return (
    <div className="ceo-alert" role="status">
      <AlertTriangle size={16} aria-hidden />
      <span>Hệ thống đang có vấn đề: {issues.join(', ')}.</span>
      <Link className="ov-link" to="/dieu-hanh">Xem chi tiết</Link>
    </div>)
}

/** Một dòng gọn "Cần xác nhận đã đọc: n" (Giám đốc là đối tượng của tài liệu kiểm soát Hạn chế); không có việc thì không hiện. */
function AcksLine() {
  const [rows, setRows] = useState<PendingAck[]>([])
  useEffect(() => {
    const load = () => myPendingAcks().then(setRows).catch(() => setRows([]))
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => window.removeEventListener(ACK_CHANGED, load)
  }, [])
  if (!rows.length) return null
  return (
    <Link to="/tasks" className="wk-line">
      <BookCheck size={17} aria-hidden />
      <b>Cần xác nhận đã đọc: {num(rows.length)}</b>
      <span className="truncate">{rows.slice(0, 2).map((r) => r.title).join(' · ')}{rows.length > 2 ? '…' : ''}</span>
      <em>Xem danh sách</em>
    </Link>)
}

/** Ô hỏi về tài liệu: mở trang Hỏi đáp và gửi câu hỏi, dùng chung hội thoại với trang đó. */
function AskBox() {
  const nav = useNavigate()
  const chat = useChat()
  const [q, setQ] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = q.trim()
    nav('/ai')
    if (text) void chat.ask(text)
    setQ('')
  }
  return (
    <form className="ov-ask ceo-ask" onSubmit={submit} role="search">
      <MessageCircleQuestion size={18} aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hỏi về tài liệu của công ty" aria-label="Hỏi về tài liệu của công ty" autoComplete="off" />
      <button type="submit" aria-label="Gửi câu hỏi"><Send size={16} /></button>
    </form>)
}

/** Một nút Tải lên nhỏ ở đầu trang (Giám đốc có quyền tải lên); loại tệp chọn trong hộp thoại. */
function UploadButton() {
  const [files, setFiles] = useState<LocalFile[] | null>(null)
  const pick = async () => {
    try { const f = await pickLocalFiles(); if (f.length) setFiles(f) } catch (e) { toast.error(e) }
  }
  return (
    <>
      <button type="button" className="ov-refresh" onClick={() => void pick()}><Upload size={15} aria-hidden />Tải lên</button>
      {files && <UploadDialog files={files} onClose={() => setFiles(null)} />}
    </>)
}

export default function CeoHome() {
  const user = useAuth((s) => s.user)!
  const [reloadKey, setReloadKey] = useState(0)
  const { brief, loading, error, reload } = useBrief(30)
  const sys = useSystemOverview(true, reloadKey)
  const dialog = useDirectiveDialog(() => void reload())
  const name = user.name.trim().split(/\s+/).slice(-1)[0] || user.name
  return (
    <div className="hm ov ceo">
      <CeoHead title={`${greeting()}, ${name}`} question="Việc cần bạn quyết và tình hình kho tri thức" at={brief?.generated_at} loading={loading}
        actions={can(user.role, 'upload') ? <UploadButton /> : null}
        onRefresh={() => { void reload(); setReloadKey((k) => k + 1) }} />
      <SystemAlert data={sys.data} />
      <WeeklyLine />
      <AcksLine />
      <div className="ov-mine"><MyPendingFiles /></div>
      <BriefError error={error} />
      <div className={clsx('ov-body', loading && brief && 'stale')} aria-busy={loading}>
        <Decisions b={brief} loading={loading} onAssign={dialog.open} />
        <Tiles b={brief} loading={loading} />
        <Advisor limit={2} more ask={false} />
        <AskBox />
        <CeoFoot />
      </div>
      {dialog.el}
    </div>)
}
