// Khung ứng dụng khối Sản xuất (nông dân, công nhân): ít nút, mỗi màn chỉ một việc.
// Trên: tên ứng dụng và tài khoản. Dưới: 4 việc chính luôn trong tầm ngón cái.
import ThemeSwitch from '../components/ui/ThemeSwitch'
import { ReactNode, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { GatedOutlet } from '../components/StageGate'
import clsx from 'clsx'
import { ArrowLeft, Bell, Bot, Home, LayoutDashboard, LogOut, Mic, UserRound, Route as RouteIcon, ClipboardCheck, Siren, Sprout, Type } from 'lucide-react'
import { avatarLetter } from '../lib/greet'
import { Sheet, SheetRow } from '../components/Sheet'
import { useAuth } from '../store/auth'
import { useNotices } from '../store/notices'
import { useReaderUi, useUiMode } from '../reader/common'
import { usePersona } from '../lib/persona'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { useWorkspace } from '../reader/workspace'
import { stopSpeak } from './speak'
import { FIELD_TODAY_ENABLED, useMyOpenDirectives } from './TodayCard'
import { useMyOnboarding } from '../components/onboarding/MyPathBlock'
import { WorkLine } from '../components/WorkLine'

// Ba cỡ chữ để chọn, mặc định "Vừa"
const SIZES = [{ l: 'Nhỏ', v: 1.06 }, { l: 'Vừa', v: 1.2 }, { l: 'Lớn', v: 1.36 }]

function Tab({ to, icon, label, badge, also }: { to: string; icon: ReactNode; label: string; badge?: number; also?: boolean }) {
  const nav = useNavigate(); const loc = useLocation()
  const on = also || (to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to))
  return (
    <button className={clsx(on && 'on')} onClick={() => nav(to)} aria-current={on ? 'page' : undefined}>
      <span className="ico">{icon}{!!badge && <i className="bdg">{badge > 99 ? '99+' : badge}</i>}</span>{label}
    </button>)
}

export default function FieldLayout() {
  const user = useAuth((s) => s.user)!
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const logout = useAuth((s) => s.logout)
  const nav = useNavigate(); const loc = useLocation()
  const { scale, setScale } = useReaderUi()
  const init = useWorkspace((s) => s.init)
  const unread = useNotices((s) => s.unread)
  const refresh = useNotices((s) => s.refresh)
  const [menu, setMenu] = useState(false)
  // Lộ trình: tab dưới chỉ hiện khi có lộ trình được giao; menu tài khoản luôn có lối vào
  const [paths] = useMyOnboarding()
  const { rows: openDirs } = useMyOpenDirectives()
  const hasPath = (paths?.length ?? 0) > 0
  const onPath = loc.pathname === '/lo-trinh' || new URLSearchParams(loc.search).get('from') === 'lo-trinh'
  useEffect(() => { init(user.id) }, [user.id]) // eslint-disable-line
  // Lần đầu dùng khối Sản xuất trên máy này: chữ mặc định "Lớn" (người dùng xưởng thường lớn tuổi, đọc trên điện thoại)
  useEffect(() => { try { if (localStorage.getItem('memorable.reader.scale') === null) setScale(1.36) } catch { /* bỏ qua */ } }, []) // eslint-disable-line
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 45000); return () => clearInterval(t) }, []) // eslint-disable-line
  useEffect(() => { document.querySelector('.fd-main')?.scrollTo({ top: 0 }); setMenu(false); stopSpeak() }, [loc.pathname])
  // Chữ trong khối Sản xuất mặc định lớn hơn giao diện văn phòng; người dùng chọn Nhỏ, Vừa hoặc Lớn
  const fs = Math.max(scale, 1.06)
  const current = SIZES.reduce((a, b) => (Math.abs(b.v - fs) < Math.abs(a.v - fs) ? b : a))
  return (
    <div className="rd fd-shell" style={{ ['--rd-scale' as string]: fs }}>
      <header className="fd-top">
        <button className="fd-brand" onClick={() => nav('/')} aria-label="Về trang chủ"><span className="mark"><Sprout size={22} /></span><span>Memorable</span></button>
        <div className="fd-top-r">
          <button className="fd-size" aria-label="Cỡ chữ" onClick={() => setMenu(true)}><Type size={20} /><span className="fd-size-t">Cỡ chữ</span></button>
          <button className="fd-me" onClick={() => setMenu(true)} aria-label="Tài khoản của tôi"><UserRound size={22} /><span>Tôi</span></button>
        </div>
      </header>
      <main className="fd-main"><div className="fd-wrap">
        {/* Trang Lộ trình (pages/onboarding không có nút quay lại): thêm hàng quay lại ở khung */}
        {loc.pathname === '/lo-trinh' && <button type="button" className="fd-back" onClick={() => (loc.key === 'default' ? nav('/') : nav(-1))}><ArrowLeft size={22} />Quay lại</button>}
        <GatedOutlet />
      </div></main>
      <nav className="fd-tabbar" aria-label="Việc chính">
        <Tab to="/" icon={<Home size={26} />} label="Trang chủ" also={onPath && !hasPath} />
        {isPathReleased('/hoi', user.role, stage, adminPreview) && <Tab to="/hoi" icon={<Mic size={26} />} label="Hỏi" />}
        {isPathReleased('/bao-hong', user.role, stage, adminPreview) && <Tab to="/bao-hong" icon={<Siren size={26} />} label="Báo hỏng" />}
        {isPathReleased('/lo-trinh', user.role, stage, adminPreview) && hasPath && <Tab to="/lo-trinh" icon={<RouteIcon size={26} />} label="Lộ trình" also={onPath} />}
        {FIELD_TODAY_ENABLED && openDirs.length > 0 && <Tab to="/chi-dao" icon={<ClipboardCheck size={26} />} label="Chỉ đạo" badge={openDirs.length} />}
        <Tab to="/thong-bao" icon={<Bell size={26} />} label="Tin mới" badge={unread} />
      </nav>
      {menu && (
        <Sheet title={user.name} onClose={() => setMenu(false)}>
          <WorkLine className="fd-work" />
          <div className="fd-sizes" role="radiogroup" aria-label="Cỡ chữ">
            <span className="cap">Cỡ chữ</span>
            {SIZES.map((s) => <button key={s.l} role="radio" aria-checked={current.l === s.l} className={clsx(current.l === s.l && 'on')} onClick={() => setScale(s.v)} style={{ fontSize: `${s.v}em` }}>{s.l}</button>)}
          </div>
          <div style={{ padding: '4px 16px 8px' }}><ThemeSwitch /></div>
          {isPathReleased('/lo-trinh', user.role, stage, adminPreview) && <SheetRow icon={<RouteIcon size={24} />} label="Lộ trình của tôi" hint="Tài liệu cần đọc khi mới vào làm" onClick={() => { setMenu(false); nav('/lo-trinh') }} />}
          {isPathReleased('/tro-ly', user.role, stage, adminPreview) && <SheetRow icon={<Bot size={24} />} label="Trợ lý của tôi" hint="Cách trả lời, cấp kiến thức" onClick={() => { setMenu(false); nav('/tro-ly') }} />}
          {user.account_role === 'admin' && <SheetRow icon={<LayoutDashboard size={24} />} label="Giao diện quản lý" hint="Chuyển về màn hình dành cho quản lý" onClick={() => { usePersona.getState().setPersona('manager'); useUiMode.getState().setSimple(false) }} />}
          <SheetRow tone="danger" icon={<LogOut size={24} />} label="Đăng xuất" onClick={() => { logout(); nav('/login') }} />
        </Sheet>)}
    </div>)
}
