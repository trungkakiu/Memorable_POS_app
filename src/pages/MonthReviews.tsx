import { useCallback, useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { ChevronRight, Clock } from 'lucide-react'
import { useAuth } from '../store/auth'
import { ApiError } from '../lib/api'
import { MrDetail, MrItem, MrStatus, MrSummary, dayFull, fold, lastMonths, listReviews, monthText, myReviews, reviewError, statusText, statusTone, summaryOf } from '../lib/monthReview'
import { Empty, PageHeader, Pill, SearchBox, Seg } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import { CommentView } from '../components/phieuthang/Parts'
import ReviewModal, { ReviewBody } from '../components/phieuthang/ReviewModal'

const NOTE = 'Trợ lý HCNS chỉ tổng hợp số liệu và quan sát, không chấm điểm. Nhận xét và xếp loại là của trưởng phòng và CEO.'
const STATUS_CHIPS: { v: MrStatus | 'all'; label: string }[] = [{ v: 'all', label: 'Tất cả' }, { v: 'draft', label: 'Chưa nhận xét' }, { v: 'manager_done', label: 'Đã gửi CEO' }, { v: 'ceo_done', label: 'Đã chốt' }]

const Shell = ({ children, subtitle }: { children: React.ReactNode; subtitle?: string }) => (
  <div className="ac-page pt-page">
    <PageHeader title="Phiếu tháng" />
    <p className="pt-safe">{subtitle || NOTE}</p>
    {children}
  </div>)

// ---------------------------------------------------------------- Admin: chỉ số phiếu theo trạng thái
function AdminView() {
  const [rows, setRows] = useState<MrSummary[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(async () => {
    try { setRows(await Promise.all(lastMonths(6).map((m) => summaryOf(m).then((s) => ({ ...s, month: m }))))); setErr(null) } catch (e) { setErr(reviewError(e)) }
  }, [])
  useEffect(() => { void load() }, [load])
  const shown = (rows || []).filter((r) => r.total > 0)
  return (
    <Shell subtitle="Quản trị viên chỉ thấy số phiếu theo trạng thái, không xem nội dung phiếu và nhận xét.">
      <ErrorBox error={err} onRetry={() => void load()} />
      {!rows && !err && <Loading />}
      {rows && !shown.length && <Empty text="Chưa có phiếu tháng nào trong 6 tháng gần đây" />}
      {shown.length > 0 && (
        <div className="pt-table-wrap">
          <table className="pt-table">
            <thead><tr><th>Tháng</th><th>Tổng số phiếu</th><th>Chưa nhận xét</th><th>Đã gửi CEO</th><th>Đã chốt</th><th>Chuyển thẳng CEO</th><th>Quá hạn</th></tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={r.month}>
                <th scope="row" data-l="Tháng">{monthText(r.month || '')}</th><td data-l="Tổng số phiếu">{r.total}</td><td data-l="Chưa nhận xét">{r.by_status.draft}</td><td data-l="Đã gửi CEO">{r.by_status.manager_done}</td>
                <td data-l="Đã chốt">{r.by_status.ceo_done}</td><td data-l="Chuyển thẳng CEO">{r.direct_to_ceo}</td><td data-l="Quá hạn">{r.overdue_manager}</td>
              </tr>))}</tbody>
          </table>
        </div>)}
    </Shell>)
}

// ---------------------------------------------------------------- Hàng nhân viên
function Row({ i, ceo, onOpen }: { i: MrItem; ceo: boolean; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="pt-row" onClick={onOpen} aria-label={`Mở phiếu của ${i.employee.name || 'nhân viên'}`}>
        <span className="pt-row-main"><b>{i.employee.name || 'Nhân viên'}</b><small>{[i.employee.job_title, ceo ? i.department.name : null].filter(Boolean).join(' · ') || 'Chưa có chức danh'}</small>
          {i.insufficient_data && <small className="pt-flag">Dữ liệu chưa đủ</small>}</span>
        <span className="pt-row-tags">
          {i.overdue && <Pill sm tone="bad">Quá hạn</Pill>}
          <Pill sm tone={statusTone(i)}>{statusText(i, ceo)}</Pill>
        </span>
        <ChevronRight size={16} aria-hidden className="pt-go" />
      </button>
    </li>)
}

