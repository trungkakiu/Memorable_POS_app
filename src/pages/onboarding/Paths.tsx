// Lộ trình nhân viên mới (/lo-trinh-nhan-vien), cho kiểm duyệt viên và quản trị.
// Câu hỏi chính: người mới đang học đến đâu, ai quá hạn? Tab "Tiến độ" (mặc định) và "Lộ trình" (soạn, giao, câu hỏi kiểm tra).
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { Inbox, Loader2, MoreHorizontal, Plus, Route as RouteIcon } from 'lucide-react'
import PageHead from '../../components/layout/PageHead'
import { ErrorBox } from '../../components/shared'
import AdmEmpty from '../../components/admin/AdmEmpty'
import AdmKpiRow from '../../components/admin/AdmKpiRow'
import { useAuth } from '../../store/auth'
import { isAdmRole } from '../../lib/admSkin'
import { MoreMenu, Seg, TabBar } from '../../components/ui'
import PathEditor from '../../components/onboarding/PathEditor'
import AssignDialog from '../../components/onboarding/AssignDialog'
import { ApiError } from '../../lib/api'
import { audienceText, daysText, finishedText, getPath, listPaths, listProgress, OnbStats, onboardingStats, PathDetail, PathSummary, ProgressRow, shortDate, unassign } from '../../lib/onboarding'
import { confirmDialog, toast } from '../../store/ui'

type Tab = 'progress' | 'paths'
type Filter = 'all' | 'overdue' | 'done'

