// Phần "Việc cần sửa" của trang Tổng quan Admin: cảnh báo đang đúng lúc này, lỗi AI nhóm theo tính năng, tệp đọc lỗi (đọc lại ngay),
// bản trùng (lưu trữ hàng loạt), lối vào dọn dữ liệu thử. Mọi số lấy từ /admin-ops/*; không dùng AI. Mỗi khối tự lo đang tải, lỗi, rỗng.
import { ReactNode, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, ArrowRight, Bot, ChevronDown, Copy, FileWarning, FlaskConical, Plug, RefreshCw, Search, UserCog, Wallet } from 'lucide-react'
import { ApiError, get, post, useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { ago } from '../../lib/incident'
import { aiErrorHint } from '../../lib/aiFeatureLabels'
import { confirmDialog, toast } from '../../store/ui'
import OrphanDocs, { useOrphanCount } from './OrphanDocs'

export interface AdminAlert { key: string; type: string; level: 'warn' | 'bad'; text: string; link: string; investigate?: { label: string; to: string }[] }

interface ErrGroup { feature: string; feature_name: string; status: string; status_name: string; count: number; last_at: string }
interface AiErrors { days: number; calls: number; errors: number; error_pct: number; groups: ErrGroup[] }
interface FailedFile { id: number; filename: string; item: { id: number; title: string }; reason: string; may_use_ai: boolean }
interface FailedFiles { total: number; shown: number; files: FailedFile[]; ai_may_cost: number; ai_blocked: boolean; worker_enabled: boolean }
interface DupGroup { keep: { id: number; title: string; status: string }; extras: { id: number; title: string; status: string }[] }
interface Dups { groups: number; extras: number; shown: number; list: DupGroup[] }
interface TestData { total: number }

const MAX_ROWS = 5

const ALERT_SHOW = 6

/** Tách câu cảnh báo: câu đầu là ý chính, phần sau (chi tiết, lời khuyên) thành dòng phụ. */
function splitAlert(text: string): [string, string] {
  const m = text.match(/^(.+?[.!?])\s+(\S.*)$/s)
  return m ? [m[1], m[2]] : [text, '']
}

function AlertCard({ a }: { a: AdminAlert }) {
  const bad = a.level === 'bad'
  const [main, sub] = splitAlert(a.text)
  const Ic = a.type === 'admin_ai_budget' ? Wallet : a.type === 'admin_ai_errors' ? Bot : a.type === 'admin_orphans' ? UserCog : AlertTriangle
  return (
    <li className={clsx('fa-card', a.level)}>
      <div className="fa-top">
        <span className="fa-chip"><Ic size={13} aria-hidden />{bad ? 'Nghiêm trọng' : 'Cần chú ý'}</span>
      </div>
      <div className="fa-body">
        <Link to={a.link} className="fa-main">{main}</Link>
        {!!sub && <p className="fa-sub">{sub}</p>}
      </div>
      <div className="fa-foot">
        {a.investigate?.length ? (
          <>
            <span className="fa-lbl"><Search size={13} aria-hidden />Điều tra</span>
            {a.investigate.map((i) => <Link key={i.to} to={i.to} className="fa-act">{i.label}<ArrowRight size={13} aria-hidden /></Link>)}
          </>) : <Link to={a.link} className="fa-act">Mở nơi xử lý<ArrowRight size={13} aria-hidden /></Link>}
      </div>
    </li>)
}

/** Cảnh báo chủ động: đứng đầu trang, lưới thẻ 2 cột (nặng trước), tối đa 6 thẻ, còn lại mở rộng tại chỗ. */
export function AdminAlertsBlock({ reloadKey }: { reloadKey: number }) {
  const { data } = useGet<{ alerts: AdminAlert[] }>('/admin-ops/alerts', { k: reloadKey })
  const [all, setAll] = useState(false)
  if (!data) return null
  const list = [...data.alerts].sort((x, y) => Number(y.level === 'bad') - Number(x.level === 'bad'))
  const shown = all ? list : list.slice(0, ALERT_SHOW)
  const rest = list.length - shown.length
  return (
    <section className="fa" aria-label="Cảnh báo">
      <h2 className="hm-h">Cảnh báo{!!list.length && <b className="fa-n">{list.length}</b>}</h2>
      {list.length ? (
        <div className="fa-wrap">
          <ul className="fa-grid">{shown.map((a) => <AlertCard key={a.key} a={a} />)}</ul>
          {(rest > 0 || (all && list.length > ALERT_SHOW)) && (
            <button type="button" className="fa-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? 'Thu gọn' : `Xem thêm ${rest} cảnh báo`}<ChevronDown size={14} className={clsx(all && 'on')} aria-hidden />
            </button>)}
        </div>) : <div className="adm-empty">Hiện không có cảnh báo nào.</div>}
    </section>)
}

/** Mở sẵn khối được chỉ tới bằng đường dẫn /?open=<khối> (từ cảnh báo, thông báo) và cuộn tới nó. */
function useOpenFrom(key: string) {
  const [sp] = useSearchParams()
  const want = sp.get('open') === key
  const [open, setOpen] = useState(want)
  useEffect(() => {
    if (!want) return
    setOpen(true)
    const t = window.setTimeout(() => document.getElementById(`fx-${key}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 300)
    return () => window.clearTimeout(t)
  }, [want, key])
  return [open, setOpen] as const
}

function Fold({ id, icon, title, count, tone, open, onToggle, children }: { id: string; icon: ReactNode; title: string; count: string; tone?: 'bad' | 'warn'; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section id={`fx-${id}`} className={clsx('fx-card', tone)}>
      <button type="button" className="fx-head" aria-expanded={open} onClick={onToggle}>
        <span className="fx-ic">{icon}</span>
        <span className="fx-t">{title}</span>
        <b className="fx-n">{count}</b>
        <ChevronDown size={18} className={clsx('fx-c', open && 'on')} aria-hidden />
      </button>
      {open && <div className="fx-body">{children}</div>}
    </section>)
}

// ------------------------------------------------------------------ lỗi AI
function AiErrorsFold({ reloadKey }: { reloadKey: number }) {
  const [days, setDays] = useState<1 | 7>(1)
  const [open, setOpen] = useOpenFrom('ai_errors')
  const [all, setAll] = useState(false)
  const { data, loading, error } = useGet<AiErrors>('/admin-ops/ai-errors', { days: String(days), k: reloadKey })
  const paused = useGet<{ paused?: { paused: boolean; reason?: string } }>('/ai/status').data?.paused
  const groups = data?.groups || []
  const shown = all ? groups : groups.slice(0, MAX_ROWS)
  const label = `${days === 1 ? '24 giờ' : '7 ngày'}`
  const count = error ? 'Chưa tải được' : data ? (data.errors ? `${num(data.errors)} lượt lỗi` : 'Không có') : '...'
  return (
    <Fold id="ai_errors" icon={<Bot size={18} />} title={`Lỗi AI trong ${label}`} count={count} tone={data && data.error_pct > 5 ? 'bad' : undefined} open={open} onToggle={() => setOpen(!open)}>
      <div className="fx-tabs" role="group" aria-label="Chọn khoảng thời gian">
        {([1, 7] as const).map((d) => <button key={d} type="button" className={clsx(days === d && 'on')} aria-pressed={days === d} onClick={() => setDays(d)}>{d === 1 ? '24 giờ' : '7 ngày'}</button>)}
      </div>
      {error ? <div className="fx-none">Chưa lấy được số liệu lỗi AI. Bấm Làm mới để thử lại.</div> : loading && !data ? <div className="fx-none">Đang tải...</div> : !data || !groups.length ? <div className="fx-none ok">Không có lượt AI nào bị lỗi trong {label}.</div> : (
        <>
          <p className="fx-sum">{num(data.errors)} trên {num(data.calls)} lượt gọi AI bị lỗi ({data.error_pct}%).</p>
          <ul className="fx-list">
            {shown.map((g) => (
              <li key={`${g.feature}-${g.status}`}>
                <div className="fx-row"><b>{g.feature_name}</b><span>{g.status_name}</span><em>{num(g.count)} lượt</em><time>{ago(g.last_at)}</time></div>
                <p className="fx-hint">{aiErrorHint(g.feature, g.status, paused?.paused ? paused : null)}</p>
              </li>))}
          </ul>
          {groups.length > MAX_ROWS && <button type="button" className="fx-more" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${groups.length - MAX_ROWS} nhóm lỗi`}</button>}
        </>)}
      <Link className="fx-link" to="/reports?tab=ai">Xem chi phí và nhật ký AI</Link>
    </Fold>)
}

