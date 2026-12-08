import { ReactNode, useEffect, useRef, useState } from 'react'
import { INCIDENTS_ENABLED } from '../lib/releaseStage'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, Search, Bell, BellOff, BookCheck, Volume2, VolumeX, X, CalendarClock, CheckCheck, CheckCircle2, ClipboardCheck, FileText, GitCompare, GraduationCap, Lock, Megaphone, MessagesSquare, Newspaper, NotebookPen, Route as RouteIcon, ShieldCheck, Siren, Sparkles, Undo2, UserCheck, Wallet } from 'lucide-react'
import { post, useGet } from '../lib/api'
import { dt, noticeLink, noticeText, noticeType } from '../lib/format'
import { ago } from '../lib/incident'
import type { Notice } from '../lib/types'
import { itemIdOf, useNotices } from '../store/notices'
import { useIsField } from '../lib/persona'
import { useFieldWords } from '../lib/fieldWords'
import { captureIdOf } from './capture/api'
import { ACK_CHANGED, myPendingAcks } from '../lib/docControl'
import { toast } from '../store/ui'
import { ErrorBox, Loading, Pager } from './shared'
import { isoWeekOf } from './ceo/weekly/types'
import { startRealtime, useLive } from '../lib/realtime'
import { chime, setSoundOn, soundOn } from '../lib/chime'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { Empty, PageHeader } from './ui'