export default function OnboardingPaths() {
  const [sp, setSp] = useSearchParams()
  const adm = isAdmRole(useAuth((s) => s.user?.role))
  const tab: Tab = sp.get('tab') === 'paths' ? 'paths' : 'progress'
  const [paths, setPaths] = useState<PathSummary[] | null>(null)
  const [rows, setRows] = useState<ProgressRow[] | null>(null)
  const [stats, setStats] = useState<OnbStats | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<PathDetail | null | 'new'>(null)
  const [assigning, setAssigning] = useState<PathSummary | null>(null)
  const load = () => {
    setErr(null)
    listPaths().then(setPaths).catch((e) => { setPaths([]); setErr(e instanceof ApiError ? e : String(e)) })
    listProgress().then(setRows).catch(() => setRows([]))
    onboardingStats().then(setStats).catch(() => setStats(null))
  }
  useEffect(load, [])
  const go = (t: Tab) => setSp(t === 'progress' ? {} : { tab: t }, { replace: true })
  async function edit(p: PathSummary) {
    try { setEditing(await getPath(p.id)) } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) }
  }
  const shown = (rows || []).filter((r) => (filter === 'overdue' ? r.overdue : filter === 'done' ? !!r.completed_at : true))
  const noPaths = paths !== null && !paths.length && !err

  return (
    <div className="flex flex-col gap-4 ob-mgr adm-w-table">
      <PageHead title="Lộ trình nhân viên mới" desc="Người mới đang học đến đâu, ai quá hạn, mất bao lâu để làm được việc."
        actions={<button className="btn" onClick={() => setEditing('new')}><Plus size={16} />Tạo lộ trình</button>} />
      <ErrorBox error={err} onRetry={load} />

      {stats && (stats.learning + stats.completed > 0) && (adm ? <AdmKpiRow items={[
        { label: 'Đang học', value: stats.learning },
        { label: 'Quá hạn', value: stats.overdue, tone: stats.overdue > 0 ? 'bad' : undefined, onClick: () => { go('progress'); setFilter('overdue') } },
        { label: `Đã xong ${stats.days} ngày qua`, value: stats.completed, onClick: () => { go('progress'); setFilter('done') } },
        { label: 'Thường mất để xong', value: daysText(stats.median_days_to_complete) },
      ]} /> :
        <div className="ob-nums">
          <div><b>{stats.learning}</b><span>Đang học</span></div>
          <div className={clsx(stats.overdue > 0 && 'late')}><b>{stats.overdue}</b><span>Quá hạn</span></div>
          <div><b>{stats.completed}</b><span>Đã xong trong {stats.days} ngày qua</span></div>
          <div><b>{daysText(stats.median_days_to_complete)}</b><span>Thường mất để xong</span></div>
        </div>)}

      <TabBar value={tab} onChange={go} options={[{ value: 'progress', label: 'Tiến độ' }, { value: 'paths', label: `Lộ trình${paths ? ` (${paths.length})` : ''}` }]} />

      {tab === 'progress' && <>
        {noPaths ? (
          adm ? <AdmEmpty icon={<RouteIcon />} title="Chưa có lộ trình nào" hint="Lộ trình là danh sách tài liệu người mới cần đọc theo thứ tự, có hạn và câu hỏi kiểm tra; giao xong là theo dõi được ai học đến đâu." action={{ label: 'Tạo lộ trình đầu tiên', icon: <Plus size={15} />, onClick: () => setEditing('new') }} />
          : <div className="ob-line"><RouteIcon size={16} />Chưa có lộ trình. Bấm “Tạo lộ trình”, chọn các tài liệu người mới cần đọc theo thứ tự.</div>
        ) : <>
          {!!rows?.length && <Seg sm value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, { value: 'overdue', label: 'Quá hạn' }, { value: 'done', label: 'Đã xong' }]} />}
          {!rows && <div className="ob-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
          {rows && !shown.length && (adm
            ? <AdmEmpty title={rows.length ? 'Không có ai trong mục này' : 'Chưa giao lộ trình cho ai'} hint={rows.length ? undefined : 'Mở tab Lộ trình rồi bấm “Giao cho người” để bắt đầu theo dõi tiến độ.'}
              stats={paths && paths.length ? [{ value: paths.length, label: 'lộ trình sẵn sàng giao' }] : undefined} action={rows.length ? undefined : { label: 'Mở tab Lộ trình', onClick: () => go('paths') }} />
            : <div className="ob-line"><Inbox size={16} />{rows.length ? 'Không có ai trong mục này.' : 'Chưa giao lộ trình cho ai. Mở tab Lộ trình rồi bấm “Giao cho người”.'}</div>)}
          {shown.length > 0 && <>
            <div className="tbl-wrap ls-table">
              <table className="tbl ls-tbl ob-tbl">
                <thead><tr><th>Người học</th><th>Tiến độ</th><th>Hạn</th><th aria-label="Thao tác" /></tr></thead>
                <tbody>{shown.map((r) => (
                  <tr key={r.id}>
                    <td className="ls-title-cell"><b>{r.user.name}</b><div className="ls-sub">{r.path.name}{r.auto ? ' · tự giao' : ''}</div></td>
                    <td><Progress r={r} /></td>
                    <td className={clsx('whitespace-nowrap', r.overdue && 'ob-late')}>{r.completed_at ? finishedText(r.days_to_complete) : r.overdue ? `Quá hạn ${shortDate(r.due_date)}` : shortDate(r.due_date)}</td>
                    <td className="text-right"><RowMenu r={r} onDone={load} /></td>
                  </tr>))}
                </tbody>
              </table>
            </div>
            <div className="ls-cards">{shown.map((r) => (
              <div key={r.id} className="ls-card ob-pcard">
                <span className="ls-card-title">{r.user.name}</span>
                <span className="ls-sub">{r.path.name}</span>
                <Progress r={r} />
                <span className={clsx('ls-card-meta', r.overdue && 'ob-late')}>{r.completed_at ? finishedText(r.days_to_complete) : r.overdue ? `Quá hạn ${shortDate(r.due_date)}` : `Hạn ${shortDate(r.due_date)}`}</span>
                <span className="ob-pcard-menu"><RowMenu r={r} onDone={load} /></span>
              </div>))}
            </div>
          </>}
        </>}
      </>}

      {tab === 'paths' && <>
        {!paths && <div className="ob-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
        {noPaths && !adm && <div className="ob-line"><RouteIcon size={16} />Chưa có lộ trình nào.</div>}
        <div className="ob-paths">
          {(paths || []).map((p) => (
            <article key={p.id} className={clsx('ob-path', !p.active && 'off')}>
              <button type="button" className="ob-path-main" onClick={() => void edit(p)}>
                <b>{p.name}{!p.active && <span className="ob-off"> · tạm dừng</span>}</b>
                <small>{audienceText(p)}{p.auto_assign ? ' · tự giao khi tạo tài khoản' : ''}</small>
                <small>{p.steps_count} tài liệu{p.quiz_count ? `, ${p.quiz_count} có câu hỏi kiểm tra` : ''} · {p.due_days} ngày · {p.assigned ? `${p.completed}/${p.assigned} người đã xong` : 'chưa giao ai'}</small>
              </button>
              <div className="ob-path-act">
                <button className="btn outline sm" disabled={!p.active} onClick={() => setAssigning(p)}>Giao cho người</button>
              </div>
            </article>))}
        </div>
      </>}

      {editing && <PathEditor path={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => load()} />}
      {assigning && <AssignDialog path={assigning} onClose={() => setAssigning(null)} onDone={load} />}
    </div>)
}

function Progress({ r }: { r: ProgressRow }) {
  const pct = r.total ? Math.round((r.done / r.total) * 100) : 0
  return (
    <span className={clsx('ob-prog', r.completed_at && 'ok', r.overdue && 'late')}>
      <span className="ob-bar" aria-hidden><i style={{ width: `${pct}%` }} /></span>
      <span className="ob-prog-t">{r.done}/{r.total} bước</span>
    </span>)
}

function RowMenu({ r, onDone }: { r: ProgressRow; onDone: () => void }) {
  async function remove() {
    if (!(await confirmDialog('Thu hồi lộ trình?', `${r.user.name} sẽ không còn thấy “${r.path.name}”, tiến độ đã học bị xóa.`, { danger: true, okText: 'Thu hồi' }))) return
    try { await unassign(r.id); toast.ok('Đã thu hồi'); onDone() } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) }
  }
  return <MoreMenu label="" icon={<MoreHorizontal size={16} />} triggerClass="btn ghost sm icon" items={[{ label: 'Thu hồi lộ trình', danger: true, onClick: () => void remove() }]} />
}
