// Màn "Kiểm tra bản tóm gọn" của quy trình: tên, chỗ xếp (do người dùng truyền vào), mỗi bước chỉ có tên bước và người làm.
// Mọi thứ máy đọc được từ tệp (thông số, nhánh rẽ, hồ sơ, thuật ngữ, thời gian, cảnh báo…) vẫn nằm trong dữ liệu và được lưu;
// muốn xem/sửa thì mở "Sửa chi tiết" (chỉ hiện cho Quản trị viên và người dùng giao diện Đầy đủ).
import { ArrowDown, ArrowUp, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { stepWho, whoList } from './sopModel'
import type { SopDetail, SopStep, SopTarget } from './sopModel'

interface Props {
  value: SopDetail
  onChange: (d: SopDetail) => void
  title: string
  onTitle: (t: string) => void
  /** Ô chọn Lĩnh vực › Nghiệp vụ */
  place: ReactNode
  /** Cho phép nút "Sửa chi tiết" (Quản trị viên hoặc giao diện Đầy đủ) */
  canDetail: boolean
  detailOpen: boolean
  onToggleDetail: () => void
  /** Nội dung đầy đủ khi mở "Sửa chi tiết" (thay cho danh sách gọn) */
  detail: ReactNode
  /** Một số chi tiết máy đã đọc được từ tệp ngoài các bước (để người dùng biết không bị mất) */
  extras?: string
}

export default function SopQuick({ value: d, onChange, title, onTitle, place, canDetail, detailOpen, onToggleDetail, detail, extras }: Props) {
  const set = (i: number, patch: Partial<SopStep>) => onChange({ ...d, steps: d.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir; if (j < 0 || j >= d.steps.length) return
    const steps = d.steps.slice(); [steps[i], steps[j]] = [steps[j], steps[i]]
    // đích nhảy theo số bước: đổi theo vị trí mới
    const map = (n: number) => (n === i + 1 ? j + 1 : n === j + 1 ? i + 1 : n)
    const fix = (t: SopTarget | undefined) => (typeof t === 'number' ? map(t) : t)
    onChange({
      ...d,
      steps: steps.map((s, k) => ({ ...s, no: k + 1, check: s.check ? { ...s.check, yes: fix(s.check.yes), no: fix(s.check.no) } : s.check })),
      branches: d.branches.map((b) => ({ ...b, back_to: b.back_to ? map(b.back_to) : b.back_to })),
    })
  }
  const remove = (i: number) => {
    if (d.steps.length <= 1) return
    // xóa bước: chỉ an toàn khi quy trình chưa có nhánh/điểm kiểm tra; có rồi thì nhờ "Sửa chi tiết" (giữ đúng sơ đồ)
    const hasLinks = d.branches.length > 0 || d.steps.some((s) => s.check)
    if (hasLinks) return
    onChange({ ...d, steps: d.steps.filter((_, j) => j !== i).map((s, k) => ({ ...s, no: k + 1 })) })
  }
  const linked = d.branches.length > 0 || d.steps.some((s) => s.check)
  const whos = whoList(d)

  if (detailOpen) {
    return (
      <div className="sopg sopq">
        <div className="sopq-bar"><b>Sửa chi tiết</b><button type="button" className="btn outline sm" style={{ minHeight: 44 }} onClick={onToggleDetail}>Thu gọn</button></div>
        {detail}
      </div>)
  }
  return (
    <div className="sopg sopq">
      <section className="sopg-blk">
        <div className="sopg-b">
          <div className="sop-f"><label htmlFor="sop-field-title">Tên quy trình</label>
            <input id="sop-field-title" className="input" value={title} maxLength={255} placeholder="Ví dụ: Quy trình sấy lá trà" onChange={(e) => onTitle(e.target.value)} /></div>
          {place}
        </div>
      </section>

      <datalist id="sop-who-list">{whos.map((w) => <option key={w} value={w} />)}</datalist>
      <section className="sopg-blk" id="sop-field-steps">
        <div className="sopg-h">Các bước</div>
        <div className="sopg-b">
          {d.steps.map((s, i) => (
            <div key={i} className="sopq-step">
              <div className="sopq-top">
                <span className="sopq-no">Bước {i + 1}</span>
                <span className="flex-1" />
                <button type="button" className="btn ghost icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Đưa bước ${i + 1} lên`}><ArrowUp size={17} /></button>
                <button type="button" className="btn ghost icon" disabled={i === d.steps.length - 1} onClick={() => move(i, 1)} aria-label={`Đưa bước ${i + 1} xuống`}><ArrowDown size={17} /></button>
                <button type="button" className="btn ghost icon" disabled={d.steps.length <= 1 || linked} title={linked ? 'Quy trình có nhánh rẽ: xóa bước ở "Sửa chi tiết"' : undefined} onClick={() => remove(i)} aria-label={`Xóa bước ${i + 1}`}><Trash2 size={17} /></button>
              </div>
              <label className="sopq-lab">Tên bước<input className="input" value={s.title} maxLength={255} placeholder="Ví dụ: Cân nguyên liệu" aria-label={`Tên bước ${i + 1}`} onChange={(e) => set(i, { title: e.target.value })} /></label>
              <label className="sopq-lab">Người làm<input className="input" list="sop-who-list" value={stepWho(s)} maxLength={80} placeholder="Ví dụ: Kế toán, Tổ sấy" aria-label={`Người làm bước ${i + 1}`} onChange={(e) => set(i, { who: e.target.value, role: '' })} /></label>
            </div>))}
          <div className="rbk-btnrow">
            <button type="button" className="btn" onClick={() => onChange({ ...d, steps: [...d.steps, { no: d.steps.length + 1, title: '', role: '', who: d.steps.length ? stepWho(d.steps[d.steps.length - 1]) : '', how: '', params: [] }] })}><Plus size={18} aria-hidden />Thêm bước</button>
            {canDetail && <button type="button" className="btn outline" onClick={onToggleDetail}><SlidersHorizontal size={16} aria-hidden />Sửa chi tiết</button>}
          </div>
          {extras && <div className="text-sm text-muted">{extras}</div>}
        </div>
      </section>
    </div>)
}
