import { useState } from 'react'
import clsx from 'clsx'
import { CheckCircle2, Eye, EyeOff, Layers, Lock, Sparkles } from 'lucide-react'
import { RELEASE_STAGES, minStageForPath, useReleaseStage, type ReleaseStage } from '../../lib/releaseStage'
import { toast } from '../../store/ui'
import { Modal } from '../ui'

/** Các mục menu/màn hình thay đổi theo cấp độ (tên gọi như người dùng thấy). */
const MENU_BY_PATH: [string, string][] = [
  ['Hỏi trợ lý AI', '/ai'], ['Báo hỏng và sự cố', '/bao-hong'], ['Điền biểu mẫu', '/autofill'], ['Chép lời ghi âm', '/transcribe'],
  ['So sánh tài liệu', '/compare'], ['Lộ trình nhân viên mới', '/lo-trinh'], ['Hỏi người biết', '/hoi-nguoi-biet'], ['Rút tri thức', '/rut-tri-thuc'],
  ['Bản tin tuần', '/ban-tin'], ['Tri thức công ty', '/tri-thuc'], ['Nghiên cứu', '/research'],
  ['Kho kiến thức (module)', '/kho-kien-thuc'], ['Bộ não tri thức', '/bo-nao-tri-thuc'], ['Trung tâm Agent', '/trung-tam-agent'],
  ['Trợ lý chuyên trách', '/tro-ly-chuyen-trach'], ['Quy tắc tự động', '/quy-tac-tu-dong'],
]
export function stageChangeImpact(from: ReleaseStage, to: ReleaseStage) {
  const shown: string[] = []; const hidden: string[] = []
  for (const [label, path] of MENU_BY_PATH) {
    const m = minStageForPath(path)
    if (m > from && m <= to) shown.push(label)
    if (m <= from && m > to) hidden.push(label)
  }
  return { shown, hidden }
}

