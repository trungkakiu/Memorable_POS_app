// Trung tâm xử lý sự cố (quản lý): số liệu nhanh, danh sách theo trạng thái / mức độ, báo sự cố, chi tiết sự cố với
// gợi ý quy trình (không dùng AI), làm theo quy trình gắn với sự cố, phân công, đóng sự cố có kết luận, dòng thời gian.
import { useEffect, useMemo, useState } from 'react'
import { AdmEmpty } from '../components/admin/AdmEmpty'
import { AdmKpiRow } from '../components/admin/AdmKpiRow'
import TestToggle from '../components/TestToggle'
import { isTestTitle, useShowTest } from '../lib/testData'
import { useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import {
  AlertTriangle, ArrowRight, BookOpenCheck, CheckCircle2, Clock, FileUp, Hand, History, ListChecks, Loader2, Play, Plus, RefreshCw, Search, Siren, UserRound, XCircle, LayoutGrid, List,
} from 'lucide-react'
import { ApiError, get, patch, post, useGet } from '../lib/api'
import { can } from '../lib/permissions'
import { dt, fromLocalInput, toLocalInput } from '../lib/format'
import {
  Followup, IncidentDetail, IncidentRow, IncidentStats, IncidentStatus, KnownIncident as KnownData, ROOT_CAUSE_TEXT, ROOT_CAUSES, RootCause, RunbookSuggestion, Severity, SEVERITY_COLOR, SEVERITY_LIST, SEVERITY_TEXT, STATUS_TEXT, STATUS_TONE, ago, fmtMinutes,
} from '../lib/incident'
import type { ItemRow } from '../lib/types'
import IncidentLessons, { LessonsAside } from './IncidentLessons'
import { Empty, Field, FilterButton, Modal, MoreMenu, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading, Pager, useBusy } from '../components/shared'
import { useAuth } from '../store/auth'
import { KnownIncident } from '../components/KnownIncident'
import { toast } from '../store/ui'
import { friendlyName } from '../lib/friendlyName'

const TABS: { k: '' | IncidentStatus; t: string }[] = [{ k: '', t: 'Tất cả' }, { k: 'open', t: 'Mới báo' }, { k: 'investigating', t: 'Đang xử lý' }, { k: 'resolved', t: 'Đã khắc phục' }, { k: 'declined', t: 'Lưu trữ' }]

// Dòng phụ dưới tên sự cố: mô tả nếu khác tên, không thì nhóm lỗi (bỏ "Chưa phân loại")
const subLine = (i: IncidentRow) => {
  const desc = (i.description || '').trim()
  if (desc && desc !== i.title.trim()) return desc
  return i.error_group && i.error_group !== 'Chưa phân loại' ? i.error_group : ''
}

/** "Lặp lại lần n" khi sự cố cùng nhóm đã xảy ra trong 90 ngày */
export function RepeatTag({ i, onOpen }: { i: Pick<IncidentRow, 'repeat'>; onOpen?: (id: number) => void }) {
  if (!i.repeat) return null
  const t = `Lặp lại lần ${i.repeat.count_90d}`
  const tip = `Giống sự cố #${i.repeat.of_id}: ${i.repeat.of_title}`
  return onOpen
    ? <button type="button" className="inc-repeat" title={tip} onClick={(e) => { e.stopPropagation(); onOpen(i.repeat!.of_id) }}>{t}</button>
    : <span className="inc-repeat" title={tip}>{t}</span>
}

export function SeverityDot({ s, label }: { s: Severity | null; label?: boolean }) {
  if (!s) return label ? <span className="text-muted text-xs">Chưa đánh giá</span> : null
  return <span className="inc-sev" style={{ ['--c' as string]: SEVERITY_COLOR[s] }}><i />{label !== false && SEVERITY_TEXT[s]}</span>
}

export default function IncidentCenter() {
  const user = useAuth((s) => s.user)!
  const manage = can(user.role, 'write')
  const canReport = can(user.role, 'incident')
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<'' | IncidentStatus>('')
  const [severity, setSeverity] = useState('')
  const [q, setQ] = useState('')
  const [mine, setMine] = useState(false)
  const [view, setView] = useState<'list' | 'board'>(() => { try { return localStorage.getItem('inc_view') === 'board' ? 'board' : 'list' } catch { return 'list' } })
  const changeView = (v: 'list' | 'board') => { setView(v); try { localStorage.setItem('inc_view', v) } catch { /* không lưu được thì bỏ qua */ } }
  const board = view === 'board' && !status
  const [report, setReport] = useState(false)
  const [filters, setFilters] = useState(false)
  const openId = Number(sp.get('open')) || null
  const lessons = sp.get('tab') === 'bai-hoc'
  const setPage2 = (on: boolean) => { const n = new URLSearchParams(sp); if (on) n.set('tab', 'bai-hoc'); else n.delete('tab'); setSp(n, { replace: true }) }
  const [showTest, setShowTest] = useShowTest()
  const stats = useGet<IncidentStats>('/incidents/stats', { include_test: showTest ? 1 : undefined }) // tab "Mới báo" đếm cùng bộ lọc với danh sách
  const { data: rawData, loading, error, reload } = useGet<{ incidents: IncidentRow[]; total: number; page: number; pages: number }>('/incidents', { page, limit: 20, status: status || undefined, severity: severity || undefined, q: q.trim() || undefined, mine: mine || undefined })
  const data = useMemo(() => (rawData && !showTest ? { ...rawData, incidents: rawData.incidents.filter((i) => !(i.is_test ?? isTestTitle(i.title))) } : rawData), [rawData, showTest])
  const nTestHidden = rawData && data ? rawData.incidents.length - data.incidents.length : 0
  type ColData = { incidents: IncidentRow[]; total: number }
  const colQ = { limit: 30, severity: severity || undefined, q: q.trim() || undefined, mine: mine || undefined }
  const colOpen = useGet<ColData>('/incidents', { ...colQ, status: 'open' }, board)
  const colInv = useGet<ColData>('/incidents', { ...colQ, status: 'investigating' }, board)
  const colRes = useGet<ColData>('/incidents', { ...colQ, status: 'resolved' }, board)
  const refresh = () => { reload(); stats.reload(); if (board) { void colOpen.reload(); void colInv.reload(); void colRes.reload() } }
  async function moveTo(id: number, to: IncidentStatus) {
    const row = [...(colOpen.data?.incidents || []), ...(colInv.data?.incidents || [])].find((x) => x.id === id)
    if (!row || row.status === to) return
    try { await patch(`/incidents/${id}`, { status: to }); toast.ok(`Đã chuyển sang “${STATUS_TEXT[to]}”`); refresh() } catch (e) { toast.error(e instanceof ApiError ? e.full : e) }
  }
  const openDetail = (id: number | null) => { const n = new URLSearchParams(sp); if (id) n.set('open', String(id)); else n.delete('open'); setSp(n, { replace: true }) }
  const s = stats.data
  // Quy trình còn nháp: nhân viên không thấy, sự cố không được gợi ý
  const drafts = useGet<{ total: number }>('/items', { type: 'runbook', status: 'draft', limit: 1 })
  const draftCount = manage ? drafts.data?.total || 0 : 0
  const mttrNow = s?.last_30_days.mttr_minutes ?? null
  const mttrPrev = s?.previous_30_days?.mttr_minutes ?? null
  const resPrev = s?.previous_30_days?.resolved ?? null
  const mttrStr = mttrNow == null ? '' : fmtMinutes(mttrNow)

  return (
    <div className="flex flex-col gap-4 adm-w-table">
      <PageHeader title="Sự cố" subtitle={lessons ? 'Lỗi nào hay lặp lại và việc sửa quy trình nào còn mở, gom theo nguyên nhân gốc.' : canReport ? 'Báo sự cố, làm theo hướng dẫn xử lý từng bước rồi đóng sự cố.' : 'Theo dõi các sự cố và tiến độ xử lý.'}
        actions={lessons ? undefined : <>
          {canReport && <button className="btn" onClick={() => setReport(true)}><Plus size={16} />Báo sự cố</button>}
          <MoreMenu items={[
            { label: view === 'board' ? 'Xem dạng danh sách' : 'Xem dạng bảng công việc', icon: view === 'board' ? <List size={15} /> : <LayoutGrid size={15} />, onClick: () => changeView(view === 'board' ? 'list' : 'board') },
            { label: 'Tải lại', icon: <RefreshCw size={15} />, onClick: refresh },
            { label: 'Nhập hướng dẫn xử lý', icon: <FileUp size={15} />, hidden: !manage, onClick: () => nav('/runbooks/import') },
          ]} />
        </>} />

      <div className="page-tabs w-fit" role="tablist">
        <button role="tab" aria-selected={!lessons} className={clsx(!lessons && 'on')} onClick={() => setPage2(false)}>Sự cố</button>
        <button role="tab" aria-selected={lessons} className={clsx(lessons && 'on')} onClick={() => setPage2(true)}>Bài học</button>
      </div>
      {lessons ? <IncidentLessons /> : <>
      {draftCount > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-900 px-4 py-3 flex items-center gap-3 flex-wrap text-sm">
          <AlertTriangle size={18} className="shrink-0" /><span className="flex-1 min-w-[240px]"><b>{draftCount} hướng dẫn xử lý đang ở bản nháp</b>: nhân viên chưa thấy và hệ thống chưa gợi ý được khi có sự cố. Gửi duyệt để đưa vào sử dụng.</span>
          <button className="btn outline sm" onClick={() => nav('/kho-tri-thuc?kho=all&xem=ds&type=runbook&status=draft')}>Xem và gửi duyệt</button>
        </div>)}
      <AdmKpiRow loading={!s} items={s ? [
        { label: 'Đang mở', value: s.open + s.investigating, tone: s.open + s.investigating > 0 ? 'warn' : undefined, sub: `${s.investigating} đang xử lý`, onClick: () => { setStatus(''); setPage(1) } },
        { label: 'Chưa ai nhận', value: s.open, tone: s.open > 0 ? 'bad' : undefined, sub: s.open > 0 ? 'cần nhận ngay' : 'không tồn', onClick: () => { setStatus('open'); setPage(1) }, active: status === 'open' },
        { label: 'Đã khắc phục 30 ngày', value: s.last_30_days.resolved, ...(resPrev != null ? { trend: { delta: s.last_30_days.resolved - resPrev, text: 'so 30 ngày trước', goodWhen: 'up' as const } } : { sub: `${s.last_30_days.with_runbook} có dùng quy trình` }), onClick: () => { setStatus('resolved'); setPage(1) }, active: status === 'resolved' },
        { label: 'Xử lý trung bình', value: mttrStr || '-', ...(mttrNow != null && mttrPrev != null ? { trend: { delta: Math.round(mttrNow - mttrPrev), text: 'phút so 30 ngày trước', goodWhen: 'down' as const } } : { sub: mttrNow == null ? 'chưa có sự cố đóng' : undefined }) },
      ] : []} />
      <div className={clsx('p1-main', !board && 'p1-cols')}>
      <div className="p1-col">
      <div className="card !p-3 flex items-center gap-3 flex-wrap">
        <div className="inc-tabs" role="tablist">
          {TABS.map((t) => <button key={t.k} role="tab" aria-selected={status === t.k} className={clsx(status === t.k && 'on')} onClick={() => { setStatus(t.k); setPage(1) }}>{t.t}{t.k === 'open' && s?.open ? <b>{s.open}</b> : t.k === 'investigating' && s?.investigating ? <b>{s.investigating}</b> : null}</button>)}
        </div>
        <label className="search-box inc-search sm:!w-64 ml-auto"><Search size={17} /><input className="input" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Tìm theo tên sự cố…" /></label>
        <TestToggle show={showTest} onChange={(v) => { setShowTest(v); setPage(1) }} hidden={nTestHidden} />
        <FilterButton open={filters} onToggle={() => setFilters(!filters)} count={(severity ? 1 : 0) + (mine ? 1 : 0)} />
        {filters && <div className="w-full flex items-center gap-4 flex-wrap">
          <select className="select !w-auto" value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1) }} aria-label="Lọc mức độ"><option value="">Mọi mức độ</option>{SEVERITY_LIST.map((x) => <option key={x} value={x}>{SEVERITY_TEXT[x]}</option>)}</select>
          <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1) }} />Của tôi</label>
        </div>}
      </div>

      <ErrorBox error={error} onRetry={reload} />
      {board && <IncidentBoard cols={[['open', colOpen], ['investigating', colInv], ['resolved', colRes]]} manage={manage} onOpen={openDetail} onMove={(id, to) => void moveTo(id, to)} />}
      {/* Đang tải / trống: một dòng riêng, không đặt trong bảng (bảng cuộn ngang trên điện thoại làm cắt chữ) */}
      {!board && loading && !data && <Loading />}
      {!board && data && data.incidents.length === 0 && (status || severity || q || mine
        ? <div className="card"><Empty text="Không có sự cố khớp bộ lọc" icon={<Siren size={42} strokeWidth={1.4} />} /></div>
        : <AdmEmpty icon={<Siren />} title="Không có sự cố mới" hint="Sự cố được báo sẽ hiện ở đây để nhận và xử lý theo hướng dẫn."
            stats={[{ value: s?.last_30_days.resolved ?? '', label: 'đã khắc phục 30 ngày' }, { value: s && s.resolved > 0 ? s.resolved : '', label: 'đã khắc phục tổng cộng' }, { value: mttrNow != null ? (mttrNow < 60 ? `${mttrNow} phút` : `${Math.round(mttrNow / 60)} giờ`) : '', label: 'xử lý trung bình' }]}
            action={canReport ? { label: 'Báo sự cố', icon: <Plus size={15} />, onClick: () => setReport(true) } : undefined}
            hiddenTest={nTestHidden} onShowTest={() => setShowTest(true)} />)}
      {!board && !!data?.incidents.length && <div className="tbl-wrap ls-table"><table className="tbl inc-tbl"><thead><tr><th>Sự cố</th><th>Mức độ</th><th>Trạng thái</th><th>Hệ thống</th><th>Người báo / xử lý</th><th>Phát hiện</th><th className="num" title="Thời gian từ lúc phát hiện đến lúc khắc phục">Khắc phục</th></tr></thead><tbody>
        {data.incidents.map((i) => (
          <tr key={i.id} className="clickable" onClick={() => openDetail(i.id)}>
            <td><div className="max-w-[300px]"><div className="font-bold truncate" title={i.title}>{i.title}</div><div className="text-xs text-muted truncate">{i.repeat && <><RepeatTag i={i} />{subLine(i) ? ' ' : ''}</>}{subLine(i)}</div></div></td>
            <td><SeverityDot s={i.severity} label /></td>
            <td><Pill sm tone={STATUS_TONE[i.status]}>{STATUS_TEXT[i.status]}</Pill></td>
            <td><div className="max-w-[130px] truncate" title={i.system}>{i.system}</div></td>
            <td className="text-xs"><div>{friendlyName(i.reporter?.name) || '—'}</div><div className="text-muted">{i.assignee ? `→ ${friendlyName(i.assignee.name)}` : 'Chưa ai nhận'}</div></td>
            <td className="whitespace-nowrap text-xs" title={dt(i.detected_at)}>{ago(i.detected_at)}</td>
            <td className="num font-bold whitespace-nowrap">{i.resolved_at ? fmtMinutes(i.mttr_minutes) : <span className="text-muted font-normal text-xs" title="Chưa khắc phục">mở {fmtMinutes((Date.now() - new Date(i.detected_at).getTime()) / 60000)}</span>}</td>
          </tr>))}
      </tbody></table></div>}
      {/* Điện thoại: thẻ thay bảng (cùng kiểu trang Tài liệu / Cần duyệt) */}
      {!board && !!data?.incidents.length && <div className="ls-cards" aria-label="Danh sách sự cố">{data.incidents.map((i) => (
        <button key={i.id} type="button" className="ls-card" onClick={() => openDetail(i.id)}>
          <span className="ls-card-top"><span className="ls-card-title">{i.title}</span><Pill sm tone={STATUS_TONE[i.status]}>{STATUS_TEXT[i.status]}</Pill></span>
          <span className="ls-card-meta inc-card-meta"><SeverityDot s={i.severity} label />{i.system ? <span>· {i.system}</span> : null}</span>
          <span className="ls-card-meta">{i.assignee ? `${friendlyName(i.assignee.name)} đang xử lý` : 'Chưa ai nhận'} · {i.resolved_at ? `khắc phục sau ${fmtMinutes(i.mttr_minutes)}` : `phát hiện ${ago(i.detected_at)}`}</span>
        </button>))}
      </div>}
      {!board && data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </div>
      {!board && <LessonsAside onMore={() => setPage2(true)} />}
      </div>
      </>}

      {report && <ReportIncident manage={manage} onClose={() => setReport(false)} onDone={(id) => { setReport(false); refresh(); openDetail(id) }} />}
      {openId && <IncidentDrawer id={openId} manage={manage} canReport={canReport} meId={user.id} onClose={() => openDetail(null)} onChanged={refresh} />}
    </div>)
}