// Biểu tượng và màu theo loại thông báo: nhìn là biết việc gì cần làm, không phải đọc hết
type Tone = 'ok' | 'warn' | 'bad' | 'info'
const META: Record<string, { icon: ReactNode; tone: Tone }> = {
  review_requested: { icon: <ClipboardCheck size={17} />, tone: 'warn' },
  item_approved: { icon: <CheckCircle2 size={17} />, tone: 'ok' },
  item_returned: { icon: <Undo2 size={17} />, tone: 'bad' },
  item_rejected: { icon: <Undo2 size={17} />, tone: 'bad' },
  review_due: { icon: <CalendarClock size={17} />, tone: 'warn' },
  review_overdue: { icon: <AlertTriangle size={17} />, tone: 'bad' },
  review_escalation: { icon: <AlertTriangle size={17} />, tone: 'bad' },
  conflict_detected: { icon: <GitCompare size={17} />, tone: 'warn' },
  text_review: { icon: <FileText size={17} />, tone: 'info' },
  official_source: { icon: <ShieldCheck size={17} />, tone: 'ok' },
  account_pending: { icon: <UserCheck size={17} />, tone: 'warn' },
  exec_incident_critical: { icon: <Siren size={17} />, tone: 'bad' },
  exec_ai_budget: { icon: <Wallet size={17} />, tone: 'warn' },
  ai_provider_paused: { icon: <Wallet size={17} />, tone: 'bad' },
  exec_review_overdue: { icon: <ClipboardCheck size={17} />, tone: 'warn' },
  exec_incident_unclaimed: { icon: <Siren size={17} />, tone: 'warn' },
  exec_read_errors: { icon: <FileText size={17} />, tone: 'warn' },
  admin_ai_budget: { icon: <Wallet size={17} />, tone: 'warn' },
  admin_ai_errors: { icon: <AlertTriangle size={17} />, tone: 'bad' },
  admin_queue_stuck: { icon: <FileText size={17} />, tone: 'bad' },
  admin_keys: { icon: <ShieldCheck size={17} />, tone: 'warn' },
  access_review_open: { icon: <ClipboardCheck size={17} />, tone: 'warn' },
  access_review_overdue: { icon: <ClipboardCheck size={17} />, tone: 'bad' },
  stale_doc_ask: { icon: <FileText size={17} />, tone: 'warn' },
  stale_doc_archived: { icon: <FileText size={17} />, tone: 'info' },
  stale_doc_suggest: { icon: <FileText size={17} />, tone: 'info' },
  admin_integration: { icon: <AlertTriangle size={17} />, tone: 'bad' },
  login_anomaly_new_ip: { icon: <ShieldCheck size={17} />, tone: 'bad' },
  login_anomaly_off_hours: { icon: <ShieldCheck size={17} />, tone: 'warn' },
  login_anomaly_many_accounts: { icon: <ShieldCheck size={17} />, tone: 'bad' },
  login_suspicious: { icon: <ShieldCheck size={17} />, tone: 'bad' },
  exec_weekly_digest: { icon: <Newspaper size={17} />, tone: 'info' },
  directive_assigned: { icon: <Megaphone size={17} />, tone: 'warn' },
  directive_done: { icon: <CheckCircle2 size={17} />, tone: 'ok' },
  exec_directive_overdue: { icon: <Megaphone size={17} />, tone: 'bad' },
  knowledge_access_request: { icon: <GraduationCap size={17} />, tone: 'warn' },
  knowledge_access_approved: { icon: <GraduationCap size={17} />, tone: 'ok' },
  knowledge_access_rejected: { icon: <Lock size={17} />, tone: 'info' },
  item_access_request: { icon: <GraduationCap size={17} />, tone: 'warn' },
  item_access_approved: { icon: <GraduationCap size={17} />, tone: 'ok' },
  item_access_rejected: { icon: <Lock size={17} />, tone: 'info' },
  answer_conflict: { icon: <AlertTriangle size={17} />, tone: 'warn' },
  exec_advisor_proposals: { icon: <Sparkles size={17} />, tone: 'info' },
  capture_assigned: { icon: <NotebookPen size={17} />, tone: 'warn' },
  capture_answered: { icon: <NotebookPen size={17} />, tone: 'ok' },
  capture_drafted: { icon: <FileText size={17} />, tone: 'ok' },
  knowledge_gap_daily: { icon: <MessagesSquare size={17} />, tone: 'warn' },
  knowledge_gap_hot: { icon: <MessagesSquare size={17} />, tone: 'bad' },
  knowledge_gap_assigned: { icon: <MessagesSquare size={17} />, tone: 'warn' },
  knowledge_gap_answered: { icon: <MessagesSquare size={17} />, tone: 'ok' },
  knowledge_gap_available: { icon: <BookCheck size={17} />, tone: 'ok' },
  knowledge_gap_answer_done: { icon: <MessagesSquare size={17} />, tone: 'ok' },
  knowledge_question_assigned: { icon: <MessagesSquare size={17} />, tone: 'warn' },
  knowledge_question_answered: { icon: <MessagesSquare size={17} />, tone: 'ok' },
  knowledge_question_closed: { icon: <MessagesSquare size={17} />, tone: 'info' },
  item_ack_required: { icon: <BookCheck size={17} />, tone: 'warn' },
  incident_followup: { icon: <Siren size={17} />, tone: 'warn' },
  onboarding_assigned: { icon: <RouteIcon size={17} />, tone: 'warn' },
  onboarding_completed: { icon: <RouteIcon size={17} />, tone: 'ok' },
  agent_knowledge: { icon: <BookCheck size={17} />, tone: 'warn' },
}
const meta = (t: string) => META[t] || { icon: <Bell size={17} />, tone: 'info' as Tone }

// Thông báo cho lãnh đạo: đích đều mở được với Giám đốc
const EXEC_TARGET: Record<string, (id: number | null) => string> = {
  exec_incident_critical: (id) => (id ? `/incidents?open=${id}` : '/incidents'),
  exec_ai_budget: () => '/reports?tab=ai',
  ai_provider_paused: () => '/reports?tab=ai',
  exec_review_overdue: () => '/dieu-hanh?open=pending',
  exec_incident_unclaimed: () => '/incidents',
  exec_read_errors: () => '/dieu-hanh?open=read_errors',
  // Cảnh báo cho quản trị viên: mở đúng chỗ xử lý
  admin_ai_budget: () => '/reports?tab=ai',
  admin_ai_errors: () => '/?open=ai_errors',
  admin_queue_stuck: () => '/knowledge',
  admin_keys: () => '/trung-tam-agent',
  exec_weekly_digest: () => '/ban-tin',
}