// ---------------------------------------------------------------- Phiếu của tôi (nhân viên)
function MineView({ items }: { items: MrDetail[] }) {
  const months = items.map((x) => x.month)
  const [m, setM] = useState(months[0])
  const d = items.find((x) => x.month === m) || items[0]
  if (!d) return <Empty text="Chưa có phiếu tháng nào được chốt" />
  return (
    <div className="pt-mine">
      {items.length > 1 && <label className="pt-month"><span>Chọn tháng</span><select className="input" value={d.month} onChange={(e) => setM(e.target.value)}>{months.map((x) => <option key={x} value={x}>{monthText(x)}</option>)}</select></label>}
      <h2 className="pt-h2">{monthText(d.month)}</h2>
      <ReviewBody d={d} forEmployee />
      <section className="pt-comments"><h3 className="pt-h">Nhận xét</h3>
        <CommentView title="Nhận xét của trưởng phòng" who="bởi" c={d.manager} />
        <CommentView title="Nhận xét của CEO" who="bởi" c={d.ceo} />
      </section>
    </div>)
}

// ---------------------------------------------------------------- Trưởng phòng và CEO
function ManageView({ items, ceo, onReload }: { items: MrItem[]; ceo: boolean; onReload: () => void }) {
  const months = useMemo(() => [...new Set(items.map((i) => i.month))].sort().reverse(), [items])
  const [month, setMonth] = useState(months[0] || '')
  const [status, setStatus] = useState<MrStatus | 'all'>('all')
  const [dept, setDept] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [sum, setSum] = useState<MrSummary | null>(null)
  useEffect(() => { if (!month && months[0]) setMonth(months[0]) }, [months, month])
  const reloadSummary = useCallback(() => { if (ceo && month) summaryOf(month).then(setSum).catch(() => setSum(null)) }, [ceo, month])
  useEffect(() => { reloadSummary() }, [reloadSummary, items])

  const ofMonth = items.filter((i) => i.month === month)
  const depts = [...new Map(ofMonth.map((i) => [i.department.code || '', i.department.name || 'Chưa xếp phòng'])).entries()]
  const direct = ofMonth.filter((i) => i.route === 'ceo' && i.status !== 'ceo_done')
  const counts: Record<string, number> = { all: ofMonth.length }
  for (const i of ofMonth) counts[i.status] = (counts[i.status] || 0) + 1
  const match = (i: MrItem) => (status === 'all' || i.status === status) && (!dept || (i.department.code || '') === dept) && (!q.trim() || fold(i.employee.name || '').includes(fold(q)))
  const mainRows = ofMonth.filter((i) => match(i) && !(ceo && i.route === 'ceo' && i.status !== 'ceo_done'))
  const directRows = direct.filter(match)
  const deadline = ofMonth.find((i) => i.deadline_day)?.deadline_day
  const overdueN = ofMonth.filter((i) => i.overdue).length

  if (!months.length) return <Empty text="Chưa có phiếu tháng nào" />
  return (
    <>
      <div className="pt-top">
        <label className="pt-month"><span>Chọn tháng</span><select className="input" value={month} onChange={(e) => { setMonth(e.target.value); setStatus('all') }}>{months.map((x) => <option key={x} value={x}>{monthText(x)}</option>)}</select></label>
        {deadline && <p className="pt-deadline"><Clock size={15} aria-hidden /> Hạn trưởng phòng nhận xét: <b>{dayFull(deadline)}</b>{overdueN > 0 && <Pill sm tone="bad">{overdueN} phiếu quá hạn</Pill>}</p>}
      </div>

      {ceo && sum?.by_department && (
        <section aria-label="Tổng theo phòng">
          <h2 className="pt-h2">Theo phòng</h2>
          <ul className="pt-depts">{sum.by_department.map((d) => (
            <li key={d.code || 'none'}>
              <button type="button" className={clsx('pt-dept', dept === (d.code || '') && dept !== '' && 'on')} onClick={() => setDept(dept === (d.code || '') ? '' : d.code || '')} aria-pressed={dept === (d.code || '') && dept !== ''}>
                <b>{d.name || 'Chưa xếp phòng'}</b>
                <span className="pt-dept-n"><span><em>{d.total}</em> phiếu</span><span><em>{d.draft}</em> chưa nhận xét</span><span><em>{d.manager_done}</em> chờ chốt</span><span><em>{d.ceo_done}</em> đã chốt</span></span>
              </button>
            </li>))}</ul>
        </section>)}

      <div className="pt-filters">
        <div className="pt-chipbar" role="group" aria-label="Lọc theo trạng thái">{STATUS_CHIPS.map((c) => (
          <button key={c.v} type="button" aria-pressed={status === c.v} className={clsx('pt-fchip', status === c.v && 'on')} onClick={() => setStatus(c.v)}>{c.v === 'manager_done' && ceo ? 'Chờ CEO chốt' : c.label}<small>{counts[c.v] || 0}</small></button>))}</div>
        <div className="pt-find">
          <SearchBox value={q} onChange={setQ} placeholder="Tìm theo tên nhân viên" />
          {ceo && depts.length > 1 && <select className="input" aria-label="Lọc theo phòng" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">Tất cả các phòng</option>{depts.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>}
        </div>
      </div>

      {ceo && directRows.length > 0 && (
        <section className="pt-direct" aria-label="Chuyển thẳng CEO">
          <h2 className="pt-h2">Chuyển thẳng CEO <small>({directRows.length})</small></h2>
          <p className="ac-note">Những phiếu này không qua trưởng phòng nên CEO nhận xét luôn.</p>
          <ul className="pt-list">{directRows.map((i) => (
            <li key={i.id}>
              <button type="button" className="pt-row" onClick={() => setOpen(i.id)} aria-label={`Mở phiếu của ${i.employee.name || 'nhân viên'}`}>
                <span className="pt-row-main"><b>{i.employee.name || 'Nhân viên'}</b><small>{[i.employee.job_title, i.department.name].filter(Boolean).join(' · ')}</small><small className="pt-why">Lý do: {i.skip_reason_label || 'Chuyển thẳng CEO'}</small></span>
                <span className="pt-row-tags"><Pill sm tone={statusTone(i)}>{statusText(i, true)}</Pill></span>
                <ChevronRight size={16} aria-hidden className="pt-go" />
              </button>
            </li>))}</ul>
        </section>)}

      <section aria-label="Danh sách nhân viên">
        {ceo && directRows.length > 0 && <h2 className="pt-h2">Qua trưởng phòng</h2>}
        {mainRows.length === 0 ? <Empty text={q || status !== 'all' || dept ? 'Không có phiếu nào khớp bộ lọc' : 'Tháng này chưa có phiếu'} />
          : <ul className="pt-list">{mainRows.map((i) => <Row key={i.id} i={i} ceo={ceo} onOpen={() => setOpen(i.id)} />)}</ul>}
      </section>
      {open != null && <ReviewModal id={open} isCeo={ceo} onClose={() => setOpen(null)} onChanged={onReload} />}
    </>)
}

// ---------------------------------------------------------------- Trang
function PersonView({ ceo }: { ceo: boolean }) {
  const [items, setItems] = useState<MrItem[] | null>(null)
  const [mine, setMine] = useState<MrDetail[]>([])
  const [isHead, setIsHead] = useState(ceo)
  const [err, setErr] = useState<string | null>(null)
  const [tab, setTab] = useState<'dept' | 'mine'>('dept')
  const load = useCallback(async () => {
    try {
      const [l, m, s] = await Promise.allSettled([listReviews(), myReviews(), ceo ? Promise.resolve(null) : summaryOf()])
      if (l.status === 'rejected' && !(l.reason instanceof ApiError && l.reason.status === 403)) throw l.reason
      setItems(l.status === 'fulfilled' ? l.value : [])
      setMine(m.status === 'fulfilled' ? m.value : [])
      setIsHead(ceo || s.status === 'fulfilled')
      setErr(null)
    } catch (e) { setErr(reviewError(e)) }
  }, [ceo])
  useEffect(() => { void load() }, [load])
  if (err && !items) return <Shell><ErrorBox error={err} onRetry={() => void load()} /></Shell>
  if (!items) return <Shell><Loading /></Shell>
  const mineCodes = new Set(mine.map((x) => x.employee.code))
  const dept = ceo ? items : items.filter((i) => !mineCodes.has(i.employee.code))
  if (!isHead) return <Shell subtitle="Phiếu tổng hợp tháng của bạn sau khi CEO chốt."><MineView items={mine} /></Shell>
  return (
    <Shell>
      {!ceo && mine.length > 0 && <Seg value={tab} onChange={setTab} options={[{ value: 'dept', label: 'Phiếu của phòng' }, { value: 'mine', label: 'Phiếu của tôi' }]} />}
      {tab === 'mine' && !ceo ? <MineView items={mine} /> : <ManageView items={dept} ceo={ceo} onReload={() => void load()} />}
    </Shell>)
}

export default function MonthReviews() {
  const role = useAuth((s) => s.user?.role)
  return role === 'admin' ? <AdminView /> : <PersonView ceo={role === 'ceo'} />
}
