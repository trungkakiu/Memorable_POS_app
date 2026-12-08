import { AdmRange } from '../components/admin/AdmRange'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { download, useGet } from '../lib/api'
import { dt } from '../lib/format'
import { actionLabel, AUDIT_ACTION, AUDIT_TABLE, detailName, parseDetails, tableLabel } from '../lib/auditLabels'
import type { AdminUser } from '../lib/types'
import { Empty, Modal, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading, Pager } from '../components/shared'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import TestToggle from '../components/TestToggle'
import FilterChips, { type FilterChip } from '../components/FilterChips'
import { useShowTest } from '../lib/testData'

type Log = { id: number; user_id: number; action: string; target_table: string; target_id: number; action_time: string; details: string; user_name?: string | null; target_title?: string | null }

function isFailed(raw: string | null | undefined): boolean {
  try { return !!raw && (JSON.parse(raw) as Record<string, unknown>).result === 'failed' } catch { return false }
}

/** Nhật ký thao tác: việc đã làm viết bằng tiếng Việt, đối tượng hiện tên; JSON thô chỉ nằm trong hộp "Chi tiết". */
export function Audit() {
  const role = useAuth((s) => s.user?.role)
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)
  // Bộ lọc điều tra từ nút "Điều tra" của cảnh báo: ?action=&target_table=&target_id=&user_id=&from=&to= (từ, đến là ngày YYYY-MM-DD)
  const [sp, setSp] = useSearchParams()
  const fromUrl = (k: string) => sp.get(k) || ''
  const [f, setF] = useState({ action: fromUrl('action'), target_table: fromUrl('target_table'), target_id: fromUrl('target_id'), user_id: fromUrl('user_id'), from: fromUrl('from'), to: fromUrl('to') })
  const [urlFiltered, setUrlFiltered] = useState(['action', 'target_table', 'target_id', 'user_id', 'from', 'to'].some((k) => sp.get(k)))
  const [showTest, setShowTest] = useShowTest()
  const q = { page, limit: 50, hide_test: showTest ? undefined : '1', action: f.action, target_table: f.target_table, target_id: f.target_id, user_id: f.user_id, from: f.from, to: f.to }
  const { data, loading, error, reload } = useGet<{ logs: Log[]; total: number; page: number; pages: number }>('/audit-logs', q)
  // Tên người dùng: chỉ Admin được xem danh sách tài khoản; vai trò khác hiện "Tài khoản số N"
  const isAdmin = role === 'admin'
  const users = useGet<{ users: AdminUser[] }>('/admin/users', { page: 1, limit: 100 }, isAdmin)
  const names = useMemo(() => new Map((users.data?.users || []).map((u) => [u.id, u.name])), [users.data])
  const [view, setView] = useState<Log | null>(null)
  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setPage(1) }
  const clearKeys = (...keys: (keyof typeof f)[]) => { setF({ ...f, ...Object.fromEntries(keys.map((k) => [k, ''])) }); setPage(1); const n = new URLSearchParams(sp); keys.forEach((k) => n.delete(k)); setSp(n, { replace: true }) }
  const chips: FilterChip[] = urlFiltered ? [
    f.action && { label: `Việc: ${AUDIT_ACTION[f.action] || f.action}`, onClear: () => clearKeys('action') },
    f.target_table && { label: `Đối tượng: ${AUDIT_TABLE[f.target_table] || f.target_table}`, onClear: () => clearKeys('target_table') },
    f.target_id && { label: `Mã đối tượng ${f.target_id}`, onClear: () => clearKeys('target_id') },
    f.user_id && { label: `Người: ${names.get(Number(f.user_id)) || `tài khoản số ${f.user_id}`}`, onClear: () => clearKeys('user_id') },
    (f.from || f.to) && { label: `Ngày ${f.from || '...'} đến ${f.to || '...'}`, onClear: () => clearKeys('from', 'to') },
  ].filter(Boolean) as FilterChip[] : []
  async function csv() { try { const r = await download('/audit-logs', { ...q, format: 'csv', page: undefined, limit: undefined }, 'nhat-ky-thao-tac.csv', [{ name: 'CSV', extensions: ['csv'] }]); if (r.ok) toast.ok('Đã xuất CSV') } catch (e) { toast.error(e) } }
  const actions = useMemo(() => Object.keys(AUDIT_ACTION).sort((a, b) => AUDIT_ACTION[a].localeCompare(AUDIT_ACTION[b], 'vi')), [])
  const tables = useMemo(() => Object.keys(AUDIT_TABLE).sort((a, b) => AUDIT_TABLE[a].localeCompare(AUDIT_TABLE[b], 'vi')), [])
  const who = (id: number, nm?: string | null) => nm || names.get(id) || `Tài khoản số ${id}`
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Nhật ký thao tác" subtitle="Ai đã làm gì, khi nào. Bấm “Chi tiết” để xem thêm." actions={<button className="btn outline" onClick={csv}><Download size={15} />Xuất CSV</button>} />
      <div className="card !p-3 aud-bar">
        <select className="select" aria-label="Lọc theo việc đã làm" value={f.action} onChange={(e) => set('action', e.target.value)}><option value="">Mọi việc đã làm</option>{actions.map((a) => <option key={a} value={a}>{AUDIT_ACTION[a]}</option>)}</select>
        <select className="select" aria-label="Lọc theo loại đối tượng" value={f.target_table} onChange={(e) => set('target_table', e.target.value)}><option value="">Mọi đối tượng</option>{tables.map((t) => <option key={t} value={t}>{AUDIT_TABLE[t]}</option>)}</select>
        {names.size > 0 && <select className="select" aria-label="Lọc theo người dùng" value={f.user_id} onChange={(e) => set('user_id', e.target.value)}><option value="">Mọi người dùng</option>{[...names].map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>}
        <AdmRange from={f.from} to={f.to} onChange={(a, b) => { setF({ ...f, from: a, to: b }); setPage(1) }} />
        <div className="aud-opts"><button type="button" className="aud-adv" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Ẩn lọc theo mã' : 'Lọc theo mã'}</button><TestToggle show={showTest} onChange={(v) => { setShowTest(v); setPage(1) }} /></div>
        {more && <div className="aud-more">
          <input className="input" placeholder="Mã đối tượng" aria-label="Mã đối tượng" inputMode="numeric" value={f.target_id} onChange={(e) => set('target_id', e.target.value.replace(/\D/g, ''))} />
          {names.size === 0 && <input className="input" placeholder="Mã người dùng" aria-label="Mã người dùng" inputMode="numeric" value={f.user_id} onChange={(e) => set('user_id', e.target.value.replace(/\D/g, ''))} />}
        </div>}
      </div>
      <FilterChips chips={chips} onClearAll={() => { clearKeys('action', 'target_table', 'target_id', 'user_id', 'from', 'to'); setUrlFiltered(false) }} />
      <ErrorBox error={error} onRetry={reload} />
      <div className="tbl-wrap hidden md:block"><table className="tbl"><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Việc đã làm</th><th>Đối tượng</th><th /></tr></thead><tbody>
        {loading && !data && <tr><td colSpan={5}><Loading /></td></tr>}
        {data && data.logs.length === 0 && <tr><td colSpan={5}><Empty /></td></tr>}
        {data?.logs.map((l) => {
          const nm = l.target_title || detailName(l.details)
          const failed = isFailed(l.details)
          const kind = tableLabel(l.target_table)
          return <tr key={l.id}><td className="whitespace-nowrap">{dt(l.action_time)}</td><td>{who(l.user_id, l.user_name)}</td><td><Pill sm tone="soft">{actionLabel(l.action, l.target_table)}</Pill>{failed && <> <Pill sm tone="bad">Không thực hiện được</Pill></>}</td>
            <td><div className="max-w-[360px]"><div className="truncate font-semibold" title={nm || undefined}>{nm || kind || '—'}</div>{nm && kind && <div className="text-xs text-muted">{kind}</div>}</div></td>
            <td className="num"><button type="button" className="btn outline sm" onClick={() => setView(l)}>Chi tiết</button></td></tr>
        })}</tbody></table></div>
      <ul className="m-0 p-0 list-none flex flex-col gap-2 md:hidden adm-cards">
        {loading && !data && <li><Loading /></li>}
        {data?.logs.map((l) => {
          const nm = l.target_title || detailName(l.details)
          return <li key={l.id} className="adm-card">
            <div className="adm-card-top"><Pill sm tone="soft">{actionLabel(l.action, l.target_table)}</Pill>{isFailed(l.details) && <Pill sm tone="bad">Không thực hiện được</Pill>}<span className="adm-card-time">{dt(l.action_time)}</span></div>
            <div className="adm-card-sub">{who(l.user_id, l.user_name)} · {nm || tableLabel(l.target_table) || '—'}</div>
            <div className="adm-card-act"><button type="button" className="btn outline sm" onClick={() => setView(l)}>Chi tiết</button></div>
          </li>
        })}
      </ul>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      {view && <AuditDetail log={view} who={who(view.user_id, view.user_name)} admin={isAdmin} onClose={() => setView(null)} />}
    </div>)
}

