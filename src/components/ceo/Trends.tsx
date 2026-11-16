// Bốn biểu đồ xu hướng 12 tuần cho trang chủ Giám đốc (GET /executive/trends). Mỗi biểu đồ trả lời một câu hỏi điều hành:
//   1. Kho tri thức trả lời được bao nhiêu câu hỏi của nhân viên?     2. Nhân viên có thật sự dùng hệ thống không, ở khối nào?
//   3. Kho đang tốt lên hay xấu đi?                                     4. Lĩnh vực nào đang nằm trong tay một người?
// Chưa đủ số thì nói rõ vì sao và khi nào có, không vẽ biểu đồ rỗng.
import { Link } from 'react-router-dom'
import { useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { Card, ChartSkeleton, EmptyNote, FailNote, Legend, MiniBar, TimeChart, type DayRow } from '../overview/charts'

interface Week {
  week_start: string; label: string
  asks_ok: number; asks_fail: number; asks_blocked: number
  active_office: number; active_field: number; active_manager: number
  health: number | null
}
interface SpaceRisk { space_id: number; name: string; documents: number; top_owner_name: string | null; top_share_pct: number | null }
interface TrendsRes { weeks: Week[]; spaces: SpaceRisk[]; generated_at: string }

const GREEN = '#199e70'
const ORANGE = '#eb6834'
const GREY = '#9aa3b2'
const PURPLE = '#7a2ee6'
const LILAC = '#c9b6f2'
const RED = '#d92d20'
const SOLE = 70 // từ 70% tài liệu một lĩnh vực do một người giữ là rủi ro (khớp luật Người chủ chốt)

const weekTip = (d: string) => `Tuần ${d.slice(8, 10)}/${d.slice(5, 7)}`
const rowsOf = (weeks: Week[]) => weeks.map((w) => ({ ...w, date: w.week_start }) as unknown as DayRow)
const sum = (weeks: Week[], k: keyof Week) => weeks.reduce((s, w) => s + (Number(w[k]) || 0), 0)

function AsksCard({ weeks }: { weeks: Week[] }) {
  const series = [
    { key: 'asks_ok', name: 'Trả lời được từ tài liệu', color: GREEN },
    { key: 'asks_fail', name: 'Chưa có tài liệu', color: ORANGE },
    { key: 'asks_blocked', name: 'Cần quyền cao hơn', color: GREY },
  ]
  const ok = sum(weeks, 'asks_ok'); const total = ok + sum(weeks, 'asks_fail') + sum(weeks, 'asks_blocked')
  return (
    <Card title="Câu hỏi của nhân viên mỗi tuần" aside={total ? <span className="ov-total">Trả lời được {Math.round((ok / total) * 100)}%</span> : null}>
      {!total ? <EmptyNote>Chưa có câu hỏi nào trong {weeks.length} tuần qua. Biểu đồ sẽ hiện khi nhân viên bắt đầu hỏi trợ lý.</EmptyNote> : (
        <>
          <Legend items={series.map((s) => ({ ...s, value: num(sum(weeks, s.key as keyof Week)) }))} />
          <TimeChart rows={rowsOf(weeks)} series={series} kind="bar" stack height={190} tipTitle={weekTip} label={`Câu hỏi của nhân viên theo tuần trong ${weeks.length} tuần`} />
          <Link className="ov-link" to="/tri-thuc?tab=luong">Xem chủ đề còn thiếu tài liệu</Link>
        </>)}
    </Card>)
}

function ActiveCard({ weeks }: { weeks: Week[] }) {
  const series = [
    { key: 'active_office', name: 'Văn phòng', color: PURPLE },
    { key: 'active_field', name: 'Sản xuất', color: GREEN },
    { key: 'active_manager', name: 'Quản lý', color: LILAC },
  ]
  const last = weeks[weeks.length - 1]
  const now = last ? last.active_office + last.active_field + last.active_manager : 0
  const any = weeks.some((w) => w.active_office + w.active_field + w.active_manager > 0)
  // Khối không có ai trong cả kỳ thì không đưa vào chú giải cho gọn
  const shown = series.filter((s) => sum(weeks, s.key as keyof Week) > 0)
  return (
    <Card title="Người dùng hoạt động mỗi tuần" aside={any ? <span className="ov-total">Tuần này {num(now)} người</span> : null}>
      {!any ? <EmptyNote>Chưa có ai đăng nhập trong {weeks.length} tuần qua.</EmptyNote> : (
        <>
          <Legend items={shown.map((s) => ({ ...s, value: `${num(Math.max(...weeks.map((w) => Number(w[s.key as keyof Week]) || 0)))} cao nhất` }))} />
          <TimeChart rows={rowsOf(weeks)} series={shown} kind="bar" stack height={190} tipTitle={weekTip} label={`Người dùng hoạt động theo tuần trong ${weeks.length} tuần`} />
        </>)}
    </Card>)
}

function HealthCard({ weeks }: { weeks: Week[] }) {
  const pts = weeks.filter((w) => w.health != null)
  const last = pts[pts.length - 1]
  return (
    <Card title="Sức khỏe tri thức theo tuần" aside={last ? <span className="ov-total">Tuần này {num(last.health!)}/100</span> : null}>
      {pts.length < 2 ? (
        <>
          <EmptyNote>{last ? `Mới có số của ${pts.length} tuần. ` : 'Chưa có số tuần nào. '}Hệ thống ghi điểm mỗi ngày, cần ít nhất 2 tuần để vẽ xu hướng.</EmptyNote>
          <Link className="ov-link" to="/tri-thuc?tab=suc-khoe">Xem sức khỏe tri thức</Link>
        </>
      ) : (
        <TimeChart rows={rowsOf(pts)} series={[{ key: 'health', name: 'Điểm sức khỏe', color: PURPLE }]} kind="line" height={190} tipTitle={weekTip}
          refLine={{ value: 80, name: 'Mức tốt' }} label={`Điểm sức khỏe tri thức theo tuần trong ${weeks.length} tuần`} />)}
    </Card>)
}

function SpacesCard({ spaces }: { spaces: SpaceRisk[] }) {
  const max = Math.max(1, ...spaces.map((s) => s.documents))
  const risky = spaces.filter((s) => (s.top_share_pct ?? 0) >= SOLE).length
  return (
    <Card title="Lĩnh vực và người giữ tài liệu" aside={spaces.length ? <span className="ov-total">{risky ? `${num(risky)} lĩnh vực phụ thuộc một người` : 'Không lĩnh vực nào phụ thuộc một người'}</span> : null}>
      {!spaces.length ? <EmptyNote>Chưa có tài liệu đã xuất bản trong lĩnh vực nào.</EmptyNote> : (
        <>
          <ul className="ceo-tr-spaces">
            {spaces.map((s) => {
              const share = s.top_share_pct ?? 0
              const sole = share >= SOLE
              return (
                <li key={s.space_id}>
                  <span className="ceo-tr-name" title={s.name}>{s.name}</span>
                  <MiniBar ratio={s.documents / max} color={sole ? RED : PURPLE} text={`${num(s.documents)} tài liệu`} />
                  <span className={sole ? 'ceo-tr-owner bad' : 'ceo-tr-owner'}>{s.top_owner_name ? `${s.top_owner_name} giữ ${share}%` : 'Chưa có người giữ'}</span>
                </li>)
            })}
          </ul>
          <Link className="ov-link" to="/tri-thuc?tab=nguoi">Xem người chủ chốt</Link>
        </>)}
    </Card>)
}

export default function Trends() {
  const { data, loading, error } = useGet<TrendsRes>('/executive/trends')
  return (
    <section className="hm-sec ceo-trends" aria-busy={loading}>
      <h2 className="hm-h">Xu hướng {data ? `${data.weeks.length} tuần` : '12 tuần'}</h2>
      {!data && loading ? <div className="ceo-tr-grid">{[0, 1, 2, 3].map((i) => <ChartSkeleton key={i} height={240} />)}</div>
        : !data || error ? <FailNote /> : (
          <div className="ceo-tr-grid">
            <AsksCard weeks={data.weeks} />
            <ActiveCard weeks={data.weeks} />
            <HealthCard weeks={data.weeks} />
            <SpacesCard spaces={data.spaces} />
          </div>)}
    </section>)
}
