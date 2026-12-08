import TestToggle from '../components/TestToggle'
import { useShowTest } from '../lib/testData'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ClipboardCheck, Eraser } from 'lucide-react'
import { useGet } from '../lib/api'
import { dt } from '../lib/format'
import { AUDIT_ACTION } from '../lib/auditLabels'
import type { AdminUser } from '../lib/types'
import { Empty, PageHeader, Pill } from '../components/ui'

/** Email/tên dài: cho phép ngắt dòng trước @ và dấu chấm, không gãy giữa từ. */
const Soft = ({ text }: { text: string }) => <>{text.split(/(?=[@.])/).map((p, i) => <span key={i}>{i > 0 && <wbr />}{p}</span>)}</>
import { HelpTip } from '../components/settings/HelpTip'
import { ErrorBox, Loading, Pager } from '../components/shared'
import BackupCard from '../components/admin/BackupCard'
import ItemPick from '../components/ItemPick'
import FilterChips, { chipTime, type FilterChip } from '../components/FilterChips'

interface LoginRow { id: number; user_id: number | null; user_name: string | null; login_name: string; ok: boolean; reason: string; ip: string | null; user_agent: string | null; created_at: string }
interface Suspicious { kind: 'account' | 'ip'; value: string; fails: number; last_at: string }
interface DocRow { id: number; action_time: string; user_id: number; user_name: string | null; action: string; item_id: number | null; title: string | null; filename: string | null; count: number | null; ip: string | null }

// Lý do đăng nhập thất bại: chỉ sai mật khẩu/bị chặn là cảnh báo (cam); còn lại là tình huống thường, nhãn trung tính
const REASON_TONE: Record<string, 'warn' | 'gray'> = { bad_password: 'warn', locked: 'warn' }
const REASON: Record<string, string> = { ok: 'Thành công', bad_password: 'Sai mật khẩu', unknown: 'Không có tài khoản này', locked: 'Bị chặn tạm vì sai nhiều', pending: 'Tài khoản chờ duyệt', inactive: 'Tài khoản bị khóa' }
const DOC_ACTIONS = ['item.view', 'attachment.download', 'attachment.delete', 'item.archive', 'item.restore', 'drive.trash', 'drive.restore', 'item.export']
const DOC_LABEL: Record<string, string> = { ...AUDIT_ACTION, 'attachment.delete': 'Xóa tệp đính kèm', 'item.export': 'Xuất tài liệu' }