/** Loại thông báo có nút "Điều tra": liên kết nằm cuối nội dung dạng ⟦/đường-dẫn⟧ (xem services/system/adminAlerts.js bên máy chủ) */
const INVESTIGATE_TYPES = ['login_anomaly_new_ip', 'login_anomaly_off_hours', 'login_anomaly_many_accounts', 'admin_integration']

const DIRECTIVE_NOTICE = ['directive_assigned', 'directive_done', 'exec_directive_overdue']

/** Thông báo đã gộp: các thông báo giống hệt nhau (cùng loại, cùng nội dung, trong 24 giờ) hiện thành một dòng "×N" */
type Grouped = Notice & { count?: number; unreadIds?: number[] }
const DAY_MS = 24 * 3600 * 1000
export function groupNotices(list: Notice[]): Grouped[] {
  const out: Grouped[] = []
  const byKey = new Map<string, Grouped[]>()
  for (const x of list) {
    if (!INCIDENTS_ENABLED && /incident/.test(x.type)) continue // Sự cố đang ẩn (lib/releaseStage.ts)
    const key = `${x.type}|${noticeText(x.content, true).toLowerCase()}`
    const t = new Date(x.created_at).getTime()
    const near = (byKey.get(key) || []).find((g) => Math.abs(new Date(g.created_at).getTime() - t) <= DAY_MS)
    if (near) {
      near.count = (near.count || 1) + 1
      if (x.status === 'unread') { near.status = 'unread'; near.unreadIds = [...(near.unreadIds || []), x.id] }
    } else {
      const g: Grouped = { ...x, count: 1, unreadIds: x.status === 'unread' ? [x.id] : [] }
      out.push(g); byKey.set(key, [...(byKey.get(key) || []), g])
    }
  }
  return out
}

