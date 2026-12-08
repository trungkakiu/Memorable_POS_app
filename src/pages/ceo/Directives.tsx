// Chỉ đạo: Giám đốc thấy toàn bộ và quản lý (tạo, đổi hạn, đổi người, hủy); vai trò khác chỉ thấy việc của mình và báo "Đã xong".
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BellRing, CalendarClock, CheckCircle2, FileText, ListChecks, Megaphone, Plus, Timer, UserRoundCog, XCircle } from 'lucide-react'
import { ApiError, patch, post, useGet } from '../../lib/api'
import { dt, num } from '../../lib/format'
import { NUDGE_ENABLED } from '../../lib/releaseStage'
import { can, canCreate } from '../../lib/permissions'
import { isAdmRole } from '../../lib/admSkin'
import { AdmEmpty } from '../../components/admin/AdmEmpty'
import { AdmKpiRow, type AdmKpi } from '../../components/admin/AdmKpiRow'
import { confirmDialog, toast } from '../../store/ui'
import { useAuth } from '../../store/auth'
import { Field, Modal, MoreMenu, Seg } from '../../components/ui'
import { ErrorBox, Spin } from '../../components/shared'
import { ChartSkeleton, EmptyNote } from '../../components/overview/charts'
import { CeoHead, CeoTile, useBrief } from '../../components/ceo/parts'
import { AssigneeOptions, useDirectiveDialog, vnDay } from '../../components/ceo/DirectiveDialog'
import { Assignee, Directive, directivesChanged, DirectiveStatus } from '../../components/ceo/types'
import PageGoal from '../../components/admin/PageGoal'

type Filter = DirectiveStatus | 'all'
const FILTERS: { value: Filter; label: string }[] = [{ value: 'all', label: 'Tất cả' }, { value: 'open', label: 'Đang mở' }, { value: 'done', label: 'Đã xong' }, { value: 'cancelled', label: 'Đã hủy' }]
const STATUS: Record<DirectiveStatus, string> = { open: 'Đang mở', done: 'Đã xong', cancelled: 'Đã hủy' }

// Quá hạn lên đầu, rồi việc đang mở theo hạn gần nhất, rồi việc đã đóng mới nhất trước
const order = (a: Directive, b: Directive) => {
  const rank = (d: Directive) => (d.status !== 'open' ? 2 : d.overdue ? 0 : 1)
  return rank(a) - rank(b) || (rank(a) === 2 ? b.updated_at.localeCompare(a.updated_at) : a.due_date.localeCompare(b.due_date))
}

/** "Giám đốc Nguyễn A giao" hoặc "Trần B giao · sau sự cố #12": ghi đúng người giao thật */
const giverText = (d: Directive) => {
  const who = d.creator ? `${d.creator.is_ceo && !/^giám đốc/i.test(d.creator.name) ? 'Giám đốc ' : ''}${d.creator.name} giao` : ''
  const src = d.source_type === 'incident' && d.source_ref ? `sau sự cố #${d.source_ref}` : ''
  return [who, src].filter(Boolean).join(' · ')
}

function Row({ d, showAssignee, showGiver = false, actions }: { d: Directive; showAssignee: boolean; showGiver?: boolean; actions: React.ReactNode }) {
  return (
    <li className={clsx('ceo-dir', d.status !== 'open' && 'closed', d.overdue && d.status === 'open' && 'over')}>
      <div className="ceo-dir-m">
        <div className="ceo-dir-t">
          <b>{d.title}</b>
          {d.status === 'open' && d.overdue ? <span className="ceo-tag poor">Quá hạn</span> : <span className={clsx('ceo-tag', d.status === 'done' && 'good')}>{STATUS[d.status]}</span>}
        </div>
        {d.note && <p>{d.note}</p>}
        <div className="ceo-dir-k">
          {showAssignee && d.assignee && <span>{d.assignee.name}{!d.assignee.active && <em className="bad"> (ngừng hoạt động)</em>}</span>}
          {showGiver && giverText(d) && <span>{giverText(d)}</span>}
          <span>Hạn {dt(d.due_date, false)}</span>
          {NUDGE_ENABLED && d.status === 'open' && d.reminded_at && <span>Đã nhắc lúc {dt(d.reminded_at)}</span>}
          {d.done_at && d.status === 'done' && <span>Xong {dt(d.done_at, false)}</span>}
          {d.to && <Link to={d.to} className="ov-link">Xem nguồn</Link>}
          {d.status === 'done' && d.result_item && <Link to={`/items/${d.result_item.id}`} className="ov-link dir-result" title={d.result_item.title}><FileText size={14} aria-hidden />Mở tài liệu kết quả</Link>}
        </div>
        {d.done_note && <p className="ceo-dir-done">{d.done_note}</p>}
      </div>
      {actions && <div className="ceo-dir-a">{actions}</div>}
    </li>)
}

