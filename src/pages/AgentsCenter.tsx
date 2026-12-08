import { ReactNode, useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BarChart3, Bot, CheckCircle2, Copy, ExternalLink, KeyRound, Loader2, Play, Plug, Plus, ScrollText, ShieldCheck, Users, Webhook, Wrench } from 'lucide-react'
import { get } from '../lib/api'
import { can } from '../lib/permissions'
import { LEVEL_LABEL } from '../lib/knowledgeLevel'
import { dt } from '../lib/format'
import {
  AgentClient, ClientInput, ClientKind, ClientLog, ClientUsageSummary, IntegrationJobItem, IntegrationWebhookItem,
  KIND_LABEL, SCOPE_TEXT, STATUS_TEXT, SystemAgent, SystemOverview, agentsError, ago,
  cancelIntegrationJob, clientLogs, clientUsage, createClient, loadClients, loadIntegrationJobs,
  loadIntegrationWebhooks, loadSystem, Kit, loadKit, num, revokeClient, rotateClientKey,
  runAgent, toggleAgent, toggleIntegrationWebhook, updateClient, usd,
} from '../lib/agentsCenter'
import type { Space } from '../lib/types'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { Empty, Field, Modal, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import ToolKitTab from '../components/ToolKit'
import AgentList from '../components/phongagent/AgentList'
import PageGoal from '../components/admin/PageGoal'

type Tab = 'he-thong' | 'phong-agent' | 'cong-cu' | 'tich-hop' | 'tro-ly'

// ---------------------------------------------------------------- Agent hệ thống
function SystemCard({ a, readOnly, onChanged }: { a: SystemAgent; readOnly: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState<'toggle' | 'run' | null>(null)
  async function flip() {
    setBusy('toggle')
    try { await toggleAgent(a.id, !a.enabled); toast.ok(a.enabled ? `Đã tắt ${a.name}` : `Đã bật ${a.name}`); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(null) }
  }
  async function run() {
    setBusy('run')
    try { const r = await runAgent(a.id); toast.ok(r.message || 'Đã chạy xong'); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(null) }
  }
  return (
    <li className={clsx('ac-card', !a.enabled && 'off')}>
      <div className="ac-card-top">
        <h3>{a.name}</h3>
        {!readOnly && a.can_toggle
          ? <button type="button" role="switch" aria-checked={a.enabled} aria-label={`${a.enabled ? 'Tắt' : 'Bật'} ${a.name}`} disabled={busy !== null} className={clsx('ac-switch', a.enabled && 'on')} onClick={() => void flip()}><span /></button>
          : <Pill tone={a.enabled ? 'ok' : 'gray'} sm>{a.enabled ? 'Đang bật' : 'Đã tắt'}</Pill>}
      </div>
      <p className="ac-does">{a.does}</p>
      <dl className="ac-meta">
        <div><dt>Lịch chạy</dt><dd>{a.schedule}</dd></div>
        <div><dt>Lần chạy gần nhất</dt><dd title={a.last_run_at ? dt(a.last_run_at) : undefined}>{ago(a.last_run_at)}</dd></div>
        {a.uses_ai && <div><dt>30 ngày qua</dt><dd>{a.calls_30d} lượt · {usd(a.cost_30d_usd)}</dd></div>}
      </dl>
      {a.errors_30d > 0 && <p className="ac-error"><AlertTriangle size={14} />{a.errors_30d} lượt gặp lỗi trong 30 ngày, gần nhất {ago(a.last_error_at).toLowerCase()}</p>}
      {!readOnly && a.can_run && (
        <div className="ac-card-foot">
          <button className="btn" disabled={busy !== null || !a.enabled} title={a.enabled ? undefined : 'Bật Agent trước khi chạy'} onClick={() => void run()}>
            {busy === 'run' ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}Chạy ngay
          </button>
        </div>)}
    </li>)
}

function SystemTab({ admin }: { admin: boolean }) {
  const [kit, setKit] = useState<Kit | null>(null)
  useEffect(() => { loadKit().then(setKit).catch(() => {}) }, [])
  const [data, setData] = useState<SystemOverview | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(async () => { try { setData(await loadSystem()); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [])
  useEffect(() => { void load() }, [load])
  if (err && !data) return <ErrorBox error={err} onRetry={() => void load()} />
  if (!data) return <Loading />
  const b = data.breaker
  return (
    <div className="ac-stack">
      <div className={clsx('ac-breaker', b.paused && 'paused')} role="status">
        {b.paused ? <AlertTriangle size={18} /> : <ShieldCheck size={18} />}
        <span><b>Cầu dao AI:</b> {b.paused ? `${b.message}. Các Agent dùng AI sẽ chờ.` : 'bình thường, các Agent dùng AI đang chạy được.'}</span>
        <span className="ac-total">Chi phí AI 30 ngày: <b>{usd(data.total_cost_30d_usd)}</b></span>
      </div>
      {kit && (
        <div className="ac-breaker" role="status">
          <Wrench size={18} />
          <span><b>Kho công cụ:</b> {kit.total} công cụ · chi phí 0 đ · đã dùng {num(kit.calls_30d)} lượt</span>
          {admin && <Link className="ac-total" to="/trung-tam-agent?tab=cong-cu">Xem kho công cụ</Link>}
        </div>)}
      {data.read_only && <p className="ac-note">Bạn xem ở chế độ chỉ đọc. Quản trị viên là người bật, tắt và chạy các Agent.</p>}
      <ul className="ac-grid">{data.agents.map((a) => <SystemCard key={a.id} a={a} readOnly={data.read_only} onChanged={() => void load()} />)}</ul>
    </div>)
}

// ---------------------------------------------------------------- Cổng tích hợp & Agent ngoài
const default90Days = () => new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)

const emptyForm = (): ClientInput & { expires_at: string; ip_text: string } => ({
  name: '',
  description: '',
  owner_name: '',
  kind: 'integration',
  scopes: ['meta:read', 'spaces:read', 'documents:read', 'search:run', 'tools:run'],
  max_level: 1,
  space_ids: [],
  write_space_ids: [],
  rate_per_hour: 300,
  daily_quota: 20000,
  ai_monthly_usd: 0,
  expires_at: default90Days(),
  ip_text: '',
})

const WRITE_SCOPES = new Set(['documents:write', 'documents:submit', 'files:upload', 'import:bulk', 'intake:write'])

function ClientForm({ initial, spaces, onClose, onSaved }: { initial: AgentClient | null; spaces: Space[]; onClose: () => void; onSaved: (key: string | null) => void }) {
  const [f, setF] = useState(() => initial
    ? {
      name: initial.name,
      description: initial.description || '',
      owner_name: initial.owner_name || '',
      kind: (initial.kind || 'integration') as ClientKind,
      scopes: initial.scopes || [],
      max_level: initial.max_level,
      space_ids: initial.space_ids || [],
      write_space_ids: initial.write_space_ids || [],
      rate_per_hour: initial.rate_per_hour,
      daily_quota: initial.daily_quota ?? 20000,
      ai_monthly_usd: initial.ai_monthly_usd ?? 0,
      expires_at: initial.expires_at ? initial.expires_at.slice(0, 10) : '',
      ip_text: (initial.ip_allowlist || []).join(', '),
    }
    : emptyForm())
  const [busy, setBusy] = useState(false)
  const toggle = <T,>(list: T[] | undefined, v: T) => ((list || []).includes(v) ? (list || []).filter((x) => x !== v) : [...(list || []), v])
  const hasWriteScope = (f.scopes || []).some((s) => WRITE_SCOPES.has(s))
  const valid = (f.name || '').trim().length >= 3 && (f.scopes || []).length > 0 && (!hasWriteScope || (f.write_space_ids || []).length > 0)

  async function save() {
    setBusy(true)
    const ipList = (f.ip_text || '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean)
    const body: ClientInput = {
      name: f.name,
      description: f.description || null,
      owner_name: f.owner_name || null,
      kind: f.kind,
      scopes: f.scopes,
      max_level: f.max_level,
      space_ids: f.space_ids,
      write_space_ids: f.write_space_ids,
      ip_allowlist: ipList,
      rate_per_hour: f.rate_per_hour,
      daily_quota: f.daily_quota,
      ai_monthly_usd: f.ai_monthly_usd,
      expires_at: f.expires_at || null,
    }
    try {
      if (initial) { await updateClient(initial.id, body); toast.ok('Đã lưu cấu hình khóa tích hợp'); onSaved(null) }
      else { const r = await createClient(body); onSaved(r.access_key) }
    } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }

  return (
    <Modal title={initial ? 'Sửa khóa tích hợp' : 'Tạo khóa Cổng tích hợp dữ liệu'} onClose={onClose} size="lg"
      footer={<><button className="btn ghost" onClick={onClose}>Hủy</button><button className="btn" disabled={!valid || busy} onClick={() => void save()}>{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo và nhận khóa'}</button></>}>
      <div className="ac-form">
        <div className="ac-row2">
          <Field label="Tên khóa / Hệ thống kết nối"><input className="input" value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ví dụ: Đồng bộ ERP / PowerBI / Trợ lý đối tác" /></Field>
          <Field label="Loại tích hợp">
            <select className="select" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ClientKind })}>
              {(Object.keys(KIND_LABEL) as ClientKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </Field>
        </div>
        <div className="ac-row2">
          <Field label="Mục đích sử dụng"><input className="input" value={f.description || ''} maxLength={500} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Ví dụ: Xuất báo cáo SOP hàng đêm và nạp tài liệu nháp" /></Field>
          <Field label="Người / Bộ phận phụ trách"><input className="input" value={f.owner_name || ''} maxLength={120} onChange={(e) => setF({ ...f, owner_name: e.target.value })} placeholder="Ví dụ: Phòng CNTT" /></Field>
        </div>
        <fieldset className="ac-fs"><legend>Phạm vi quyền (Scopes)</legend>
          {Object.keys(SCOPE_TEXT).map((s) => (
            <label key={s} className="ac-check">
              <input type="checkbox" checked={(f.scopes || []).includes(s)} onChange={() => setF({ ...f, scopes: toggle(f.scopes, s) })} />
              <span><b>{SCOPE_TEXT[s].label}</b> <code className="text-xs opacity-70">({s})</code><small>{SCOPE_TEXT[s].hint}</small></span>
            </label>))}
        </fieldset>
        <div className="ac-row2">
          <Field label="Cấp tri thức tối đa được đọc" hint="Tài liệu Hạn chế (Restricted) tuyệt đối không bao giờ lọt qua cổng tích hợp.">
            <select className="select" value={f.max_level} onChange={(e) => setF({ ...f, max_level: Number(e.target.value) as 1 | 2 | 3 })}>{([1, 2, 3] as const).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select>
          </Field>
          <Field label="Giới hạn lượt gọi mỗi giờ"><input className="input" type="number" min={1} max={5000} value={f.rate_per_hour} onChange={(e) => setF({ ...f, rate_per_hour: Math.max(1, Number(e.target.value) || 1) })} /></Field>
          <Field label="Hạn mức lượt gọi mỗi ngày"><input className="input" type="number" min={10} max={200000} value={f.daily_quota ?? 20000} onChange={(e) => setF({ ...f, daily_quota: Math.max(10, Number(e.target.value) || 20000) })} /></Field>
          <Field label="Ngân sách AI tháng (USD)" hint="Chỉ dùng cho điểm cuối /integration/v1/ask. Đặt 0 nếu không dùng AI."><input className="input" type="number" min={0} step="0.5" value={f.ai_monthly_usd ?? 0} onChange={(e) => setF({ ...f, ai_monthly_usd: Math.max(0, Number(e.target.value) || 0) })} /></Field>
          <Field label="Ngày hết hạn (mặc định 90 ngày)"><input className="input" type="date" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></Field>
          <Field label="Danh sách IP cho phép (IP Allowlist)" hint="Cách nhau dấu phẩy (ví dụ: 203.0.113.5, 10.10.0.0/24). Để trống nếu cho phép mọi IP."><input className="input" value={f.ip_text} onChange={(e) => setF({ ...f, ip_text: e.target.value })} placeholder="Để trống = mọi IP" /></Field>
        </div>
        <fieldset className="ac-fs"><legend>Lĩnh vực được ĐỌC (space_ids)</legend>
          <p className="ac-hint">{(f.space_ids || []).length ? 'Chỉ đọc các lĩnh vực đã chọn.' : 'Không chọn gì nghĩa là đọc tất cả lĩnh vực không Hạn chế.'}</p>
          <div className="ac-spaces">{spaces.map((s) => <label key={s.id} className="ac-check slim"><input type="checkbox" checked={(f.space_ids || []).includes(s.id)} onChange={() => setF({ ...f, space_ids: toggle(f.space_ids, s.id) })} /><span>{s.name}</span></label>)}</div>
        </fieldset>
        <fieldset className="ac-fs"><legend>Lĩnh vực được GHI / NẠP BÀI NHÁP (write_space_ids)</legend>
          <p className="ac-hint">{hasWriteScope ? 'Bắt buộc chọn ít nhất 1 lĩnh vực đích khi cấp quyền ghi/nhập. Bài nạp vào luôn ở trạng thái Nháp hoặc Chờ duyệt.' : 'Chỉ cần chọn nếu khóa có quyền tạo tài liệu hoặc nhập hàng loạt.'}</p>
          <div className="ac-spaces">{spaces.map((s) => <label key={s.id} className="ac-check slim"><input type="checkbox" checked={(f.write_space_ids || []).includes(s.id)} onChange={() => setF({ ...f, write_space_ids: toggle(f.write_space_ids, s.id) })} /><span>{s.name}</span></label>)}</div>
        </fieldset>
      </div>
    </Modal>)
}

function KeyReveal({ keyText, onClose }: { keyText: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  async function copy() { try { await navigator.clipboard.writeText(keyText); setCopied(true) } catch { toast.warn('Không tự sao chép được, hãy bôi đen và sao chép tay.') } }
  return (
    <Modal title="Khóa truy cập Cổng tích hợp" onClose={onClose} closable={false} footer={<button className="btn" onClick={onClose}>Tôi đã lưu khóa</button>}>
      <div className="ac-key">
        <p className="ac-warn"><AlertTriangle size={16} />Khóa này chỉ hiện <b>một lần duy nhất</b>. Hãy sao chép và lưu vào nơi an toàn ngay bây giờ. Khi đổi khóa, khóa cũ vẫn hoạt động song song trong 24 giờ để tránh gián đoạn.</p>
        <code className="ac-key-box" data-testid="agent-key">{keyText}</code>
        <button className="btn outline" onClick={() => void copy()}>{copied ? <CheckCircle2 size={15} /> : <Copy size={15} />}{copied ? 'Đã sao chép' : 'Sao chép khóa'}</button>
        <p className="ac-hint">Gửi khóa trong header <code>Authorization: Bearer {'<khóa>'}</code> hoặc <code>X-API-Key: {'<khóa>'}</code> khi gọi <code>/integration/v1/*</code>.</p>
      </div>
    </Modal>)
}

function LogsModal({ c, onClose }: { c: AgentClient; onClose: () => void }) {
  const [logs, setLogs] = useState<ClientLog[] | null>(null)
  useEffect(() => { clientLogs(c.id).then((r) => setLogs(r.logs)).catch((e) => { toast.error(agentsError(e)); setLogs([]) }) }, [c.id])
  return (
    <Modal title={`Nhật ký gọi: ${c.name}`} onClose={onClose} size="lg">
      {!logs ? <Loading /> : !logs.length ? <Empty text="Khóa này chưa gọi lần nào" /> : (
        <div className="ac-table-wrap"><table className="ac-table">
          <thead><tr><th>Thời điểm</th><th>Đường dẫn</th><th>Kết quả</th><th>Số mục</th><th>Dung lượng</th><th>Thời gian</th></tr></thead>
          <tbody>{logs.map((l, i) => <tr key={i}><td>{dt(l.at)}</td><td><code>{l.path}</code></td><td><Pill tone={l.status < 300 ? 'ok' : l.status === 429 ? 'warn' : 'bad'} sm>{l.status < 300 ? `OK (${l.status})` : l.status === 429 ? 'Quá hạn mức (429)' : `Lỗi (${l.status})`}</Pill></td><td>{l.results ?? '—'}</td><td>{l.bytes != null ? `${num(l.bytes)} B` : '—'}</td><td>{l.ms != null ? `${l.ms} ms` : '—'}</td></tr>)}</tbody>
        </table></div>)}
      <p className="ac-hint">Nhật ký chỉ ghi đường dẫn, mã trạng thái và dung lượng, tuyệt đối không lưu khóa hay nội dung tài liệu (SEC-09).</p>
    </Modal>)
}

function UsageModal({ c, onClose }: { c: AgentClient; onClose: () => void }) {
  const [u, setU] = useState<ClientUsageSummary | null>(null)
  useEffect(() => { clientUsage(c.id, 30).then(setU).catch((e) => { toast.error(agentsError(e)) }) }, [c.id])
  return (
    <Modal title={`Thống kê 30 ngày: ${c.name}`} onClose={onClose} size="lg">
      {!u ? <Loading /> : (
        <div className="ac-stack">
          <dl className="ac-meta">
            <div><dt>Tổng lượt gọi</dt><dd>{num(u.totals.calls)} lượt ({num(u.totals.errors)} lỗi)</dd></div>
            <div><dt>Tổng dung lượng truyền</dt><dd>{(u.totals.bytes / (1024 * 1024)).toFixed(2)} MB</dd></div>
            <div><dt>Chi phí AI (/ask)</dt><dd>{usd(u.totals.cost_usd)}</dd></div>
            <div><dt>Tác vụ lô lớn</dt><dd>{u.jobs.exports} bản xuất · {u.jobs.imports} bản nhập</dd></div>
          </dl>
          {u.top_paths.length > 0 && (
            <div className="ac-table-wrap"><table className="ac-table">
              <thead><tr><th>Điểm cuối gọi nhiều nhất</th><th>Số lượt gọi</th></tr></thead>
              <tbody>{u.top_paths.map((p, i) => <tr key={i}><td><code>{p.path}</code></td><td>{num(p.calls)}</td></tr>)}</tbody>
            </table></div>)}
        </div>)}
    </Modal>)
}

function ClientCard({ c, spaces, onEdit, onChanged, onKey, openLogs }: { c: AgentClient; spaces: Space[]; onEdit: () => void; onChanged: () => void; onKey: (k: string) => void; openLogs?: boolean }) {
  const [logs, setLogs] = useState(!!openLogs) // nút "Điều tra" từ cảnh báo: mở sẵn nhật ký gọi của khóa
  const [usage, setUsage] = useState(false)
  const [busy, setBusy] = useState(false)
  const readNames = (c.space_ids || []).map((id) => spaces.find((s) => s.id === id)?.name).filter(Boolean)
  const writeNames = (c.write_space_ids || []).map((id) => spaces.find((s) => s.id === id)?.name).filter(Boolean)
  async function rotate() {
    if (!(await confirmDialog('Đổi khóa mới?', 'Khóa cũ vẫn tiếp tục hoạt động song song trong 24 giờ chuyển tiếp (SEC-11) để hệ thống đối tác kịp cập nhật không bị gián đoạn.', { okText: 'Đổi khóa' }))) return
    setBusy(true)
    try { const r = await rotateClientKey(c.id); onKey(r.access_key); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  async function revoke() {
    if (!(await confirmDialog(`Thu hồi "${c.name}"?`, 'Khóa dừng hoạt động ngay lập tức, khóa luôn tài khoản dịch vụ và hủy mọi tác vụ xuất/nhập đang chạy (SEC-25).', { danger: true, okText: 'Thu hồi' }))) return
    setBusy(true)
    try { await revokeClient(c.id); toast.ok('Đã thu hồi khóa và hủy các tác vụ đang chạy'); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <li className={clsx('ac-card', c.status !== 'active' && 'off')}>
      <div className="ac-card-top">
        <h3>{c.name}</h3>
        <div className="flex items-center gap-1.5">
          {c.kind && <Pill tone="gray" sm>{KIND_LABEL[c.kind] || c.kind}</Pill>}
          {c.rotation_active && <span title={c.prev_key_expires_at ? `Khóa cũ còn hiệu lực đến ${dt(c.prev_key_expires_at)}` : undefined}><Pill tone="warn" sm>Đang chuyển khóa 24h</Pill></span>}
          <Pill tone={c.status === 'active' ? 'ok' : 'gray'} sm>{STATUS_TEXT[c.status] || c.status}</Pill>
        </div>
      </div>
      {c.description && <p className="ac-does">{c.description}</p>}
      <dl className="ac-meta">
        {c.owner_name && <div><dt>Phụ trách</dt><dd>{c.owner_name}</dd></div>}
        <div><dt>Quyền ({c.scopes.length})</dt><dd>{c.scopes.slice(0, 5).map((s) => SCOPE_TEXT[s]?.label || s).join(', ')}{c.scopes.length > 5 ? ` +${c.scopes.length - 5} quyền khác` : ''}</dd></div>
        <div><dt>Cấp đọc tối đa</dt><dd>Đến {LEVEL_LABEL[c.max_level]}</dd></div>
        <div><dt>Lĩnh vực đọc</dt><dd>{readNames.length ? readNames.join(', ') : 'Tất cả (trừ Hạn chế)'}</dd></div>
        {writeNames.length > 0 && <div><dt>Lĩnh vực ghi</dt><dd>{writeNames.join(', ')}</dd></div>}
        <div><dt>Hạn mức</dt><dd>{c.rate_per_hour}/giờ · {num(c.daily_quota || 20000)}/ngày</dd></div>
        <div><dt>Khóa</dt><dd><code>{c.key_hint}</code></dd></div>
        <div><dt>Gọi gần nhất</dt><dd>{c.last_used_at ? ago(c.last_used_at) : 'Chưa gọi'}</dd></div>
        {c.expires_at && <div><dt>Hết hạn</dt><dd>{dt(c.expires_at, false)}</dd></div>}
      </dl>
      <div className="ac-card-foot wrap">
        <button className="btn outline" onClick={onEdit}>Sửa phạm vi</button>
        <button className="btn outline" onClick={() => setUsage(true)}><BarChart3 size={15} />Thống kê</button>
        <button className="btn outline" onClick={() => setLogs(true)}><ScrollText size={15} />Nhật ký gọi</button>
        {c.status !== 'revoked' && <button className="btn outline" disabled={busy} onClick={() => void rotate()}><KeyRound size={15} />Xoay khóa (24h)</button>}
        {c.status !== 'revoked' && <button className="btn outline ac-danger" disabled={busy} onClick={() => void revoke()}>Thu hồi</button>}
      </div>
      {logs && <LogsModal c={c} onClose={() => setLogs(false)} />}
      {usage && <UsageModal c={c} onClose={() => setUsage(false)} />}
    </li>)
}

function ClientsTab() {
  const khoaParam = useSearchParams()[0].get('khoa')
  const [list, setList] = useState<AgentClient[] | null>(null)
  const [spaces, setSpaces] = useState<Space[]>([])
  const [jobs, setJobs] = useState<IntegrationJobItem[]>([])
  const [webhooks, setWebhooks] = useState<IntegrationWebhookItem[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [form, setForm] = useState<AgentClient | 'new' | null>(null)
  const [key, setKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [cRes, jRes, wRes] = await Promise.all([
        loadClients(),
        loadIntegrationJobs().catch(() => ({ jobs: [] })),
        loadIntegrationWebhooks().catch(() => ({ webhooks: [] })),
      ])
      setList(cRes.clients)
      setJobs(jRes.jobs || [])
      setWebhooks(wRes.webhooks || [])
      setErr(null)
    } catch (e) { setErr(agentsError(e)) }
  }, [])

  useEffect(() => { void load(); get<Space[]>('/spaces').then(setSpaces).catch(() => {}) }, [load])

  async function onCancelJob(id: number) {
    try { await cancelIntegrationJob(id); toast.ok('Đã hủy tác vụ'); void load() } catch (e) { toast.error(agentsError(e)) }
  }
  async function onToggleWebhook(w: IntegrationWebhookItem) {
    try { await toggleIntegrationWebhook(w.id, !w.active); toast.ok(w.active ? 'Đã tạm tắt Webhook' : 'Đã bật lại Webhook'); void load() } catch (e) { toast.error(agentsError(e)) }
  }

  if (err && !list) return <ErrorBox error={err} onRetry={() => void load()} />
  if (!list) return <Loading />

  const apiHost = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:3001'
  const swaggerUrl = `${apiHost}/integration/v1/swagger`
  const openApiUrl = `${apiHost}/integration/v1/openapi.json`

  return (
    <div className="ac-stack">
      <div className="ac-breaker" role="region" aria-label="Tài liệu Swagger Cổng tích hợp">
        <Plug size={18} />
        <span>
          <b>Cổng tích hợp dữ liệu có khóa (<code>/integration/v1/*</code>):</b> Hỗ trợ đọc/xuất lô lớn (JSONL, CSV, Markdown ZIP, NDJSON), nạp bài nháp/chờ duyệt, chạy 20+ công cụ 0 đ và Webhook ký HMAC.
        </span>
        <span className="ac-total flex items-center gap-3">
          <a className="btn outline" href={swaggerUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />Mở trang Swagger</a>
          <a className="btn ghost" href={openApiUrl} target="_blank" rel="noreferrer">OpenAPI JSON</a>
        </span>
      </div>

      <div className="ac-bar">
        <p className="ac-intro">Mỗi hệ thống bên ngoài được cấp khóa riêng theo nguyên tắc đặc quyền tối thiểu. Tài liệu <b>Hạn chế (Restricted)</b> không bao giờ lọt ra hoặc được nạp vào.</p>
        <button className="btn" onClick={() => setForm('new')}><Plus size={15} />Tạo khóa tích hợp</button>
      </div>

      {!list.length ? <Empty text="Chưa có khóa tích hợp nào được cấp" icon={<Plug size={34} strokeWidth={1.5} />} /> : (
        <ul className="ac-grid">{list.map((c) => <ClientCard key={c.id} c={c} spaces={spaces} onEdit={() => setForm(c)} onChanged={() => void load()} onKey={setKey} openLogs={String(c.id) === khoaParam} />)}</ul>)}

      {jobs.length > 0 && (
        <section className="ac-card ac-wide">
          <div className="ac-card-top"><h3>Tác vụ Xuất / Nhập hàng loạt gần đây ({jobs.length})</h3></div>
          <div className="ac-table-wrap"><table className="ac-table">
            <thead><tr><th>Mã</th><th>Khóa</th><th>Loại</th><th>Định dạng</th><th>Trạng thái</th><th>Tiến độ</th><th>Dung lượng</th><th>Thời gian</th><th>Thao tác</th></tr></thead>
            <tbody>{jobs.slice(0, 15).map((j) => (
              <tr key={j.id}>
                <td><code>{j.job_uid.slice(0, 10)}…</code></td>
                <td>#{j.client_id}</td>
                <td>{j.kind === 'export' ? 'Xuất dữ liệu' : `Nhập dữ liệu${j.dry_run ? ' (chạy thử)' : ''}`}</td>
                <td><code>{j.format}</code></td>
                <td><Pill tone={j.status === 'done' ? 'ok' : j.status === 'running' || j.status === 'queued' ? 'warn' : 'gray'} sm>{j.status}</Pill></td>
                <td>{j.processed_rows}/{j.total_rows} (OK: {j.ok_rows}, Lỗi: {j.error_rows})</td>
                <td>{j.bytes ? `${(j.bytes / 1024).toFixed(1)} KB` : '—'}</td>
                <td>{ago(j.created_at)}</td>
                <td>{(j.status === 'running' || j.status === 'queued') && <button className="btn outline ac-danger" onClick={() => void onCancelJob(j.id)}>Hủy</button>}</td>
              </tr>))}</tbody>
          </table></div>
        </section>)}

      {webhooks.length > 0 && (
        <section className="ac-card ac-wide">
          <div className="ac-card-top"><h3>Đăng ký Webhook sự kiện ({webhooks.length})</h3></div>
          <div className="ac-table-wrap"><table className="ac-table">
            <thead><tr><th>ID</th><th>Khóa</th><th>URL nhận sự kiện (HTTPS)</th><th>Sự kiện đăng ký</th><th>Trạng thái</th><th>Lỗi liên tiếp</th><th>Gửi gần nhất</th><th>Thao tác</th></tr></thead>
            <tbody>{webhooks.map((w) => (
              <tr key={w.id}>
                <td>#{w.id}</td>
                <td>#{w.client_id}</td>
                <td><code>{w.url}</code></td>
                <td>{(w.events || []).join(', ')}</td>
                <td><Pill tone={w.active ? 'ok' : 'gray'} sm>{w.active ? 'Đang bật' : 'Đã tắt'}</Pill></td>
                <td>{w.fail_count}</td>
                <td>{ago(w.last_sent_at)}</td>
                <td><button className="btn outline" onClick={() => void onToggleWebhook(w)}><Webhook size={14} />{w.active ? 'Tạm tắt' : 'Bật lại'}</button></td>
              </tr>))}</tbody>
          </table></div>
        </section>)}

      {form && <ClientForm initial={form === 'new' ? null : form} spaces={spaces} onClose={() => setForm(null)} onSaved={(k) => { setForm(null); if (k) setKey(k); void load() }} />}
      {key && <KeyReveal keyText={key} onClose={() => setKey(null)} />}
    </div>)
}

// ---------------------------------------------------------------- trang
export default function AgentsCenter() {
  const role = useAuth((s) => s.user?.role)
  const admin = can(role, 'admin')
  const [sp, setSp] = useSearchParams()
  const tab = ((admin || sp.get('tab') === 'phong-agent' ? (sp.get('tab') as Tab) : 'he-thong') || 'he-thong')
  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: 'he-thong', label: 'Agent hệ thống', icon: <Bot size={15} /> },
    { id: 'phong-agent', label: 'Phòng Agent', icon: <Users size={15} /> },
    { id: 'cong-cu', label: 'Kho công cụ', icon: <Wrench size={15} /> },
    { id: 'tich-hop', label: 'Agent tích hợp', icon: <Plug size={15} /> },
    { id: 'tro-ly', label: 'Trợ lý tùy chỉnh', icon: <ShieldCheck size={15} /> },
  ]
  return (
    <div className="ac-page">
      <PageHeader title="Trung tâm Agent" subtitle="Theo dõi và điều khiển mọi Agent của hệ thống, và quản lý các Agent bên ngoài được phép rút tri thức." />
      <PageGoal id="agent" />
      <div className="page-tabs" role="tablist">{tabs.filter((t) => admin || t.id === 'he-thong' || t.id === 'phong-agent').map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={clsx(tab === t.id && 'on')} onClick={() => setSp(t.id === 'he-thong' ? {} : { tab: t.id })}>{t.icon}{t.label}</button>)}</div>
      {tab === 'phong-agent' ? <AgentList admin={admin} /> : tab === 'cong-cu' && admin ? <ToolKitTab /> : tab === 'tich-hop' && admin ? <ClientsTab /> : tab === 'tro-ly' && admin ? (
        <section className="ac-card ac-wide">
          <h3>Trợ lý tùy chỉnh</h3>
          <p className="ac-does">Mỗi người tự lập trợ lý riêng từ thư viện kỹ năng, trò chuyện với trợ lý và xem trí nhớ của nó. Trợ lý chạy bằng quyền của chính người dùng, không dùng khóa ở tab Agent tích hợp.</p>
          <div className="ac-card-foot"><Link className="btn" to="/agents"><Bot size={15} />Mở trợ lý tùy chỉnh</Link></div>
        </section>) : <SystemTab admin={admin} />}
    </div>)
}