function AuditDetail({ log, who, admin, onClose }: { log: Log; who: string; admin: boolean; onClose: () => void }) {
  const { rows, tech } = parseDetails(log.details)
  const nm = log.target_title || detailName(log.details)
  const kind = tableLabel(log.target_table)
  const head: [string, string][] = [['Người thực hiện', who], ['Thời gian', dt(log.action_time)], ['Đối tượng', [kind, nm].filter(Boolean).join(': ') || '—']]
  return (
    <Modal title={actionLabel(log.action, log.target_table)} size="md" onClose={onClose} footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      <dl className="m-0 grid grid-cols-[150px_1fr] gap-x-4 gap-y-2 text-sm">
        {[...head, ...rows].map(([k, v], i) => <div key={k + i} className="contents"><dt className="text-muted font-semibold">{k}</dt><dd className="m-0 break-words">{v}</dd></div>)}
      </dl>
      {admin && <details className="mt-4 text-xs text-muted"><summary className="cursor-pointer font-bold">Thông tin kỹ thuật</summary>
        <dl className="m-0 mt-2 grid grid-cols-[150px_1fr] gap-x-4 gap-y-1 font-mono">
          <dt>Mã hành động</dt><dd className="m-0 break-all">{log.action}</dd>
          <dt>Đối tượng</dt><dd className="m-0">{log.target_table} #{log.target_id}</dd>
          {tech.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd className="m-0 break-all">{v}</dd></div>)}
        </dl></details>}
    </Modal>)
}