/** Đổi hạn hoặc đổi người nhận của một chỉ đạo. */
function EditDialog({ d, mode, onClose, onDone }: { d: Directive; mode: 'due' | 'assignee'; onClose: () => void; onDone: () => void }) {
  const people = useGet<Assignee[]>(mode === 'assignee' ? '/executive/assignees' : null)
  const [due, setDue] = useState(d.due_date)
  const [who, setWho] = useState(String(d.assignee_id))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    if (mode === 'due' && (!due || due < vnDay())) return setErr('Hạn không được ở quá khứ.')
    setBusy(true); setErr(null)
    try {
      await patch(`/executive/directives/${d.id}`, mode === 'due' ? { due_date: due } : { assignee_id: Number(who) })
      toast.ok(mode === 'due' ? 'Đã đổi hạn' : 'Đã đổi người nhận')
      directivesChanged()
      onDone()
    } catch (e) { setErr(e instanceof ApiError ? e.full : (e as Error).message); setBusy(false) }
  }
  return (
    <Modal size="sm" className="adm-ui adm-ceo" title={mode === 'due' ? 'Đổi hạn' : 'Đổi người nhận'} onClose={onClose} closable={!busy}
      footer={<>
        <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn" disabled={busy || (mode === 'assignee' && people.loading)} onClick={() => void save()}>{busy && <Spin />}Lưu</button>
      </>}>
      <div className="ceo-form">
        {err && <div className="ov-error" role="alert">{err}</div>}
        <div className="ceo-sub">{d.title}</div>
        {mode === 'due'
          ? <Field label="Hạn xong"><input type="date" className="input" value={due} min={vnDay()} onChange={(e) => setDue(e.target.value)} /></Field>
          : <Field label="Người nhận"><select className="select" value={who} onChange={(e) => setWho(e.target.value)}><AssigneeOptions rows={people.data ?? []} /></select></Field>}
      </div>
    </Modal>)
}

