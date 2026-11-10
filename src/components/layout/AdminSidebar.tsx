// Thanh bên có nhóm của giao diện Quản lý: mở rộng từ 1280px, thu gọn được về thanh biểu tượng, nhớ lựa chọn trên máy này.
// Dưới 1024px là ngăn kéo (styles/_responsive.scss). Giao diện Văn phòng và Sản xuất dùng thanh riêng, không qua tệp này.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { ADMIN_HUB, navFor } from '../../lib/nav'
import { can } from '../../lib/permissions'
import { get } from '../../lib/api'
import { useAuth } from '../../store/auth'
import { useNotices } from '../../store/notices'
import type { Backlog } from '../SystemHealth'
import { DIRECTIVES_CHANGED, type Directive } from '../ceo/types'
import { assignedOpenQuestions, KQ_CHANGED } from '../../lib/askExpert'
import { REVIEW_CHANGED } from '../../lib/docControl'
import { CAPTURE_CHANGED, myCaptureInvites } from '../capture/api'

const KEY = 'memorable.admin.sidebar'
const WIDE = '(min-width: 1280px)'
const BADGE_EVERY_MS = 60000
const BADGE_MIN_GAP_MS = 30000

const readChoice = (): 'open' | 'closed' | null => { try { const v = localStorage.getItem(KEY); return v === 'open' || v === 'closed' ? v : null } catch { return null } }
const saveChoice = (v: 'open' | 'closed') => { try { localStorage.setItem(KEY, v) } catch { /* bỏ qua */ } }

/** Chưa chọn thì theo màn hình: từ 1280px mở rộng. Đã chọn thì giữ lựa chọn đó. */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    const c = readChoice()
    return c ? c === 'closed' : !window.matchMedia(WIDE).matches
  })
  useEffect(() => {
    if (readChoice()) return
    const m = window.matchMedia(WIDE)
    const h = () => { if (!readChoice()) setCollapsed(!m.matches) }
    m.addEventListener('change', h)
    return () => m.removeEventListener('change', h)
  }, [])
  const toggle = () => setCollapsed((c) => { saveChoice(c ? 'open' : 'closed'); return !c })
  return [collapsed, toggle] as const
}

// Mục có query chỉ sáng khi đúng query; Công cụ khác sáng ở mọi trang mở từ đó nếu trang không có mục riêng
const isOn = (path: string, to: string) => {
  if (to === '/') return path === '/'
  if (to === '/ai') return path === '/ai'
  if (to === '/quan-tri') {
    return path === to || ADMIN_HUB.some((s) => s.links.some((l) => {
      const p = l.to.split('?')[0]
      return path === p || path.startsWith(p + '/')
    }))
  }
  return path === to || path.startsWith(to + '/')
}