/** Mở một thông báo: đánh dấu đã đọc rồi đi tới bài liên quan (nếu có) */
function useOpenNotice(after?: () => void, reader?: boolean) {
  const nav = useNavigate()
  const field = useIsField()
  const refresh = useNotices((s) => s.refresh)
  return async (x: Grouped, to?: () => void) => {
    if (x.status === 'unread') { await Promise.all((x.unreadIds?.length ? x.unreadIds : [x.id]).map((id) => post(`/notifications/${id}/read`).catch(() => undefined))); void refresh(); after?.() }
    if (x.type === 'account_pending' || x.type === 'knowledge_access_request' || x.type === 'item_access_request') { to?.(); nav('/users'); return }
    if (x.type === 'answer_conflict') { const l = noticeLink(x.content); if (l) { to?.(); nav(l); return } }
    // Giao diện Văn phòng và Sản xuất chuyển /connection về mục Trợ lý của tôi của mình
    if (x.type === 'knowledge_access_approved' || x.type === 'knowledge_access_rejected') { to?.(); nav('/connection'); return }
    // Rà soát định kỳ: chủ tài liệu chọn Giữ / Lưu trữ; quản trị mở trang Rà soát định kỳ
    if (x.type === 'stale_doc_ask' || x.type === 'stale_doc_archived' || x.type === 'access_review_open' || x.type === 'access_review_overdue' || x.type === 'stale_doc_suggest') { to?.(); nav(noticeLink(x.content) ?? '/ra-soat-dinh-ky'); return }
    // Agent Tri thức nhắc: liên kết nằm cuối nội dung (tài liệu, hàng chờ duyệt hoặc Hỏi người biết)
    if (x.type === 'agent_knowledge') { const l = noticeLink(x.content); if (l) { to?.(); nav(l); return } }
    // Phiếu tháng HCNS: liên kết ⟦/phieu-thang⟧ cuối nội dung
    if (x.type === 'agent_case') { const l = noticeLink(x.content); if (l) { to?.(); nav(l); return } }
    if (x.type === 'exec_admin_request') { to?.(); nav(noticeLink(x.content) ?? '/dieu-hanh'); return }
    if (x.type === 'exec_advisor_proposals') { to?.(); nav('/luong-tri-thuc'); return }
    // Thông báo thứ Hai: mở đúng bản tin của tuần gửi thông báo (tuần theo giờ Việt Nam)
    if (x.type === 'exec_weekly_digest') { to?.(); nav(`/ban-tin?tuan=${isoWeekOf(x.created_at)}`); return }
    // Hỏi người biết: người được giao trả lời ở trang Câu hỏi chờ trả lời; người hỏi đọc câu trả lời ở danh sách của mình
    // Việc theo dõi sau sự cố là một việc trong bảng Chỉ đạo: mở trang Chỉ đạo, nơi người được giao bấm "Đã xong" (cả ba giao diện có /chi-dao)
    if (x.type === 'incident_followup') { to?.(); nav('/chi-dao'); return }
    // Lộ trình nhân viên mới: người học mở Lộ trình của tôi (mọi giao diện); người giao xem tiến độ
    if (x.type === 'onboarding_assigned') { to?.(); nav('/lo-trinh'); return }
    if (x.type === 'onboarding_completed') { to?.(); nav('/lo-trinh-nhan-vien'); return }
    // Rút tri thức: mở đúng phiên (cả ba giao diện có trang /rut-tri-thuc/:id; phiên đã soạn có nút "Mở tài liệu")
    if (x.type === 'capture_assigned' || x.type === 'capture_answered' || x.type === 'capture_drafted') {
      const sid = captureIdOf(x.content)
      to?.(); nav(sid ? `/rut-tri-thuc/${sid}` : '/rut-tri-thuc'); return
    }
    if (x.type === 'knowledge_gap_assigned' || x.type === 'knowledge_gap_answered' || x.type === 'knowledge_gap_available' || x.type === 'knowledge_gap_answer_done') { const l = noticeLink(x.content); if (l) { to?.(); nav(l); return } }
    if (x.type === 'knowledge_gap_daily' || x.type === 'knowledge_gap_hot') { to?.(); nav('/cau-hoi-chua-co-dap-an'); return }
    if (x.type === 'knowledge_question_assigned') { to?.(); nav(reader ? '/' : '/hoi-nguoi-biet'); return }
    if (x.type === 'knowledge_question_answered' || x.type === 'knowledge_question_closed') { to?.(); nav(!reader ? '/hoi-nguoi-biet?tab=mine' : field ? '/tro-ly' : '/me?tab=questions'); return }
    // Việc AI đề xuất chờ duyệt: cả ba giao diện có trang /ai-de-xuat
    if (x.type === 'research_done') { to?.(); nav('/nghien-cuu'); return }
    if (x.type === 'ai_action_pending') { to?.(); nav('/ai-de-xuat'); return }
    if (DIRECTIVE_NOTICE.includes(x.type)) { to?.(); nav('/chi-dao'); return }
    // Cảnh báo cho quản trị viên có đính kèm liên kết điều tra ⟦/đường-dẫn⟧: mở thẳng nhật ký đã lọc sẵn
    if (INVESTIGATE_TYPES.includes(x.type)) { const to2 = noticeLink(x.content); if (to2) { to?.(); nav(to2); return } }
    const id = itemIdOf(x.content)
    if (EXEC_TARGET[x.type]) { to?.(); nav(EXEC_TARGET[x.type](id)); return }
    if (id) { to?.(); nav(`/items/${id}`) }
  }
}

/** Mã các tài liệu mình còn chưa đọc (null = chưa biết). Dùng để thông báo "cần đọc" của tài liệu đã đọc hiện là đã xong. */
function usePendingAckIds(): Set<number> | null {
  const [ids, setIds] = useState<Set<number> | null>(null)
  useEffect(() => {
    let off = false
    const load = () => myPendingAcks().then((r) => { if (!off) setIds(new Set(r.map((a) => a.id))) }).catch(() => undefined)
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => { off = true; window.removeEventListener(ACK_CHANGED, load) }
  }, [])
  return ids
}
/** Thông báo "cần đọc" mà tài liệu đã được đọc (không còn trong danh sách chờ). */
const ackDone = (x: Notice, pending: Set<number> | null) => {
  if (x.type !== 'item_ack_required' || !pending) return false
  const id = itemIdOf(x.content)
  return !!id && !pending.has(id)
}
/** Tự đánh dấu đã đọc các thông báo ký-đọc đã xong để chuông không còn số treo mãi. */
function useSettleAckNotices(list: Notice[], pending: Set<number> | null) {
  const done = useRef(new Set<number>())
  const refresh = useNotices((s) => s.refresh)
  useEffect(() => {
    const todo = list.filter((x) => x.status === 'unread' && ackDone(x, pending) && !done.current.has(x.id))
    if (!todo.length) return
    todo.forEach((x) => done.current.add(x.id))
    void Promise.all(todo.map((x) => post(`/notifications/${x.id}/read`).catch(() => undefined))).then(() => refresh())
  }, [list, pending]) // eslint-disable-line react-hooks/exhaustive-deps
}

