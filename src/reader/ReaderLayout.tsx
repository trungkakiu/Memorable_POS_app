import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import ThemeSwitch from '../components/ui/ThemeSwitch'
import { useLocation, useNavigate } from 'react-router-dom'
import { GatedOutlet } from '../components/StageGate'
import clsx from 'clsx'
import {
  FolderOpen, FolderTree, Wand2, BookMarked, BookOpenCheck, ChevronDown, Clock, Compass, LayoutDashboard, Siren, LogOut, Menu, MessageCircleQuestion, Minus, Plus, Route as RouteIcon, Search, Type, UploadCloud, X,
} from 'lucide-react'
import { LIBRARY_BROWSE } from '../lib/account'
import { ApiError, get, post } from '../lib/api'
import { ROLE_LABEL, WORK_TYPE, num, todayStr } from '../lib/format'
import { can } from '../lib/permissions'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { Modal } from '../components/ui'
import { NavRail, NavRailItem } from '../components/layout/NavRail'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { toast } from '../store/ui'
import type { ItemRow } from '../lib/types'
import { AssistantPanel } from './Assistant'
import { NotificationBell } from '../components/Notifications'
import { useNotices } from '../store/notices'
import { useAdminOffice, usePersona } from '../lib/persona'
import { TYPE_ICON, TYPE_PLAIN, addRecent, useReaderUi, useUiMode } from './common'
import { useWorkspace } from './workspace'
import { useMyOnboarding } from '../components/onboarding/MyPathBlock'
import { avatarLetter } from '../lib/greet'
import { WorkLine } from '../components/WorkLine'

