import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { MrDetail, MrGrade, finalizeReview, reviewDetail, reviewError, saveCeo, saveManager, sendToCeo, statusText, statusTone } from '../../lib/monthReview'
import { confirmDialog, toast } from '../../store/ui'
import { Modal, Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'
import { CommentView, Evidence, Figures, GradePick, Observations, ShowAgentToggle, reviewTitle } from './Parts'

/** Phần thân phiếu dùng chung cho bảng chi tiết và trang "phiếu của tôi". */
export function ReviewBody({ d, forEmployee }: { d: MrDetail; forEmployee?: boolean }) {
  return (
    <div className="pt-body">
      <section><h3 className="pt-h">Số liệu của tháng</h3><p className="ac-note">Chỉ là con số đếm từ chấm công, báo cáo ngày và kế hoạch tuần. Mũi tên so với tháng trước chỉ để so sánh, không phải đánh giá.</p><Figures d={d} /></section>
      <section><h3 className="pt-h">Bằng chứng</h3><details className="pt-det"><summary>Xem các ngày và đoạn báo cáo cụ thể</summary><Evidence d={d} /></details></section>
      <section><h3 className="pt-h">Quan sát của Trợ lý</h3><Observations d={d} forEmployee={forEmployee} /></section>
    </div>)
}

type Draft = { comment: string; grade: MrGrade | null; show: boolean }
const draftOf = (d: MrDetail, who: 'manager' | 'ceo'): Draft => ({ comment: d[who].comment || '', grade: d[who].grade, show: d.show_agent_to_employee })

/** Bảng chi tiết phiếu: máy tính hiện bảng giữa màn hình, điện thoại hiện toàn màn hình. */
export default function ReviewModal({ id, isCeo, onClose, onChanged }: { id: number; isCeo: boolean; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<MrDetail | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [mgr, setMgr] = useState<Draft>({ comment: '', grade: null, show: false })
  const [ceo, setCeo] = useState<Draft>({ comment: '', grade: null, show: false })
  const [busy, setBusy] = useState<'' | 'save' | 'send' | 'final'>('')
  const [formErr, setFormErr] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  const apply = useCallback((x: MrDetail) => { setD(x); setMgr(draftOf(x, 'manager')); setCeo(draftOf(x, 'ceo')); setDirty(false) }, [])
  const load = useCallback(async () => { try { apply(await reviewDetail(id)); setErr(null) } catch (e) { setErr(reviewError(e)) } }, [id, apply])
  useEffect(() => { void load() }, [load])

  async function close() {
    if (dirty && !(await confirmDialog('Đóng khi chưa lưu?', 'Bạn đã sửa nhận xét nhưng chưa lưu. Đóng bây giờ thì phần đã sửa sẽ mất.', { okText: 'Đóng, bỏ phần sửa', danger: true }))) return
    onClose()
  }
  async function run(kind: 'save' | 'send' | 'final', fn: () => Promise<MrDetail>, ok: string) {
    if (busy) return
    setBusy(kind); setFormErr(null)
    try { const x = await fn(); apply(x); toast.ok(ok); onChanged(); if (kind !== 'save') onClose() } catch (e) { setFormErr(reviewError(e)) } finally { setBusy('') }
  }
  const mBody = () => ({ comment: mgr.comment.trim() || null, grade: mgr.grade, show_agent_to_employee: mgr.show })
  const cBody = () => ({ comment: ceo.comment.trim() || null, grade: ceo.grade, ...(d?.can?.set_show_agent ? { show_agent_to_employee: ceo.show } : {}) })

  async function finalize() {
    if (!d) return
    const ok = await confirmDialog('Chốt và gửi cho nhân viên?', `Phiếu của ${d.employee.name || 'nhân viên'} sẽ được gửi cho nhân viên. Sau khi chốt không sửa được.`, { okText: 'Chốt và gửi nhân viên' })
    if (ok) await run('final', () => finalizeReview(d.id, cBody()), 'Đã chốt phiếu và báo cho nhân viên')
  }

  const can = d?.can
  const form = (who: 'manager' | 'ceo') => {
    const v = who === 'manager' ? mgr : ceo
    const set = (p: Partial<Draft>) => { (who === 'manager' ? setMgr : setCeo)((o) => ({ ...o, ...p })); setDirty(true) }
    const showSwitch = who === 'manager' ? !!can?.set_show_agent : !!can?.set_show_agent
    return (
      <div className="pt-form">
        <label className="pt-label" htmlFor={`pt-c-${who}`}>{who === 'manager' ? 'Nhận xét của trưởng phòng' : 'Nhận xét của CEO'}</label>
        <textarea id={`pt-c-${who}`} className="input" rows={6} maxLength={4000} value={v.comment} placeholder="Viết nhận xét của bạn về tháng làm việc này. Không ghi mật khẩu hay khóa bí mật." onChange={(e) => set({ comment: e.target.value })} />
        <small className="pt-count">{v.comment.length}/4000</small>
        {who === 'manager' && !!can?.manager_send && !v.comment.trim() && <p className="ac-note">Viết nhận xét thì mới gửi CEO được. Bạn có thể bấm Lưu nháp để giữ lại phần đã viết.</p>}
        <GradePick name={`g-${who}`} value={v.grade} onChange={(g) => set({ grade: g })} />
        {showSwitch && <ShowAgentToggle value={v.show} onChange={(s) => set({ show: s })} />}
      </div>)
  }

  let foot = <button className="btn outline" onClick={() => void close()}>Đóng</button>
  if (d && can?.manager_edit) {
    foot = <>
      <button className="btn outline" disabled={!!busy} onClick={() => void close()}>Đóng</button>
      <button className="btn outline" disabled={!!busy} onClick={() => void run('save', () => saveManager(d.id, mBody()), 'Đã lưu bản nháp')}>{busy === 'save' ? 'Đang lưu…' : 'Lưu nháp'}</button>
      {can.manager_send && <button className="btn" disabled={!!busy || !mgr.comment.trim()} title={mgr.comment.trim() ? undefined : 'Cần viết nhận xét trước khi gửi CEO'} onClick={() => void run('send', () => sendToCeo(d.id, mBody()), 'Đã gửi CEO')}>{busy === 'send' ? 'Đang gửi…' : 'Gửi CEO'}</button>}
    </>
  } else if (d && can?.ceo_edit) {
    foot = <>
      <button className="btn outline" disabled={!!busy} onClick={() => void close()}>Đóng</button>
      <button className="btn outline" disabled={!!busy} onClick={() => void run('save', () => saveCeo(d.id, cBody()), 'Đã lưu nhận xét')}>{busy === 'save' ? 'Đang lưu…' : 'Lưu'}</button>
      {can.ceo_finalize && <button className="btn" disabled={!!busy} onClick={() => void finalize()}>{busy === 'final' ? 'Đang chốt…' : 'Chốt và gửi nhân viên'}</button>}
    </>
  }

  return (
    <Modal title={d ? reviewTitle(d) : 'Phiếu tháng'} size="xl" className="pt-modal" onClose={() => void close()} footer={foot}>
      {err && !d && <ErrorBox error={err} onRetry={() => void load()} />}
      {!d && !err && <Loading />}
      {d && (
        <div className="pt-detail">
          <div className="pt-who">
            <div><b>{d.employee.name || 'Nhân viên'}</b><small>{[d.employee.job_title, d.department.name].filter(Boolean).join(' · ')}</small></div>
            <Pill sm tone={statusTone(d)}>{statusText(d, isCeo)}</Pill>
            {d.overdue && <Pill sm tone="bad">Quá hạn</Pill>}
          </div>
          <p className="pt-safe">Trợ lý HCNS chỉ tổng hợp số liệu và quan sát, không chấm điểm. Nhận xét và xếp loại là của trưởng phòng và CEO.</p>
          {d.route === 'ceo' && d.skip_reason_label && d.status !== 'ceo_done' && <p className="pt-warn"><AlertTriangle size={15} aria-hidden /> Phiếu này chuyển thẳng CEO: {d.skip_reason_label.toLowerCase()}.</p>}
          <ReviewBody d={d} />
          <section className="pt-comments">
            <h3 className="pt-h">Nhận xét</h3>
            {can?.manager_edit ? form('manager') : (d.manager.comment || d.manager.grade || d.route === 'manager') && <CommentView title="Nhận xét của trưởng phòng" who="bởi" c={d.manager} />}
            {can?.ceo_edit ? form('ceo') : d.status === 'ceo_done' || d.ceo.comment ? <CommentView title="Nhận xét của CEO" who="bởi" c={d.ceo} /> : isCeo && d.status === 'draft' && d.route === 'manager' ? <p className="ac-note">Trưởng phòng chưa nhận xét xong. CEO nhận xét và chốt sau khi trưởng phòng gửi, hoặc khi đã quá hạn.</p> : null}
            {d.status === 'ceo_done' && <p className="ac-note">Phiếu đã chốt, không sửa được nữa.</p>}
            {formErr && <p className="ac-error" role="alert"><AlertTriangle size={14} aria-hidden />{formErr}</p>}
          </section>
        </div>)}
    </Modal>)
}
