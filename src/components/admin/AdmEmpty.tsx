import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Inbox } from 'lucide-react'

export interface AdmEmptyStat { value: ReactNode; label: string }
export interface AdmEmptyAction { label: string; to?: string; onClick?: () => void; icon?: ReactNode }

/**
 * Trạng thái rỗng giàu thông tin cho trang quản trị (đặt trong khối, cao vừa phải).
 * Dùng: <AdmEmpty title="Không có sự cố mới" hint="..." stats={[{ value: 3, label: 'đã khắc phục tháng này' }]} action={{ label: 'Báo sự cố', onClick }} hiddenTest={2} onShowTest={() => setShowTest(true)} />
 * Dưới `.adm-ui` (xem docs/QUY-CHUAN-GIAO-DIEN-QUAN-TRI.md, mục "Nền chung v7").
 */
export function AdmEmpty({ icon, title, hint, stats, action, hiddenTest, onShowTest, bare }: {
  icon?: ReactNode
  title: string
  /** Một câu giải thích */
  hint?: string
  /** Tối đa 3 số ngữ cảnh, vd { value: 3, label: 'đã khắc phục tháng này' } */
  stats?: AdmEmptyStat[]
  /** Một nút hành động chính */
  action?: AdmEmptyAction
  /** Số mục thử đang ẩn; > 0 thì hiện dòng "Có N mục thử đang ẩn" */
  hiddenTest?: number
  onShowTest?: () => void
  /** Không viền, không nền: dùng khi đã nằm trong khối có viền */
  bare?: boolean
}) {
  const st = (stats || []).filter((s) => s.value != null && s.value !== '').slice(0, 3)
  return (
    <div className={bare ? 'adm-emp bare' : 'adm-emp'} role="status">
      <span className="adm-emp-ic" aria-hidden>{icon ?? <Inbox />}</span>
      <p className="adm-emp-t">{title}</p>
      {hint && <p className="adm-emp-d">{hint}</p>}
      {st.length > 0 && <ul className="adm-emp-s">{st.map((s, i) => <li key={i}><b>{s.value}</b> {s.label}</li>)}</ul>}
      {action && (action.to
        ? <Link className="btn adm-emp-a" to={action.to}>{action.icon}{action.label}</Link>
        : <button type="button" className="btn adm-emp-a" onClick={action.onClick}>{action.icon}{action.label}</button>)}
      {!!hiddenTest && hiddenTest > 0 && <p className="adm-emp-h">Có {hiddenTest} mục thử đang ẩn{onShowTest && <> — <button type="button" onClick={onShowTest}>Hiện</button></>}</p>}
    </div>)
}
export default AdmEmpty