function CommandView() {
  const [filter, setFilter] = useState<Filter>('all')
  const list = useGet<Directive[]>('/executive/directives', { status: filter })
  const stats = useBrief()
  const [edit, setEdit] = useState<{ d: Directive; mode: 'due' | 'assignee' } | null>(null)
  const reload = () => { void list.reload(); void stats.reload() }
  const dialog = useDirectiveDialog(reload)
  const s = stats.brief?.directives
  const rows = useMemo(() => [...(list.data ?? [])].sort(order), [list.data])
  const remind = async (d: Directive) => {
    try { await post(`/executive/directives/${d.id}/remind`, {}); toast.ok(`Đã nhắc ${d.assignee?.name || 'người nhận'}`); reload() }
    catch (e) { if (e instanceof ApiError && e.status === 429) { toast.info('Chỉ đạo này đã được nhắc trong 24 giờ qua.'); reload() } else toast.error(e) }
  }
  const cancel = async (d: Directive) => {
    if (!await confirmDialog('Hủy chỉ đạo', `Hủy "${d.title}"? Người nhận không còn thấy việc này là đang mở.`, { danger: true, okText: 'Hủy chỉ đạo' })) return
    try { await patch(`/executive/directives/${d.id}`, { status: 'cancelled' }); toast.ok('Đã hủy chỉ đạo'); directivesChanged(); reload() } catch (e) { toast.error(e) }
  }
  const busyStats = stats.loading && !s
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title="Chỉ đạo" question="Việc đã giao đang đi tới đâu?" loading={list.loading} onRefresh={reload}
        actions={<button type="button" className="btn sm" onClick={() => dialog.open({})}><Plus size={15} />Tạo chỉ đạo</button>} />
      <PageGoal id="chi-dao" />
      {/* Điện thoại: 4 ô số gọn thành một dòng tóm tắt */}
      <p className="dir-sum" aria-live="polite">{busyStats ? 'Đang tải…' : s ? <>
        <b>{num(s.open)}</b> đang mở · <b className={clsx(s.overdue > 0 && 'text-red-700')}>{num(s.overdue)}</b> quá hạn · <b>{num(s.done_30d)}</b> xong trong 30 ngày
        {s.median_days_to_done != null && <> · thường xong sau <b>{num(s.median_days_to_done, 1)} ngày</b></>}</> : null}</p>
      <div className="ceo-tiles dir-tiles">
        <CeoTile icon={<ListChecks size={18} />} label="Đang mở" loading={busyStats} value={s ? num(s.open) : null} />
        <CeoTile icon={<AlertTriangle size={18} />} label="Quá hạn" loading={busyStats} value={s ? num(s.overdue) : null} tone={s?.overdue ? 'bad' : undefined} />
        <CeoTile icon={<CheckCircle2 size={18} />} label="Xong trong 30 ngày" loading={busyStats} value={s ? num(s.done_30d) : null} />
        <CeoTile icon={<Timer size={18} />} label="Thường xong sau" loading={busyStats} value={s?.median_days_to_done == null ? null : <>{num(s.median_days_to_done, 1)}<small> ngày</small></>} />
      </div>
      <div className="ceo-filter"><Seg value={filter} onChange={setFilter} options={FILTERS} sm /></div>
      <ErrorBox error={list.error} onRetry={() => void list.reload()} />
      {list.loading && !list.data ? <ChartSkeleton height={200} /> : !list.error && (
        !rows.length ? <EmptyNote>{filter === 'all' ? 'Chưa có chỉ đạo nào. Bấm Tạo chỉ đạo để bắt đầu.' : 'Không có chỉ đạo nào ở trạng thái này.'}</EmptyNote> : (
          <ul className={clsx('ceo-dirs', list.loading && 'stale')}>
            {rows.map((d) => (
              <Row key={d.id} d={d} showAssignee actions={d.status === 'open' && (
                <MoreMenu label="Thao tác" triggerClass="btn outline sm" items={[
                  ...(NUDGE_ENABLED && d.overdue && !d.reminded_at && d.assignee?.active ? [{ label: 'Nhắc người nhận', icon: <BellRing size={15} />, onClick: () => void remind(d) }] : []),
                  { label: 'Đổi hạn', icon: <CalendarClock size={15} />, onClick: () => setEdit({ d, mode: 'due' }) },
                  { label: 'Đổi người nhận', icon: <UserRoundCog size={15} />, onClick: () => setEdit({ d, mode: 'assignee' }) },
                  { label: 'Hủy chỉ đạo', icon: <XCircle size={15} />, danger: true, onClick: () => void cancel(d) },
                ]} />)} />))}
          </ul>))}
      {edit && <EditDialog d={edit.d} mode={edit.mode} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload() }} />}
      {dialog.el}
    </div>)
}

