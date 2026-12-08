// Hộp thoại giao Chỉ đạo dùng chung: mở trống hoặc điền sẵn từ decisions[].directive và các nút "Giao việc".
import { useEffect, useRef, useState } from 'react'
import { ApiError, post, useGet } from '../../lib/api'
import { addDays, ROLE_LABEL } from '../../lib/format'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { Spin } from '../shared'
import { Assignee, Directive, directivesChanged, DirectivePreset } from './types'

/** Ngày theo giờ Việt Nam, đúng cách máy chủ kiểm tra hạn. */
export const vnDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
const DEFAULT_DAYS = 7

export const AssigneeOptions = ({ rows }: { rows: Assignee[] }) =>
  <>{rows.map((a) => <option key={a.id} value={a.id}>{a.name} ({[a.group, ROLE_LABEL[a.role] || a.role].filter(Boolean).join(', ')})</option>)}</>

export function DirectiveDialog({ preset, onClose, onDone }: { preset: DirectivePreset; onClose: () => void; onDone: (d: Directive) => void }) {
  const people = useGet<Assignee[]>('/executive/assignees')
  const [title, setTitle] = useState(preset.title ?? '')
  const [note, setNote] = useState(preset.note ?? '')
  const [picked, setPicked] = useState<string | null>(null)
  const [due, setDue] = useState(() => vnDay(addDays(new Date(), DEFAULT_DAYS)))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const rows = people.data ?? []
  // Điện thoại: tiêu đề điền sẵn mà tự lấy tiêu điểm thì ô cuộn về cuối, mất phần đầu tiêu đề; chỉ tự focus khi ô trống hoặc màn hình rộng
  const [autoFocusTitle] = useState(() => !preset.title || !(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches))
  const titleRef = useRef<HTMLInputElement>(null)
  // Máy tính: tiêu đề điền sẵn vẫn focus nhưng đặt con trỏ ở đầu để thấy phần đầu tiêu đề
  useEffect(() => {
    const el = titleRef.current
    if (!el || !autoFocusTitle || !preset.title) return
    const id = requestAnimationFrame(() => { try { el.setSelectionRange(0, 0); el.scrollLeft = 0 } catch { /* bỏ qua */ } })
    return () => cancelAnimationFrame(id)
  }, []) // eslint-disable-line
  // Người gợi ý chỉ được chọn sẵn khi còn trong danh sách người nhận hợp lệ
  const suggested = rows.some((a) => a.id === preset.suggested_assignee_id) ? String(preset.suggested_assignee_id) : ''
  const assignee = picked ?? suggested
  const submit = async () => {
    const t = title.trim()
    if (!t) return setErr('Nhập tiêu đề chỉ đạo.')
    if (!assignee) return setErr('Chọn người nhận.')
    if (!due || due < vnDay()) return setErr('Hạn không được ở quá khứ.')
    setBusy(true); setErr(null)
    try {
      const d = await post<Directive>(preset.post_to ?? '/executive/directives', {
        title: t, note: note.trim() || undefined, assignee_id: Number(assignee), due_date: due,
        source_type: preset.source_type ?? undefined, source_ref: preset.source_ref ?? undefined,
      })
      toast.ok(`Đã giao việc cho ${rows.find((a) => String(a.id) === assignee)?.name ?? 'người nhận'}`)
      directivesChanged()
      onDone(d)
    } catch (e) { setErr(e instanceof ApiError ? e.full : (e as Error).message); setBusy(false) }
  }
  return (
    <Modal title="Giao chỉ đạo" className="adm-ui adm-ceo" onClose={onClose} closable={!busy}
      footer={<>
        <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn" disabled={busy || people.loading} onClick={() => void submit()}>{busy && <Spin />}Giao việc</button>
      </>}>
      <div className="ceo-form">
        {err && <div className="ov-error" role="alert">{err}</div>}
        <Field label="Tiêu đề"><input ref={titleRef} className="input" value={title} maxLength={255} autoFocus={autoFocusTitle} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Ghi chú"><textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="ceo-form-2">
          <Field label="Người nhận">
            <select className="select" value={assignee} disabled={people.loading || !!people.error} onChange={(e) => setPicked(e.target.value)}>
              <option value="">{people.loading ? 'Đang tải…' : people.error ? 'Chưa tải được danh sách' : 'Chọn người nhận'}</option>
              <AssigneeOptions rows={rows} />
            </select>
          </Field>
          <Field label="Hạn xong"><input type="date" className="input" value={due} min={vnDay()} onChange={(e) => setDue(e.target.value)} /></Field>
        </div>
      </div>
    </Modal>)
}

/** Dùng trong trang: `open(preset)` mở hộp thoại, đặt `el` vào JSX. Giao xong gọi `onDone` để tải lại số. */
export function useDirectiveDialog(onDone?: () => void) {
  const [preset, setPreset] = useState<DirectivePreset | null>(null)
  const el = preset && <DirectiveDialog preset={preset} onClose={() => setPreset(null)} onDone={() => { setPreset(null); onDone?.() }} />
  return { open: setPreset, el }
}
