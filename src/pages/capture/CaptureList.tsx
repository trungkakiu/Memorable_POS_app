// Rút tri thức (/rut-tri-thuc): ai đang được mời chia sẻ kinh nghiệm, phiên nào đã thành tài liệu.
// Một nút chính "Mời chia sẻ" (Giám đốc, quản trị, kiểm duyệt viên). Người được mời thấy tab "Chờ tôi trả lời".
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronRight, Inbox, Loader2, Plus } from 'lucide-react'
import { ApiError } from '../../lib/api'
import { can } from '../../lib/permissions'
import { dt } from '../../lib/format'
import PageHead from '../../components/layout/PageHead'
import { ErrorBox } from '../../components/shared'
import AdmEmpty from '../../components/admin/AdmEmpty'
import AdmKpiRow from '../../components/admin/AdmKpiRow'
import { isAdmRole } from '../../lib/admSkin'
import { useAuth } from '../../store/auth'
import NewCaptureDialog from '../../components/capture/NewCaptureDialog'
import { CAPTURE_CHANGED, CAPTURE_STATUS_TEXT, listCaptures, type CaptureRow } from '../../components/capture/api'
import { friendlyName } from '../../lib/friendlyName'

type Tab = 'mine' | 'open' | 'done'

export default function CaptureList() {
  const user = useAuth((s) => s.user)!
  const manager = can(user.role, 'capture')
  const adm = isAdmRole(user.role)
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [mine, setMine] = useState<CaptureRow[] | null>(null)
  const [all, setAll] = useState<CaptureRow[] | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [creating, setCreating] = useState(sp.get('moi') === '1')

  const load = () => {
    setErr(null)
    listCaptures('mine').then(setMine).catch((e) => { setMine([]); setErr(e instanceof ApiError ? e : String(e)) })
    if (manager) listCaptures('all').then(setAll).catch((e) => { setAll([]); setErr(e instanceof ApiError ? e : String(e)) })
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  useEffect(() => { window.addEventListener(CAPTURE_CHANGED, load); return () => window.removeEventListener(CAPTURE_CHANGED, load) }) // eslint-disable-line

  const waiting = (mine || []).filter((r) => r.status === 'in_progress')
  const tabs: { v: Tab; l: string; n?: number }[] = [
    ...(waiting.length || !manager ? [{ v: 'mine' as Tab, l: 'Chờ tôi trả lời', n: waiting.length }] : []),
    ...(manager ? [{ v: 'open' as Tab, l: 'Đang mở' }, { v: 'done' as Tab, l: 'Đã xong' }] : []),
  ]
  const asked = sp.get('tab') as Tab
  const tab: Tab = tabs.some((t) => t.v === asked) ? asked : tabs[0].v
  const rows = tab === 'mine' ? mine : all && all.filter((r) => (tab === 'open' ? ['draft', 'in_progress', 'answered'].includes(r.status) : ['drafted', 'closed'].includes(r.status)))
  const empty = tab === 'mine' ? 'Chưa có ai mời bạn chia sẻ kinh nghiệm' : tab === 'open' ? 'Chưa có phiên nào đang mở. Bấm “Mời chia sẻ” để bắt đầu với người giữ nhiều kinh nghiệm nhất.' : 'Chưa có phiên nào xong'

  return (
    <div className={clsx('cap-page', adm && 'adm-w-read')}>
      <PageHead title="Rút tri thức" desc="Ghi lại kinh nghiệm của người lâu năm thành tài liệu, trước khi họ nghỉ hay chuyển việc."
        actions={manager ? <button className="btn" onClick={() => setCreating(true)}><Plus size={15} />Mời chia sẻ</button> : undefined} />
      {tabs.length > 1 && (
        <div className="page-tabs" role="tablist">
          {tabs.map((t) => <button key={t.v} role="tab" aria-selected={tab === t.v} className={clsx(tab === t.v && 'on')} onClick={() => setSp(t.v === tabs[0].v ? {} : { tab: t.v }, { replace: true })}>{t.l}{t.n ? <b className="ax-n">{t.n}</b> : null}</button>)}
        </div>)}
      {adm && manager && all && all.length > 0 && <AdmKpiRow items={[
        { label: 'Đang mở', value: all.filter((r) => ['draft', 'in_progress', 'answered'].includes(r.status)).length, onClick: () => setSp({ tab: 'open' }, { replace: true }), active: tab === 'open' },
        { label: 'Chờ người được mời', value: all.filter((r) => r.status === 'in_progress').length, onClick: () => setSp({ tab: 'open' }, { replace: true }), active: tab === 'open' },
        { label: 'Quá hạn', value: all.filter((r) => r.overdue && ['draft', 'in_progress'].includes(r.status)).length, tone: all.some((r) => r.overdue && ['draft', 'in_progress'].includes(r.status)) ? 'bad' : undefined, onClick: () => setSp({ tab: 'open' }, { replace: true }) },
        { label: 'Đã thành tài liệu', value: all.filter((r) => ['drafted', 'closed'].includes(r.status)).length, onClick: () => setSp({ tab: 'done' }, { replace: true }), active: tab === 'done' },
      ]} />}
      <ErrorBox error={err} onRetry={load} />
      {!rows && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {rows && rows.length === 0 && !err && (adm
        ? <AdmEmpty title={tab === 'mine' ? 'Chưa có ai mời bạn chia sẻ' : tab === 'open' ? 'Chưa có phiên nào đang mở' : 'Chưa có phiên nào xong'}
          hint={tab === 'mine' ? 'Khi có người mời bạn kể lại kinh nghiệm, câu hỏi sẽ hiện ở đây.' : 'Rút tri thức ghi lại kinh nghiệm của người lâu năm thành tài liệu, trước khi họ nghỉ hay chuyển việc.'}
          action={manager && tab !== 'mine' ? { label: 'Mời chia sẻ', icon: <Plus size={15} />, onClick: () => setCreating(true) } : undefined} />
        : <div className="ls-empty-line"><Inbox size={16} />{empty}</div>)}
      <ul className="cap-list">
        {rows?.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => nav(`/rut-tri-thuc/${r.id}`)}>
              <span className="cap-li-main">
                <b>{r.topic}</b>
                <small className={clsx(r.overdue && 'late')}>{[tab === 'mine' ? (r.creator ? `${friendlyName(r.creator.name)} mời` : '') : r.expert?.name, r.space?.name, r.due_date && ['draft', 'in_progress'].includes(r.status) ? `${r.overdue ? 'Quá hạn' : 'Hạn'} ${dt(r.due_date, false)}` : ''].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="cap-li-side">
                <span className="cap-li-st">{r.status === 'in_progress' ? `${r.answered}/${r.total} câu` : CAPTURE_STATUS_TEXT[r.status]}</span>
                <ChevronRight size={16} className="text-muted" />
              </span>
            </button>
          </li>))}
      </ul>
      {creating && <NewCaptureDialog onClose={() => { setCreating(false); if (sp.get('moi')) setSp({}, { replace: true }) }} onDone={(s) => nav(`/rut-tri-thuc/${s.id}`)} />}
    </div>)
}
