import { useEffect, useState } from 'react'
import { BellRing, Download, MoreHorizontal, FileJson, FileSpreadsheet, KeyRound, Lock, Plus, Unlock, Upload, UserCheck } from 'lucide-react'
import { ApiError, api, deskApi, download, get, patch, post, put, useGet } from '../lib/api'
import { parseCsv } from '../lib/csv'
import { dt, ROLE_HINT, ROLE_LABEL, ROLE_PICK } from '../lib/format'
import { UI_LEVEL_LABEL } from '../lib/account'
import { LEVELS, levelName, ROLE_LEVEL } from '../lib/knowledgeLevel'
import AccessRequests from '../components/AccessRequests'
import MyAssistant from '../components/MyAssistant'
import type { AdminUser, Audience, Role } from '../lib/types'
import { Empty, Field, Modal, PageHeader, Pill, Seg, SearchBox, Stat } from '../components/ui'
import { ErrorBox, Loading, Pager, Section, useBusy } from '../components/shared'
import AdmWrap from '../components/AdmWrap'
import { ExportDialog, PurgeDialog, type PickUser } from '../components/admin/UserSensitive'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { useNotices } from '../store/notices'
import { APP_CONFIG } from '../lib/appConfig'
import { reportOnboarding } from '../lib/onboardingNotice'
import { REVIEW_CHANGED } from '../lib/docControl'
import { useClientPage } from '../components/ShowMore'
import { useRememberedState } from '../lib/viewState'
import TestToggle from '../components/TestToggle'
import { useShowTest } from '../lib/testData'
import PageGoal from '../components/admin/PageGoal'
import RowMenu, { type RowMenuItem } from '../components/admin/RowMenu'

const AUDIENCE_LABEL: Record<Audience, string> = { office: 'Văn phòng', field: 'Sản xuất' }

/** Mật khẩu tạm ngẫu nhiên 14 ký tự, bỏ các ký tự dễ nhầm (0/O, 1/l/I). */
const tempPassword = () => {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const buf = new Uint32Array(14); crypto.getRandomValues(buf)
  return Array.from(buf, (n) => chars[n % chars.length]).join('')
}