/** Số trên thanh bên. Người có tổng quan hệ thống lấy cùng nguồn với trang Tổng quan để hai nơi luôn khớp. */
function useBadges() {
  const role = useAuth((s) => s.user)?.role
  const path = useLocation().pathname
  const n = useNotices()
  const overview = can(role, 'overview')
  const [backlog, setBacklog] = useState<Backlog | null>(null)
  const [newInc, setNewInc] = useState(0)
  const lastAt = useRef(0)
  useEffect(() => {
    const load = () => {
      lastAt.current = Date.now()
      if (overview) get<{ backlog: Backlog | null }>('/admin/overview').then((r) => setBacklog(r.backlog)).catch(() => undefined)
      else get<{ open: number }>('/incidents/stats').then((r) => setNewInc(r.open || 0)).catch(() => undefined)
    }
    if (Date.now() - lastAt.current >= BADGE_MIN_GAP_MS) load()
    const t = setInterval(load, BADGE_EVERY_MS)
    // Vừa duyệt / trả lại ở trang chi tiết: số "Cần duyệt" cập nhật ngay
    const onReview = () => { load(); void useNotices.getState().refresh() }
    window.addEventListener(REVIEW_CHANGED, onReview)
    return () => { clearInterval(t); window.removeEventListener(REVIEW_CHANGED, onReview) }
  }, [path, overview])
  // Chỉ đạo: Giám đốc thấy số quá hạn, người được giao thấy số việc đang mở
  const command = can(role, 'command')
  const assignee = can(role, 'write')
  const [directives, setDirectives] = useState(0)
  const dirAt = useRef(0)
  useEffect(() => {
    if (!command && !assignee) return
    const load = () => {
      dirAt.current = Date.now()
      const req = command
        ? get<Directive[]>('/executive/directives', { status: 'open' }).then((r) => r.filter((d) => d.overdue).length)
        : get<Directive[]>('/directives/mine').then((r) => r.filter((d) => d.status === 'open').length)
      req.then(setDirectives).catch(() => undefined)
    }
    if (Date.now() - dirAt.current >= BADGE_MIN_GAP_MS) load()
    const t = setInterval(load, BADGE_EVERY_MS)
    window.addEventListener(DIRECTIVES_CHANGED, load)
    return () => { clearInterval(t); window.removeEventListener(DIRECTIVES_CHANGED, load) }
  }, [path, command, assignee])
  // Câu hỏi đang chờ mình trả lời (Hỏi người biết)
  const asks = can(role, 'ask')
  const [kq, setKq] = useState(0)
  const kqAt = useRef(0)
  useEffect(() => {
    if (!asks) return
    const load = () => { kqAt.current = Date.now(); assignedOpenQuestions().then((r) => setKq(r.length)).catch(() => undefined) }
    if (Date.now() - kqAt.current >= BADGE_MIN_GAP_MS) load()
    const t = setInterval(load, BADGE_EVERY_MS)
    window.addEventListener(KQ_CHANGED, load)
    return () => { clearInterval(t); window.removeEventListener(KQ_CHANGED, load) }
  }, [path, asks])
  // Phiên rút tri thức chờ mình trả lời: cùng một lần gọi với "Việc cần xử lý" ở Tổng quan (myCaptureInvites có đệm)
  const [cap, setCap] = useState(0)
  const capAt = useRef(0)
  useEffect(() => {
    if (!asks) return
    const load = () => { capAt.current = Date.now(); myCaptureInvites().then((r) => setCap(r.length)).catch(() => undefined) }
    if (Date.now() - capAt.current >= BADGE_MIN_GAP_MS) load()
    const t = setInterval(load, BADGE_EVERY_MS)
    window.addEventListener(CAPTURE_CHANGED, load)
    return () => { clearInterval(t); window.removeEventListener(CAPTURE_CHANGED, load) }
  }, [path, asks])
  return (to: string): number => {
    if (to === '/rut-tri-thuc') return cap
    if (to === '/hoi-nguoi-biet') return kq
    if (to === '/chi-dao') return directives
    if (to === '/reviews') return backlog ? backlog.review_pending : n.queue
    if (to === '/tasks') return n.tasks
    if (to === '/incidents') return backlog ? backlog.incidents_unclaimed : newInc
    if (to === '/users') return backlog?.users_pending ?? 0
    return 0
  }
}

export default function AdminSidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const role = useAuth((s) => s.user)?.role
  const path = useLocation().pathname
  const groups = useMemo(() => navFor(role), [role])
  const [collapsed, toggle] = useCollapsed()
  const badge = useBadges()
  // Một trang có thể khớp nhiều mục: chỉ sáng mục đầu tiên
  const activeId = groups.flatMap((g) => g.items).find((i) => isOn(path, i.to))?.id
  return (
    <aside className={clsx('sidebar', mobileOpen && 'mobile-open', collapsed && 'sb-collapsed')}>
      <div className="sb-mobile-head">
        <b>Menu</b>
        <button className="icon-btn" onClick={onClose} aria-label="Đóng menu"><X size={20} /></button>
      </div>
      <nav className="sb-nav" aria-label="Điều hướng chính">
        {groups.map((g) => (
          <div key={g.id} className="sb-group" data-group={g.id}>
            {g.label && <div className="sb-group-name">{g.label}</div>}
            {g.items.map((i) => {
              const count = badge(i.to)
              // Đỏ chỉ khi là việc gấp thật: sự cố chưa ai nhận, chỉ đạo quá hạn (Giám đốc). Số còn lại dùng tông tím nhạt.
              const urgent = i.to === '/incidents' || i.id === 'directives'
              const active = activeId === i.id
              return (
                <Link key={i.id} to={i.to} className={clsx('sb-item', active && 'on')} aria-current={active ? 'page' : undefined} aria-label={count > 0 ? `${i.label}, ${count} mục` : i.label} title={collapsed ? i.label : undefined} onClick={onClose}>
                  <span className="sb-ico">{i.icon}</span>
                  <span className="sb-lbl">{i.label}</span>
                  {count > 0 && <span className={clsx('sb-bdg', urgent && 'bad')}>{count > 99 ? '99+' : count}</span>}
                </Link>)
            })}
          </div>))}
      </nav>
      <div className="sb-foot">
        <button type="button" className="sb-item sb-toggle" onClick={toggle} aria-expanded={!collapsed} title={collapsed ? 'Mở rộng thanh bên' : undefined} aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}>
          <span className="sb-ico">{collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</span>
          <span className="sb-lbl">Thu gọn</span>
        </button>
      </div>
    </aside>)
}