export default function ReleaseStageBar() {
  const { stage, adminPreview, loading, updateStageOnServer, setAdminPreview } = useReleaseStage()
  const [expanded, setExpanded] = useState(false)
  const [pending, setPending] = useState<ReleaseStage | null>(null)
  const [typed, setTyped] = useState('')

  const currentInfo = RELEASE_STAGES.find((s) => s.stage === stage) || RELEASE_STAGES[2]

  /** Bấm đổi cấp độ: chưa đổi ngay, mở hộp xác nhận trước (đổi cấp độ ảnh hưởng mọi người dùng). */
  function handleSelectStage(next: ReleaseStage) {
    if (next === stage || loading) return
    setTyped(''); setPending(next)
  }

  async function applyStage(next: ReleaseStage, prev: ReleaseStage, isUndo = false) {
    try {
      await updateStageOnServer(next)
      if (isUndo) toast.ok(`Đã hoàn tác, hệ thống về lại Cấp độ ${next}`)
      else toast.withAction(`Đã đổi sang Cấp độ ${next}`, { label: 'Hoàn tác', onClick: () => void applyStage(prev, next, true) })
    } catch {
      toast.error('Không lưu được cấp độ phát hành. Vui lòng thử lại.')
    }
  }

  async function confirmChange() {
    if (!pending || typed.trim() !== String(pending)) return
    const next = pending; const prev = stage
    setPending(null)
    await applyStage(next, prev)
  }

  const impact = pending ? stageChangeImpact(stage, pending) : null

  return (
    <section className="card !p-4 flex flex-col gap-3 border border-indigo-200/80 bg-gradient-to-r from-indigo-50/60 via-white to-slate-50/60">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-600 text-white shrink-0">
            <Layers size={18} />
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm text-slate-900">Quản lý Phiên bản Phát hành (Cấp phát tính năng cho CEO & Người dùng)</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
                <Sparkles size={12} /> Đang mở: {currentInfo.shortLabel}
              </span>
              {adminPreview && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                  <Eye size={12} /> Admin đang xem thử Cấp độ {adminPreview}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              CEO và Người dùng chỉ nhìn thấy và sử dụng được các chức năng thuộc cấp độ mà Admin đã cấp phát.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs" role="group" aria-label="Chọn cấp độ phát hành">
            {RELEASE_STAGES.map((item) => {
              const active = stage === item.stage
              return (
                <button
                  key={item.stage}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSelectStage(item.stage)}
                  className={clsx(
                    'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-100',
                  )}
                  title={item.summary}
                >
                  Cấp độ {item.stage} ({item.version.replace('Phiên bản ', 'v')})
                </button>
              )
            })}
          </div>

          <button
            type="button"
            className={clsx('btn outline sm', adminPreview && '!border-amber-400 !bg-amber-50 !text-amber-900')}
            onClick={() => setAdminPreview(adminPreview ? null : stage)}
            title="Xem thanh menu và giao diện đúng như CEO / Người dùng đang thấy ở cấp độ này"
          >
            {adminPreview ? <><EyeOff size={14} />Tắt xem thử</> : <><Eye size={14} />Xem thử như User</>}
          </button>

          <button
            type="button"
            className="btn outline sm"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Thu gọn chi tiết' : 'Chi tiết 3 cấp độ'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80">
          {RELEASE_STAGES.map((item) => {
            const isCurrent = stage === item.stage
            const isUnlocked = item.stage <= stage
            return (
              <div
                key={item.stage}
                className={clsx(
                  'rounded-lg border p-3 flex flex-col justify-between gap-2.5 transition-all',
                  isCurrent
                    ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500/30'
                    : isUnlocked
                      ? 'border-emerald-200 bg-emerald-50/20'
                      : 'border-slate-200 bg-slate-50/60 opacity-85',
                )}
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">{item.version}</span>
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                        <CheckCircle2 size={12} /> Đang phát hành
                      </span>
                    ) : isUnlocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        <CheckCircle2 size={12} /> Đã mở khóa
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-200/80 px-2 py-0.5 rounded-full">
                        <Lock size={12} /> Đang khóa với User/CEO
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-sm text-slate-900">{item.name}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
                  <div className="text-[11px] text-slate-500">
                    <b>Đối tượng:</b> {item.targetUsers}
                  </div>
                  <ul className="text-xs text-slate-700 space-y-1 mt-1 list-disc pl-4">
                    {item.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={loading || isCurrent}
                    onClick={() => handleSelectStage(item.stage)}
                    className={clsx('btn sm w-full justify-center', isCurrent ? 'outline opacity-60' : '')}
                  >
                    {isCurrent ? 'Đang áp dụng cấp độ này' : `Phát hành Cấp độ ${item.stage}`}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {pending && impact && (
        <Modal title={`Đổi sang Cấp độ ${pending}?`} size="md" onClose={() => setPending(null)}
          footer={<>
            <button type="button" className="btn outline" onClick={() => setPending(null)}>Không đổi</button>
            <button type="button" className="btn danger" disabled={typed.trim() !== String(pending)} onClick={() => void confirmChange()}>Đổi sang Cấp độ {pending}</button>
          </>}>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <p className="m-0"><b>Việc này ảnh hưởng đến MỌI người dùng</b> (nhân viên, kiểm duyệt viên, người bảo trợ, giám đốc) ngay khi họ tải lại trang. Hiện đang ở Cấp độ {stage}.</p>
            <div>
              <b className="block text-emerald-800">Menu sẽ HIỆN thêm:</b>
              <span>{impact.shown.length ? impact.shown.join(', ') : 'Không có mục nào thêm.'}</span>
            </div>
            <div>
              <b className="block text-red-800">Menu sẽ bị ẨN:</b>
              <span>{impact.hidden.length ? impact.hidden.join(', ') : 'Không có mục nào bị ẩn.'}</span>
            </div>
            <label className="flex flex-col gap-1.5">
              <span>Để xác nhận, gõ số <b>{pending}</b> vào ô dưới đây:</span>
              <input className="input" inputMode="numeric" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void confirmChange() }} aria-label={`Gõ số ${pending} để xác nhận`} style={{ maxWidth: 120, minHeight: 44 }} />
            </label>
            <span className="text-sm text-slate-600">Sau khi đổi, bạn có 12 giây để bấm “Hoàn tác” nếu nhầm.</span>
          </div>
        </Modal>)}
    </section>
  )
}
