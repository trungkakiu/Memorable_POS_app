// Màu và mũi tên xu hướng dùng chung cho trang quản trị (Admin, Giám đốc). Chỉ tô chữ, không tô nền ô.
// Lớp CSS: `adm-tr` + `good` (tốt, teal) | `warn` (xấu, cam) | `bad` (nghiêm trọng, đỏ) | `flat` (trung tính, xám). Định nghĩa ở styles/_adm-ui.scss.
export type TrendTone = 'good' | 'warn' | 'bad' | 'flat'
export interface TrendOpts {
  /** Tăng là tốt (mặc định) hay giảm là tốt (chi phí, sự cố, lỗi...). */
  goodWhen?: 'up' | 'down'
  /** Chiều xấu nghiêm trọng thì đỏ thay vì cam. */
  severe?: boolean
  /** Sai số coi là không đổi. */
  epsilon?: number
}
export interface Trend { tone: TrendTone; arrow: '▲' | '▼' | '–'; cls: string }
export function trend(delta: number | null | undefined, o: TrendOpts = {}): Trend {
  const d = Number(delta) || 0
  if (Math.abs(d) <= (o.epsilon ?? 0)) return { tone: 'flat', arrow: '–', cls: 'adm-tr flat' }
  const up = d > 0
  const good = (o.goodWhen || 'up') === 'up' ? up : !up
  const tone: TrendTone = good ? 'good' : o.severe ? 'bad' : 'warn'
  return { tone, arrow: up ? '▲' : '▼', cls: `adm-tr ${tone}` }
}