/** Báo đã xong kèm ghi chú; người giao nhận được thông báo. */
function DoneDialog({ d, onClose, onDone }: { d: Directive; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [result, setResult] = useState('')
  const me = useAuth((s) => s.user)!
  // Tài liệu của chính người báo xong, mới nhất trước: chọn làm kết quả của chỉ đạo
  const mine = useGet<{ items: { id: number; title: string }[] }>('/items', { owner_id: me.id, limit: 30, sort: 'updated' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const send = async () => {
    setBusy(true); setErr(null)
    try {
      await post(`/directives/${d.id}/done`, { note: note.trim() || undefined, result_item_id: result ? Number(result) : undefined })
      toast.ok('Đã báo xong')
      directivesChanged()
      onDone()
    } catch (e) { setErr(e instanceof ApiError ? e.full : (e as Error).message); setBusy(false) }
  }
  return (
    <Modal size="sm" className="adm-ui adm-ceo" title="Báo đã xong" onClose={onClose} closable={!busy}
      footer={<>
        <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void send()}>{busy && <Spin />}Đã xong</button>
      </>}>
      <div className="ceo-form">
        {err && <div className="ov-error" role="alert">{err}</div>}
        <div className="ceo-sub">{d.title}</div>
        <Field label="Ghi chú (không bắt buộc)"><textarea className="textarea" rows={3} autoFocus value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label="Tài liệu kết quả (không bắt buộc)">
          <select className="select" value={result} disabled={mine.loading} onChange={(e) => setResult(e.target.value)}>
            <option value="">{mine.loading ? 'Đang tải…' : 'Không chọn'}</option>
            {(mine.data?.items ?? []).map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
          </select>
        </Field>
      </div>
    </Modal>)
}

function MineView() {
  const role = useAuth((s) => s.user?.role)
  const { data, loading, error, reload } = useGet<Directive[]>('/directives/mine')
  const [closing, setClosing] = useState<Directive | null>(null)
  const rows = useMemo(() => [...(data ?? [])].sort(order), [data])
  const open = rows.filter((d) => d.status === 'open')
  const over = open.filter((d) => d.overdue).length
  // Chỉ ghi "Giám đốc giao" khi mọi việc đều do Giám đốc giao (việc theo dõi sau sự cố do người đóng sự cố giao)
  const fromCeoOnly = rows.length > 0 && rows.every((d) => d.creator?.is_ceo)
  // Admin: số liệu thật từ danh sách việc của mình (tháng này, thời gian xử lý trung bình)
  const adm = isAdmRole(role)
  const done = rows.filter((d) => d.status === 'done')
  const thisMonth = vnDay().slice(0, 7)
  const doneMonth = done.filter((d) => (d.done_at || '').slice(0, 7) === thisMonth).length
  const spans = done.filter((d) => d.done_at && d.created_at).map((d) => (new Date(d.done_at!).getTime() - new Date(d.created_at).getTime()) / 864e5).filter((x) => x >= 0).sort((a, b) => a - b)
  const medianDays = spans.length ? (spans.length % 2 ? spans[(spans.length - 1) / 2] : (spans[spans.length / 2 - 1] + spans[spans.length / 2]) / 2) : null
  const nextDue = open.filter((d) => !d.overdue).map((d) => d.due_date).sort()[0]
  const kpis: AdmKpi[] = [
    { label: 'Đang mở', value: num(open.length), sub: nextDue ? `Hạn gần nhất ${dt(nextDue, false)}` : undefined },
    { label: 'Quá hạn', value: num(over), tone: over ? 'bad' : undefined },
    { label: 'Xong tháng này', value: num(doneMonth), sub: `Tất cả: ${num(done.length)}` },
    { label: 'Xử lý trung bình', value: medianDays == null ? '-' : `${num(medianDays, 1)} ngày`, sub: medianDays == null ? 'Chưa có việc đã xong' : 'từ lúc giao đến lúc xong' },
  ]
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title="Chỉ đạo" question={fromCeoOnly ? 'Việc Giám đốc giao cho bạn' : 'Việc được giao cho bạn'} loading={loading} onRefresh={() => void reload()} />
      {data && (adm ? <AdmKpiRow items={kpis} /> : (
        <div className="ceo-tiles three adm-kpi-grid c3">
          <CeoTile icon={<Megaphone size={18} />} label="Đang mở" loading={false} value={num(open.length)} />
          <CeoTile icon={<AlertTriangle size={18} />} label="Quá hạn" loading={false} value={num(over)} tone={over ? 'bad' : undefined} />
          <CeoTile icon={<CheckCircle2 size={18} />} label="Đã xong" loading={false} value={num(rows.filter((d) => d.status === 'done').length)} />
        </div>))}
      <ErrorBox error={error} onRetry={() => void reload()} />
      {loading && !data ? <ChartSkeleton height={200} /> : !error && (
        !rows.length ? (adm
          ? <AdmEmpty title="Chưa có chỉ đạo nào giao cho bạn" hint="Khi Giám đốc hoặc người đóng sự cố giao việc, việc hiện ở đây; xong thì bấm Đã xong để báo lại."
              stats={[{ value: doneMonth, label: 'đã xong tháng này' }, { value: done.length, label: 'đã xong từ trước đến nay' }, ...(medianDays != null ? [{ value: `${num(medianDays, 1)} ngày`, label: 'xử lý trung bình' }] : [])]}
              action={{ label: 'Xem điểm cần chú ý', to: '/dieu-hanh' }} />
          : <EmptyNote>Chưa có việc nào giao cho bạn.</EmptyNote>) : (
          <ul className="ceo-dirs">
            {rows.map((d) => (
              <Row
                key={d.id}
                d={d}
                showAssignee={false}
                showGiver
                actions={d.status === 'open' && (
                  <div className="flex gap-2 items-center flex-wrap">
                    {canCreate(role) && <Link className="btn outline sm" to={`/items/new?title=${encodeURIComponent(d.title)}&summary=${encodeURIComponent(d.note || d.title)}`}>
                      <Plus size={15} />Soạn tài liệu
                    </Link>}
                    <button type="button" className="btn sm" onClick={() => setClosing(d)}><CheckCircle2 size={15} />Đã xong</button>
                  </div>
                )}
              />
            ))}
          </ul>))}
      {closing && <DoneDialog d={closing} onClose={() => setClosing(null)} onDone={() => { setClosing(null); void reload() }} />}
    </div>)
}

export default function DirectivesPage() {
  const role = useAuth((s) => s.user)!.role
  return can(role, 'command') ? <CommandView /> : <MineView />
}