/** Bảng kéo thả: kéo thẻ giữa "Mới báo" và "Đang xử lý"; đóng sự cố phải mở thẻ để ghi kết luận */
function IncidentBoard({ cols, manage, onOpen, onMove }: {
  cols: ['open' | 'investigating' | 'resolved', { data?: { incidents: IncidentRow[]; total: number }; loading: boolean }][]
  manage: boolean; onOpen: (id: number) => void; onMove: (id: number, to: IncidentStatus) => void
}) {
  const [over, setOver] = useState<string | null>(null)
  return (
    <div className="grid gap-3 lg:grid-cols-3 items-start">
      {cols.map(([k, col]) => {
        const canDrop = manage && k !== 'resolved'
        return (
          <div key={k} className={clsx('card !p-2.5 flex flex-col gap-2 min-h-[180px]', over === k && 'ring-2 ring-brand-300')}
            onDragOver={(e) => { if (canDrop) { e.preventDefault(); setOver(k) } }}
            onDragLeave={() => setOver((o) => (o === k ? null : o))}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = Number(e.dataTransfer.getData('text/plain')); if (canDrop && id) onMove(id, k) }}>
            <div className="flex items-center gap-2 px-1"><Pill sm tone={STATUS_TONE[k]}>{STATUS_TEXT[k]}</Pill><span className="text-xs text-muted">{col.data ? col.data.total : '…'}</span></div>
            {col.loading && !col.data && <Loading />}
            {col.data && col.data.incidents.length === 0 && <div className="text-xs text-muted px-1 py-4 text-center">Không có sự cố</div>}
            {col.data?.incidents.map((i) => (
              <div key={i.id} draggable={manage && i.status !== 'resolved'} onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i.id))} onClick={() => onOpen(i.id)}
                className="rounded-lg border border-gray-200 bg-card p-2.5 cursor-pointer hover:shadow-sm flex flex-col gap-1.5">
                <div className="font-bold text-sm leading-snug line-clamp-2">{i.title}</div>
                {i.repeat && <div><RepeatTag i={i} /></div>}
                <div className="flex items-center gap-2 flex-wrap text-xs"><SeverityDot s={i.severity} label /><span className="text-muted truncate max-w-[150px]">{i.system}</span></div>
                <div className="text-xs text-muted flex justify-between gap-2"><span className="truncate">{i.assignee ? `→ ${friendlyName(i.assignee.name)}` : 'Chưa ai nhận'}</span><span className="shrink-0">{ago(i.detected_at)}</span></div>
              </div>))}
            {col.data && col.data.total > col.data.incidents.length && <div className="text-xs text-muted text-center">Hiện {col.data.incidents.length}/{col.data.total}. Lọc hoặc đổi sang dạng danh sách để xem thêm.</div>}
          </div>)
      })}
    </div>)
}

