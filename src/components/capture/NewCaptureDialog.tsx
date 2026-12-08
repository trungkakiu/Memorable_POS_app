// Mời một người lâu năm chia sẻ kinh nghiệm: hai bước, mỗi bước một nút chính.
// Bước 1: người, chủ đề, loại việc, lĩnh vực, hạn -> "Gợi ý câu hỏi" (AI nếu bật; AI tắt thì bộ câu mẫu theo loại việc).
// Bước 2: sửa, thêm, bớt câu hỏi -> "Gửi cho <tên>".
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Loader2, Plus, Send, Sparkles, Trash2 } from 'lucide-react'
import { ApiError, get } from '../../lib/api'
import { addDays, ymd } from '../../lib/format'
import { Field, Modal } from '../ui'
import { toast } from '../../store/ui'
import { captureChanged, createCapture, suggestQuestions, WORK_TYPES, type CaptureDetail, type WorkType } from './api'

export interface CapturePreset { expertId?: number; expertName?: string; topic?: string; spaceId?: number | null }
interface Person { id: number; name: string; role: string }
interface SpaceRow { id: number; name: string }

export default function NewCaptureDialog({ preset, onClose, onDone }: { preset?: CapturePreset; onClose: () => void; onDone?: (s: CaptureDetail) => void }) {
  const [people, setPeople] = useState<Person[] | null>(null)
  const [spaces, setSpaces] = useState<SpaceRow[]>([])
  const [expert, setExpert] = useState<number | ''>(preset?.expertId ?? '')
  const [topic, setTopic] = useState(preset?.topic ?? '')
  const [work, setWork] = useState<WorkType>('san_xuat')
  const [space, setSpace] = useState<number | ''>(preset?.spaceId ?? '')
  const [due, setDue] = useState(ymd(addDays(new Date(), 7)))
  const [questions, setQuestions] = useState<string[] | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    get<Person[]>('/capture/experts').then(setPeople).catch(() => setPeople([]))
    get<SpaceRow[]>('/spaces').then((r) => {
      const list = Array.isArray(r) ? r : []
      setSpaces(list)
      // Mở từ dòng một người: chủ đề là tên lĩnh vực mà chưa có mã lĩnh vực thì chọn sẵn lĩnh vực trùng tên
      const t = (preset?.topic || '').trim().toLowerCase()
      if (!preset?.spaceId && t) { const m = list.find((s) => s.name.trim().toLowerCase() === t); if (m) setSpace((cur) => (cur === '' ? m.id : cur)) }
    }).catch(() => setSpaces([]))
  }, [preset])
  const who = useMemo(() => people?.find((p) => p.id === expert)?.name || (expert === preset?.expertId ? preset?.expertName : '') || '', [people, expert, preset])
  const ready1 = !!expert && topic.trim().length >= 3
  const clean = (questions || []).map((q) => q.trim()).filter(Boolean)
  const ready2 = clean.length >= 3 && clean.length <= 20 && clean.every((q) => q.length >= 5 && q.length <= 500)

  async function suggest() {
    setBusy(true)
    try {
      const r = await suggestQuestions({ topic: topic.trim(), work_type: work, ...(space ? { space_id: Number(space) } : {}) })
      setQuestions(r.questions)
      setHint(r.source === 'ai' ? 'AI gợi ý dựa trên chủ đề và tên các tài liệu đã có. Sửa cho đúng cách nói ở xưởng.' : `Bộ câu mẫu cho việc ${WORK_TYPES.find((w) => w.v === work)?.l.toLowerCase()}${r.note ? ` (${r.note})` : ''}. Sửa cho sát việc thật.`)
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  async function send() {
    setBusy(true)
    try {
      const s = await createCapture({ expert_id: Number(expert), topic: topic.trim(), work_type: work, ...(space ? { space_id: Number(space) } : {}), ...(due ? { due_date: due } : {}), questions: clean })
      toast.ok(`Đã gửi ${clean.length} câu hỏi cho ${s.expert?.name || who}`)
      captureChanged()
      onDone?.(s)
      onClose()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  const edit = (i: number, v: string) => setQuestions((qs) => (qs || []).map((q, j) => (j === i ? v : q)))

  const step2 = questions !== null
  return (
    <Modal title={step2 ? `Câu hỏi cho ${who || 'người được mời'}` : 'Rút tri thức'} size="lg" onClose={onClose} closable={!busy}
      footer={step2 ? (
        <>
          <button className="btn outline" disabled={busy} onClick={() => setQuestions(null)}><ArrowLeft size={15} />Quay lại</button>
          <button className="btn" disabled={busy || !ready2} onClick={() => void send()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}Gửi cho {who || 'người này'}</button>
        </>
      ) : (
        <>
          <button className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
          <button className="btn" disabled={busy || !ready1} onClick={() => void suggest()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}Gợi ý câu hỏi</button>
        </>
      )}>
      {!step2 ? (
        <div className="cap-form">
          <p className="cap-lead">Mời người giữ kinh nghiệm trả lời vài câu hỏi. Câu trả lời được soạn thành tài liệu để người khác làm theo được.</p>
          <Field label="Người chia sẻ">
            {people === null ? <Loader2 size={16} className="animate-spin" /> : (
              <select className="select" value={expert} onChange={(e) => setExpert(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Chọn người…</option>
                {preset?.expertId && !people.some((p) => p.id === preset.expertId) && <option value={preset.expertId}>{preset.expertName}</option>}
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>)}
          </Field>
          <Field label="Chủ đề" hint="Một việc cụ thể, ví dụ “Vận hành lò sấy chè”, “Nhận hàng kho lạnh”">
            <input className="input" maxLength={200} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Việc cần ghi lại kinh nghiệm" autoFocus={!preset?.topic} />
          </Field>
          <div className="cap-grid">
            <Field label="Loại việc">
              <select className="select" value={work} onChange={(e) => setWork(e.target.value as WorkType)}>{WORK_TYPES.map((w) => <option key={w.v} value={w.v}>{w.l}</option>)}</select>
            </Field>
            <Field label="Lĩnh vực">
              <select className="select" value={space} onChange={(e) => setSpace(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Chưa chọn</option>
                {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Hạn trả lời">
              <input className="input" type="date" value={due} min={ymd(new Date())} onChange={(e) => setDue(e.target.value)} />
            </Field>
          </div>
        </div>
      ) : (
        <div className="cap-form">
          {hint && <p className="cap-lead">{hint}</p>}
          <ol className="cap-qedit">
            {questions.map((q, i) => (
              <li key={i}>
                <span className="cap-qn" aria-hidden>{i + 1}</span>
                <textarea className="textarea" rows={2} maxLength={500} value={q} onChange={(e) => edit(i, e.target.value)} aria-label={`Câu hỏi ${i + 1}`} />
                <button type="button" className="btn ghost sm icon" aria-label={`Bỏ câu ${i + 1}`} disabled={questions.length <= 3} onClick={() => setQuestions((qs) => (qs || []).filter((_, j) => j !== i))}><Trash2 size={15} /></button>
              </li>))}
          </ol>
          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" className="btn outline sm" disabled={questions.length >= 20} onClick={() => setQuestions((qs) => [...(qs || []), ''])}><Plus size={14} />Thêm câu</button>
            <span className="text-xs text-muted">{clean.length} câu · từ 3 đến 20 câu, mỗi câu ít nhất 5 ký tự</span>
          </div>
        </div>)}
    </Modal>)
}