// ------------------------------------------------------------------ tệp đọc lỗi
const retryText = (r: { queued: number; may_use_ai: number; ai_blocked: boolean; more?: boolean }) =>
  `Đã xếp ${num(r.queued)} tệp vào hàng đợi đọc lại${r.ai_blocked ? '. AI đang tạm dừng nên tệp cần AI sẽ chờ' : ''}${r.more ? '. Còn tệp lỗi khác, bấm lần nữa để xếp tiếp' : ''}.`

function FailedFilesFold({ reloadKey, bump }: { reloadKey: number; bump: () => void }) {
  const [open, setOpen] = useOpenFrom('files')
  const [busy, setBusy] = useState<number | 'all' | null>(null)
  const { data, loading, error, reload } = useGet<FailedFiles>('/admin-ops/failed-files', { k: reloadKey })
  const files = data?.files || []
  const run = async (body: { ids?: number[]; all?: boolean }, key: number | 'all') => {
    setBusy(key)
    try {
      const r = await post<{ queued: number; may_use_ai: number; ai_blocked: boolean; more: boolean }>('/admin-ops/failed-files/retry', body)
      toast.ok(retryText(r))
      await reload(); bump()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) } finally { setBusy(null) }
  }
  const retryAll = async () => {
    if (!data) return
    const ai = data.ai_may_cost > 0
    const msg = `Xếp ${num(Math.min(data.total, 200))} tệp lỗi vào hàng đợi để đọc lại.${ai ? ` Khoảng ${num(data.ai_may_cost)} tệp là ảnh, PDF hoặc ghi âm nên có thể tốn AI (tính vào ngân sách tháng).` : ' Các tệp này đọc không cần AI.'}${data.ai_blocked ? ' AI đang tạm dừng hoặc hết ngân sách: tệp cần AI sẽ chờ đến khi AI chạy lại.' : ''}`
    if (!(await confirmDialog('Đọc lại các tệp lỗi?', msg, { okText: 'Đọc lại' }))) return
    await run({ all: true }, 'all')
  }
  const count = error ? 'Chưa tải được' : data ? (data.total ? `${num(data.total)} tệp` : 'Không có') : '...'
  return (
    <Fold id="files" icon={<FileWarning size={18} />} title="Tệp đọc lỗi" count={count} tone={data && data.total ? 'warn' : undefined} open={open} onToggle={() => setOpen(!open)}>
      {error ? <div className="fx-none">Chưa lấy được danh sách tệp lỗi.</div> : loading && !data ? <div className="fx-none">Đang tải...</div> : !data || !data.total ? <div className="fx-none ok">Không có tệp nào đọc lỗi.</div> : (
        <>
          {!data.worker_enabled && <p className="fx-warn">Bộ xử lý nền chưa chạy trên máy chủ này nên chưa đọc lại được.</p>}
          <button type="button" className="fx-btn primary" disabled={busy !== null || !data.worker_enabled} onClick={() => void retryAll()}>
            <RefreshCw size={16} className={clsx(busy === 'all' && 'spin')} aria-hidden />
            {busy === 'all' ? 'Đang xếp hàng...' : `Đọc lại tất cả (${num(Math.min(data.total, 200))} tệp)${data.ai_may_cost ? ', có thể tốn AI' : ''}`}
          </button>
          <ul className="fx-list">
            {files.slice(0, MAX_ROWS).map((f) => (
              <li key={f.id}>
                <div className="fx-row">
                  <b title={f.filename}>{f.filename}</b>
                  <span>{f.reason}</span>
                  <button type="button" className="fx-btn" disabled={busy !== null || !data.worker_enabled} onClick={() => void run({ ids: [f.id] }, f.id)}>
                    {busy === f.id ? 'Đang xếp...' : f.may_use_ai ? 'Đọc lại (có thể tốn AI)' : 'Đọc lại'}
                  </button>
                </div>
                <Link className="fx-sub" to={`/items/${f.item.id}`}>{f.item.title}</Link>
              </li>))}
          </ul>
          <Link className="fx-link" to="/knowledge">Xem toàn bộ tệp lỗi ở Sức khỏe dữ liệu</Link>
        </>)}
    </Fold>)
}

