// Điều hành: những điểm cần chú ý của kho tài liệu, sắp theo mức cần chú ý. Hệ thống tự phát hiện từ dữ liệu sẵn có, không dùng AI.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronDown, ChevronRight, CheckCircle2, History, RefreshCw } from 'lucide-react'
import { useGet } from '../lib/api'
import { dt } from '../lib/format'
import { can } from '../lib/permissions'
import { Finding, INSIGHT_NAME, InsightLevel, Insights, readInsights } from '../lib/insights'
import { PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import { useAuth } from '../store/auth'

const LEVEL: Record<Exclude<InsightLevel, 'none'>, { label: string; tone: 'bad' | 'warn' | 'soft' | 'gray' }> = {
  high: { label: 'Cần xử lý', tone: 'bad' }, medium: { label: 'Nên xem', tone: 'warn' }, low: { label: 'Để ý', tone: 'soft' }, info: { label: 'Thông tin', tone: 'gray' },
}

function FindingRow({ f, open, onToggle }: { f: Finding; open: boolean; onToggle: () => void }) {
  const level = LEVEL[f.level as Exclude<InsightLevel, 'none'>]
  const hasMore = f.samples.length > 0 || !!f.detail
  return (
    <li className="border-b border-line-soft last:border-b-0">
      <button type="button" className={clsx('w-full text-left bg-transparent border-0 px-4 py-3 flex items-start gap-3', hasMore ? 'cursor-pointer hover:bg-brand-50' : 'cursor-default')} aria-expanded={hasMore ? open : undefined} onClick={hasMore ? onToggle : undefined}>
        <span className="shrink-0 w-[76px]"><Pill sm tone={level.tone}>{level.label}</Pill></span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-ink leading-snug">{f.title}</span>
          <span className="block text-sm text-muted mt-0.5">{f.advice}</span>
        </span>
        {hasMore && <span className="shrink-0 text-muted mt-0.5" aria-hidden>{open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</span>}
      </button>
      {open && hasMore && (
        <div className="px-4 pb-3 sm:pl-[108px] flex flex-col gap-1.5">
          {f.detail && <div className="text-sm text-muted">{f.detail}</div>}
          {f.samples.map((s) => {
            const body = <><span className="flex-1 min-w-0 truncate font-semibold">{s.text}</span>{s.note && <span className="max-w-[45%] truncate text-xs text-muted">{s.note}</span>}</>
            return s.to
              ? <Link key={s.key} to={s.to} className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 no-underline text-ink text-sm hover:border-brand-300 hover:bg-brand-50">{body}</Link>
              : <div key={s.key} className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 text-sm">{body}</div>
          })}
        </div>)}
    </li>)
}

export default function Executive() {
  const role = useAuth((s) => s.user)!.role
  const [sp] = useSearchParams()
  const { data, loading, error, reload } = useGet<Insights>('/executive/insights')
  // ?open=pending: mở sẵn đúng dòng khi đi từ thông báo hoặc trang chủ
  const [opened, setOpened] = useState<Record<string, boolean>>(() => { const k = sp.get('open'); return k ? { [k]: true } : {} })
  const read = data ? readInsights(data) : null
  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHeader title={can(role, 'command') ? 'Điểm cần chú ý' : 'Điều hành'} subtitle={can(role, 'write') ? 'Hệ thống tự phát hiện từ dữ liệu sẵn có, không dùng AI.' : 'Hệ thống tự phát hiện từ dữ liệu sẵn có, không dùng AI. Bạn xem được mọi tài liệu; việc sửa và duyệt do người phụ trách thực hiện.'}
        actions={<>
          {can(role, 'audit') && <Link to="/audit" className="btn outline"><History size={15} />Nhật ký thao tác</Link>}
          <button className="btn outline" disabled={loading} onClick={() => void reload()}><RefreshCw size={15} />Làm mới</button>
        </>} />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {read && (<>
        {read.findings.length > 0 && (
          <ul className="card !p-0 m-0 list-none overflow-hidden">
            {read.findings.map((f) => <FindingRow key={f.key} f={f} open={!!opened[f.key]} onToggle={() => setOpened((o) => ({ ...o, [f.key]: !o[f.key] }))} />)}
          </ul>)}
        {read.clean.length > 0 && (
          <div className="card !py-3 flex items-start gap-2 text-sm"><CheckCircle2 size={17} className="text-green-600 shrink-0 mt-0.5" /><span><b>Không có vấn đề:</b> {read.clean.map((k) => INSIGHT_NAME[k]).join(', ')}.</span></div>)}
        {read.failed.length > 0 && <div className="text-sm text-amber-800">Chưa lấy được số liệu: {read.failed.map((k) => INSIGHT_NAME[k]).join(', ')}.</div>}
        <div className="text-xs text-muted">Cập nhật lúc {dt(data!.generated_at)}</div>
      </>)}
    </div>)
}
