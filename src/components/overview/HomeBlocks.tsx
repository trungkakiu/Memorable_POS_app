// Các khối thêm cho trang chủ Giám đốc và Admin: Kho tri thức, "Agent đang làm gì", danh sách ngắn. Dùng API sẵn có, không thêm API.
// Mỗi khối tự lo ba trạng thái (đang tải, lỗi, rỗng) trong một dòng. Không hiện mã kỹ thuật: tên kiểu mã băm được thay bằng mô tả.
import { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { Bot, PauseCircle } from 'lucide-react'
import { useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { isPathReleased, useReleaseStage } from '../../lib/releaseStage'
import { Card, ChartSkeleton, EmptyNote, FailNote } from './charts'
import type { HomeFigures } from '../ceo/types'
import { Move } from '../ceo/parts'

/** Tên đọc được: tên toàn chữ số, mã băm hay chuỗi dài không dấu cách thì thay bằng mô tả hoặc "Tài liệu chưa đặt tên". */
export const readable = (title?: string | null, summary?: string | null): string => {
  const t = (title || '').trim()
  const code = !t || /^[0-9a-f_-]{12,}$/i.test(t) || (t.length > 24 && !/\s/.test(t) && /\d{6,}/.test(t)) || /^[\d\s_.-]+$/.test(t)
  if (!code) return t
  const s = (summary || '').trim()
  return s && !/^tài liệu nhập từ/i.test(s) ? s.slice(0, 80) : 'Tài liệu chưa đặt tên'
}

export const dm = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
const hm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** Một ô số nhỏ của khối. `to` có thì cả ô là liên kết. */
export function Cell({ label, value, note, to, tone }: { label: string; value: ReactNode; note?: ReactNode; to?: string; tone?: 'warn' }) {
  const inner = (
    <>
      <span className="hb-cell-l">{label}</span>
      <span className="hb-cell-v">{value}</span>
      {note ? <span className="hb-cell-n">{note}</span> : null}
    </>)
  return to ? <Link to={to} className={clsx('hb-cell', tone)}>{inner}</Link> : <div className={clsx('hb-cell', tone)}>{inner}</div>
}
const Wait = () => <i className="hm-skel" aria-label="Đang tải" />

interface Collections { collections: { id: number; status: string; modules: number }[]; uncategorized: number; total_modules: number }
interface KStats { items_indexed: number; official_items: number }
interface ModStatus { remaining: number }
interface AdminStatsLite { kpis: { new_documents: number | null } }

/**
 * Kho tri thức. Giám đốc: số tài liệu đang dùng, tài liệu mới 7 ngày (từ luồng tri thức). Admin: thêm số tài liệu cũ chưa chia module;
 * số tài liệu đang dùng đã có ở thẻ số phía trên nên không lặp.
 */
export function KnowledgeStoreCard({ role, liveDocs, loadingDocs, figures }: { role: 'ceo' | 'admin'; liveDocs?: number | null; loadingDocs?: boolean; figures?: HomeFigures | null }) {
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const showModules = isPathReleased('/kho-kien-thuc', role, stage, adminPreview)
  const col = useGet<Collections>('/knowledge-modules/collections', undefined, showModules)
  const ks = useGet<KStats>('/knowledge/stats')
  const st7 = useGet<AdminStatsLite>('/admin/stats', { days: 7 }, role === 'admin')
  const mod = useGet<ModStatus>('/knowledge-modules/status', undefined, role === 'admin' && showModules)
  const c = col.data
  const proposed = c ? c.collections.filter((x) => x.status === 'proposed').length : null
  const kept = c ? c.collections.filter((x) => x.status !== 'archived').length : null
  // Giám đốc: "mới 7 ngày" và "chính thống" là tập con của "đang dùng" (cùng một cách đếm ở máy chủ), nên không bao giờ lớn hơn
  const fresh7 = role === 'ceo' ? figures?.new_7d : st7.data?.kpis.new_documents
  const fresh7Wait = role === 'ceo' ? !figures : st7.loading
  const allFail = (showModules ? !!col.error : true) && !!ks.error
  const val = (v: number | null | undefined, wait: boolean) => (v != null ? num(v) : wait ? <Wait /> : '-')
  return (
    <Card
      title="Kho tri thức"
      className="hb-kho"
      aside={
        <span className="hb-links">
          <Link className="ov-link" to="/kho-tri-thuc">Mở kho</Link>
          {showModules && <Link className="ov-link" to="/bo-nao-tri-thuc">Bộ não tri thức</Link>}
        </span>
      }
    >
      {allFail ? <FailNote /> : (
        <div className="hb-cells">
          {role === 'ceo' && <Cell label="Tài liệu đang dùng" value={val(figures?.live ?? liveDocs, !!loadingDocs && !figures)} note={figures?.trends?.live ? <Move by={figures.trends.live.delta} text="so với 7 ngày trước" /> : undefined} to="/kho-tri-thuc?kho=all&xem=ds&status=approved" />}
          {role === 'ceo' && <Cell label="Tài liệu chính thống" value={val(figures?.official, !figures)} note={figures?.trends?.official ? <Move by={figures.trends.official.delta} text="so với 7 ngày trước" /> : undefined} to="/dieu-hanh/chi-tiet/official" />}
          {role === 'ceo' && <Cell label="Chưa đọc" value={figures ? `${num(figures.unread.people)} người` : <Wait />} tone={figures?.unread.people ? 'warn' : undefined} to="/dieu-hanh/chi-tiet/unread" note={<>{figures?.unread.pct != null ? `Đã đọc ${figures.unread.pct}%` : null}{figures?.trends?.unread_people && <Move by={figures.trends.unread_people.delta} upGood={false} text="người so với 7 ngày trước" />}</>} />}
          {role === 'admin' && !showModules && <Cell label="Tài liệu chính thống" value={val(ks.data?.official_items, ks.loading)} to="/kho-tri-thuc?kho=all&xem=ds" />}
          {!showModules && <Cell label="Đã đọc & lập chỉ mục" value={val(ks.data?.items_indexed, ks.loading)} to="/knowledge" />}
          {showModules && <Cell label="Kho chủ đề" value={val(kept, col.loading)} />}
          {showModules && <Cell label="Module kiến thức" value={val(c?.total_modules, col.loading)} />}
          <Cell label="Tài liệu mới 7 ngày" value={val(fresh7, fresh7Wait)} to={role === 'ceo' ? '/dieu-hanh/chi-tiet/new7' : undefined} />
          {showModules && <Cell label="Kho chờ xác nhận" value={val(proposed, col.loading)} tone={proposed ? 'warn' : undefined}
            to={role === 'admin' && proposed ? '/kho-kien-thuc' : undefined} note={proposed ? 'AI đề xuất, chờ kiểm duyệt' : undefined} />}
          {role === 'admin' && showModules && <Cell label="Tài liệu cũ chưa chia module" value={val(mod.data?.remaining, mod.loading)} tone={mod.data?.remaining ? 'warn' : undefined}
            to="/kho-kien-thuc" note={mod.data?.remaining ? 'Vào Module kiến thức để chạy bù' : mod.error ? 'Chưa lấy được' : undefined} />}
        </div>)}
      {role === 'admin' && showModules && <div className="hb-foot"><Link className="btn sm" to="/kho-kien-thuc">Module kiến thức</Link></div>}
    </Card>)
}

interface AgentRow { id?: string | number; name?: string; last_run_at?: string | null; enabled?: boolean }

/** "Agent đang làm gì": lần chạy gần nhất của các Agent nền, lấy từ /agents-center/system. Chưa có API hoặc lỗi thì ẩn. */
export function AgentLine() {
  const { data } = useGet<{ agents?: AgentRow[] } | AgentRow[]>('/agents-center/system')
  const list = Array.isArray(data) ? data : data?.agents
  if (!list?.length) return null
  const ran = list.filter((a) => a.name && a.last_run_at).sort((a, b) => String(b.last_run_at).localeCompare(String(a.last_run_at))).slice(0, 3)
  return (
    <p className="sys-line hb-agent">
      <Bot size={15} aria-hidden /><b>Agent đang làm gì</b>
      {ran.length ? <span>{ran.map((a) => `${a.name} (${hm(a.last_run_at!)}, ${dm(a.last_run_at)})`).join(' · ')}</span> : <span>Chưa có lần chạy nào gần đây</span>}
    </p>)
}

/** Một cột danh sách ngắn có tiêu đề và "Xem tất cả". rows null = đang tải; error = lỗi. */
export function MiniList<T>({ title, to, rows, loading, error, empty, render, limit }: {
  title: string; to: string; rows: T[] | undefined | null; loading: boolean; error: boolean; empty: string; render: (r: T) => ReactNode; limit: number
}) {
  return (
    <div className="hb-col">
      <div className="hb-col-h"><h3>{title}</h3><Link className="ov-link" to={to}>Xem tất cả</Link></div>
      {!rows && loading ? <ChartSkeleton height={96} />
        : !rows || error ? <EmptyNote>Chưa lấy được danh sách này.</EmptyNote>
          : !rows.length ? <p className="hb-none">{empty}</p>
            : <ul className="hb-list">{rows.slice(0, limit).map((r, i) => <li key={i}>{render(r)}</li>)}</ul>}
    </div>)
}

/** Dải đỏ đầu trang Tổng quan khi cầu dao AI đang đóng: nói rõ lý do và giờ tự thử lại. Không hiện khi AI bình thường. */
export function AiPauseBanner() {
  const { data } = useGet<{ paused?: { paused: boolean; reason?: 'quota' | 'credentials'; provider_name?: string | null; until?: string } }>('/ai/status')
  const p = data?.paused
  if (!p?.paused) return null
  const who = p.provider_name || 'AI'
  const why = p.reason === 'credentials' ? `khóa ${who} không hợp lệ` : `tài khoản ${who} hết hạn mức`
  return (
    <div className="ai-pause" role="alert">
      <PauseCircle size={18} aria-hidden />
      <span>Trợ lý AI đang tạm dừng ({why}){p.until ? ` đến ${hm(p.until)}` : ''}. Số liệu và tìm kiếm vẫn dùng bình thường.</span>
      <Link to="/admin-settings?muc=tro-ly-ai">Xem cài đặt AI</Link>
    </div>)
}

interface SponsorFigures { official_documents: number; lookups_week: number; hours_saved_week: number; formula: string }

/** Ba con số giá trị cho người bảo trợ; giờ tiết kiệm là ước tính nên có chú thích công thức ngay dưới. */
export function SponsorValue() {
  const { data, loading, error } = useGet<SponsorFigures>('/executive/sponsor')
  const v = (x: number | undefined, d = 0) => (x != null ? num(x, d) : loading ? <Wait /> : '-')
  return (
    <section className="hm-sec" aria-label="Giá trị mang lại">
      <h2 className="hm-h">Giá trị mang lại</h2>
      {error ? <FailNote /> : (
        <>
          <div className="sp-nums">
            <Cell label="Tài liệu chính thống" value={v(data?.official_documents)} note="Nguồn đã được kiểm duyệt xác nhận" />
            <Cell label="Lượt tra cứu tuần này" value={v(data?.lookups_week)} note="Trong 7 ngày gần nhất" />
            <Cell label="Giờ tiết kiệm ước tính" value={data ? `${num(data.hours_saved_week, 1)} giờ` : v(undefined)} note="Ước tính, không phải số đo" />
          </div>
          {data && <p className="sp-note">{data.formula}</p>}
        </>)}
    </section>)
}
