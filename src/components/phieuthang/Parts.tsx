import { ReactNode } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Eye, EyeOff, Info } from 'lucide-react'
import { GOAL_LABEL, GROUPS, GRADES, MrDetail, MrFigureGroup, MrGrade, MrTrend, OFF_LABEL, citeDay, dayFull, dayText, gradeText, monthText } from '../../lib/monthReview'
import { Pill } from '../ui'

// ---------------------------------------------------------------- Số liệu: thẻ số gọn, mũi tên chỉ mô tả (không tốt/xấu)
const TREND: Record<MrTrend, { icon: ReactNode; text: string }> = {
  tang: { icon: <ArrowUp size={13} aria-hidden />, text: 'tăng' },
  giam: { icon: <ArrowDown size={13} aria-hidden />, text: 'giảm' },
  nhu_cu: { icon: <ArrowRight size={13} aria-hidden />, text: 'như cũ' },
}

export function Figures({ d }: { d: MrDetail }) {
  return (
    <div className="pt-groups">
      {GROUPS.map((g) => {
        const data = d.figures?.[g.id] as Record<string, unknown> | undefined
        if (!data) return null
        const before = (data.so_thang_truoc as Record<string, number> | undefined) || {}
        const tr = d.compare?.[g.id as MrFigureGroup] || {}
        const tiles = g.items.filter((i) => typeof data[i.k] === 'number')
        return (
          <section key={g.id} className="pt-group" aria-label={g.title}>
            <h4>{g.title}</h4>
            <ul className="pt-tiles">
              {tiles.map((i) => {
                const t = tr[i.k]
                return (
                  <li key={i.k} className="pt-tile">
                    <span className="pt-num">{String(data[i.k])}</span>
                    <span className="pt-lbl">{i.label}</span>
                    {t && <span className={`pt-trend ${t}`} title="So với tháng trước, chỉ để so sánh, không phải đánh giá">{TREND[t].icon}{TREND[t].text}<small> (trước: {before[i.k]})</small></span>}
                  </li>)
              })}
            </ul>
          </section>)
      })}
    </div>)
}

// ---------------------------------------------------------------- Bằng chứng
const Days = ({ items }: { items: { k: string; t: string }[] }) => <span className="pt-chips">{items.map((x) => <span key={x.k} className="pt-chip">{x.t}</span>)}</span>
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="pt-ev-row"><b>{label}</b>{children}</div>

export function Evidence({ d }: { d: MrDetail }) {
  const e = d.evidence
  if (!e) return null
  const cc = e.chuyen_can || {}; const nb = e.nop_bao_cao || {}; const cl = e.chat_luong_bao_cao || {}
  const late = cc.ngay_den_muon || []; const none = cc.ngay_chua_cham_cong || []; const leave = cc.ngay_phep_cong_tac || []; const wfh = cc.ngay_lam_tai_nha || []
  const miss = nb.khong_nop || []; const makeup = nb.nop_bu || []; const gen = cl.chung_chung || []
  const weeks = e.ke_hoach_tuan || []
  const any = late.length || none.length || leave.length || wfh.length || miss.length || makeup.length || gen.length || weeks.length || d.excerpts.length
  if (!any) return <p className="ac-note">Tháng này chưa có ngày nào cần nêu riêng.</p>
  return (
    <div className="pt-ev">
      {late.length > 0 && <Row label="Ngày đến sau 8h15"><Days items={late.map((x) => ({ k: x.ngay, t: `${dayText(x.ngay)} lúc ${x.gio_vao}` }))} /></Row>}
      {none.length > 0 && <Row label="Ngày chưa chấm công"><Days items={none.map((x) => ({ k: x.ngay, t: `${dayText(x.ngay)}${x.da_giai_trinh ? ' (đã giải trình)' : ' (chưa giải trình)'}` }))} /></Row>}
      {leave.length > 0 && <Row label="Phép, công tác đã duyệt"><Days items={leave.map((x) => ({ k: x.ngay, t: `${dayText(x.ngay)} (${OFF_LABEL[x.loai] || 'nghỉ có duyệt'})` }))} /></Row>}
      {wfh.length > 0 && <Row label="Làm tại nhà"><Days items={wfh.map((x) => ({ k: x, t: dayText(x) }))} /></Row>}
      {miss.length > 0 && <Row label="Ngày không nộp báo cáo"><Days items={miss.map((x) => ({ k: x, t: dayText(x) }))} /></Row>}
      {makeup.length > 0 && <Row label="Ngày nộp bù sáng hôm sau"><Days items={makeup.map((x) => ({ k: x, t: dayText(x) }))} /></Row>}
      {gen.length > 0 && <Row label="Báo cáo chỉ ghi chung chung"><Days items={gen.map((x) => ({ k: x.ngay, t: dayText(x.ngay) }))} /></Row>}
      {weeks.length > 0 && (
        <Row label="Mục tiêu từng tuần (nhân viên tự đặt sáng thứ Hai)">
          <div className="pt-weeks">{weeks.map((w) => (
            <div key={w.tuan} className="pt-week"><small>Tuần từ {dayFull(w.tu_ngay)}</small>
              <ul>{w.muc_tieu.map((m, i) => <li key={i}><span>{m.noi_dung}</span><em>{GOAL_LABEL[m.ket_qua]}{m.ngay?.length ? `: ${m.ngay.map(dayText).join(', ')}` : ''}</em></li>)}</ul></div>))}</div>
        </Row>)}
      {d.excerpts.length > 0 && (
        <Row label="Báo cáo tiêu biểu">
          <div className="pt-excerpts">{d.excerpts.map((x) => (
            <blockquote key={x.ngay}><small>Ngày {dayFull(x.ngay)}, {x.loai === 'tot' ? 'báo cáo có điểm cao nhất tháng' : 'báo cáo có điểm thấp nhất tháng'}</small>
              <p>{x.noi_dung || 'Không còn nội dung để hiện.'}</p></blockquote>))}</div>
        </Row>)}
    </div>)
}