function NoticeRow({ x, onOpen, plain, pending }: { x: Grouped; onOpen: (x: Grouped) => void; plain?: boolean; pending?: Set<number> | null }) {
  const fw = useFieldWords()
  const nav = useNavigate()
  // T6: "Đã có hướng dẫn về “câu cũ”": nút phụ Hỏi lại câu cũ để trợ lý trả lời theo tài liệu mới
  const oldQ = x.type === 'knowledge_gap_available' ? /“(.+?)”/.exec(x.content)?.[1] : undefined
  const askAgain = (e: React.SyntheticEvent) => { e.stopPropagation(); if (!oldQ) return; if (x.status === 'unread') void post(`/notifications/${x.id}/read`).catch(() => undefined); nav('/'); setTimeout(() => void useChat.getState().ask(oldQ.replace(/…$/, '')), 300) }
  const done = ackDone(x, pending ?? null)
  const m = done ? { icon: <CheckCircle2 size={17} />, tone: 'ok' as Tone } : meta(x.type)
  const unread = x.status === 'unread' && !done
  return (
    <button type="button" className={clsx('nt-row', unread && 'unread', done && 'opacity-80')} onClick={() => onOpen(x)}>
      <span className={clsx('nt-ico', m.tone)}>{m.icon}</span>
      <span className="nt-body"><b>{done ? 'Đã đọc' : fw(noticeType(x.type))}{(x.count || 1) > 1 && <span className="nt-count" title={`${x.count} thông báo giống nhau`}>×{x.count}</span>}</b><span className="nt-msg">{done ? (() => { const t = /[“"](.+?)[”"]/.exec(x.content)?.[1]; return t ? `Bạn đã đọc “${t}”.` : 'Bạn đã đọc tài liệu này.' })() : fw(noticeText(x.content, plain))}</span><small title={dt(x.created_at)}>{ago(x.created_at)}</small>{INVESTIGATE_TYPES.includes(x.type) && noticeLink(x.content) && <span className="nt-inv"><Search size={13} aria-hidden />Điều tra</span>}{oldQ && <span role="button" tabIndex={0} className="nt-inv" style={{ minHeight: 44 }} onClick={askAgain} onKeyDown={(e) => { if (e.key === 'Enter') askAgain(e) }}><Search size={13} aria-hidden />Hỏi lại câu cũ</span>}</span>
      {unread && <i className="nt-dot" aria-label="Chưa đọc" />}
    </button>)
}