function Logins() {
  const [onlyFailed, setOnlyFailed] = useState(false)
  const [showTest, setShowTest] = useShowTest()
  // Bộ lọc điều tra từ nút "Điều tra" của cảnh báo: ?tai_khoan=&ip=&tu=&den= (tu, den là thời điểm ISO)
  const [sp, setSp] = useSearchParams()
  const flt = { account: sp.get('tai_khoan') || '', ip: sp.get('ip') || '', from: sp.get('tu') || '', to: sp.get('den') || '' }
  const dropParam = (...keys: string[]) => { const n = new URLSearchParams(sp); keys.forEach((k) => n.delete(k)); setSp(n, { replace: true }) }
  const chips: FilterChip[] = [
    flt.account && { label: `Tài khoản ${flt.account}`, onClear: () => dropParam('tai_khoan') },
    flt.ip && { label: `Địa chỉ mạng ${flt.ip}`, onClear: () => dropParam('ip') },
    (flt.from || flt.to) && { label: `Giờ ${flt.from ? chipTime(flt.from) : '...'} đến ${flt.to ? chipTime(flt.to) : '...'}`, onClear: () => dropParam('tu', 'den') },
  ].filter(Boolean) as FilterChip[]
  const filtered = chips.length > 0
  const { data: raw, loading, error, reload } = useGet<{ logins: LoginRow[]; suspicious: Suspicious[]; ok_24h: number; failed_24h: number }>('/admin/safety/logins', { limit: filtered ? 100 : 30, failed: onlyFailed, account: flt.account || undefined, ip: flt.ip || undefined, from: flt.from || undefined, to: flt.to || undefined })
  const isTestLogin = (l: LoginRow) => /\.test$/i.test(l.login_name || '') || /^\s*(?:qa\d*|kho\d*|nt)[-_\s]/i.test(l.user_name || '')
  const data = raw && (showTest ? raw : { ...raw, logins: raw.logins.filter((l) => !isTestLogin(l)) })
  const nHidden = raw && data ? raw.logins.length - data.logins.length : 0
  return (
    <section className="adm-sec" id="dang-nhap" aria-label="Đăng nhập">
      <h2>Đăng nhập gần đây</h2>
      <ErrorBox error={error} onRetry={reload} />
      <FilterChips chips={chips} onClearAll={() => dropParam('tai_khoan', 'ip', 'tu', 'den')} />
      {data && <div className="adm-stats two">
        <div className="adm-stat"><span className="adm-stat-l">Đăng nhập thành công (24 giờ)</span><b>{data.ok_24h}</b></div>
        <div className="adm-stat"><span className="adm-stat-l">Đăng nhập sai (24 giờ)</span><b className={data.failed_24h > 0 ? 'warn' : ''}>{data.failed_24h}</b></div>
      </div>}
      {data && data.suspicious.length > 0 && <div role="alert" className="adm-note bad col">
        <div className="adm-note-t"><AlertTriangle size={14} aria-hidden />Đăng nhập sai bất thường</div>
        <ul className="m-0 p-0 list-none flex flex-col gap-1 text-sm">{data.suspicious.map((s) => <li key={s.kind + s.value} className="break-all">{s.kind === 'account' ? 'Tài khoản' : 'Địa chỉ mạng'} <b><Soft text={s.value} /></b>: sai {s.fails} lần trong 24 giờ, lần cuối {dt(s.last_at)}</li>)}</ul>
      </div>}
      <div className="adm-toolrow"><label className="adm-check"><input type="checkbox" checked={onlyFailed} onChange={(e) => setOnlyFailed(e.target.checked)} />Chỉ hiện các lần sai</label><TestToggle show={showTest} onChange={setShowTest} hidden={nHidden} /></div>
      {loading && !data && <Loading />}
      {data && data.logins.length === 0 && <Empty text={filtered ? "Không có lần đăng nhập nào khớp bộ lọc" : "Chưa có lần đăng nhập nào được ghi"} />}
      {data && data.logins.length > 0 && <>
        <div className="tbl-wrap hidden md:block"><table className="tbl"><thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Kết quả</th><th>Địa chỉ mạng</th><th>Thiết bị</th></tr></thead><tbody>
          {data.logins.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{dt(l.created_at)}</td><td>{l.user_name ? <><div className="font-semibold">{l.user_name}</div><div className="text-xs text-muted adm-wrap"><Soft text={l.login_name} /></div></> : <div className="adm-wrap"><Soft text={l.login_name} /></div>}</td>
            <td>{l.ok ? <Pill sm tone="ok">Thành công</Pill> : <Pill sm tone={REASON_TONE[l.reason] || 'gray'}>{REASON[l.reason] || 'Thất bại'}</Pill>}</td><td className="break-all">{l.ip || '—'}</td><td>{l.user_agent || '—'}</td></tr>)}
        </tbody></table></div>
        <ul className="m-0 p-0 list-none flex flex-col gap-2 md:hidden">{data.logins.map((l) => <li key={l.id} className="card !p-3 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2"><b className="break-all"><Soft text={l.user_name || l.login_name} /></b>{l.ok ? <Pill sm tone="ok">Thành công</Pill> : <Pill sm tone={REASON_TONE[l.reason] || 'gray'}>{REASON[l.reason] || 'Thất bại'}</Pill>}</div>
          {l.user_name && <div className="text-xs text-muted break-all"><Soft text={l.login_name} /></div>}
          <div className="text-xs text-muted">{dt(l.created_at)} · {l.ip || '—'} · {l.user_agent || '—'}</div></li>)}</ul></>}
    </section>)
}