// ------------------------------------------------------------------ sức khỏe tích hợp
interface IntHealth {
  enabled: boolean; total: number
  thresholds: { error_pct: number; min_calls: number; webhook_fails: number; job_fails: number }
  keys: { client_id: number; name: string; calls: number; errors: number; error_pct: number }[]
  webhooks: { sub_id: number; client_id: number; name: string; failures: number; last_at: string | null }[]
  jobs: { stuck: { id: number; name: string; kind: string; status: string; since: string }[]; repeated: { client_id: number; name: string; failures: number; last_at: string }[] }
  automation: { stuck: { id: number; rule_id: number; name: string; since: string }[]; repeated: { rule_id: number; name: string; failures: number; last_at: string }[] }
}
const keyLink = (id: number) => `/trung-tam-agent?tab=tich-hop&khoa=${id}`

function IntegrationFold({ reloadKey }: { reloadKey: number }) {
  const [open, setOpen] = useOpenFrom('integration')
  const { data, loading, error } = useGet<IntHealth>('/admin-ops/integration-health', { k: reloadKey })
  const count = error ? 'Chưa tải được' : data ? (data.total ? `${num(data.total)} vấn đề` : 'Ổn') : '...'
  return (
    <Fold id="integration" icon={<Plug size={18} />} title="Sức khỏe tích hợp" count={count} tone={data && data.total ? 'bad' : undefined} open={open} onToggle={() => setOpen(!open)}>
      {error ? <div className="fx-none">Chưa lấy được số liệu tích hợp.</div> : loading && !data ? <div className="fx-none">Đang tải...</div> : !data || !data.total ? <div className="fx-none ok">Khóa tích hợp, webhook, việc xuất nhập và quy tắc tự động đều đang ổn.</div> : (
        <>
          <ul className="fx-list">
            {data.keys.map((k) => <li key={`k${k.client_id}`}><div className="fx-row"><b>{k.name}</b><span>Gọi lỗi {k.error_pct}%</span><em>{num(k.errors)}/{num(k.calls)} lượt</em></div><Link className="fx-sub" to={keyLink(k.client_id)}>Điều tra: xem nhật ký gọi của khóa này</Link></li>)}
            {data.webhooks.map((w) => <li key={`w${w.sub_id}`}><div className="fx-row"><b>{w.name}</b><span>Webhook thất bại liên tiếp</span><em>{w.failures} lần</em>{w.last_at && <time>{ago(w.last_at)}</time>}</div><Link className="fx-sub" to={keyLink(w.client_id)}>Điều tra: xem khóa và webhook</Link></li>)}
            {data.jobs.stuck.map((j) => <li key={`js${j.id}`}><div className="fx-row"><b>{j.name}</b><span>Việc {j.kind === 'import' ? 'nhập' : 'xuất'} đang kẹt</span><time>{ago(j.since)}</time></div></li>)}
            {data.jobs.repeated.map((j) => <li key={`jr${j.client_id}`}><div className="fx-row"><b>{j.name}</b><span>Việc xuất nhập lỗi lặp lại</span><em>{j.failures} lần</em><time>{ago(j.last_at)}</time></div><Link className="fx-sub" to={keyLink(j.client_id)}>Điều tra: xem khóa này</Link></li>)}
            {data.automation.stuck.map((a) => <li key={`as${a.id}`}><div className="fx-row"><b>{a.name}</b><span>Lần chạy tự động đang kẹt</span><time>{ago(a.since)}</time></div></li>)}
            {data.automation.repeated.map((a) => <li key={`ar${a.rule_id}`}><div className="fx-row"><b>{a.name}</b><span>Quy tắc tự động lỗi lặp lại</span><em>{a.failures} lần</em><time>{ago(a.last_at)}</time></div></li>)}
          </ul>
          <p className="fx-hint">Ngưỡng báo (lỗi {data.thresholds.error_pct}%, webhook {data.thresholds.webhook_fails} lần, việc lỗi {data.thresholds.job_fails} lần) đặt ở Cài đặt, nhóm Cảnh báo cho quản trị viên.</p>
          <Link className="fx-link" to="/quy-tac-tu-dong">Xem quy tắc tự động</Link>
        </>)}
    </Fold>)
}