/** Chuông thông báo: số chưa đọc và hộp xem nhanh 8 thông báo mới nhất. `reader` = giao diện người dùng (nút to), `allPath` = trang đầy đủ. */
export function NotificationBell({ reader, allPath }: { reader?: boolean; allPath: string }) {
  const n = useNotices()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const openNotice = useOpenNotice(undefined, reader)
  const pendingAcks = usePendingAckIds()
  useSettleAckNotices(n.items, pendingAcks)
  useEffect(() => {
    if (!open) return
    void n.refresh()
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', h); window.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); window.removeEventListener('keydown', k) }
  }, [open]) // eslint-disable-line
  const readAll = async () => { await post('/notifications/read-all').catch(() => undefined); void n.refresh() }
  // Huy hiệu ngắn để không lấn chuông; số đầy đủ nằm trong nhãn đọc màn hình
  const badge = n.unread > 0 ? (n.unread > 9 ? '9+' : String(n.unread)) : null
  return (
    <div className="nt-wrap" ref={box}>
      {reader ? (
        <button className="rd-btn secondary sm nt-bellbtn" onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open} aria-label={`Thông báo${badge ? `, ${badge} chưa đọc` : ''}`}>
          <Bell size={19} />{badge && <span className="nt-badge">{badge}</span>}
        </button>
      ) : (
        <button className="icon-btn" title="Thông báo" onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open} aria-label={n.unread > 0 ? `Thông báo, ${n.unread} chưa đọc` : 'Thông báo'}>
          <Bell size={21} />{badge && <span className="dot">{badge}</span>}
        </button>)}
      {open && (
        <div className="nt-pop" role="dialog" aria-label="Thông báo">
          <div className="nt-head"><b>Thông báo</b><SoundToggle />{n.unread > 0 && <button type="button" onClick={() => void readAll()}><CheckCheck size={14} />Đánh dấu đã đọc tất cả</button>}</div>
          <div className="nt-scroll">
            {n.items.length === 0
              ? <div className="nt-none"><BellOff size={26} />Chưa có thông báo nào</div>
              : groupNotices(n.items).slice(0, 8).map((x) => <NoticeRow key={x.id} x={x} plain={reader} pending={pendingAcks} onOpen={(y) => void openNotice(y, () => setOpen(false))} />)}
          </div>
          <button type="button" className="nt-foot" onClick={() => { setOpen(false); nav(allPath) }}>Xem tất cả thông báo</button>
        </div>)}
    </div>)
}

/** Bật/tắt tiếng báo thông báo mới (lưu ở máy này). Bật lại thì phát thử một tiếng. */
function SoundToggle() {
  const [on, setOn] = useState(soundOn())
  return (
    <button type="button" className="nt-sound" aria-pressed={on} title={on ? 'Đang bật tiếng báo, bấm để tắt' : 'Đang tắt tiếng báo, bấm để bật'}
      onClick={() => { const v = !on; setSoundOn(v); setOn(v); if (v) chime(true) }}>
      {on ? <Volume2 size={14} /> : <VolumeX size={14} />}{on ? 'Tiếng: bật' : 'Tiếng: tắt'}
    </button>)
}

const TOAST_MS = 8000
/** Một toast thông báo: tự ẩn sau 8 giây (dừng đếm khi rê chuột), bấm vào mở đúng việc. */
function LiveToast({ x, plain, onOpen }: { x: Notice & { key: number }; plain: boolean; onOpen: (x: Notice) => void }) {
  const dismiss = useLive((s) => s.dismiss)
  const [hover, setHover] = useState(false)
  useEffect(() => {
    if (hover) return
    const t = setTimeout(() => dismiss(x.key), TOAST_MS)
    return () => clearTimeout(t)
  }, [hover, x.key, dismiss])
  const fw = useFieldWords()
  const m = meta(x.type)
  return (
    <div className={clsx('lt-card', m.tone)} role="status" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" className="lt-main" onClick={() => { dismiss(x.key); onOpen(x) }}>
        <span className={clsx('nt-ico', m.tone)}>{m.icon}</span>
        <span className="lt-body"><b>{fw(noticeType(x.type))}</b><span>{fw(noticeText(x.content, plain))}</span></span>
      </button>
      <button type="button" className="lt-x" aria-label="Đóng thông báo" onClick={() => dismiss(x.key)}><X size={16} /></button>
      {!hover && <i className="lt-bar" style={{ animationDuration: `${TOAST_MS}ms` }} aria-hidden />}
    </div>)
}

/** Thông báo realtime: mở luồng khi đã đăng nhập, hiện toast nổi ở góc màn hình (kèm tiếng). Đặt một lần trong HashRouter. */
export function LiveNotices() {
  const user = useAuth((s) => s.user)
  const toasts = useLive((s) => s.toasts)
  const role = user?.role
  const reader = !!role && !['admin', 'moderator', 'ceo', 'sponsor'].includes(role)
  const openNotice = useOpenNotice(undefined, reader)
  useEffect(() => { if (user) return startRealtime() }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!toasts.length) return null
  return (
    <div className="lt-stack" aria-live="polite" aria-label="Thông báo mới">
      {toasts.filter((x) => INCIDENTS_ENABLED || !/incident/.test(x.type)).map((x) => <LiveToast key={x.key} x={x} plain={reader} onOpen={(y) => void openNotice(y)} />)}
    </div>)
}

