// Màn chọn kho cho vai quản trị (Admin, Giám đốc, Kiểm duyệt viên): dùng nền chung adm-ui (AdmKpiRow, AdmEmpty).
// Cùng một lần gọi GET /drive/scopes như StoreOverview; mọi số lấy từ API, không tính thêm.
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowRight } from 'lucide-react'
import UploadLauncher from '../upload/UploadLauncher'
import { PageHeader } from '../ui'
import TestToggle from '../TestToggle'
import { AdmEmpty } from '../admin/AdmEmpty'
import { AdmKpiRow } from '../admin/AdmKpiRow'
import { dt } from '../../lib/format'
import { QuickSearch, ScopeDot, ScopeBadge, type Kho, type Overview, type ScopeStat } from './StoreOverview'
import { SCOPE_LABEL } from './scope'

const fmt = (n: number) => n.toLocaleString('vi-VN')
const ds = (q: string) => `/kho-tri-thuc?kho=all&xem=ds${q ? `&${q}` : ''}`
const REASON: Record<Overview['attention'][number]['reason'], string> = { pending: 'Chờ duyệt', overdue: 'Quá hạn kiểm tra', stale: 'Số liệu cũ' }
const ago = (d: number | null) => (d == null ? '-' : d <= 0 ? 'hôm nay' : `${fmt(d)} ngày trước`)

interface RowStat { file_count: number; official: number; pending: number; overdue: number; days: number | null; spaces: string }

function KhoRow({ label, scope, s, total, last, onPick }: { label: string; scope?: ScopeStat['scope']; s: RowStat; total: number; last: boolean; onPick: () => void }) {
  return (
    <li>
      <button type="button" className={clsx('kso-row', last && 'last')} onClick={onPick} aria-label={`Vào ${label}, ${fmt(s.file_count)} tài liệu`}>
        <span className="kso-name">{scope ? <ScopeDot scope={scope} /> : <i className="ks-dot all" aria-hidden />}<b>{label}</b>{last && <em>Lần trước</em>}</span>
        <span className="kso-n">{fmt(s.file_count)}</span>
        <span className="kso-c kso-hide">{fmt(s.official)}</span>
        <span className={clsx('kso-c', s.pending > 0 && 'warn')}>{fmt(s.pending)}</span>
        <span className={clsx('kso-c', s.overdue > 0 && 'bad')}>{fmt(s.overdue)}</span>
        <span className="kso-c kso-hide">{s.days == null ? '-' : ago(s.days)}</span>
        <span className="kso-sp kso-hide">{s.spaces || '-'}</span>
        <ArrowRight size={14} className="kso-go" aria-hidden />
        <span className="kso-bar" aria-hidden><i style={{ width: `${total ? Math.max(2, Math.round((s.file_count / total) * 100)) : 0}%` }} /></span>
      </button>
    </li>)
}

