// Màn hình xác nhận gọn cho tệp vừa tải lên: sửa tên, tóm tắt rồi gửi duyệt.
import { usePublishUi } from '../../lib/publish'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, get, post } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { Sparkles } from 'lucide-react'
import { Field, Modal } from '../ui'
import { FileViewer } from '../FileViewer'
import { viMessage } from '../../lib/aiMessages'
import { DataKind, FileState, KIND_LABEL, Sens, fmtSize } from './common'

interface FileDetail {
  id: number; title: string; summary: string; suggested_summary: string; suggested_title?: string; ai_title?: string | null; from_drive?: boolean; space_id?: number | null; space_name?: string | null; data_kind: DataKind | null; data_as_of: string | null; sensitivity_level: Sens | null; state: FileState
  attachment: { id: number; filename: string; filetype: string; filesize: number; ingest_status: string | null; ingest_error: string | null } | null
  preview: string; preview_truncated: boolean; uncertain_count: number; conflicts: unknown[]
}
const STATE_NOTE: Partial<Record<FileState, string>> = {
  saved: 'Tệp đã lưu và đang chờ đến lượt đọc. Bạn vẫn có thể tự viết tóm tắt.',
  reading: 'Hệ thống đang đọc tệp. Bạn có thể đợi để có tên và tóm tắt gợi ý, hoặc tự viết.',
  unreadable: 'Hệ thống chưa đọc được nội dung tệp này. Bạn vẫn có thể tự viết tóm tắt.',
  error: 'Đọc tệp bị lỗi. Bạn vẫn có thể tự viết tóm tắt để gửi duyệt.',
}