/** Báo sự cố (người quản lý ghi thêm được nhóm lỗi, thời điểm phát hiện) */
export function ReportIncident({ manage, onClose, onDone }: { manage: boolean; onClose: () => void; onDone: (id: number) => void }) {
  const [f, setF] = useState({ title: '', system: '', severity: 'medium' as Severity, description: '', error_group: '', detected_at: toLocalInput() })
  const { busy, run } = useBusy()
  const [sugg, setSugg] = useState<RunbookSuggestion[]>([])
  const [known, setKnown] = useState<KnownData | null>(null)
  useEffect(() => {
    const text = `${f.title} ${f.description}`.trim()
    if (text.length < 8) { setKnown(null); return }
    const t = setTimeout(() => { post<KnownData>('/incidents/explain', { text: text.slice(0, 900), system: f.system || undefined }).then(setKnown).catch(() => setKnown(null)) }, 1200)
    return () => clearTimeout(t)
  }, [f.title, f.description, f.system])
  useEffect(() => {
    const text = `${f.title} ${f.description}`.trim()
    if (text.length < 4) { setSugg([]); return }
    const t = setTimeout(() => { get<RunbookSuggestion[]>('/incidents/suggest-runbooks', { text: text.slice(0, 900), system: f.system || undefined, limit: 3 }).then(setSugg).catch(() => setSugg([])) }, 400)
    return () => clearTimeout(t)
  }, [f.title, f.description, f.system])
  async function save() {
    const r = await run(() => post<IncidentDetail>('/incidents', { title: f.title.trim(), system: f.system.trim(), severity: f.severity, description: f.description.trim() || undefined, error_group: f.error_group.trim() || undefined, detected_at: manage ? fromLocalInput(f.detected_at) : undefined }), 'Đã ghi nhận sự cố')
    if (r) onDone(r.id)
  }
  const ok = f.title.trim().length >= 3 && f.system.trim()
  return (
    <Modal title="Báo sự cố" size="lg" onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={!ok || busy} onClick={() => void save()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Siren size={15} />}Ghi nhận sự cố</button></>}>
      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Chuyện gì đang xảy ra? *" className="md:col-span-2"><input className="input" value={f.title} maxLength={255} autoFocus onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="VD: Website báo lỗi 502, khách không đặt hàng được" /></Field>
        <Field label="Hệ thống bị ảnh hưởng *"><input className="input" value={f.system} maxLength={100} onChange={(e) => setF({ ...f, system: e.target.value })} placeholder="VD: Website bán hàng, máy in tầng 2" /></Field>
        <Field label="Mức độ"><div className="inc-sev-pick">{SEVERITY_LIST.slice().reverse().map((s) => <button key={s} type="button" className={clsx(f.severity === s && 'on')} style={{ ['--c' as string]: SEVERITY_COLOR[s] }} onClick={() => setF({ ...f, severity: s })}>{SEVERITY_TEXT[s]}</button>)}</div></Field>
        <Field label="Mô tả thêm" className="md:col-span-2" hint="Thấy lỗi gì, từ lúc nào, ảnh hưởng tới ai. Không ghi mật khẩu."><textarea className="textarea" rows={3} maxLength={5000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {manage && <>
          <Field label="Nhóm lỗi"><input className="input" value={f.error_group} maxLength={100} onChange={(e) => setF({ ...f, error_group: e.target.value })} placeholder="VD: Gián đoạn dịch vụ, Thiết bị" /></Field>
          <Field label="Thời điểm phát hiện"><input type="datetime-local" className="input" value={f.detected_at} onChange={(e) => setF({ ...f, detected_at: e.target.value })} /></Field>
        </>}
      </div>
      {known && <div className="mt-4"><KnownIncident data={known} /></div>}
      {sugg.length > 0 && (
        <div className="inc-hint mt-4">
          <div className="font-bold text-sm flex items-center gap-2"><BookOpenCheck size={16} />Có sẵn hướng dẫn xử lý có thể dùng:</div>
          {sugg.map((s) => <div key={s.id} className="text-sm flex items-center gap-2"><ArrowRight size={13} className="text-brand-fg shrink-0" /><span className="truncate">{s.title}</span><span className="text-muted text-xs shrink-0">{s.steps} bước</span></div>)}
          <div className="text-xs text-muted">Ghi nhận sự cố xong, mở sự cố để bắt đầu làm theo quy trình.</div>
        </div>)}
    </Modal>)
}