// ------------------------------------------------------------------ bản trùng
function DuplicatesFold({ reloadKey, bump }: { reloadKey: number; bump: () => void }) {
  const [open, setOpen] = useOpenFrom('duplicates')
  const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useGet<Dups>('/admin-ops/duplicates', { k: reloadKey })
  const archive = async () => {
    if (!data) return
    const msg = `Lưu trữ ${num(Math.min(data.extras, 200))} bản trùng, giữ lại bản đã duyệt mới nhất của mỗi nhóm (${num(data.groups)} nhóm). Chỉ lưu trữ, không xóa hẳn; khôi phục lại được từ mục đã lưu trữ.`
    if (!(await confirmDialog('Lưu trữ các bản trùng?', msg, { okText: 'Lưu trữ' }))) return
    setBusy(true)
    try {
      const r = await post<{ archived: number; skipped: { id: number; reason: string }[]; more: boolean }>('/admin-ops/duplicates/archive', { all: true })
      toast.ok(`Đã lưu trữ ${num(r.archived)} bản trùng${r.skipped.length ? `, ${num(r.skipped.length)} bản chưa lưu trữ được (ví dụ đang chờ duyệt)` : ''}${r.more ? '. Còn bản trùng khác, bấm lần nữa' : ''}.`)
      await reload(); bump()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) } finally { setBusy(false) }
  }
  const count = error ? 'Chưa tải được' : data ? (data.extras ? `${num(data.extras)} bản thừa` : 'Không có') : '...'
  return (
    <Fold id="duplicates" icon={<Copy size={18} />} title="Tài liệu trùng nội dung" count={count} tone={data && data.extras ? 'warn' : undefined} open={open} onToggle={() => setOpen(!open)}>
      {error ? <div className="fx-none">Chưa lấy được danh sách bản trùng.</div> : loading && !data ? <div className="fx-none">Đang tải...</div> : !data || !data.extras ? <div className="fx-none ok">Không có tài liệu nào trùng nội dung.</div> : (
        <>
          <button type="button" className="fx-btn primary" disabled={busy} onClick={() => void archive()}>{busy ? 'Đang lưu trữ...' : `Lưu trữ ${num(Math.min(data.extras, 200))} bản trùng, giữ bản mới nhất`}</button>
          <ul className="fx-list">
            {data.list.slice(0, 3).map((g) => (
              <li key={g.keep.id}>
                <div className="fx-row"><b>Giữ: <Link to={`/items/${g.keep.id}`}>{g.keep.title}</Link></b><em>{g.extras.length} bản thừa</em></div>
                <p className="fx-sub">{g.extras.slice(0, 2).map((e) => e.title).join(' · ')}{g.extras.length > 2 ? ` · và ${g.extras.length - 2} bản khác` : ''}</p>
              </li>))}
          </ul>
        </>)}
    </Fold>)
}