function Documents() {
  const [page, setPage] = useState(1)
  const [f, setF] = useState({ action: '', user_id: '', from: '', to: '' })
  const [item, setItem] = useState<{ id: number; title: string } | null>(null)
  const users = useGet<{ users: AdminUser[] }>('/admin/users', { page: 1, limit: 100 })
  const q = { page, limit: 20, action: f.action, user_id: f.user_id, item_id: item?.id, from: f.from, to: f.to }
  const { data, loading, error, reload } = useGet<{ logs: DocRow[]; total: number; page: number; pages: number }>('/admin/safety/documents', q)
  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setPage(1) }
  const actions = useMemo(() => DOC_ACTIONS.slice().sort((a, b) => DOC_LABEL[a].localeCompare(DOC_LABEL[b], 'vi')), [])
  const what = (r: DocRow) => (r.count && !r.title ? `${r.count} tài liệu` : r.title || (r.item_id ? 'Tài liệu đã xóa hoặc không còn' : '—'))
  return (
    <section className="adm-sec" aria-label="Nhật ký tài liệu">
      <h2>Ai đã xem, tải, xóa tài liệu<HelpTip className="adm-only" label="Nhật ký tài liệu">Mỗi người xem một tài liệu chỉ ghi một lần trong 30 phút.</HelpTip></h2>
      <div className="adm-filters">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select className="select min-h-[44px]" aria-label="Lọc theo người" value={f.user_id} onChange={(e) => set('user_id', e.target.value)}><option value="">Mọi người</option>{(users.data?.users || []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <select className="select min-h-[44px]" aria-label="Lọc theo việc đã làm" value={f.action} onChange={(e) => set('action', e.target.value)}><option value="">Mọi việc</option>{actions.map((a) => <option key={a} value={a}>{DOC_LABEL[a]}</option>)}</select>
          <label className="flex items-center gap-2 text-xs text-muted">Từ ngày<input type="date" className="input min-h-[44px] flex-1 min-w-0" value={f.from} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="flex items-center gap-2 text-xs text-muted">Đến ngày<input type="date" className="input min-h-[44px] flex-1 min-w-0" value={f.to} onChange={(e) => set('to', e.target.value)} /></label>
        </div>
        <div><div className="text-xs text-muted font-semibold mb-1">Tài liệu (không bắt buộc)</div><ItemPick value={item} onChange={(v) => { setItem(v); setPage(1) }} /></div>
      </div>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.logs.length === 0 && <Empty text="Không có bản ghi nào khớp" />}
      {data && data.logs.length > 0 && <>
        <div className="tbl-wrap hidden md:block"><table className="tbl"><thead><tr><th>Thời gian</th><th>Người</th><th>Việc đã làm</th><th>Tài liệu</th><th>Địa chỉ mạng</th></tr></thead><tbody>
          {data.logs.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{dt(r.action_time)}</td><td>{r.user_name || `Tài khoản số ${r.user_id}`}</td><td><Pill sm tone="soft">{DOC_LABEL[r.action] || r.action}</Pill></td>
            <td><div className="max-w-[360px] truncate font-semibold" title={what(r)}>{what(r)}</div>{r.filename && r.title !== r.filename && <div className="text-xs text-muted truncate">{r.filename}</div>}</td><td className="break-all">{r.ip || '—'}</td></tr>)}
        </tbody></table></div>
        <ul className="m-0 p-0 list-none flex flex-col gap-2 md:hidden">{data.logs.map((r) => <li key={r.id} className="card !p-3 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 flex-wrap"><Pill sm tone="soft">{DOC_LABEL[r.action] || r.action}</Pill><span className="text-xs text-muted">{dt(r.action_time)}</span></div>
          <div className="font-semibold break-words">{what(r)}</div>
          <div className="text-xs text-muted">{r.user_name || `Tài khoản số ${r.user_id}`}{r.ip ? ` · ${r.ip}` : ''}</div></li>)}</ul>
        <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /></>}
    </section>)
}

/** An toàn hệ thống (Admin): sao lưu, đăng nhập lạ, ai đã xem hoặc tải hoặc xóa tài liệu. */
export default function SystemSafety() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="An toàn hệ thống" actions={<><Link to="/ra-soat-dinh-ky" className="btn outline sm no-underline"><ClipboardCheck size={15} aria-hidden />Rà soát định kỳ</Link><Link to="/don-du-lieu-thu" className="btn outline sm no-underline"><Eraser size={15} aria-hidden />Dọn dữ liệu thử</Link></>} />
      <BackupCard />
      <Logins />
      <Documents />
    </div>)
}