/** Chi tiết sự cố: thông tin, gợi ý quy trình, các lần xử lý, dòng thời gian, đóng sự cố */
function IncidentDrawer({ id, manage, canReport, meId, onClose, onChanged }: { id: number; manage: boolean; canReport: boolean; meId: number; onClose: () => void; onChanged: () => void }) {
  const nav = useNavigate()
  const [d, setD] = useState<IncidentDetail | null>(null)
  const [err, setErr] = useState('')
  const [sugg, setSugg] = useState<RunbookSuggestion[] | null>(null)
  const [conclusion, setConclusion] = useState('')
  const role = useAuth((s) => s.user)!.role
  const [note, setNote] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [declining, setDeclining] = useState(false)
  const [known, setKnown] = useState<KnownData | null>(null)
  const openLike = Boolean(d) && d?.status !== 'resolved' && d?.status !== 'declined'
  useEffect(() => {
    setKnown(null)
    if (!openLike) return
    let off = false
    get<KnownData>(`/incidents/${id}/explain`).then((r) => { if (!off) setKnown(r) }).catch(() => undefined)
    return () => { off = true }
  }, [id, openLike])
  const [declineReason, setDeclineReason] = useState('')
  const { busy, run } = useBusy()
  async function approve() {
    const r = await run(() => post<IncidentDetail>(`/incidents/${id}/approve`, note.trim() ? { note: note.trim() } : {}), 'Đã duyệt kết luận sự cố')
    if (r) { setD(r); setNote(''); onChanged() }
  }
  async function reject() {
    if (reason.trim().length < 3) return toast.warn('Nhập lý do từ chối (ít nhất 3 ký tự)')
    const r = await run(() => post<IncidentDetail>(`/incidents/${id}/reject`, { reason: reason.trim() }), 'Đã từ chối, sự cố quay về “Đang xử lý”')
    if (r) { setD(r); setReason(''); setRejecting(false); onChanged() }
  }
  async function decline() {
    if (declineReason.trim().length < 3) return toast.warn('Nhập lý do từ chối xử lý (ít nhất 3 ký tự)')
    const r = await run(() => post<IncidentDetail>(`/incidents/${id}/decline`, { reason: declineReason.trim() }), 'Đã từ chối xử lý, sự cố quay về “Mới báo”')
    if (r) { setD(r); setDeclineReason(''); setDeclining(false); onChanged() }
  }
  async function load() {
    try {
      const x = await get<IncidentDetail>(`/incidents/${id}`)
      setD(x); setErr(''); setConclusion(x.conclusion || '')
      if (x.status !== 'resolved' && canReport) get<RunbookSuggestion[]>('/incidents/suggest-runbooks', { text: `${x.title} ${x.description || ''}`.slice(0, 900), system: x.system, error_group: x.error_group, limit: 4 }).then(setSugg).catch(() => setSugg([]))
    } catch (e) { setErr((e as ApiError).full) }
  }
  useEffect(() => { void load() }, [id]) // eslint-disable-line
  async function update(body: Record<string, unknown>, ok: string) {
    const r = await run(() => patch<IncidentDetail>(`/incidents/${id}`, body), ok)
    if (r) { setD(r); onChanged() }
  }
  const startRun = (rbId: number) => nav(`/items/${rbId}?tab=run&incident=${id}`)
  const resolved = d?.status === 'resolved'
  const canRun = can(role, 'run')
  // Người có thể nhận xử lý, để quản lý giao việc
  const [people, setPeople] = useState<{ id: number; name: string }[]>([])
  useEffect(() => { if (manage) get<{ id: number; name: string }[]>('/incidents/assignees').then(setPeople).catch(() => setPeople([])) }, [manage])

  return (
    <Modal title={d ? <span className="inline-flex items-center gap-2 min-w-0"><Siren size={18} className="shrink-0" /><span className="truncate">Sự cố #{d.id}</span></span> : 'Sự cố'} size="xl" onClose={onClose}>
      {err && <div className="text-red-700 text-sm">{err}</div>}
      {!d && !err && <Loading />}
      {d && (
        <div className="inc-detail">
          <div className="flex flex-col gap-4 min-w-0">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1.5"><Pill tone={STATUS_TONE[d.status]}>{STATUS_TEXT[d.status]}</Pill>{can(role, 'moderate') && d.approval_status && d.approval_status !== 'none' && <Pill sm tone={d.approval_status === 'approved' ? 'ok' : d.approval_status === 'rejected' ? 'bad' : d.approval_overdue ? 'bad' : 'warn'}>{d.approval_label}{d.approval_status === 'pending' && d.approval_due_at ? ` · hạn ${dt(d.approval_due_at, false)}${d.approval_overdue ? ' (quá hạn)' : ''}` : ''}</Pill>}<SeverityDot s={d.severity} label /><Pill sm tone="gray">{d.system}</Pill><Pill sm tone="soft">{d.error_group}</Pill><RepeatTag i={d} onOpen={(x) => nav({ search: `?open=${x}` })} /></div>
              <h2 className="m-0 text-[19px] font-extrabold leading-snug">{d.title}</h2>
              {d.description && d.description.trim() !== d.title.trim() && <p className="mt-1.5 mb-0 text-[13.5px] text-ink-2 whitespace-pre-wrap leading-relaxed">{d.description}</p>}
              <div className="text-xs text-muted mt-2 flex gap-x-4 gap-y-1 flex-wrap">
                <span><Clock size={12} className="inline -mt-0.5 mr-1" />Phát hiện {dt(d.detected_at)} ({ago(d.detected_at)})</span>
                <span><UserRound size={12} className="inline -mt-0.5 mr-1" />Báo bởi {friendlyName(d.reporter?.name) || '—'}</span>
                {d.resolved_at && <span><CheckCircle2 size={12} className="inline -mt-0.5 mr-1" />Khắc phục sau {fmtMinutes(d.mttr_minutes)}</span>}
              </div>
            </div>

            {manage && (
              <div className="inc-actions">
                <div className="inc-seg" role="radiogroup" aria-label="Trạng thái">
                  {(['open', 'investigating', 'resolved'] as IncidentStatus[]).map((s) => <button key={s} role="radio" aria-checked={d.status === s} className={clsx(d.status === s && 'on', s)} disabled={busy || s === 'resolved'} onClick={() => void update({ status: s }, `Đã chuyển sang “${STATUS_TEXT[s]}”`)} title={s === 'resolved' ? 'Ghi kết luận bên dưới để đóng sự cố' : undefined}>{STATUS_TEXT[s]}</button>)}
                </div>
                {!resolved && d.status !== 'declined' && d.assignee_id !== meId && <button className="btn outline sm" disabled={busy} onClick={() => void update({ assignee_id: meId, status: d.status === 'open' ? 'investigating' : undefined }, 'Bạn đã nhận xử lý sự cố này')}><Hand size={14} />Nhận xử lý</button>}
              {!resolved && d.status !== 'declined' && manage && <button className="btn outline sm" disabled={busy} onClick={() => setDeclining(true)}><XCircle size={14} />Từ chối xử lý</button>}
                <select className="select !w-auto !py-1.5" value={d.severity || ''} disabled={busy} onChange={(e) => void update({ severity: e.target.value }, 'Đã đổi mức độ')} aria-label="Mức độ"><option value="" disabled>Mức độ…</option>{SEVERITY_LIST.map((s) => <option key={s} value={s}>{SEVERITY_TEXT[s]}</option>)}</select>
                <label className="flex items-center gap-1.5 text-xs text-muted ml-auto">Giao cho
                  <select className="select !w-auto !py-1.5 !text-[13px]" value={d.assignee_id ?? ''} disabled={busy || resolved} onChange={(e) => { const v = Number(e.target.value); const who = people.find((p) => p.id === v)?.name; void update({ assignee_id: v, status: d.status === 'open' ? 'investigating' : undefined }, `Đã giao cho ${who || 'người phụ trách'}`) }} aria-label="Giao cho">
                    <option value="" disabled>Chưa ai nhận</option>
                    {d.assignee && !people.some((p) => p.id === d.assignee_id) && <option value={d.assignee_id ?? ''}>{friendlyName(d.assignee.name)}</option>}
                    {people.map((p) => <option key={p.id} value={p.id}>{p.id === meId ? `${p.name} (tôi)` : p.name}</option>)}
                  </select></label>
              </div>)}

            {known?.known && <KnownIncident data={known} onOpen={(i) => nav({ search: `?open=${i}` })} onRun={canRun ? startRun : undefined} />}
            {d.status === 'declined' && <div className="rounded-lg border border-gray-300 bg-gray-50 text-gray-800 px-3 py-2 text-sm"><b>Đã từ chối xử lý, nằm trong lưu trữ.</b>{d.conclusion ? <> Lý do: {d.conclusion}</> : null}</div>}
            {declining && !resolved && d.status !== 'declined' && (
              <div className="rounded-lg border border-red-200 bg-red-50 text-red-900 px-4 py-3 flex flex-col gap-2 text-sm">
                <div className="font-bold">Từ chối xử lý sự cố này</div>
                <textarea className="textarea" rows={3} autoFocus value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} placeholder="Lý do từ chối (bắt buộc), ví dụ: không thuộc phạm vi của tôi" maxLength={300} />
                <div className="flex gap-2 flex-wrap">
                  <button className="btn danger sm" disabled={busy} onClick={() => void decline()}><XCircle size={14} />Xác nhận từ chối</button>
                  <button className="btn outline sm" disabled={busy} onClick={() => { setDeclining(false); setDeclineReason('') }}>Hủy</button>
                </div>
              </div>)}
            {can(role, 'moderate') && d.approval_status === 'rejected' && d.approval_note && <div className="rounded-lg border border-red-200 bg-red-50 text-red-800 px-3 py-2 text-sm"><b>Kết luận bị từ chối:</b> {d.approval_note}</div>}
            {d.approval_status === 'pending' && can(role, 'moderate') && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-900 px-4 py-3 flex flex-col gap-2 text-sm">
                <div className="font-bold">Chờ duyệt kết luận{d.approval_due_at ? ` — hạn ${dt(d.approval_due_at, false)}` : ''}{d.approval_overdue ? ' (đã quá hạn)' : ''}</div>
                {role !== 'admin' && d.reporter_id === meId
                  ? <div>Bạn là người báo sự cố này nên không tự duyệt được. Hãy nhờ quản trị viên hoặc kiểm duyệt viên khác.</div>
                  : <>
                    {!rejecting && <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú khi duyệt (không bắt buộc)" maxLength={300} />}
                    {rejecting && <textarea className="textarea" rows={3} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do từ chối (bắt buộc)" maxLength={300} />}
                    <div className="flex gap-2 flex-wrap">
                      {!rejecting && <button className="btn success sm" disabled={busy} onClick={() => void approve()}><CheckCircle2 size={14} />Duyệt kết luận</button>}
                      {!rejecting && <button className="btn danger sm" disabled={busy} onClick={() => setRejecting(true)}><XCircle size={14} />Từ chối</button>}
                      {rejecting && <button className="btn danger sm" disabled={busy} onClick={() => void reject()}><XCircle size={14} />Xác nhận từ chối</button>}
                      {rejecting && <button className="btn outline sm" disabled={busy} onClick={() => { setRejecting(false); setReason('') }}>Hủy</button>}
                    </div></>}
              </div>)}

            {!resolved && canReport && (
              <section>
                <h3 className="inc-h"><BookOpenCheck size={16} />Hướng dẫn xử lý gợi ý</h3>
                {sugg === null && <Loading text="" />}
                {sugg && sugg.length === 0 && <div className="inc-empty">Chưa có quy trình phù hợp. {manage && <button className="text-brand-fg-strong font-bold bg-transparent border-0 p-0 cursor-pointer underline" onClick={() => nav('/runbooks/import')}>Nhập hướng dẫn xử lý</button>}</div>}
                <div className="flex flex-col gap-2">
                  {sugg?.map((s) => (
                    <div key={s.id} className={clsx('inc-rb', d.runbook_id === s.id && 'on')}>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{s.title}</div>
                        <div className="text-xs text-muted">{s.steps} bước{s.dangerous_steps ? ` · ${s.dangerous_steps} bước cần xác nhận` : ''}{s.affected_system ? ` · ${s.affected_system}` : ''}</div>
                        <div className="flex gap-1 flex-wrap mt-1">{s.reasons.map((r) => <span key={r} className="inc-reason">{r}</span>)}</div>
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button className="btn sm" onClick={() => startRun(s.id)}><Play size={13} />Làm theo</button>
                        <button className="btn ghost sm" onClick={() => nav(`/items/${s.id}`)}>Xem</button>
                      </div>
                    </div>))}
                </div>
              </section>)}

            {d.runs.length > 0 && (
              <section>
                <h3 className="inc-h"><ListChecks size={16} />Các lần xử lý theo quy trình</h3>
                <div className="flex flex-col gap-2">{d.runs.map((r) => (
                  <div key={r.id} className="inc-run">
                    <div className="flex items-center gap-2 flex-wrap"><b className="truncate">{r.runbook_title || `Quy trình #${r.runbook_id}`}</b><span className="text-xs text-muted">{r.user?.name} · {dt(r.started_at)}</span>
                      {r.finished_at ? <Pill sm tone="ok">Xong sau {fmtMinutes(r.duration_minutes)}</Pill> : <Pill sm tone="warn">Đang làm</Pill>}
                      {!resolved && !r.finished_at && canRun && <button className="btn ghost sm ml-auto" onClick={() => startRun(r.runbook_id)}>Tiếp tục</button>}</div>
                    <div className="inc-progress"><i style={{ width: `${r.steps_total ? Math.round((r.steps_done / r.steps_total) * 100) : 0}%` }} />{r.steps_failed > 0 && <em style={{ width: `${Math.round((r.steps_failed / Math.max(1, r.steps_total)) * 100)}%` }} />}</div>
                    <div className="text-xs text-muted">{r.steps_done}/{r.steps_total} bước xong{r.steps_failed ? ` · ${r.steps_failed} bước không thành công` : ''}</div>
                  </div>))}</div>
              </section>)}

            {manage && !resolved && <CloseForm d={d} busy={busy} conclusion={conclusion} setConclusion={setConclusion} onClose={(body) => void update({ status: 'resolved', ...body }, 'Đã đóng sự cố')} />}
            {resolved && (
              <section className="inc-done"><CheckCircle2 size={18} className="shrink-0" /><div className="min-w-0 flex-1"><b>Đã khắc phục</b>{d.conclusion && <div className="whitespace-pre-wrap text-sm mt-0.5">{d.conclusion}</div>}
                {(d.root_cause || d.lesson || d.followup_item_id || d.followup_directive_id) && (
                  <dl className="inc-lesson">
                    {d.root_cause && <><dt>Nguyên nhân gốc</dt><dd>{ROOT_CAUSE_TEXT[d.root_cause] || d.root_cause}</dd></>}
                    {d.lesson && <><dt>Bài học</dt><dd className="whitespace-pre-wrap">{d.lesson}</dd></>}
                    {(d.followup_item_id || d.followup_directive_id) && <><dt>Việc tiếp theo</dt><dd>
                      {d.followup_item_id ? <button className="inc-link" onClick={() => nav(`/items/${d.followup_item_id}`)}>Sửa tài liệu #{d.followup_item_id}</button> : 'Viết quy trình mới'}
                      {d.followup_directive_id && <> · <button className="inc-link" onClick={() => nav('/chi-dao')}>đã giao việc theo dõi</button></>}</dd></>}
                  </dl>)}
                {manage && <button className="btn ghost sm mt-1 !px-0" disabled={busy} onClick={() => void update({ status: 'investigating' }, 'Đã mở lại sự cố')}><History size={13} />Mở lại sự cố</button>}</div></section>)}
          </div>

          <aside className="inc-timeline">
            <h3 className="inc-h"><History size={16} />Dòng thời gian</h3>
            <ol>{d.timeline.map((t, i) => <li key={i} className={t.kind}><time>{dt(t.at)}</time><span>{t.text}</span></li>)}</ol>
            {!d.timeline.length && <div className="text-xs text-muted">Chưa có hoạt động.</div>}
          </aside>
        </div>)}
      {d && !manage && !resolved && <div className="mt-3 text-xs text-muted flex items-center gap-1.5"><AlertTriangle size={13} />Bạn chỉ xem được; người quản lý sẽ phân công và đóng sự cố.</div>}
    </Modal>)
}

/** Đóng sự cố: kết luận, nguyên nhân gốc, bài học, việc tiếp theo (sửa quy trình đang có hoặc viết quy trình mới) */
function CloseForm({ d, busy, conclusion, setConclusion, onClose }: { d: IncidentDetail; busy: boolean; conclusion: string; setConclusion: (v: string) => void; onClose: (body: Record<string, unknown>) => void }) {
  const [cause, setCause] = useState<RootCause | ''>(d.root_cause || '')
  const [lesson, setLesson] = useState(d.lesson || '')
  const [follow, setFollow] = useState<Followup>('none')
  // Mặc định đề xuất sửa đúng quy trình đã dùng khi xử lý
  const [doc, setDoc] = useState<{ id: number; title: string } | null>(d.runbook_id ? { id: d.runbook_id, title: d.runbook_title || `Quy trình #${d.runbook_id}` } : null)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ItemRow[]>([])
  useEffect(() => {
    const t = q.trim()
    if (follow !== 'update_doc' || t.length < 2) { setHits([]); return }
    const h = setTimeout(() => { get<{ items: ItemRow[] }>('/items', { q: t, status: 'approved', limit: 6 }).then((r) => setHits(r.items || [])).catch(() => setHits([])) }, 300)
    return () => clearTimeout(h)
  }, [q, follow])
  const ready = conclusion.trim().length >= 5 && !!cause && (follow !== 'update_doc' || !!doc)
  const submit = () => onClose({
    conclusion: conclusion.trim(), root_cause: cause, lesson: lesson.trim() || undefined, followup: follow,
    ...(follow === 'update_doc' && doc ? { followup_item_id: doc.id } : {}),
  })
  const FOLLOW: { v: Followup; l: string }[] = [{ v: 'none', l: 'Không cần' }, { v: 'update_doc', l: 'Sửa quy trình' }, { v: 'new_doc', l: 'Viết quy trình mới' }]
  return (
    <section className="inc-close">
      <h3 className="inc-h"><CheckCircle2 size={16} />Đóng sự cố</h3>
      <Field label="Kết luận *"><textarea className="textarea" rows={3} maxLength={5000} value={conclusion} onChange={(e) => setConclusion(e.target.value)} placeholder="Đã xảy ra gì và đã khắc phục thế nào" /></Field>
      <div className="grid md:grid-cols-[220px_1fr] gap-3">
        <Field label="Nguyên nhân gốc *"><select className="select" value={cause} onChange={(e) => setCause(e.target.value as RootCause | '')}><option value="">Chọn nguyên nhân…</option>{ROOT_CAUSES.map((c) => <option key={c} value={c}>{ROOT_CAUSE_TEXT[c]}</option>)}</select></Field>
        <Field label="Bài học" hint="Lần sau cần làm khác điều gì để không lặp lại"><textarea className="textarea" rows={2} maxLength={5000} value={lesson} onChange={(e) => setLesson(e.target.value)} placeholder="Ví dụ: kiểm tra độ ẩm nguyên liệu trước khi sấy" /></Field>
      </div>
      <div className="field">
        <label>Việc tiếp theo</label>
        <div className="inc-seg w-fit" role="radiogroup" aria-label="Việc tiếp theo">
          {FOLLOW.map((f) => <button key={f.v} type="button" role="radio" aria-checked={follow === f.v} className={clsx(follow === f.v && 'on')} onClick={() => setFollow(f.v)}>{f.l}</button>)}
        </div>
        {follow === 'update_doc' && (
          <div className="inc-pick">
            {doc ? <div className="inc-pick-on"><span className="min-w-0 flex-1 truncate"><b>{doc.title}</b></span><button type="button" className="btn ghost sm" onClick={() => setDoc(null)}>Đổi</button></div> : <>
              <input className="input" value={q} autoFocus onChange={(e) => setQ(e.target.value)} placeholder="Tìm tài liệu cần sửa…" aria-label="Tìm tài liệu cần sửa" />
              {hits.length > 0 && <ul className="inc-pick-list">{hits.map((h) => <li key={h.id}><button type="button" onClick={() => { setDoc({ id: h.id, title: h.title }); setQ('') }}>{h.title}{h.space?.name && <small>{h.space.name}</small>}</button></li>)}</ul>}
            </>}
            <span className="text-xs text-muted">Chủ tài liệu sẽ nhận việc sửa, hạn 7 ngày.</span>
          </div>)}
        {follow === 'new_doc' && <span className="text-xs text-muted">Người phụ trách lĩnh vực sẽ nhận việc viết quy trình mới, hạn 7 ngày.</span>}
      </div>
      <div className="flex gap-2 items-center flex-wrap"><button className="btn" disabled={busy || !ready} onClick={submit}><CheckCircle2 size={15} />Đã khắc phục, đóng sự cố</button>
        {!ready && <span className="text-xs text-muted">{!cause ? 'Chọn nguyên nhân gốc' : follow === 'update_doc' && !doc ? 'Chọn tài liệu cần sửa' : 'Ghi kết luận (ít nhất 5 ký tự)'}</span>}</div>
    </section>)
}