// ---------------------------------------------------------------- Ghi giờ làm nhanh
function TimeDialog({ onClose }: { onClose: () => void }) {
  const [date, setDate] = useState(todayStr())
  const [hours, setHours] = useState(1)
  const [type, setType] = useState(() => { try { return localStorage.getItem('memorable.reader.worktype') || 'training' } catch { return 'training' } })
  const [ai, setAi] = useState(false)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [today, setToday] = useState<number | null>(null)
  useEffect(() => { get<{ time_logs: { hours: string | number }[] }>('/time-logs', { from: todayStr(), to: todayStr(), limit: 100 }).then((r) => setToday(r.time_logs.reduce((a, b) => a + Number(b.hours), 0))).catch(() => undefined) }, [])
  async function save() {
    setBusy(true)
    try {
      await post('/time-logs', { log_date: date, work_type: type, hours, claude_supported: ai, notes: notes.trim() || undefined })
      try { localStorage.setItem('memorable.reader.worktype', type) } catch { /* bỏ qua */ }
      toast.ok('Đã ghi giờ làm'); onClose()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : e) } finally { setBusy(false) }
  }
  return (
    <Modal title="Ghi giờ làm" size="sm" onClose={onClose} footer={<><button type="button" className="btn outline" style={{ minHeight: 44, minWidth: 96 }} onClick={onClose}>Hủy</button><button type="button" className="btn" style={{ minHeight: 44, minWidth: 110 }} disabled={busy || hours < 0.25 || date > todayStr()} onClick={save}>Ghi giờ</button></>}>
      <div className="rd flex flex-col gap-4 !min-h-0 !bg-none" style={{ background: 'none' }}>
        {today != null && <div className="rd-callout info !p-3 text-[0.92em]"><Clock size={18} className="shrink-0 mt-0.5" /><span>Hôm nay bạn đã ghi <b>{num(today, 2)} giờ</b>.</span></div>}
        <div><div className="font-bold mb-2">Bạn làm bao lâu?</div>
          <div className="flex gap-2 flex-wrap">{[0.5, 1, 2, 3, 4, 6, 8].map((h) => <button key={h} className={clsx('rd-btn sm', hours === h ? '' : 'secondary')} style={{ padding: '0 14px', minHeight: 44 }} onClick={() => setHours(h)}>{String(h).replace('.', ',')} giờ</button>)}</div></div>
        <label className="flex flex-col gap-1.5"><span className="font-bold">Bạn làm việc gì?</span>
          <select className="select !h-[50px] !text-[1em]" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(WORK_TYPE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="flex flex-col gap-1.5"><span className="font-bold">Ngày làm</span><input type="date" className="input !h-[50px] !text-[1em]" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="flex items-center gap-3 cursor-pointer font-semibold min-h-[48px] -my-1 py-1"><input type="checkbox" className="w-6 h-6 accent-[#2e6b3f] shrink-0" checked={ai} onChange={(e) => setAi(e.target.checked)} />Có dùng trợ lý AI hỗ trợ</label>
        <label className="flex flex-col gap-1.5"><span className="font-bold">Ghi chú (không bắt buộc)</span><input className="input !h-[50px] !text-[1em]" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} /></label>
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- Thanh điều hướng
const railOn = (path: string, to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(to + '/'))

function Rail({ onClose }: { onClose: () => void }) {
  const role = useAuth((s) => s.user)?.role
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const path = useLocation().pathname
  const runs = useWorkspace((s) => Object.keys(s.runs).length)
  const favs = useWorkspace((s) => s.favs.length)
  // "Lộ trình" chỉ hiện khi người dùng có lộ trình được giao (GET /onboarding/me); mục "Tài liệu của tôi" luôn có liên kết tới đây
  const [paths] = useMyOnboarding()
  const item = (to: string, icon: ReactNode, label: string, badge?: number) => <NavRailItem to={to} icon={icon} label={label} badge={badge} active={railOn(path, to)} onClick={onClose} />
  return (
    <aside className="rd-rail">
      <div className="rd-rail-head"><b>Menu</b><button onClick={onClose} aria-label="Đóng menu"><X size={20} /></button></div>
      <NavRail label="Điều hướng">
        {item('/', <MessageCircleQuestion size={23} />, stage >= 2 ? 'Hỏi đáp' : 'Trang chủ')}
        {LIBRARY_BROWSE && item('/browse', <Compass size={23} />, 'Tra cứu')}
        {/* 20/11/2026: ẩn mục "Điền giấy tờ" khỏi menu; route /autofill còn nguyên, chức năng đang chuyển vào khung chat */}
        {isPathReleased('/su-co', role, stage, adminPreview) && item('/su-co', <Siren size={23} />, 'Báo lỗi')}
        {item('/so-tay', <BookOpenCheck size={23} />, 'Sổ tay lỗi')}
        {can(role, 'upload') && item('/dang-tai-lieu', <UploadCloud size={23} />, 'Đóng góp tài liệu')}
        {isPathReleased('/lo-trinh', role, stage, adminPreview) && (paths?.length ?? 0) > 0 && item('/lo-trinh', <RouteIcon size={23} />, 'Lộ trình')}
        {item('/me', <FolderOpen size={23} />, 'Tài liệu của tôi', runs + favs)}
        {can(role, 'admin') && item('/kho-tep', <FolderTree size={23} />, 'Kho tệp')}
      </NavRail>
    </aside>)
}

// ---------------------------------------------------------------- Ô tìm kiếm có gợi ý ngay khi gõ
function SearchBox() {
  const nav = useNavigate(); const loc = useLocation(); const chat = useChat()
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const stagePreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', role, stage, stagePreview)
  const [q, setQ] = useState('')
  const [sugg, setSugg] = useState<ItemRow[]>([])
  const [open, setOpen] = useState(false)
  const [cur, setCur] = useState(-1)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (loc.pathname === '/search') setQ(new URLSearchParams(loc.search).get('q') || ''); else setQ('') }, [loc.pathname, loc.search])
  useEffect(() => {
    const t = q.trim(); if (t.length < 2) { setSugg([]); return }
    setBusy(true)
    const h = setTimeout(() => { get<{ results: ItemRow[] }>('/search', { q: t, limit: 5 }).then((r) => { setSugg(r.results || []); setCur(-1) }).catch(() => setSugg([])).finally(() => setBusy(false)) }, 260)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('rd-q')?.focus(); setOpen(true) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  const go = (e?: FormEvent) => { e?.preventDefault(); const s = q.trim(); if (!s) return; if (cur >= 0 && sugg[cur]) { nav(`/items/${sugg[cur].id}`); setOpen(false); return } addRecent(s); setOpen(false); nav(`/search?q=${encodeURIComponent(s)}`) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCur((c) => Math.min(sugg.length - 1, c + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setCur((c) => Math.max(-1, c - 1)) } else if (e.key === 'Escape') setOpen(false)
  }
  return (
    <div className="rd-search-wrap" ref={box}>
      <form className="rd-search" onSubmit={go} role="search">
        <Search size={20} />
        <input id="rd-q" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={onKey} placeholder="Tìm tài liệu, quy định…" autoComplete="off" aria-label="Tìm kiếm" />
        {q && <button type="button" className="rd-clear" aria-label="Xóa nội dung đã gõ" onClick={() => { setQ(''); setOpen(false); document.getElementById('rd-q')?.focus() }}><X size={18} /></button>}
        <button type="submit" disabled={!q.trim()}>Tìm</button>
      </form>
      {open && q.trim().length >= 2 && (
        <div className="rd-suggest" role="listbox">
          {sugg.map((s, i) => { const Ico = TYPE_ICON[s.type]; return (
            <button key={s.id} role="option" aria-selected={cur === i} className={clsx('row', cur === i && 'cur')} onMouseEnter={() => setCur(i)} onClick={() => { nav(`/items/${s.id}`); setOpen(false) }}>
              <span className="rd-ico md" style={{ width: 38, height: 38 }}><Ico size={19} /></span><span className="min-w-0 flex-1"><span className="block font-bold truncate">{s.title}</span><span className="block text-[0.8em] text-muted">{TYPE_PLAIN[s.type]}{s.space?.name ? ` · ${s.space.name}` : ''}</span></span></button>) })}
          {busy && sugg.length === 0 && <div className="px-4 py-3 text-muted text-[0.92em]">Đang tìm…</div>}
          {!busy && sugg.length === 0 && <div className="px-4 py-3 text-muted text-[0.92em]">{aiAllowed ? 'Chưa thấy bài khớp — thử hỏi trợ lý bên dưới.' : 'Chưa thấy bài khớp — bấm Xem tất cả kết quả để tìm rộng hơn.'}</div>}
          <div className="foot">
            <button onClick={() => go()}><Search size={16} />Xem tất cả kết quả cho “{q.trim()}”</button>
            {aiAllowed && <button onClick={() => { setOpen(false); chat.setOpen(true); void chat.ask(q.trim(), 'documents'); setQ('') }}><MessageCircleQuestion size={16} />Hỏi trợ lý: “{q.trim().slice(0, 40)}”</button>}
          </div>
        </div>)}
    </div>)
}

export default function ReaderLayout() {
  const user = useAuth((s) => s.user)!
  const logout = useAuth((s) => s.logout)
  const stage = useReleaseStage((s) => s.stage)
  const stagePreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', user.role, stage, stagePreview)
  const { scale, setScale } = useReaderUi()
  const setSimple = useUiMode((s) => s.setSimple)
  const adminPreview = useAdminOffice((s) => s.on)
  const chat = useChat()
  const init = useWorkspace((s) => s.init)
  const nav = useNavigate(); const loc = useLocation()
  const [menu, setMenu] = useState(false)
  const [time, setTime] = useState(false)
  // Màn hẹp: thanh bên thành menu trượt, đóng khi chuyển trang
  const [navOpen, setNavOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  // Trang chủ có sẵn khung trợ lý lớn: không mở thêm cửa sổ trợ lý nhỏ
  const onHome = loc.pathname === '/'
  const pageAsk = loc.pathname === '/ai' || onHome
  const dockOpen = chat.open && !pageAsk
  const toggleAssistant = () => { if (onHome) window.dispatchEvent(new CustomEvent('rd:focus-chat')); else chat.toggle() }

  useEffect(() => { init(user.id) }, [user.id]) // eslint-disable-line
  // Thông báo của người dùng: lấy ngay khi vào và làm mới mỗi 45 giây
  const refreshNotices = useNotices((s) => s.refresh)
  useEffect(() => { void refreshNotices(); const t = setInterval(() => void refreshNotices(), 45000); return () => clearInterval(t) }, []) // eslint-disable-line
  useEffect(() => { const h = () => setTime(true); window.addEventListener('rd:time', h); return () => window.removeEventListener('rd:time', h) }, [])
  useEffect(() => { document.querySelector('.rd-scroll')?.scrollTo({ top: 0 }); setNavOpen(false) }, [loc.pathname, loc.search])
  useEffect(() => {
    const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); toggleAssistant() }
      if (e.key === 'Escape') setNavOpen(false)
      if (e.key === 'Escape' && chat.open && !document.querySelector('.modal-backdrop') && document.activeElement?.tagName !== 'INPUT') chat.setOpen(false)
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [chat.open, onHome]) // eslint-disable-line
  const initials = useMemo(() => avatarLetter(user.name), [user.name])

  return (
    <div className={clsx('rd rd-shell', navOpen && 'nav-open', dockOpen && 'dock-open')} style={{ ['--rd-scale' as string]: scale }}>
      {adminPreview && (
        <div className="rd-admin-bar" role="status">
          <span>Bạn đang xem thử giao diện Văn phòng</span>
          <button type="button" onClick={() => { useAdminOffice.getState().set(false); nav('/') }}><LayoutDashboard size={18} />Quay lại giao diện Quản lý</button>
        </div>)}
      <header className="rd-top">
        <div className="rd-top-in">
          <button className="rd-burger" onClick={() => setNavOpen(true)} aria-label="Mở menu" aria-expanded={navOpen}><Menu size={22} /></button>
          <button className="rd-logo" onClick={() => nav('/')} aria-label="Về trang chủ">
            <span className="mark"><BookMarked size={24} /></span>
            <span className="t1 block">Memorable</span>
          </button>
          {/* Trang chủ ở Cấp độ 2+ đã có một ô vừa tìm vừa hỏi; ở Cấp độ 1 luôn hiện ô tìm kiếm chuẩn */}
          {onHome && aiAllowed ? <span className="flex-1" /> : <SearchBox />}
          {!onHome && aiAllowed && <button className={clsx('rd-btn sm', !(chat.open && !onHome) && 'secondary')} onClick={toggleAssistant} aria-pressed={chat.open && !onHome} title="Mở / đóng trợ lý (Ctrl+J)" aria-label="Hỏi trợ lý"><MessageCircleQuestion size={19} /><span className="rd-hide-sm">Hỏi trợ lý</span></button>}
          <NotificationBell reader allPath="/thong-bao" />
          <div className="relative" ref={menuRef}>
            <button className="flex items-center gap-2.5 h-[50px] pl-1.5 pr-3 rounded-lg border border-line bg-card cursor-pointer hover:bg-brand-50" onClick={() => setMenu(!menu)} aria-haspopup="menu" aria-expanded={menu}>
              <span className="w-9 h-9 rounded-md bg-gradient-to-br from-brand-500 to-brand-700 text-white font-extrabold grid place-items-center">{initials}</span>
              <span className="text-left hidden 2xl:block leading-tight"><span className="block font-bold text-[0.85em] max-w-[120px] truncate">{user.name}</span><span className="block text-[0.72em] text-muted">{ROLE_LABEL[user.role]}</span></span>
              <ChevronDown size={16} className="text-muted" />
            </button>
            {menu && (
              <div className="absolute right-0 top-[58px] w-[300px] bg-card border border-line rounded-lg shadow-[0_24px_50px_-18px_rgba(22, 52, 31,.5)] p-3 z-50 flex flex-col gap-3" role="menu">
                <div className="px-1"><div className="font-extrabold">{user.name}</div><div className="text-sm text-muted">{user.email}</div><WorkLine className="text-sm text-ink-2 mt-0.5" /></div>
                <div className="border-t border-line-soft pt-3">
                  <div className="text-[0.75em] font-bold text-muted tracking-wide mb-2 flex items-center gap-1.5"><Type size={13} />Cỡ chữ</div>
                  <div className="flex items-center gap-2">
                    <button className="rd-btn secondary sm flex-1" onClick={() => setScale(scale - 0.08)} aria-label="Giảm cỡ chữ"><Minus size={16} />Nhỏ</button>
                    <button className="rd-btn secondary sm flex-1" onClick={() => setScale(scale + 0.08)} aria-label="Tăng cỡ chữ"><Plus size={16} />To</button>
                  </div>
                  <div className="text-xs text-muted mt-1.5 text-center">Đang ở mức {Math.round(scale * 100)}%</div>
                </div>
                <div className="border-t border-line-soft pt-3"><ThemeSwitch /></div>
                {user.account_role === 'admin' && <button className="rd-tool" onClick={() => { if (adminPreview) useAdminOffice.getState().set(false); else { usePersona.getState().setPersona('manager'); setSimple(false) } setMenu(false) }}><LayoutDashboard size={18} />Chuyển về giao diện quản lý</button>}
                <button className="rd-tool" onClick={() => { logout(); nav('/login') }}><LogOut size={18} />Đăng xuất</button>
              </div>)}
          </div>
        </div>
      </header>
      <div className="rd-body">
        <Rail onClose={() => setNavOpen(false)} />
        {navOpen && <div className="rd-nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden />}
        <main className="rd-scroll"><div className="rd-main"><div className="rd-wrap"><GatedOutlet /></div></div></main>
        {dockOpen && <aside className="rd-dock" aria-label="Trợ lý"><AssistantPanel onClose={() => chat.setOpen(false)} /></aside>}
      </div>
      {time && <TimeDialog onClose={() => setTime(false)} />}
    </div>
  )
}
