// Thẻ quy trình chuẩn dưới câu trả lời: thay dòng nguồn của tài liệu quy trình, đi thẳng tới chế độ Làm theo / sơ đồ luồng.
import { useNavigate } from 'react-router-dom'
import { GitBranch, ListChecks, Play } from 'lucide-react'
import type { ProcedureCardInfo } from '../../store/chat'

/** Đường dẫn tới quy trình: Làm theo (nhảy tới bước liên quan nếu có) hoặc tab Sơ đồ luồng. */
export const procedureLink = (p: Pick<ProcedureCardInfo, 'id' | 'match_step'>, kind: 'run' | 'flow') =>
  kind === 'flow' ? `/items/${p.id}?so-do=1` : `/items/${p.id}?lam-theo=1${p.match_step ? `&buoc=${p.match_step.no}` : ''}`

export const procedureIds = (list?: ProcedureCardInfo[]) => new Set((list || []).map((p) => p.id))

export function ProcedureCard({ p }: { p: ProcedureCardInfo }) {
  const nav = useNavigate()
  // chỉ tên quy trình + số bước: không hiện mã kỹ thuật (SOP-KT-01) và không hiện tên vai hệ thống (Kiểm duyệt viên, Nông dân / Công nhân)
  const meta = `${p.steps_count} bước`
  return (
    <div className="proc-card" role="group" aria-label={`Quy trình ${p.title}`}>
      <div className="proc-head"><ListChecks size={16} aria-hidden /><span className="proc-t">{p.title}</span></div>
      <div className="proc-meta">{meta}</div>
      {p.match_step && <div className="proc-rel">Liên quan: Bước {p.match_step.no} · {p.match_step.title}</div>}
      <div className="proc-act">
        <button type="button" className="proc-run" onClick={() => nav(procedureLink(p, 'run'))}><Play size={15} aria-hidden />Làm theo</button>
        <button type="button" className="proc-flow" onClick={() => nav(procedureLink(p, 'flow'))}><GitBranch size={15} aria-hidden />Xem sơ đồ</button>
      </div>
    </div>)
}