const dayLabel = (iso: string) => {
  const d = new Date(iso)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  return same(d, new Date()) ? 'Hôm nay' : same(d, new Date(Date.now() - 86400000)) ? 'Hôm qua' : 'Trước đó'
}
const TABS: { v: '' | 'unread' | 'read'; l: string }[] = [{ v: '', l: 'Tất cả' }, { v: 'unread', l: 'Chưa đọc' }, { v: 'read', l: 'Đã đọc' }]

/** Trang thông báo đầy đủ, dùng chung cho quản lý (`/notifications`) và người dùng (`/thong-bao`) */
export function NotificationsPage({ reader }: { reader?: boolean }) {
  const n = useNotices()
  const [status, setStatus] = useState<'' | 'unread' | 'read'>('')
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useGet<{ notifications: Notice[]; unread: number; total: number; page: number; pages: number }>('/notifications', { page, limit: 20, status: status || undefined })
  const openNotice = useOpenNotice(reload, reader)
  const pendingAcks = usePendingAckIds()
  useSettleAckNotices(data?.notifications || [], pendingAcks)
  const [busy, setBusy] = useState(false)
  async function readAll() {
    setBusy(true)
    try { const r = await post<{ updated: number }>('/notifications/read-all'); toast.ok(`Đã đánh dấu ${r?.updated ?? 0} thông báo đã đọc`); void n.refresh(); reload() } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  const groups: [string, Notice[]][] = []
  for (const x of data?.notifications || []) {
    const k = dayLabel(x.created_at)
    const g = groups.find(([l]) => l === k)
    if (g) g[1].push(x); else groups.push([k, [x]])
  }
  const unread = data?.unread ?? n.unread
  const readAllBtn = unread > 0 && <button className={reader ? 'rd-btn sm' : 'btn'} disabled={busy} onClick={() => void readAll()}><CheckCheck size={reader ? 17 : 15} />Đánh dấu đã đọc tất cả</button>
  const tabs = (
    <div className="page-tabs" role="tablist">
      {TABS.map((t) => <button key={t.v} role="tab" aria-selected={status === t.v} className={clsx(status === t.v && 'on')} onClick={() => { setStatus(t.v); setPage(1) }}>{t.l}{t.v === 'unread' && unread > 0 ? <b>{unread}</b> : null}</button>)}
    </div>)
  return (
    <div className={clsx('flex flex-col gap-4 max-w-[860px]', reader && 'gap-5')}>
      {reader
        ? <div className="flex items-end justify-between gap-3 flex-wrap"><div><h1 className="rd-h2 !text-[1.8em]">Thông báo</h1><p className="rd-sub !mb-0">{error && !data ? 'Chưa tải được thông báo.' : unread > 0 ? `Bạn có ${unread} thông báo chưa đọc.` : 'Bạn đã xem hết thông báo.'}</p></div>{readAllBtn}</div>
        : <PageHeader title="Thông báo" subtitle={unread > 0 ? `${unread} chưa đọc` : 'Đã xem hết'} actions={readAllBtn || undefined} />}
      {tabs}
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.notifications.length === 0 && (reader
        ? <div className="rd-card p-10 text-center text-muted flex flex-col items-center gap-3"><BellOff size={38} className="text-brand-300" /><b className="text-ink text-[1.1em]">{status === 'unread' ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'}</b></div>
        : <Empty text={status === 'unread' ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'} icon={<BellOff size={34} strokeWidth={1.5} />} />)}
      {groups.map(([label, list]) => (
        <div key={label} className="flex flex-col gap-2">
          <div className="nt-day">{label}</div>
          <div className={clsx(reader ? 'rd-card' : 'card', 'nt-list')}>{groupNotices(list).map((x) => <NoticeRow key={x.id} x={x} plain={reader} pending={pendingAcks} onOpen={(y) => void openNotice(y)} />)}</div>
        </div>))}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>)
}