// ------------------------------------------------------------------ tài liệu chưa có người phụ trách
function OrphansFold({ reloadKey, bump }: { reloadKey: number; bump: () => void }) {
  const [open, setOpen] = useOpenFrom('orphans')
  const { count, error } = useOrphanCount(reloadKey)
  return (
    <Fold id="orphans" icon={<UserCog size={18} />} title="Tài liệu chưa có người phụ trách" count={error ? 'Chưa tải được' : count == null ? '...' : count ? `${num(count)} tài liệu` : 'Không có'} tone={count ? 'warn' : undefined} open={open} onToggle={() => setOpen(!open)}>
      <OrphanDocs reloadKey={reloadKey} onChanged={bump} />
    </Fold>)
}

// ------------------------------------------------------------------ dữ liệu thử
function TestDataLine({ reloadKey }: { reloadKey: number }) {
  const { data } = useGet<TestData>('/admin-ops/test-data', { k: reloadKey })
  return (
    <Link to="/don-du-lieu-thu" className="fx-card fx-go">
      <span className="fx-ic"><FlaskConical size={18} /></span>
      <span className="fx-t">Dọn dữ liệu thử</span>
      <b className="fx-n">{data ? (data.total ? `${num(data.total)} mục` : 'Không có') : '...'}</b>
    </Link>)
}

/** Việc cần sửa ngay tại chỗ. `bump` làm các khối khác tải lại sau một thao tác. */
export default function AdminFixes({ reloadKey, bump }: { reloadKey: number; bump: () => void }) {
  return (
    <section className="fx adm-sec" aria-label="Việc cần sửa">
      <h2 className="hm-h">Việc cần sửa</h2>
      <div className="fx-grid">
        <AiErrorsFold reloadKey={reloadKey} />
        <FailedFilesFold reloadKey={reloadKey} bump={bump} />
        <IntegrationFold reloadKey={reloadKey} />
        <DuplicatesFold reloadKey={reloadKey} bump={bump} />
        <OrphansFold reloadKey={reloadKey} bump={bump} />
        <TestDataLine reloadKey={reloadKey} />
      </div>
    </section>)
}

// Dùng ở các trang khác (kiểm tra nhanh)
export const fetchAlerts = () => get<{ alerts: AdminAlert[] }>('/admin-ops/alerts')
