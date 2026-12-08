// Tài liệu kiểm soát (/tai-lieu-kiem-soat): danh mục bản hiện hành cho HACCP/ISO, tỉ lệ đã đọc, xuất CSV.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { BellRing, Download, Inbox, Loader2, Search } from 'lucide-react'
import { ApiError, download, get } from '../lib/api'
import { rowsOf } from '../lib/askExpert'
import { ackPct, ackPendingCount, ControlledRow, pctText, remindAcks, versionNo } from '../lib/docControl'
import { dt, todayStr } from '../lib/format'
import PageHead from '../components/layout/PageHead'
import { ErrorBox } from '../components/shared'
import { confirmDialog, toast } from '../store/ui'
import { useAuth } from '../store/auth'
import { can } from '../lib/permissions'
import { friendlyName } from '../lib/friendlyName'

const full = (r: ControlledRow) => { const p = ackPct(r); const n = ackPendingCount(r); return !r.require_ack && p == null ? true : (n != null ? n === 0 : (p ?? 0) >= 100) }
const overdue = (d?: string | null) => !!d && d.slice(0, 10) < todayStr()

export default function ControlledDocs() {
  const nav = useNavigate()
  const [rows, setRows] = useState<ControlledRow[] | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [onlyShort, setOnlyShort] = useState(false)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => { setErr(null); get<unknown>('/items/controlled').then((r) => setRows(rowsOf<ControlledRow>(r))).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e : String(e)) }) }
  useEffect(load, [])
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase()
    return (rows || []).filter((r) => (!onlyShort || !full(r)) && (!k || `${r.code || ''} ${r.title} ${r.space?.name || ''} ${friendlyName(r.owner?.name) || ''}`.toLowerCase().includes(k)))
  }, [rows, onlyShort, q])
  const shortCount = (rows || []).filter((r) => !full(r)).length
  async function exportCsv() {
    setBusy(true)
    try { const r = await download('/items/controlled', { format: 'csv' }, `danh-muc-tai-lieu-kiem-soat-${todayStr()}.csv`, [{ name: 'CSV', extensions: ['csv'] }]); if (!r.canceled) toast.ok('Đã xuất danh mục') }
    catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  const open = (id: number) => nav(`/items/${id}`)
  const role = useAuth((u) => u.user?.role)
  const toRemind = (rows || []).filter((r) => (ackPendingCount(r) ?? 0) > 0)
  const people = toRemind.reduce((n, r) => n + (ackPendingCount(r) ?? 0), 0)
  async function remindAll() {
    if (!(await confirmDialog('Nhắc người chưa đọc', `Gửi thông báo nhắc đến những người chưa đọc ở ${toRemind.length} tài liệu (khoảng ${people} lượt). Mỗi tài liệu chỉ nhắc được 1 lần mỗi 24 giờ.`, { okText: 'Nhắc tất cả' }))) return
    setBusy(true)
    let docs = 0; let persons = 0; let skipped = 0; let failed = 0
    for (const r of toRemind) {
      try { const x = await remindAcks(r.id); if (x.reminded) { docs += 1; persons += x.reminded } }
      catch (e) { if (e instanceof ApiError && e.status === 429) skipped += 1; else failed += 1 }
    }
    setBusy(false)
    const tail = `${skipped ? ` ${skipped} tài liệu đã nhắc trong 24 giờ qua nên bỏ qua.` : ''}${failed ? ` ${failed} tài liệu bị lỗi.` : ''}`
    if (docs) toast.ok(`Đã nhắc ${persons} người ở ${docs} tài liệu.${tail}`); else toast.warn(`Chưa nhắc thêm ai.${tail}`)
  }

  return (
    <div className="flex flex-col gap-4 adm-ui adm-ceo">
      <PageHead title="Tài liệu kiểm soát" desc="Bản hiện hành của tài liệu bắt buộc, hạn kiểm tra lại và ai đã đọc."
        actions={<>
          {can(role, 'audit') && <button className="btn" disabled={busy || !toRemind.length} title={toRemind.length ? undefined : 'Mọi người đã đọc đủ'} onClick={() => void remindAll()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}Nhắc tất cả người chưa đọc{toRemind.length ? ` (${people})` : ''}</button>}
          <button className="btn outline" disabled={busy || !rows?.length} onClick={() => void exportCsv()}><Download size={16} />Xuất danh mục</button></>} />
      <div className="cd-bar">
        <label className="search-box flex-1 min-w-[220px]"><Search size={17} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo mã, tên, lĩnh vực…" aria-label="Tìm tài liệu kiểm soát" /></label>
        <label className="check text-sm whitespace-nowrap"><input type="checkbox" checked={onlyShort} onChange={(e) => setOnlyShort(e.target.checked)} />Chưa đủ người đọc{rows ? ` (${shortCount})` : ''}</label>
      </div>
      <ErrorBox error={err} onRetry={load} />
      {!rows && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {rows && !shown.length && !err && <div className="ls-empty-line"><Inbox size={16} />{rows.length ? 'Không có tài liệu khớp bộ lọc' : 'Chưa có tài liệu kiểm soát. Bật “Bắt buộc xác nhận đã đọc” khi sửa tài liệu, hoặc xác nhận bản chính thức.'}</div>}
      {shown.length > 0 && <>
        <div className="tbl-wrap ls-table">
          <table className="tbl ls-tbl cd-tbl">
            <thead><tr><th>Tài liệu</th><th>Phiên bản</th><th>Hiệu lực</th><th>Kiểm tra lại</th><th>Đã đọc</th></tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={r.id} className="clickable" onClick={() => open(r.id)}>
                <td className="ls-title-cell">
                  <a className="ls-title" href={`#/items/${r.id}`} title={r.title} onClick={(e) => e.preventDefault()}>{r.code && <span className="cd-code">{r.code}</span>}<span className="ls-title-t">{r.title}</span></a>
                  <div className="ls-sub">{[r.space?.name, friendlyName(r.owner?.name)].filter(Boolean).join(' · ')}</div>
                </td>
                <td className="whitespace-nowrap">{versionNo(r) ? `v${versionNo(r)}` : '—'}</td>
                <td className="whitespace-nowrap">{dt(r.effective_date, false)}</td>
                <td className={clsx('whitespace-nowrap', overdue(r.next_review_date) && 'cd-late')}>{dt(r.next_review_date, false)}</td>
                <td><Reach r={r} /></td>
              </tr>))}
            </tbody>
          </table>
        </div>
        <div className="ls-cards" aria-label="Danh mục tài liệu kiểm soát">{shown.map((r) => (
          <button key={r.id} type="button" className="ls-card" onClick={() => open(r.id)}>
            <span className="ls-card-title" title={r.title}>{r.code && <span className="cd-code">{r.code}</span>}<span className="ls-title-t">{r.title}</span></span>
            <span className="ls-sub">{[versionNo(r) ? `v${versionNo(r)}` : '', r.space?.name, friendlyName(r.owner?.name)].filter(Boolean).join(' · ')}</span>
            <span className="ls-card-meta">Hiệu lực {dt(r.effective_date, false)} · <span className={clsx(overdue(r.next_review_date) && 'cd-late')}>kiểm tra lại {dt(r.next_review_date, false)}</span></span>
            <Reach r={r} />
          </button>))}
        </div>
      </>}
    </div>)
}

/** Thanh tỉ lệ đã đọc + số người chưa đọc */
function Reach({ r }: { r: ControlledRow }) {
  const p = ackPct(r); const n = ackPendingCount(r)
  if (!r.require_ack && p == null) return <span className="cd-none" title="Không bắt buộc xác nhận đã đọc">Không bắt buộc</span>
  const ok = n === 0 || (n == null && (p ?? 0) >= 100)
  return (
    <span className={clsx('cd-reach', ok ? 'ok' : 'short')}>
      <span className="cd-bar-track" aria-hidden><i style={{ width: `${Math.max(0, Math.min(100, p ?? 0))}%` }} /></span>
      <span className="cd-reach-t">{pctText(p)}{n ? ` · còn ${n} người` : ''}</span>
    </span>)
}
