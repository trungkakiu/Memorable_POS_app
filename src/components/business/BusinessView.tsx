// Trang xem một bộ số liệu nghiệp vụ: đầu trang (tên, huy hiệu, ngày số liệu), thẻ tóm tắt, bảng dữ liệu có tìm/sắp xếp/phân trang, Tải về, Cập nhật số liệu.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, Download, Loader2, RefreshCw, Search } from 'lucide-react'
import clsx from 'clsx'
import { deskApi, download, get, getToken, pickLocalFiles } from '../../lib/api'
import { STATUS_LABEL } from '../../lib/format'
import type { ItemDetail } from '../../lib/types'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { friendly } from '../drive/common'
import { BIZ_EXT, previewBusiness, showDate } from '../upload/uploadApi'

interface Page { attachment_id: number; filename: string; sheets: { index: number; name: string; rows: number }[]; sheet: number; columns: { name: string; type: string }[]; truncated: boolean; total: number; page: number; pages: number; rows: string[][] }
const nf = (n: number) => (Number.isInteger(n) ? n : Math.round(n * 100) / 100).toLocaleString('vi-VN')

export default function BusinessView({ it, canWrite, onChanged }: { it: ItemDetail; canWrite: boolean; onChanged: () => void }) {
  const nav = useNavigate()
  const [sheet, setSheet] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [kw, setKw] = useState('')
  const [sort, setSort] = useState<{ col: number; dir: 'asc' | 'desc' } | null>(null)
  const [data, setData] = useState<Page | null>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const [upd, setUpd] = useState(false)
  const tm = useRef<number>(0)
  useEffect(() => { window.clearTimeout(tm.current); tm.current = window.setTimeout(() => { setKw(q); setPage(1) }, 250); return () => window.clearTimeout(tm.current) }, [q])
  useEffect(() => {
    let live = true
    setLoading(true)
    get<Page>(`/items/${it.id}/business-data`, { sheet, page, q: kw || undefined, sort: sort?.col, dir: sort?.dir }).then((d) => { if (live) { setData(d); setErr('') } })
      .catch((e) => { if (live) setErr(friendly(e, 'Chưa mở được bảng số liệu')) }).finally(() => live && setLoading(false))
    return () => { live = false }
  }, [it.id, sheet, page, kw, sort, it.data_as_of])

  const prof = it.data_profile?.sheets?.[sheet]
  const stats = prof?.stats || []
  const sum = it.data_summary
  const toggle = (col: number) => { setPage(1); setSort((s) => (s?.col === col ? (s.dir === 'asc' ? { col, dir: 'desc' } : null) : { col, dir: 'asc' })) }
  async function save() {
    if (!data) return
    try { await download(`/attachments/${data.attachment_id}/download`, undefined, data.filename) } catch (e) { toast.error(friendly(e, 'Chưa tải về được')) }
  }

  return (
    <div className="bv">
      <button className="btn outline w-fit" style={{ minHeight: 44 }} onClick={() => nav(-1)}><ArrowLeft size={15} />Quay lại</button>
      <div className="bv-head">
        <h1>{it.title}</h1>
        <span className="bv-badge">Nghiệp vụ</span>
        {it.data_stale && <span className="bv-badge old">Cần cập nhật</span>}
        {it.status !== 'approved' && <span className="bv-badge">{STATUS_LABEL[it.status] || it.status}</span>}
        <div className="bv-asof">{it.data_as_of ? `Số liệu đến ${showDate(String(it.data_as_of))}` : 'Chưa có ngày số liệu'}</div>
        <div className="bv-act">
          <button className="btn outline" disabled={!data} onClick={() => void save()}><Download size={16} />Tải về</button>
          {canWrite && <button className="btn" onClick={() => setUpd(true)}><RefreshCw size={16} />Cập nhật số liệu</button>}
        </div>
      </div>

      {(sum || stats.length > 0) && (
        <div className="bv-cards">
          <div className="bv-card"><small>Số dòng</small><b>{nf(prof?.rows ?? sum?.rows ?? 0)}</b></div>
          <div className="bv-card"><small>Số cột</small><b>{nf(prof?.cols ?? sum?.cols ?? 0)}</b></div>
          {stats.slice(0, 4).map((s) => (
            <div key={s.column} className="bv-card"><small>{s.column}</small><b>{nf(s.sum)}</b><span>Nhỏ nhất {nf(s.min)} · Lớn nhất {nf(s.max)}</span></div>))}
        </div>)}

      {data && data.sheets.length > 1 && (
        <div className="bz-tabs" role="tablist" aria-label="Sheet">
          {data.sheets.map((s) => <button key={s.index} type="button" role="tab" aria-selected={s.index === sheet} className={clsx('bz-tab', s.index === sheet && 'on')} onClick={() => { setSheet(s.index); setPage(1); setSort(null); setQ('') }}>{s.name}</button>)}
        </div>)}
      <div className="bv-tools">
        <label className="search-box flex-1" style={{ minWidth: 200 }}><Search size={17} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong bảng" aria-label="Tìm trong bảng" /></label>
        {loading && <Loader2 size={18} className="animate-spin text-muted" aria-label="Đang tải" />}
      </div>
      {err && <div className="wiz-err" role="alert">{err}</div>}
      {data && (
        <div className="bv-grid" tabIndex={0} aria-label="Bảng số liệu">
          <table>
            <thead><tr>{data.columns.map((c, i) => (
              <th key={i} className={c.type === 'number' ? 'n' : undefined} onClick={() => toggle(i)} aria-sort={sort?.col === i ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                {c.name}{sort?.col === i && (sort.dir === 'asc' ? <ArrowUp size={12} className="inline ml-1" /> : <ArrowDown size={12} className="inline ml-1" />)}</th>))}</tr></thead>
            <tbody>
              {data.rows.map((r, i) => <tr key={i}>{r.map((v, k) => <td key={k} className={data.columns[k]?.type === 'number' ? 'n' : undefined}>{v}</td>)}</tr>)}
              {!data.rows.length && <tr><td colSpan={Math.max(1, data.columns.length)} className="text-muted">Không có dòng nào</td></tr>}
            </tbody>
          </table>
        </div>)}
      {data && data.pages > 1 && (
        <div className="bv-pager">
          <button className="btn outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
          <span>{data.page}/{data.pages}</span>
          <button className="btn outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Sau</button>
        </div>)}
      {upd && <RefreshDialog id={it.id} onClose={() => setUpd(false)} onDone={() => { setUpd(false); setSheet(0); setPage(1); setSort(null); onChanged() }} />}
    </div>)
}

function RefreshDialog({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<{ name: string; size: number; bytes: Uint8Array | null } | null>(null)
  const [asOf, setAsOf] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function pick() {
    try {
      const f = (await pickLocalFiles())[0]
      if (!f) return
      if (!BIZ_EXT.test(f.name)) return setErr('Chỉ nhận tệp Excel hoặc CSV')
      setFile(f); setErr('')
      try { const p = await previewBusiness(f); if (p.data_as_of?.date) setAsOf(p.data_as_of.date) } catch { /* vẫn nhập tay được */ }
    } catch (e) { setErr(friendly(e, 'Không mở được hộp chọn tệp.')) }
  }
  async function go() {
    if (!file?.bytes || !asOf) return
    setBusy(true); setErr('')
    const r = await deskApi().uploadForm({ path: `/items/${id}/business/refresh`, token: getToken(), files: [{ name: file.name, bytes: file.bytes }], fields: { data_as_of: asOf } })
    setBusy(false)
    if (r.ok && r.data?.ok) { toast.ok('Đã cập nhật số liệu'); return onDone() }
    const m = r.data?.json?.RM
    setErr(r.data?.status === 409 ? 'Tệp này giống bản hiện có' : /[À-ỹ]/.test(String(m || r.error || '')) ? String(m || r.error) : 'Chưa cập nhật được. Hãy thử lại.')
  }
  return (
    <Modal title="Cập nhật số liệu" size="sm" className="wiz" closable={!busy} onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !file || !asOf} onClick={() => void go()}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Cập nhật</button></>}>
      {err && <div className="wiz-err" role="alert">{err}</div>}
      <div className="flex flex-col gap-3">
        <button type="button" className="btn outline" style={{ minHeight: 44 }} onClick={() => void pick()}>{file ? file.name : 'Chọn tệp'}</button>
        <Field label="Số liệu đến ngày *"><input className="input" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} /></Field>
      </div>
    </Modal>)
}