export function Users() {
  const me = useAuth((s) => s.user)!
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [only, setOnly] = useRememberedState<'all' | 'pending' | 'up' | 'noup'>('users:only', 'all')
  const [showTest, setShowTest] = useShowTest()
  const [idle, setIdle] = useRememberedState<'' | '30' | '60' | '90'>('users:idle', '')
  const filter = { ...(only === 'pending' ? { status: 'pending' } : only === 'up' ? { can_upload: 'true' } : only === 'noup' ? { can_upload: 'false' } : {}), ...(showTest ? {} : { hide_test: '1' }), ...(idle ? { inactive_days: idle } : {}) }
  const { data, loading, error, reload } = useGet<{ users: AdminUser[]; total: number; page: number; pages: number }>('/admin/users', q.trim() ? { page: 1, limit: 100, ...filter } : { page, limit: 20, ...filter })
  // Đếm tài khoản chờ duyệt để hiện trên nút lọc
  const pending = useGet<{ total: number }>('/admin/users', { status: 'pending', page: 1, limit: 1 })
  const { busy, run } = useBusy()
  const [f, setF] = useState<{ name: string; email: string; password: string; role: 'user' | 'admin' | 'ceo'; ui_level: 'simple' | 'full'; can_upload: boolean; can_feedback: boolean } | null>(null)
  async function create() { if (!f) return; const r = await run(() => post('/admin/users', f.role === 'user' ? f : { name: f.name, email: f.email, password: f.password, role: f.role }), 'Đã tạo người dùng'); if (r) { setF(null); reload() } }
  const setLevel = async (u: AdminUser, v: string) => { await run(() => put(`/users/${u.id}/knowledge-clearance`, { level: v === '' ? null : Number(v) }), 'Đã đổi cấp kiến thức'); reload() }
  const levelOf = (u: AdminUser) => ROLE_LEVEL[u.role === 'user' ? (u.can_upload ? 'contributor' : 'reader') : u.role]
  const upd = async (u: AdminUser, body: Partial<AdminUser>, ok: string) => { const r = await run(() => patch(`/admin/users/${u.id}`, body), ok); reportOnboarding(r, { who: u.name }); reload(); pending.reload(); window.dispatchEvent(new Event(REVIEW_CHANGED)) }
  const list = (data?.users || []).filter((u) => (u.name + u.email).toLowerCase().includes(q.toLowerCase()))
  // Ba quyền của Người dùng: Đọc và hỏi (luôn bật, hiển thị mờ), Đóng góp tài liệu, Đóng góp ý kiến
  const permSwitches = (u: AdminUser) => (<div className="flex flex-col gap-1 text-sm items-start">
    <label className="inline-flex items-center gap-2 opacity-50"><input type="checkbox" role="switch" checked disabled aria-label="Đọc và hỏi: luôn bật" />Đọc và hỏi</label>
    <label className="inline-flex items-center gap-2"><input type="checkbox" role="switch" aria-label={`Đóng góp tài liệu: ${u.name}`} checked={!!u.can_upload} disabled={busy} onChange={(e) => upd(u, { can_upload: e.target.checked }, e.target.checked ? `${u.name} được đăng tài liệu` : `${u.name} không còn được đăng tài liệu`)} />Đóng góp tài liệu</label>
    <label className="inline-flex items-center gap-2"><input type="checkbox" role="switch" aria-label={`Đóng góp ý kiến: ${u.name}`} checked={u.can_feedback !== false} disabled={busy} onChange={(e) => upd(u, { can_feedback: e.target.checked }, e.target.checked ? `${u.name} được đóng góp ý kiến` : `${u.name} không còn được đóng góp ý kiến`)} />Đóng góp ý kiến</label>
  </div>)
  const pwBad = !!f && f.password.length < 10
  const [rp, setRp] = useState<{ user: AdminUser; password: string } | null>(null)
  async function resetPw() { if (!rp) return; const r = await run(() => post(`/admin/users/${rp.user.id}/reset-password`, { password: rp.password }), `Đã đặt lại mật khẩu của ${rp.user.name}`); if (r) setRp(null) }
  const nPending = pending.data?.total || 0
  const isAdmin = me.role === 'admin'
  async function remindAll() {
    if (!idle || !data) return
    if (!(await confirmDialog('Nhắc dùng hệ thống?', `Gửi thông báo nhắc cho ${data.total} người không hoạt động ${idle} ngày. Mỗi người chỉ nhận tối đa một lần trong 7 ngày.`, { okText: 'Gửi nhắc' }))) return
    const r = await run(() => post<{ sent: number; skipped_recent: number }>('/people-hygiene/inactive-users/remind', { days: Number(idle) }))
    if (r) toast.ok(`Đã nhắc ${r.sent} người${r.skipped_recent ? `, ${r.skipped_recent} người vừa được nhắc trong 7 ngày nên bỏ qua` : ''}`)
  }
  async function lockAll() {
    if (!idle || !data) return
    const all = await get<{ users: { id: number }[] }>('/people-hygiene/inactive-users', { days: idle })
    if (!all.users.length) return toast.ok('Không có ai để khóa')
    if (!(await confirmDialog('Khóa tài khoản không hoạt động?', `${all.users.length} người không hoạt động từ ${idle} ngày sẽ bị khóa, không đăng nhập được nữa. Quản trị, giám đốc và chính bạn được giữ nguyên. Mở khóa lại được ở danh sách này.`, { danger: true, okText: 'Khóa tài khoản' }))) return
    const r = await run(() => post<{ locked: number; skipped: unknown[] }>('/people-hygiene/inactive-users/lock', { days: Number(idle), ids: all.users.map((u) => u.id) }))
    if (r) { toast.ok(`Đã khóa ${r.locked} tài khoản`); reload(); pending.reload() }
  }
  const [cardOpen, setCardOpen] = useState<number | null>(null)
  // Xuất tài khoản + xóa vĩnh viễn: chỉ Quản trị viên. Chỉ chọn được người đang hoạt động, không phải chính mình hay quản trị viên khác.
  const [sel, setSel] = useState<Record<number, PickUser>>({})
  const [exporting, setExporting] = useState(false)
  const [purging, setPurging] = useState<AdminUser | null>(null)
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const [permFor, setPermFor] = useState<number | null>(null)
  const [sentNote, setSentNote] = useState<number | null>(null)
  const pickable = (u: AdminUser) => isAdmin && u.id !== me.id && u.status === 'active' && u.role !== 'admin'
  const canPurge = (u: AdminUser) => isAdmin && u.id !== me.id && u.role !== 'admin'
  const selList = Object.values(sel)
  const pageIds = list.filter(pickable)
  const allOnPage = pageIds.length > 0 && pageIds.every((u) => sel[u.id])
  const toggle = (u: AdminUser) => setSel((s) => { const n = { ...s }; if (n[u.id]) delete n[u.id]; else n[u.id] = { id: u.id, name: u.name, email: u.email }; return n })
  const toggleAll = () => setSel((s) => { const n = { ...s }; if (allOnPage) pageIds.forEach((u) => delete n[u.id]); else pageIds.forEach((u) => { n[u.id] = { id: u.id, name: u.name, email: u.email } }); return n })
  const pickBox = (u: AdminUser) => pickable(u) ? <input type="checkbox" className="!w-[22px] !h-[22px] shrink-0" aria-label={`Chọn ${u.name}`} checked={!!sel[u.id]} onChange={() => toggle(u)} /> : null
  // Một nút "⋯" cho mọi thao tác trên một tài khoản; dòng của chính mình giữ chỗ trống cùng kích thước để cột thẳng hàng
  const lockUser = async (u: AdminUser, msg: string) => {
    if (await confirmDialog('Khóa tài khoản?', `${u.name} sẽ không đăng nhập được nữa cho đến khi được mở khóa.`, { danger: true, okText: 'Khóa' })) await upd(u, { status: 'locked' }, msg)
  }
  const userMenu = (u: AdminUser, withEdit = false) => {
    const items: RowMenuItem[] = []
    if (u.id !== me.id) {
      if (u.status === 'pending') {
        items.push({ label: 'Duyệt tài khoản', icon: <UserCheck size={15} />, disabled: busy, onClick: () => void upd(u, { status: 'active' }, `Đã duyệt tài khoản ${u.name}`) })
        items.push({ label: 'Từ chối', icon: <Lock size={15} />, disabled: busy, danger: true, onClick: () => void lockUser(u, 'Đã từ chối (khóa) tài khoản') })
      } else {
        if (u.status === 'active') items.push({ label: 'Khóa tài khoản', icon: <Lock size={15} />, disabled: busy, danger: true, onClick: () => void lockUser(u, 'Đã khóa tài khoản') })
        else items.push({ label: 'Mở khóa', icon: <Unlock size={15} />, disabled: busy, onClick: () => void upd(u, { status: 'active' }, 'Đã mở khóa') })
        items.push({ label: 'Đặt lại mật khẩu', icon: <KeyRound size={15} />, disabled: busy, onClick: () => setRp({ user: u, password: '' }) })
      }
      if (withEdit) items.push({ label: 'Đổi vai và quyền', icon: <UserCheck size={15} />, onClick: () => setCardOpen(cardOpen === u.id ? null : u.id) })
      else if (u.role === 'user') items.push({ label: 'Đổi giao diện và quyền', icon: <UserCheck size={15} />, onClick: () => setPermFor(u.id) })
      if (canPurge(u)) items.push({ label: 'Xóa vĩnh viễn', icon: <MoreHorizontal size={15} />, danger: true, onClick: () => setPurging(u) })
    }
    return <RowMenu label={`Thao tác với ${u.name}`} items={items} empty={!items.length} />
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Người dùng" subtitle="Người tự đăng ký phải được duyệt mới vào được, và mặc định là Người dùng, giao diện Đầy đủ. Đổi vai, quyền, mức giao diện, khóa tài khoản tại đây." actions={<>{selList.length > 0 && <button className="btn outline min-h-[44px]" onClick={() => setExporting(true)}><Download size={15} />Xuất tài khoản ({selList.length})</button>}<button className="btn" onClick={() => setF({ name: '', email: '', password: '', role: 'user', ui_level: 'full', can_upload: false, can_feedback: true })}><Plus size={16} />Tạo người dùng</button></>} />
      <PageGoal id="nguoi-dung" />
      {nPending > 0 && only !== 'pending' && (
        <div className="card !p-3 flex items-center gap-3 flex-wrap !border-amber-300 !bg-amber-50"><UserCheck size={20} className="text-amber-700" /><span className="flex-1 font-semibold text-amber-900">Có {nPending} tài khoản mới đang chờ bạn duyệt.</span><button className="btn sm" onClick={() => { setOnly('pending'); setPage(1) }}>Xem và duyệt</button></div>)}
      <AccessRequests onDecided={reload} />
      <div className="card !p-3 flex items-center gap-3 flex-wrap"><SearchBox className="w-72" value={q} onChange={setQ} placeholder="Lọc theo tên / email…" />
        <Seg sm value={only} onChange={(v) => { setOnly(v); setPage(1) }} options={[{ value: 'all', label: 'Tất cả' }, { value: 'pending', label: nPending ? `Chờ duyệt (${nPending})` : 'Chờ duyệt' }, { value: 'up', label: 'Có quyền đăng bài' }, { value: 'noup', label: 'Chỉ đọc & hỏi' }]} /><span className="ml-auto"><TestToggle show={showTest} onChange={(v) => { setShowTest(v); setPage(1) }} /></span></div>
      <div className="card !p-3 flex items-center gap-3 flex-wrap">
        <label className="flex items-center gap-2 text-sm font-semibold">Không hoạt động
          <select className="select !w-auto !py-1.5" aria-label="Lọc người không hoạt động" value={idle} onChange={(e) => { setIdle(e.target.value as typeof idle); setPage(1) }}>
            <option value="">Tất cả</option><option value="30">Từ 30 ngày</option><option value="60">Từ 60 ngày</option><option value="90">Từ 90 ngày</option>
          </select></label>
        {idle && <>
          <span className="text-xs text-muted flex-1 min-w-[160px]">{data ? `${data.total} người không đăng nhập, xem hay hỏi gì từ ${idle} ngày (không tính tài khoản thử).` : 'Đang tải...'}</span>
          <button type="button" className="btn outline sm" disabled={busy || !data?.total} onClick={() => void remindAll()}><BellRing size={13} />Nhắc dùng hệ thống</button>
          {isAdmin && <button type="button" className="btn outline sm" disabled={busy || !data?.total} onClick={() => void lockAll()}><Lock size={13} />Khóa tài khoản</button>}
        </>}
      </div>
      {isAdmin && pageIds.length > 0 && <label className="md:hidden flex items-center gap-2 min-h-[44px] text-sm font-semibold"><input type="checkbox" className="!w-[22px] !h-[22px]" checked={allOnPage} onChange={toggleAll} />Chọn tất cả trang này</label>}
      {sentNote !== null && <div className="card !p-3 flex items-start gap-3 !border-amber-300 !bg-amber-50" role="status"><span className="flex-1 font-semibold text-amber-900">Đã đặt lại {sentNote} tài khoản, hãy gửi tệp riêng cho từng người và xóa tệp sau khi gửi.</span><button type="button" className="btn outline sm min-h-[44px]" onClick={() => setSentNote(null)}>Đã hiểu</button></div>}
      <ErrorBox error={error} onRetry={reload} />
      <div className="tbl-wrap hidden md:block"><table className="tbl"><thead><tr>{isAdmin && <th className="w-10"><input type="checkbox" className="!w-[20px] !h-[20px]" aria-label="Chọn tất cả trang này" checked={allOnPage} disabled={!pageIds.length} onChange={toggleAll} /></th>}<th>Người dùng</th><th title="Mức giao diện chỉ áp dụng cho Người dùng: Đơn giản là giao diện xưởng (chữ to, nút lớn), Đầy đủ là giao diện người đọc">Vai trò và mức giao diện</th><th title="Đọc và hỏi luôn có. Đóng góp tài liệu và đóng góp ý kiến bật riêng cho từng người dùng">Quyền của người dùng</th><th title="Tài liệu vượt cấp không hiện và AI không dùng để trả lời người này">Cấp kiến thức</th><th title="Lần muộn nhất người này đăng nhập, xem, tìm hoặc hỏi">Hoạt động gần nhất</th><th className="u-actcell"><span className="sr-only">Thao tác</span></th></tr></thead><tbody>
        {loading && !data && <tr><td colSpan={6}><Loading /></td></tr>}
        {data && list.length === 0 && <tr><td colSpan={6}><Empty text={only === 'pending' ? 'Không có tài khoản nào chờ duyệt.' : undefined} /></td></tr>}
        {list.map((u) => (<tr key={u.id}>{isAdmin && <td>{pickBox(u)}</td>}<td className="min-w-[200px] max-w-[240px]"><div className="font-bold flex items-center gap-1.5 flex-nowrap whitespace-nowrap"><span className="truncate">{u.name}</span> {u.id === me.id && <Pill sm tone="soft">Bạn</Pill>}{u.status === 'active' ? <Pill sm tone="ok">Hoạt động</Pill> : u.status === 'pending' ? <Pill sm tone="warn">Chờ duyệt</Pill> : <Pill sm tone="bad"><Lock size={11} />Bị khóa</Pill>}</div><div className="text-xs text-muted truncate">{u.email}</div></td>
          <td><select className="select !w-32 !py-1.5" aria-label={`Vai trò của ${u.name}`} title={ROLE_HINT[u.role]} disabled={busy || u.id === me.id} value={u.role} onChange={(e) => upd(u, { role: e.target.value as Role }, 'Đã đổi vai trò')}>{u.role === 'sponsor' && <option value="sponsor">{ROLE_LABEL.sponsor}</option>}{Object.entries(ROLE_PICK).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
          <td className="text-xs whitespace-nowrap">{u.role === 'user' ? <span title="Sửa trong menu ⋯: Đổi giao diện và quyền">{`${UI_LEVEL_LABEL[u.ui_level || 'full']} · ${[u.can_upload && 'đăng bài', u.can_feedback !== false && 'góp ý'].filter(Boolean).join(', ') || 'chỉ đọc, hỏi'}`}</span> : <span className="text-muted">{u.role === 'sponsor' ? 'Chỉ xem báo cáo' : 'Quản trị · đủ quyền'}</span>}</td>
          <td><select className="select !w-36 !py-1.5" aria-label={`Cấp kiến thức của ${u.name}`} title={u.knowledge_clearance == null ? `Theo vai trò: ${levelName(levelOf(u))}` : undefined} disabled={busy || u.id === me.id} value={u.knowledge_clearance ?? ''} onChange={(e) => void setLevel(u, e.target.value)}><option value="">Theo vai trò ({levelOf(u)})</option>{LEVELS.map((l) => <option key={l} value={l}>{l} {levelName(l)}</option>)}</select></td>
          <td className="whitespace-nowrap text-xs">{(u.last_activity_at || u.last_login_at) ? dt(u.last_activity_at || u.last_login_at) : <span className="text-muted">Chưa ghi nhận</span>}{typeof u.days_idle === 'number' && u.days_idle >= 30 && <span className="text-amber-700"> · vắng {u.days_idle} ngày</span>}</td>
          <td className="u-actcell">{userMenu(u)}</td></tr>))}
      </tbody></table></div>
      <ul className="m-0 p-0 list-none flex flex-col gap-2 md:hidden adm-cards">
        {loading && !data && <li><Loading /></li>}
        {list.map((u) => (<li key={u.id} className="adm-card">
          <div className="adm-card-top">{pickBox(u)}<b>{u.name}</b>{u.id === me.id && <Pill sm tone="soft">Bạn</Pill>}{u.status === 'active' ? <Pill sm tone="ok">Hoạt động</Pill> : u.status === 'pending' ? <Pill sm tone="warn">Chờ duyệt</Pill> : <Pill sm tone="bad"><Lock size={11} />Bị khóa</Pill>}<span className="ml-auto">{userMenu(u, true)}</span></div>
          <div className="adm-card-sub">{u.email} · {ROLE_LABEL[u.role]}{(u.last_activity_at || u.last_login_at) ? ` · ${dt(u.last_activity_at || u.last_login_at)}` : ''}{typeof u.days_idle === 'number' && u.days_idle >= 30 ? ` · vắng ${u.days_idle} ngày` : ''}</div>
          {cardOpen === u.id && <div className="adm-card-more">
            <select className="select" aria-label={`Vai trò của ${u.name}`} disabled={busy} value={u.role} onChange={(e) => upd(u, { role: e.target.value as Role }, 'Đã đổi vai trò')}>{u.role === 'sponsor' && <option value="sponsor">{ROLE_LABEL.sponsor}</option>}{Object.entries(ROLE_PICK).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            {u.role === 'user' && <>
              <select className="select" aria-label={`Mức giao diện của ${u.name}`} disabled={busy} value={u.ui_level || 'full'} onChange={(e) => upd(u, { ui_level: e.target.value as 'simple' | 'full' }, 'Đã đổi mức giao diện')}>{Object.entries(UI_LEVEL_LABEL).map(([v, l]) => <option key={v} value={v}>Giao diện {l.toLowerCase()}</option>)}</select>
              {permSwitches(u)}</>}
          </div>}
        </li>))}
      </ul>
      {data && !q.trim() && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      {data && q.trim() && data.total > 100 && <div className="text-xs text-muted">Đang lọc trong 100 người dùng đầu tiên ({data.total} người). Gõ cụ thể hơn để tìm nhanh.</div>}
      {permFor !== null && (() => { const u = list.find((x) => x.id === permFor); return u ? <Modal title={`Giao diện và quyền: ${u.name}`} size="sm" onClose={() => setPermFor(null)} footer={<button className="btn" onClick={() => setPermFor(null)}>Xong</button>}>
        <div className="grid gap-4">
          <Field label="Mức giao diện"><select className="select" aria-label={`Mức giao diện của ${u.name}`} disabled={busy} value={u.ui_level || 'full'} onChange={(e) => upd(u, { ui_level: e.target.value as 'simple' | 'full' }, 'Đã đổi mức giao diện')}>{Object.entries(UI_LEVEL_LABEL).map(([v, l]) => <option key={v} value={v}>Giao diện {l.toLowerCase()}</option>)}</select></Field>
          <Field label="Quyền">{permSwitches(u)}</Field>
        </div></Modal> : null })()}
      {rp && <Modal title={`Đặt lại mật khẩu: ${rp.user.name}`} size="sm" onClose={() => setRp(null)} footer={<><button className="btn outline" onClick={() => setRp(null)}>Hủy</button><button className="btn" disabled={busy || rp.password.length < 10} onClick={resetPw}>Đặt lại</button></>}>
        <div className="grid gap-4">
          <Field label="Mật khẩu mới (≥ 10 ký tự) *" hint="Không ai đọc lại được mật khẩu cũ. Gửi mật khẩu mới này cho người dùng qua kênh riêng và nhắc họ đổi. Phiên đang đăng nhập của họ (tối đa 1 giờ) chưa bị đăng xuất."><div className="flex gap-2"><input className="input flex-1" autoFocus autoComplete="off" value={rp.password} onChange={(e) => setRp({ ...rp, password: e.target.value })} /><button type="button" className="btn outline" onClick={() => setRp({ ...rp, password: tempPassword() })}>Tạo ngẫu nhiên</button></div>{rp.password && rp.password.length < 10 && <span className="text-xs text-red-600 font-semibold">Cần ít nhất 10 ký tự</span>}</Field>
        </div>
      </Modal>}
      {exporting && <ExportDialog users={selList} onClose={() => setExporting(false)} onDone={(n) => { setSentNote(n); setSel({}); reload() }} />}
      {purging && <PurgeDialog user={purging} me={{ id: me.id, name: me.name, email: me.email }} others={(data?.users || []).filter((o) => o.status === 'active' && o.id !== purging.id && o.id !== me.id).map((o) => ({ id: o.id, name: o.name, email: o.email }))} onClose={() => setPurging(null)} onDone={() => { setSel((s) => { const n = { ...s }; delete n[purging.id]; return n }); reload() }} />}
      {f && <Modal title="Tạo người dùng" size="sm" onClose={() => setF(null)} footer={<>{(!f.name.trim() || !f.email.includes('@') || f.password.length < 10) && <span className="text-xs text-amber-800 font-semibold mr-auto self-center" role="status">Còn thiếu: {[!f.name.trim() && 'họ tên', !f.email.includes('@') && 'email hợp lệ', f.password.length < 10 && 'mật khẩu từ 10 ký tự'].filter(Boolean).join('; ')}.</span>}<button className="btn outline" onClick={() => setF(null)}>Hủy</button><button className="btn" disabled={busy || !f.name.trim() || !f.email.includes('@') || f.password.length < 10} onClick={create}>Tạo</button></>}>
        <div className="grid gap-4"><Field label="Họ tên *"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email *"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Mật khẩu (≥ 10 ký tự) *"><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />{pwBad && f.password && <span className="text-xs text-red-600 font-semibold">Cần ít nhất 10 ký tự</span>}</Field>
          <Field label="Vai trò" hint={ROLE_HINT[f.role]}><select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as 'user' | 'admin' | 'ceo' })}>{Object.entries(ROLE_PICK).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          {f.role === 'user' && <>
            <Field label="Mức giao diện" hint="Đơn giản: chữ to, nút lớn, chỉ Hỏi và Làm theo quy trình. Đầy đủ: giao diện người đọc với tìm kiếm, tài liệu, lộ trình."><Seg value={f.ui_level} onChange={(v) => setF({ ...f, ui_level: v })} options={[{ value: 'simple', label: 'Đơn giản' }, { value: 'full', label: 'Đầy đủ' }]} /></Field>
            <Field label="Quyền của người dùng" hint="Đọc và hỏi luôn có."><div className="flex flex-col gap-2 text-sm">
              <label className="inline-flex items-center gap-2 opacity-50"><input type="checkbox" role="switch" checked disabled />Đọc và hỏi</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" role="switch" checked={f.can_upload} onChange={(e) => setF({ ...f, can_upload: e.target.checked })} />Đóng góp tài liệu</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" role="switch" checked={f.can_feedback} onChange={(e) => setF({ ...f, can_feedback: e.target.checked })} />Đóng góp ý kiến</label></div></Field></>}</div></Modal>}
    </div>)
}

// Trang Cài đặt đã tách ra pages/Settings.tsx; giữ tên cũ vì App.tsx nhập AdminSettings từ tệp này
export { default as AdminSettings } from './Settings'

// Nhật ký thao tác đã tách ra pages/Audit.tsx; giữ tên cũ vì App.tsx nhập Audit từ tệp này
export { Audit } from './Audit'

interface ImportRes { dry_run: boolean; total: number; valid: number; failed: number; duplicates: number; rows: { index: number; title: string; status: string; errors: string[]; item_id: number | null; warnings: string[] }[] }
const SAMPLE_JSON = `[
  {
    "type": "article",
    "title": "Cơ sở dữ liệu: quy trình sao lưu",
    "summary": "Sao lưu hằng ngày lúc 02:00",
    "content": "Sao lưu chạy lúc 02:00 mỗi ngày, mã hóa AES-256, giữ 30 ngày, khôi phục thử mỗi quý.",
    "space": "Vận hành",
    "owner_email": "an@congty.vn",
    "tags": ["van-hanh"],
    "risk_level": "R2"
  }
]`
export function ImportItems() {
  const [fmt, setFmt] = useState<'json' | 'csv'>('json')
  const [text, setText] = useState(SAMPLE_JSON)
  const [res, setRes] = useState<ImportRes | null>(null)
  const [done, setDone] = useState(false)
  const { busy, run } = useBusy()
  async function load() { const r = await deskApi().openText({ filters: [{ name: 'JSON / CSV', extensions: ['json', 'csv'] }] }); if (r.data) { setText(r.data.text); setFmt(r.data.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json'); setRes(null); setDone(false); toast.ok(`Đã nạp ${r.data.name}`) } }
  function body(dry: boolean) {
    if (fmt === 'json') {
      let items: unknown
      try { items = JSON.parse(text) } catch { throw new ApiError('JSON không hợp lệ', 0) }
      if (!Array.isArray(items)) throw new ApiError('JSON phải là một danh sách các mục', 0)
      return { dry_run: dry, format: 'json', items }
    }
    if (parseCsv(text).length < 2) throw new ApiError('CSV cần dòng tiêu đề và ít nhất một dòng dữ liệu', 0)
    return { dry_run: dry, format: 'csv', csv: text }
  }
  async function go(dry: boolean) {
    let b; try { b = body(dry) } catch (e) { return toast.error(e) }
    const r = await run(() => post<ImportRes>('/import/items', b), dry ? undefined : 'Đã nhập — các mục ở trạng thái nháp chờ duyệt')
    if (r) { setRes(r); setDone(!dry) }
  }
  const [onlyIssues, setOnlyIssues] = useState(false)
  const resRows = (res?.rows || []).filter((r) => !onlyIssues || r.status !== 'ok' || (r.warnings || []).length > 0)
  const resPg = useClientPage(resRows, 100)
  return (
    <div className="flex flex-col gap-5 max-w-[1200px]">
      <PageHeader title="Nhập hàng loạt" subtitle="Tối đa 500 dòng. Luôn chạy thử trước; mục nhập vào ở trạng thái nháp. Lĩnh vực, người sở hữu (owner_email) và thẻ phải tồn tại." actions={<button className="btn outline" onClick={load}><Upload size={15} />Nạp từ tệp</button>} />
      <Section title="Dữ liệu nhập" right={<Seg sm value={fmt} onChange={(v) => { setFmt(v); setRes(null) }} options={[{ value: 'json', label: 'JSON' }, { value: 'csv', label: 'CSV' }]} />}>
        {fmt === 'csv' && <p className="mt-0 text-xs text-muted">CSV chỉ phù hợp tài liệu / bài viết. Dòng đầu là tiêu đề cột: type,title,summary,content,space,owner_email,tags,risk_level…</p>}
        <textarea className="textarea font-mono text-[12.5px]" rows={14} value={text} onChange={(e) => { setText(e.target.value); setRes(null); setDone(false) }} />
        <div className="flex gap-3 mt-4"><button className="btn outline" disabled={busy || done} onClick={() => go(true)}><FileJson size={15} />Chạy thử (không ghi)</button>
          <button className="btn" disabled={busy || done || !res || res.dry_run === false || res.failed > 0 || res.valid === 0} onClick={() => go(false)}><FileSpreadsheet size={15} />Nhập thật</button>
          {res && res.dry_run && res.failed > 0 && <span className="text-sm text-red-600 font-semibold self-center">Sửa hết dòng lỗi rồi chạy thử lại trước khi nhập thật.</span>}</div>
      </Section>
      {res && (
        <Section title={res.dry_run ? 'Kết quả chạy thử' : 'Kết quả nhập thật'}>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4"><Stat label="Tổng dòng" value={res.total} /><Stat label="Hợp lệ" value={res.valid} /><Stat label="Lỗi" value={res.failed} /><Stat label="Trùng" value={res.duplicates} /></div>
          <label className="flex items-center gap-2 text-sm font-semibold mb-2 cursor-pointer w-fit"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />Chỉ hiện dòng có lỗi, trùng hoặc cảnh báo</label>
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>#</th><th>Tiêu đề</th><th>Trạng thái</th><th>Lỗi / cảnh báo</th><th>Mã mục</th></tr></thead><tbody>
            {resPg.rows.map((r) => <tr key={r.index}><td>{r.index + 1}</td><td className="font-bold">{r.title}</td><td><Pill sm tone={r.status === 'ok' ? 'ok' : r.status === 'duplicate' ? 'warn' : 'bad'}>{r.status}</Pill></td>
              <td className="text-xs">{[...(r.errors || []), ...(r.warnings || [])].join(' · ') || '—'}</td><td>{r.item_id ?? '—'}</td></tr>)}</tbody></table></div>
          <Pager page={resPg.page} pages={resPg.pages} total={resPg.total} onPage={resPg.setPage} />
        </Section>)}
    </div>)
}

export function ExportFull() {
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useGet<{ exported_at: string; items: unknown[]; total: number; pages: number }>('/export/full', { page, limit: 100 })
  async function dl() { try { const r = await download('/export/full', { page, limit: 100, download: 1 }, `memorable-export-trang-${page}.json`, [{ name: 'JSON', extensions: ['json'] }]); if (r.ok) toast.ok('Đã xuất tệp JSON') } catch (e) { toast.error(e) } }
  return (
    <div className="flex flex-col gap-4 max-w-[900px] adm-w-read">
      <PageHeader title="Xuất dữ liệu mục" subtitle="Chỉ quản trị viên. Xuất JSON theo trang (100 mục/trang) gồm mục, phiên bản, thẻ và thông tin tệp đính kèm (tên, loại, dung lượng, mã băm). Không kèm nội dung tệp, nên chưa phải bản sao lưu đầy đủ." />
      <ErrorBox error={error} onRetry={reload} />{loading && !data && <Loading />}
      {data && (<div className="card flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-4"><Stat label="Tổng số mục" value={data.total} /><Stat label="Số trang" value={data.pages} /><Stat label="Mục ở trang này" value={data.items.length} /></div>
        <div className="text-sm text-muted">Dữ liệu được tạo lúc {dt(data.exported_at)}.</div>
        <div className="flex gap-3 items-center"><button className="btn" onClick={dl}><Download size={15} />Tải trang {page} (.json)</button>
          <Pager page={page} pages={data.pages} onPage={setPage} /></div></div>)}
    </div>)
}

export function Connection() {
  const user = useAuth((s) => s.user)!
  const n = useNotices()
  const [cfg, setCfg] = useState<{ serverUrl: string } | null>(null)
  const [url, setUrl] = useState('')
  const [info, setInfo] = useState<{ version: string; electron: string; node: string; platform?: string } | null>(null)
  const [prof, setProf] = useState<{ id: number; name: string; email: string; role: string } | null>(null)
  useEffect(() => {
    deskApi().getConfig().then((r) => { if (r.data) { setCfg(r.data); setUrl(r.data.serverUrl) } })
    deskApi().info().then((r) => setInfo(r.data ?? null))
    get<typeof prof>('/user/profile').then(setProf).catch(() => undefined)
  }, [])
  async function save() { const r = await deskApi().setConfig({ serverUrl: url }); if (!r.ok) return toast.error(r.error); setCfg(r.data!); setUrl(r.data!.serverUrl); toast.ok('Đã lưu — kiểm tra kết nối…'); n.ping() }
  void api
  const desktop = !!info && info.platform !== 'web'
  return (
    <AdmWrap><div className="cn-page adm-w-read">
      <PageHeader title="Kết nối và tài khoản" />
      <div className="cn-top">
        <Section title="Máy chủ Memorable" right={<Pill tone={n.online ? 'ok' : n.online === false ? 'bad' : 'gray'}>{n.online ? `Online · ${n.ms} ms` : n.online === false ? 'Offline' : 'Đang kiểm tra'}</Pill>}>
          {desktop ? (<>
            <div className="cn-addr"><Field label="Địa chỉ máy chủ (cổng API)" className="flex-1"><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={APP_CONFIG.server} /></Field>
              <button className="btn" disabled={!url || url === cfg?.serverUrl} onClick={save}>Lưu</button></div>
            <p className="cn-note">Đổi địa chỉ máy chủ sẽ áp dụng ngay cho các thao tác tiếp theo.</p>
          </>) : <p className="cn-note">{n.online ? 'Kết nối ổn định, đang dùng máy chủ của công ty.' : n.online === false ? 'Chưa kết nối được máy chủ. Bấm Kiểm tra để thử lại.' : 'Đang kiểm tra kết nối…'}</p>}
          <div className="cn-act"><button className="btn outline" onClick={() => n.ping()}>Kiểm tra kết nối</button></div>
        </Section>
        <Section title="Tài khoản đang đăng nhập">
          <dl className="cn-kv">
            <div><dt>Họ tên</dt><dd>{prof?.name ?? user.name}</dd></div>
            <div><dt>Email</dt><dd className="adm-wrap">{prof?.email ?? user.email}</dd></div>
            <div><dt>Vai trò</dt><dd><Pill tone="soft" sm>{ROLE_LABEL[prof?.role ?? user.role]}</Pill></dd></div>
            <div><dt>Mã người dùng</dt><dd>#{prof?.id ?? user.id}</dd></div>
          </dl>
          <p className="cn-note">Phiên đăng nhập có hiệu lực 1 giờ; hết hạn ứng dụng sẽ yêu cầu đăng nhập lại.</p>
        </Section>
      </div>
      <Section title="Trợ lý của tôi"><MyAssistant /></Section>
      {desktop && info && <Section title="Về ứng dụng"><div className="cn-note">Memorable Desktop {info.version} · Electron {info.electron} · Node {info.node}</div></Section>}
    </div></AdmWrap>)
}