export default function StoreOverviewAdm({ data, loading, last, onPick, showTest, onShowTest }: { data?: Overview; loading: boolean; last: Kho | null; onPick: (k: Kho) => void; showTest: boolean; onShowTest: (v: boolean) => void }) {
  const total = data?.total ?? 0
  const scopes = data?.scopes ?? []
  const pct = data && data.total ? Math.round((data.official / data.total) * 100) : null
  const stale = scopes.reduce((n, s) => n + (s.stale_data || 0), 0)
  const spaces = new Map<number, { name: string; count: number }>()
  for (const s of scopes) for (const sp of s.top_spaces) { const c = spaces.get(sp.id); spaces.set(sp.id, { name: sp.name, count: (c?.count || 0) + sp.count }) }
  const topSpaces = [...spaces.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.count - a.count).slice(0, 6)
  const topMax = Math.max(1, ...topSpaces.map((x) => x.count))
  const lastDays = scopes.reduce<number | null>((m, s) => (s.days_since_update == null ? m : m == null ? s.days_since_update : Math.min(m, s.days_since_update)), null)
  const v = (n: number | undefined) => (data ? fmt(n ?? 0) : null)
  return (
    <div className="kso adm-w-dash">
      <PageHeader title="Kho tri thức" actions={<><TestToggle show={showTest} onChange={onShowTest} /><UploadLauncher className="btn" /></>} />
      <QuickSearch />
      <AdmKpiRow loading={loading} items={[
        { label: 'Tài liệu đang dùng', value: v(data?.total), sub: lastDays == null ? undefined : `Mới cập nhật ${ago(lastDays)}`, to: ds('') },
        { label: 'Bản chính thức', value: v(data?.official), sub: pct == null ? undefined : `${pct}% tổng số`, to: ds('is_official=1') },
        { label: 'Chờ duyệt', value: v(data?.pending), tone: data?.pending ? 'warn' : undefined, sub: data?.pending ? 'cần người duyệt' : 'không tồn đọng', to: ds('status=pending') },
        { label: 'Quá hạn kiểm tra', value: v(data?.overdue), tone: data?.overdue ? 'bad' : undefined, sub: data?.overdue ? 'cần xác nhận lại' : 'không có', to: ds('freshness=overdue') },
        { label: 'Số liệu nghiệp vụ cũ', value: data ? fmt(stale) : null, tone: stale ? 'warn' : undefined, sub: 'quá 30 ngày', to: '/kho-tri-thuc?kho=business&xem=ds', minor: true, tip: 'Bộ số liệu ở Kho nghiệp vụ có ngày số liệu cũ hơn 30 ngày' },
      ]} />
      {!data && !loading && <AdmEmpty title="Chưa tải được số liệu kho" hint="Bấm một kho bên dưới vẫn mở được." />}
      <div className="kso-grid adm-pair-start">
        <div className="kso-col">
          <section className="ov-card">
            <header className="ov-card-h"><h2>Các kho</h2></header>
            <div className="kso-head" aria-hidden><span>Kho</span><span>Tài liệu</span><span className="kso-hide">Chính thức</span><span>Chờ duyệt</span><span>Quá hạn</span><span className="kso-hide">Cập nhật</span><span className="kso-hide">Lĩnh vực nhiều nhất</span></div>
            <ul className="kso-rows">
              <KhoRow label="Kho chung" total={total} last={last === 'all'} onPick={() => onPick('all')}
                s={{ file_count: total, official: data?.official ?? 0, pending: data?.pending ?? 0, overdue: data?.overdue ?? 0, days: lastDays, spaces: topSpaces.slice(0, 2).map((x) => x.name).join(', ') }} />
              {scopes.map((s) => (
                <KhoRow key={s.scope} label={SCOPE_LABEL[s.scope]} scope={s.scope} total={total} last={last === s.scope} onPick={() => onPick(s.scope)}
                  s={{ file_count: s.file_count, official: s.official, pending: s.pending, overdue: s.overdue, days: s.days_since_update, spaces: s.top_spaces.slice(0, 2).map((x) => x.name).join(', ') }} />))}
            </ul>
          </section>
          <section className="ov-card">
            <header className="ov-card-h"><h2>Lĩnh vực nhiều tài liệu nhất</h2></header>
            {topSpaces.length ? (
              <ul className="kso-sp-list">
                {topSpaces.map((x) => (
                  <li key={x.id}><Link to={ds(`space_id=${x.id}`)} className="kso-sp-row"><span className="kso-sp-n">{x.name}</span><span className="kso-sp-bar" aria-hidden><i style={{ width: `${Math.round((x.count / topMax) * 100)}%` }} /></span><b>{fmt(x.count)}</b></Link></li>))}
              </ul>) : <AdmEmpty bare title="Chưa có tài liệu theo lĩnh vực" hint="Khi tài liệu được gắn lĩnh vực, các lĩnh vực nhiều nhất hiện ở đây." />}
          </section>
        </div>
        <div className="kso-col">
          <section className="ov-card">
            <header className="ov-card-h"><h2>Cần chú ý</h2></header>
            {data && data.attention.length ? (
              <ul className="kso-list">
                {data.attention.map((a) => (
                  <li key={`${a.reason}-${a.id}`}><Link to={`/items/${a.id}`} className="kso-li"><span className="kso-li-t">{a.title}</span><span className="kso-li-s"><ScopeBadge scope={a.scope} /> {REASON[a.reason]} {fmt(a.days)} ngày</span></Link></li>))}
              </ul>) : <AdmEmpty bare title="Không có tài liệu cần chú ý" hint="Không có bài chờ duyệt lâu, quá hạn kiểm tra hay số liệu cũ." stats={data ? [{ value: fmt(data.official), label: 'bản chính thức' }] : undefined} action={{ label: 'Xem tất cả tài liệu', to: ds('') }} />}
          </section>
          <section className="ov-card">
            <header className="ov-card-h"><h2>Mới cập nhật</h2></header>
            {data && data.recent.length ? (
              <ul className="kso-list">
                {data.recent.map((r) => (
                  <li key={r.id}><Link to={`/items/${r.id}`} className="kso-li"><span className="kso-li-t">{r.title}</span><span className="kso-li-s"><ScopeBadge scope={r.scope} /> {dt(r.updated_at)}</span></Link></li>))}
              </ul>) : <AdmEmpty bare title="Chưa có tài liệu nào" hint="Tải tài liệu đầu tiên lên để bắt đầu." />}
          </section>
        </div>
      </div>
    </div>)
}