/** `plain`: dùng ở trang chủ, không hiện chi tiết lỗi kỹ thuật của bước đọc tệp. */
export default function ConfirmDialog({ id, plain, onClose, onOpenFull }: { id: number; plain?: boolean; onClose: () => void; onOpenFull: () => void }) {
  const canReread = can(useAuth((s) => s.user?.role), 'write') // máy chủ chỉ cho người có quyền sửa chạy lại bước đọc tệp
  const pub = usePublishUi()
  const spaces = useAuth((s) => s.spaces)
  const [spaceId, setSpaceId] = useState<number | null>(null)
  const [asSop, setAsSop] = useState(false) // chọn loại "Quy trình": đọc tệp thành bản nháp có cấu trúc rồi mở form bổ sung
  const spaceTouched = useRef(false)
  const [d, setD] = useState<FileDetail | null>(null)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(false)
  const touched = useRef(false)
  const kindSet = useRef(false)
  const titleTouched = useRef(false)
  const load = useCallback(async () => {
    try {
      const r = await get<FileDetail>(`/drive/files/${id}`)
      setD(r)
      if (!titleTouched.current) setTitle(r.suggested_title || r.title) // tên lấy từ dòng tiêu đề đầu tiên của nội dung; không có thì tên tệp đã làm sạch
      if (!kindSet.current && r.data_kind) { kindSet.current = true; setAsSop(r.data_kind === 'process') } // ô "Đây là quy trình" khớp loại đã chọn lúc tải lên
      if (!spaceTouched.current) setSpaceId(r.space_id ?? null)
      if (!touched.current) setSummary(r.summary || r.suggested_summary)
    } catch (e) { setErr(e instanceof ApiError ? e.full : String(e)) }
  }, [id])
  useEffect(() => { void load() }, [load])
  // Đang đọc thì tự cập nhật để tóm tắt gợi ý hiện ra khi đọc xong
  const waiting = d?.state === 'saved' || d?.state === 'reading'
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => { void load() }, 4000)
    return () => clearInterval(t)
  }, [waiting, load])

  async function submit() {
    setErr(''); setBusy(true)
    try {
      const r = await post<{ published: boolean; needs_form?: boolean; missing?: { label: string }[] }>(`/drive/files/${id}/confirm`, { title: title.trim(), summary: summary.trim(), ...(asSop ? { type: 'sop' } : {}), ...(spaceId && spaceId !== d?.space_id ? { space_id: spaceId } : {}), ...(asSop ? {} : pub.extra) })
      if (r.needs_form) {
        // Quy trình chưa đạt chuẩn không gửi duyệt thẳng: mở form để bổ sung
        toast.ok(`Đã đọc tệp thành bản nháp quy trình${r.missing?.length ? `, còn thiếu ${r.missing.length} phần` : ''}. Hãy bổ sung rồi gửi duyệt.`)
        onClose(); window.location.hash = `#/items/${id}/edit?resubmit=1`
        return
      }
      toast.ok(pub.admin ? 'Đã đăng' : r.published ? 'Đã đưa vào kho' : 'Đã gửi duyệt')
      onClose()
    } catch (e) { setErr(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  async function reread() {
    if (!d?.attachment) return
    setErr(''); setBusy(true)
    try { await post(`/attachments/${d.attachment.id}/ingest`, { force: true }); toast.ok('Đang đọc lại tệp'); await load() } catch (e) { setErr(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  const canSubmit = !busy && !!d && title.trim().length >= 3 && !!summary.trim()
  // Nút bị mờ phải nói còn thiếu gì
  const missing = d ? [title.trim().length < 3 && 'tên tài liệu (ít nhất 3 ký tự)', !summary.trim() && 'tóm tắt vài câu về tài liệu'].filter(Boolean) as string[] : []
  const note = d && STATE_NOTE[d.state]
  return (
    <Modal title="Xác nhận tài liệu" size="lg" closable={!busy} onClose={onClose}
      footer={<>
        <button className="btn ghost mr-auto" disabled={busy} onClick={onOpenFull}>Mở trang đầy đủ</button>
        {!busy && missing.length > 0 && <span className="text-xs text-amber-800 font-semibold self-center" role="status">Còn thiếu: {missing.join('; ')}.</span>}
        <button className="btn outline" disabled={busy} onClick={onClose}>Để sau</button>
        {!asSop && pub.tick}
        <button className="btn" disabled={!canSubmit} onClick={() => void submit()}>{asSop ? 'Đọc thành quy trình' : pub.label}</button>
      </>}>
      {!d && !err && <div className="text-muted">Đang tải...</div>}
      {err && <div className="dv-status-err mb-3">{err}</div>}
      {d && <div className="flex flex-col gap-4">
        <div className="text-sm text-muted flex flex-wrap items-center gap-x-4 gap-y-1">
          {d.attachment && <span><b className="text-ink">{d.attachment.filename}</b> · {fmtSize(d.attachment.filesize)}</span>}
          {d.data_kind && <span>{KIND_LABEL[d.data_kind]}</span>}
          <span>{d.sensitivity_level === 'restricted' ? 'Hạn chế: không gửi cho AI' : 'Nội bộ'}</span>
          {d.data_as_of && <span>Áp dụng từ {d.data_as_of.split('-').reverse().join('/')}</span>}
          {d.attachment && <button className="btn ghost sm" aria-expanded={view} onClick={() => setView((v) => !v)}>{view ? 'Ẩn tệp' : 'Xem tệp'}</button>}
          {canReread && (d.state === 'error' || d.state === 'unreadable') && d.sensitivity_level !== 'restricted' && <button className="btn outline sm" disabled={busy} onClick={() => void reread()}>Đọc lại</button>}
        </div>
        <div className="dv-note">Chưa xác nhận nên chưa tìm thấy được. Gửi duyệt và được duyệt xong, mọi người mới tìm thấy tài liệu này.</div>
        {note && <div className="dv-note">{note}{!plain && d.attachment?.ingest_error ? ` (${viMessage(d.attachment.ingest_error)})` : ''}</div>}
        {view && d.attachment && <FileViewer src={{ type: 'att', id: d.attachment.id, name: d.attachment.filename, size: d.attachment.filesize }} height="50vh" toolbar={false} />}
        <Field label="Tên tài liệu" hint={d.from_drive ? 'Lấy từ tên tệp trên Google Drive' : undefined}>
          <input className="input" maxLength={255} value={title} onChange={(e) => { titleTouched.current = true; setTitle(e.target.value) }} />
          {d.from_drive && d.ai_title && d.ai_title !== title.trim() && (
            <button type="button" className="dv-aititle" data-testid="ai-title" onClick={() => { titleTouched.current = true; setTitle(d.ai_title || '') }}><Sparkles size={16} aria-hidden /><span>Dùng tên AI gợi ý: <b>{d.ai_title}</b></span></button>)}
        </Field>
        {spaceId !== null && (
          <Field label="Lĩnh vực" hint="Đổi nếu tài liệu chưa nằm đúng lĩnh vực">
            <select className="select" value={spaceId} disabled={busy} onChange={(e) => { spaceTouched.current = true; setSpaceId(Number(e.target.value)) }}>
              {!spaces.some((s) => s.id === d.space_id) && d.space_id != null && <option value={d.space_id}>{d.space_name || 'Lĩnh vực hiện tại'}</option>}
              {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>)}
        <label className="check"><input type="checkbox" checked={asSop} disabled={busy} onChange={(e) => setAsSop(e.target.checked)} /><span><b>Đây là một quy trình (SOP)</b><br /><span className="text-muted text-xs">Hệ thống đọc các bước, vai trò, thông số từ tệp thành bản nháp để bạn kiểm tra lại, không gọi AI.</span></span></label>
        <Field label="Tóm tắt" hint={d.suggested_summary && summary === d.suggested_summary ? 'Lấy từ những câu đầu của tệp, hãy đọc lại trước khi gửi' : 'Vài câu cho biết tài liệu nói về gì'}>
          <textarea className="textarea" rows={4} maxLength={2000} value={summary} onChange={(e) => { touched.current = true; setSummary(e.target.value) }} />
        </Field>
        {d.uncertain_count > 0 && <div className="dv-note">AI đọc chưa chắc {d.uncertain_count} chỗ trong tệp. Người duyệt nên đối chiếu với tệp gốc.</div>}
        {d.conflicts.length > 0 && <div className="dv-note">Hệ thống thấy {d.conflicts.length} chỗ có thể mâu thuẫn với tài liệu khác. Xem chi tiết ở trang đầy đủ.</div>}
        {d.preview && <details><summary className="text-sm font-bold cursor-pointer">Xem trước nội dung đã đọc</summary><pre className="dv-preview">{d.preview}{d.preview_truncated ? '\n...' : ''}</pre></details>}
      </div>}
    </Modal>)
}