// ---------------------------------------------------------------- Quan sát của Trợ lý
export function Observations({ d, forEmployee }: { d: MrDetail; forEmployee?: boolean }) {
  const lines = d.observations.filter((o) => o.kind !== 'notice')
  const notices = d.observations.filter((o) => o.kind === 'notice')
  if (d.observations_hidden) return <p className="ac-note"><EyeOff size={14} aria-hidden /> Trưởng phòng chưa cho xem phần quan sát của Trợ lý.</p>
  return (
    <div className="pt-obs">
      {(d.insufficient_data || d.meta?.du_lieu_chua_du) && <p className="pt-warn"><Info size={15} aria-hidden /> Dữ liệu chưa đủ để tổng hợp đầy đủ{d.meta?.so_ngay_di_lam != null ? ` (đi làm ${d.meta.so_ngay_di_lam}/${d.meta.so_ngay_lam_viec_thang} ngày)` : ''}, phiếu chỉ nêu số liệu có được.</p>}
      {notices.filter((n) => !d.insufficient_data).map((n, i) => <p key={i} className="pt-warn"><Info size={15} aria-hidden /> {n.text}</p>)}
      {lines.length > 0 ? (
        <ul className="pt-obs-list">{lines.map((o, i) => (
          <li key={i}><p>{o.text}</p>
            {!!o.citations?.length && <span className="pt-chips" aria-label="Ngày được trích dẫn">{o.citations.map((c, j) => <span key={j} className="pt-chip cite">{dayText(citeDay(c))}</span>)}</span>}
          </li>))}</ul>
      ) : (
        <p className="ac-note">{d.observation_flag_label || (forEmployee ? 'Phiếu này không có phần quan sát của Trợ lý.' : 'Phiếu này chưa có dòng quan sát nào.')}</p>
      )}
    </div>)
}

// ---------------------------------------------------------------- Nhận xét (chỉ đọc)
export function CommentView({ title, who, c }: { title: string; who: string; c: { comment: string | null; grade: MrGrade | null; by: string | null } }) {
  return (
    <div className="pt-comment">
      <div className="pt-comment-head"><b>{title}</b>{c.by && <small>{who} {c.by}</small>}<Pill sm tone={c.grade ? 'soft' : 'gray'}>{gradeText(c.grade)}</Pill></div>
      <p>{c.comment || 'Chưa có nhận xét.'}</p>
    </div>)
}

// ---------------------------------------------------------------- Chọn loại A/B/C/D (không bắt buộc)
export function GradePick({ value, onChange, disabled, name }: { value: MrGrade | null; onChange: (g: MrGrade | null) => void; disabled?: boolean; name: string }) {
  const opts: { v: MrGrade | null; label: string; hint: string }[] = [{ v: null, label: 'Không xếp loại', hint: 'Chỉ viết nhận xét' }, ...GRADES]
  return (
    <fieldset className="pt-grade" disabled={disabled}>
      <legend>Xếp loại (không bắt buộc, chỉ là gợi ý tham khảo, không có ngưỡng điểm)</legend>
      <div className="pt-grade-list" role="radiogroup">
        {opts.map((o) => (
          <label key={o.label} className={`pt-grade-opt${value === o.v ? ' on' : ''}`}>
            <input type="radio" name={name} checked={value === o.v} onChange={() => onChange(o.v)} />
            <span><b>{o.label}</b><small>{o.hint}</small></span>
          </label>))}
      </div>
    </fieldset>)
}

export function ShowAgentToggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="pt-toggle">
      <input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="pt-tt">{value ? <Eye size={15} aria-hidden /> : <EyeOff size={15} aria-hidden />}Cho nhân viên xem phần quan sát của Trợ lý</span>
        <small>{value ? 'Nhân viên sẽ thấy các dòng quan sát khi phiếu được chốt.' : 'Nhân viên chỉ thấy số liệu và nhận xét.'}</small></span>
    </label>)
}

export const reviewTitle = (d: { employee: { name: string | null }; month: string }) => `${d.employee.name || 'Nhân viên'}, ${monthText(d.month).toLowerCase()}`
