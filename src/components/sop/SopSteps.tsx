// Từng bước của quy trình: thẻ mỗi bước (người làm, cách làm, thông số, cảnh báo, biểu mẫu, thời gian).
import { AlertTriangle, Clock, FileText, Play } from 'lucide-react'
import clsx from 'clsx'
import { branchLabel, targetText, whoColor, whoName } from './sopModel'
import type { SopDetail, SopStep } from './sopModel'

export function ParamTable({ params }: { params: NonNullable<SopStep['params']> }) {
  if (!params.length) return null
  return (
    <div className="sop-params">
      <table>
        <thead><tr><th>Thông số</th><th>Chuẩn</th><th>Đơn vị</th><th>Dung sai</th></tr></thead>
        <tbody>{params.map((p, i) => <tr key={i}><td>{p.name}</td><td><b>{p.target || '—'}</b></td><td>{p.unit || '—'}</td><td>{p.tolerance || '—'}</td></tr>)}</tbody>
      </table>
    </div>)
}

/** Nhãn người làm của một bước (chữ tự do, hoặc tên vai cũ) */
export function RoleChip({ step }: { step: Pick<SopStep, 'who' | 'role'> }) {
  const c = whoColor(step)
  return <span className="sop-role" style={{ background: `${c}1a`, color: c, borderColor: `${c}55` }}>{whoName(step)}</span>
}

export default function SopSteps({ detail, selected, onRun }: { detail: SopDetail; selected?: number | null; onRun?: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      {onRun && (
        <div className="sop-runbar">
          <div><b>Làm theo từng bước</b><small>Mỗi màn hình một bước, nút to, dùng ngay tại xưởng. Không lưu lại gì trên máy chủ.</small></div>
          <button className="btn lg" onClick={onRun}><Play size={17} />Làm theo</button>
        </div>)}
      <ol className="sop-steps">
        {detail.steps.map((s, i) => {
          const no = i + 1; const c = whoColor(s)
          return (
            <li key={no} id={`sop-step-${no}`} className={clsx('sop-step', selected === no && 'on')} style={{ borderLeftColor: c }}>
              <div className="sop-step-head">
                <span className="sop-no" style={{ background: c }}>{no}</span>
                <h3>{s.title}</h3>
                <RoleChip step={s} />
                {s.minutes ? <span className="sop-min"><Clock size={13} />{s.minutes} phút</span> : null}
              </div>
              {s.how && <p className="sop-how">{s.how}</p>}
              <ParamTable params={s.params || []} />
              {s.warning && <div className="sop-warn"><AlertTriangle size={17} /><span>{s.warning}</span></div>}
              {s.form && <div className="sop-form"><FileText size={15} />Biểu mẫu: <b>{s.form}</b></div>}
              {s.check && (
                <div className="sop-check">
                  <b>❓ {s.check.question || 'Đạt?'}</b>
                  <span className="ok">Đạt → {targetText(detail, s.check.yes)}</span>
                  <span className="no">Không đạt → {targetText(detail, s.check.no)}</span>
                </div>)}
            </li>)
        })}
      </ol>
      {detail.branches.length > 0 && (
        <div className="sop-branches">
          <h4>Nhánh xử lý khi không đạt</h4>
          {detail.branches.map((b) => (
            <div key={b.key} className="sop-branch"><b>{branchLabel(b)}</b>{b.how && <p>{b.how}</p>}<small>{b.back_to ? `Sau khi xử lý, quay lại bước ${b.back_to}` : 'Kết thúc quy trình sau khi xử lý'}</small></div>))}
        </div>)}
    </div>)
}
