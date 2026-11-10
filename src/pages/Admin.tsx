import { useEffect, useState } from 'react'
import { Download, FileJson, FileSpreadsheet, KeyRound, Lock, Plus, Unlock, Upload, UserCheck } from 'lucide-react'
import { ApiError, api, deskApi, download, get, patch, post, put, useGet } from '../lib/api'
import { parseCsv } from '../lib/csv'
import { dt, ROLE_HINT, ROLE_LABEL } from '../lib/format'
import { LEVELS, levelName, ROLE_LEVEL } from '../lib/knowledgeLevel'
import AccessRequests from '../components/AccessRequests'
import MyAssistant from '../components/MyAssistant'
import type { AdminUser, Audience, Role } from '../lib/types'
import { Empty, Field, Modal, PageHeader, Pill, Seg, SearchBox, Stat } from '../components/ui'
import { ErrorBox, Loading, Pager, Section, useBusy } from '../components/shared'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import { useNotices } from '../store/notices'
import { APP_CONFIG } from '../lib/appConfig'
import { reportOnboarding } from '../lib/onboardingNotice'
import { useClientPage } from '../components/ShowMore'
import { useRememberedState } from '../lib/viewState'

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
  const [only, setOnly] = useRememberedState<'all' | 'pending'>('users:only', 'all')
  const filter = only === 'pending' ? { status: 'pending' } : {}
  const { data, loading, error, reload } = useGet<{ users: AdminUser[]; total: number; page: number; pages: number }>('/admin/users', q.trim() ? { page: 1, limit: 100, ...filter } : { page, limit: 20, ...filter })
  // Đếm tài khoản chờ duyệt để hiện trên nút lọc
  const pending = useGet<{ total: number }>('/admin/users', { status: 'pending', page: 1, limit: 1 })
  const { busy, run } = useBusy()
  const [f, setF] = useState<{ name: string; email: string; password: string; role: Role; audience: Audience } | null>(null)
  async function create() { if (!f) return; const r = await run(() => post('/admin/users', { ...f, ...(f.role === 'reader' ? {} : { audience: undefined }) }), 'Đã tạo người dùng'); if (r) { setF(null); reload() } }
  const setLevel = async (u: AdminUser, v: string) => { await run(() => put(`/users/${u.id}/knowledge-clearance`, { level: v === '' ? null : Number(v) }), 'Đã đổi cấp kiến thức'); reload() }
  const upd = async (u: AdminUser, body: Partial<AdminUser>, ok: string) => { const r = await run(() => patch(`/admin/users/${u.id}`, body), ok); reportOnboarding(r, { who: u.name }); reload(); pending.reload() }
  const list = (data?.users || []).filter((u) => (u.name + u.email).toLowerCase().includes(q.toLowerCase()))
  const pwBad = !!f && f.password.length < 10
  const [rp, setRp] = useState<{ user: AdminUser; password: string } | null>(null)
  async function resetPw() { if (!rp) return; const r = await run(() => post(`/admin/users/${rp.user.id}/reset-password`, { password: rp.password }), `Đã đặt lại mật khẩu của ${rp.user.name}`); if (r) setRp(null) }
  const nPending = pending.data?.total || 0
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Người dùng & vai trò" subtitle="Người tự đăng ký phải được duyệt mới vào được, và luôn là Người đọc. Đổi vai trò, khối làm việc, khóa tài khoản tại đây." actions={<button className="btn" onClick={() => setF({ name: '', email: '', password: '', role: 'reader', audience: 'office' })}><Plus size={16} />Tạo người dùng</button>} />
      {nPending > 0 && only !== 'pending' && (
        <div className="card !p-3 flex items-center gap-3 flex-wrap !border-amber-300 !bg-amber-50"><UserCheck size={20} className="text-amber-700" /><span className="flex-1 font-semibold text-amber-900">Có {nPending} tài khoản mới đang chờ bạn duyệt.</span><button className="btn sm" onClick={() => { setOnly('pending'); setPage(1) }}>Xem và duyệt</button></div>)}
      <AccessRequests onDecided={reload} />
      <div className="card !p-3 flex items-center gap-3 flex-wrap"><SearchBox className="w-72" value={q} onChange={setQ} placeholder="Lọc theo tên / email…" />
        <Seg sm value={only} onChange={(v) => { setOnly(v); setPage(1) }} options={[{ value: 'all', label: 'Tất cả' }, { value: 'pending', label: nPending ? `Chờ duyệt (${nPending})` : 'Chờ duyệt' }]} /></div>
      <ErrorBox error={error} onRetry={reload} />
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Người dùng</th><th>Vai trò</th><th title="Chỉ áp dụng cho Người đọc: quyết định giao diện và tính năng AI">Khối làm việc</th><th title="Tài liệu vượt cấp không hiện và AI không dùng để trả lời người này">Cấp kiến thức</th><th>Trạng thái</th><th>Tạo lúc</th><th /></tr></thead><tbody>
        {loading && !data && <tr><td colSpan={7}><Loading /></td></tr>}
        {data && list.length === 0 && <tr><td colSpan={7}><Empty text={only === 'pending' ? 'Không có tài khoản nào chờ duyệt.' : undefined} /></td></tr>}
        {list.map((u) => (<tr key={u.id}><td><div className="font-bold">{u.name} {u.id === me.id && <Pill sm tone="soft">Bạn</Pill>}</div><div className="text-xs text-muted">{u.email}</div></td>
          <td><select className="select !w-40 !py-1.5" title={ROLE_HINT[u.role]} disabled={busy || u.id === me.id} value={u.role} onChange={(e) => upd(u, { role: e.target.value as Role }, 'Đã đổi vai trò')}>{Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
          <td>{u.role === 'reader'
            ? <select className="select !w-28 !py-1.5" disabled={busy} value={u.audience || ''} onChange={(e) => upd(u, { audience: e.target.value as Audience }, 'Đã đổi khối làm việc')}>{!u.audience && <option value="">Chưa chọn</option>}{Object.entries(AUDIENCE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : <span className="text-muted text-xs">Giao diện đầy đủ</span>}</td>
          <td><select className="select !w-40 !py-1.5" aria-label={`Cấp kiến thức của ${u.name}`} title={u.knowledge_clearance == null ? `Theo vai trò: ${levelName(ROLE_LEVEL[u.role])}` : undefined} disabled={busy || u.id === me.id} value={u.knowledge_clearance ?? ''} onChange={(e) => void setLevel(u, e.target.value)}><option value="">Theo vai trò ({ROLE_LEVEL[u.role]})</option>{LEVELS.map((l) => <option key={l} value={l}>{l} {levelName(l)}</option>)}</select></td>
          <td>{u.status === 'active' ? <Pill sm tone="ok">Hoạt động</Pill> : u.status === 'pending' ? <Pill sm tone="warn">Chờ duyệt</Pill> : <Pill sm tone="bad"><Lock size={11} />Bị khóa</Pill>}</td><td>{dt(u.created_at)}</td>
          <td className="num">{u.id !== me.id && <span className="inline-flex gap-1.5 justify-end">{(u.status === 'pending'
            ? <span className="inline-flex gap-1.5"><button className="btn sm" disabled={busy} onClick={() => upd(u, { status: 'active' }, `Đã duyệt tài khoản ${u.name}`)}><UserCheck size={13} />Duyệt</button><button className="btn outline sm" disabled={busy} onClick={() => upd(u, { status: 'locked' }, 'Đã từ chối (khóa) tài khoản')}>Từ chối</button></span>
            : u.status === 'active' ? <button className="btn outline sm" disabled={busy} onClick={() => upd(u, { status: 'locked' }, 'Đã khóa tài khoản')}><Lock size={13} />Khóa</button> : <button className="btn sm" disabled={busy} onClick={() => upd(u, { status: 'active' }, 'Đã mở khóa')}><Unlock size={13} />Mở khóa</button>)}{u.status !== 'pending' && <button className="btn outline sm" disabled={busy} onClick={() => setRp({ user: u, password: '' })}><KeyRound size={13} />Đặt lại mật khẩu</button>}</span>}</td></tr>))}
      </tbody></table></div>
      {data && !q.trim() && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      {data && q.trim() && data.total > 100 && <div className="text-xs text-muted">Đang lọc trong 100 người dùng đầu tiên ({data.total} người). Gõ cụ thể hơn để tìm nhanh.</div>}
      {rp && <Modal title={`Đặt lại mật khẩu: ${rp.user.name}`} size="sm" onClose={() => setRp(null)} footer={<><button className="btn outline" onClick={() => setRp(null)}>Hủy</button><button className="btn" disabled={busy || rp.password.length < 10} onClick={resetPw}>Đặt lại</button></>}>
        <div className="grid gap-4">
          <Field label="Mật khẩu mới (≥ 10 ký tự) *" hint="Không ai đọc lại được mật khẩu cũ. Gửi mật khẩu mới này cho người dùng qua kênh riêng và nhắc họ đổi. Phiên đang đăng nhập của họ (tối đa 1 giờ) chưa bị đăng xuất."><div className="flex gap-2"><input className="input flex-1" autoFocus autoComplete="off" value={rp.password} onChange={(e) => setRp({ ...rp, password: e.target.value })} /><button type="button" className="btn outline" onClick={() => setRp({ ...rp, password: tempPassword() })}>Tạo ngẫu nhiên</button></div>{rp.password && rp.password.length < 10 && <span className="text-xs text-red-600 font-semibold">Cần ít nhất 10 ký tự</span>}</Field>
        </div>
      </Modal>}
      {f && <Modal title="Tạo người dùng" size="sm" onClose={() => setF(null)} footer={<><button className="btn outline" onClick={() => setF(null)}>Hủy</button><button className="btn" disabled={busy || !f.name.trim() || !f.email.includes('@') || pwBad} onClick={create}>Tạo</button></>}>
        <div className="grid gap-4"><Field label="Họ tên *"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email *"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Mật khẩu (≥ 10 ký tự) *"><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />{pwBad && f.password && <span className="text-xs text-red-600 font-semibold">Cần ít nhất 10 ký tự</span>}</Field>
          <Field label="Vai trò" hint={ROLE_HINT[f.role]}><select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          {f.role === 'reader' && <Field label="Khối làm việc" hint="Văn phòng: giao diện đầy đủ. Sản xuất: chữ to, nói để hỏi, chụp ảnh hỏi, báo hỏng."><Seg value={f.audience} onChange={(v) => setF({ ...f, audience: v })} options={[{ value: 'office', label: 'Văn phòng' }, { value: 'field', label: 'Sản xuất' }]} /></Field>}</div></Modal>}
    </div>)
}

// Trang Cài đặt đã tách ra pages/Settings.tsx; giữ tên cũ vì App.tsx nhập AdminSettings từ tệp này
export { default as AdminSettings } from './Settings'

export function Audit() {
  const [page, setPage] = useState(1)
  const [f, setF] = useState({ action: '', target_table: '', target_id: '', user_id: '', from: '', to: '' })
  const q = { page, limit: 50, action: f.action, target_table: f.target_table, target_id: f.target_id, user_id: f.user_id, from: f.from, to: f.to }
  const { data, loading, error, reload } = useGet<{ logs: { id: number; user_id: number; action: string; target_table: string; target_id: number; action_time: string; details: string }[]; total: number; page: number; pages: number }>('/audit-logs', q)
  const [view, setView] = useState<string | null>(null)
  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setPage(1) }
  async function csv() { try { const r = await download('/audit-logs', { ...q, format: 'csv', page: undefined, limit: undefined }, 'nhat-ky-kiem-toan.csv', [{ name: 'CSV', extensions: ['csv'] }]); if (r.ok) toast.ok('Đã xuất CSV') } catch (e) { toast.error(e) } }
  const pretty = (d: string) => { try { return JSON.stringify(JSON.parse(d), null, 2) } catch { return d } }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Nhật ký kiểm toán" subtitle="Mọi thao tác quan trọng đều được ghi lại" actions={<button className="btn outline" onClick={csv}><Download size={15} />Xuất CSV</button>} />
      <div className="card !p-4 grid grid-cols-2 md:grid-cols-6 gap-3">
        <input className="input" placeholder="Hành động (item.approve)" value={f.action} onChange={(e) => set('action', e.target.value)} />
        <input className="input" placeholder="Bảng (ITEM)" value={f.target_table} onChange={(e) => set('target_table', e.target.value)} />
        <input className="input" placeholder="Mã đối tượng" inputMode="numeric" value={f.target_id} onChange={(e) => set('target_id', e.target.value.replace(/\D/g, ''))} />
        <input className="input" placeholder="Mã người dùng" inputMode="numeric" value={f.user_id} onChange={(e) => set('user_id', e.target.value.replace(/\D/g, ''))} />
        <input type="date" className="input" value={f.from} onChange={(e) => set('from', e.target.value)} /><input type="date" className="input" value={f.to} onChange={(e) => set('to', e.target.value)} />
      </div>
      <ErrorBox error={error} onRetry={reload} />
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Thời gian</th><th>Người dùng</th><th>Hành động</th><th>Đối tượng</th><th>Chi tiết</th></tr></thead><tbody>
        {loading && !data && <tr><td colSpan={5}><Loading /></td></tr>}
        {data && data.logs.length === 0 && <tr><td colSpan={5}><Empty /></td></tr>}
        {data?.logs.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{dt(l.action_time)}</td><td>#{l.user_id}</td><td><Pill sm tone="soft">{l.action}</Pill></td><td>{l.target_table} #{l.target_id}</td>
          <td><div className="max-w-[320px]"><button className="text-left truncate w-full font-mono text-xs text-muted cursor-pointer bg-transparent border-0 hover:text-brand-700" onClick={() => setView(pretty(l.details))}>{l.details}</button></div></td></tr>)}</tbody></table></div>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      {view && <Modal title="Chi tiết nhật ký" size="md" onClose={() => setView(null)}><pre className="m-0 text-xs whitespace-pre-wrap">{view}</pre></Modal>}
    </div>)
}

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
    <div className="flex flex-col gap-4 max-w-[900px]">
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
  const [info, setInfo] = useState<{ version: string; electron: string; node: string } | null>(null)
  const [prof, setProf] = useState<{ id: number; name: string; email: string; role: string } | null>(null)
  useEffect(() => {
    deskApi().getConfig().then((r) => { if (r.data) { setCfg(r.data); setUrl(r.data.serverUrl) } })
    deskApi().info().then((r) => setInfo(r.data ?? null))
    get<typeof prof>('/user/profile').then(setProf).catch(() => undefined)
  }, [])
  async function save() { const r = await deskApi().setConfig({ serverUrl: url }); if (!r.ok) return toast.error(r.error); setCfg(r.data!); setUrl(r.data!.serverUrl); toast.ok('Đã lưu — kiểm tra kết nối…'); n.ping() }
  void api
  return (
    <div className="flex flex-col gap-5 max-w-[900px]">
      <PageHeader title="Kết nối & tài khoản" />
      <Section title="Máy chủ Memorable API" right={<Pill tone={n.online ? 'ok' : n.online === false ? 'bad' : 'gray'}>{n.online ? `Online · ${n.ms} ms` : n.online === false ? 'Offline' : 'Đang kiểm tra'}</Pill>}>
        <div className="flex gap-3 items-end"><Field label="Địa chỉ máy chủ (cổng API)" className="flex-1"><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={APP_CONFIG.server} /></Field>
          <button className="btn" disabled={!url || url === cfg?.serverUrl} onClick={save}>Lưu</button><button className="btn outline" onClick={() => n.ping()}>Kiểm tra</button></div>
        <p className="text-xs text-muted mb-0">Đổi địa chỉ máy chủ sẽ áp dụng ngay cho các thao tác tiếp theo.</p>
      </Section>
      <Section title="Trợ lý của tôi"><MyAssistant /></Section>
      <Section title="Tài khoản đang đăng nhập"><div className="grid grid-cols-2 gap-4">
        <div><div className="text-[11px] font-bold text-muted">Họ tên</div><div className="font-bold">{prof?.name ?? user.name}</div></div>
        <div><div className="text-[11px] font-bold text-muted">Email</div><div className="font-bold">{prof?.email ?? user.email}</div></div>
        <div><div className="text-[11px] font-bold text-muted">Vai trò</div><Pill tone="soft" sm>{ROLE_LABEL[prof?.role ?? user.role]}</Pill></div>
        <div><div className="text-[11px] font-bold text-muted">Mã người dùng</div><div className="font-bold flex items-center gap-1"><KeyRound size={14} />#{prof?.id ?? user.id}</div></div></div>
        <p className="text-xs text-muted mb-0">Token đăng nhập có hiệu lực 1 giờ; hết hạn ứng dụng sẽ yêu cầu đăng nhập lại.</p></Section>
      {info && <Section title="Về ứng dụng"><div className="text-sm text-muted">Memorable Desktop {info.version} · Electron {info.electron} · Node {info.node}</div></Section>}
    </div>)
}
