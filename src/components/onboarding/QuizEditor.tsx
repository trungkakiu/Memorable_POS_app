// Quản lý soạn câu hỏi kiểm tra của một bước: AI soạn MỘT LẦN (tốn chi phí AI, không dùng cho tài liệu Hạn chế) hoặc tự nhập; sửa được, bỏ được.
// AI tắt / hết ngân sách: báo lỗi ngắn và mở luôn ô tự nhập.
import { useState } from 'react'
import clsx from 'clsx'
import { Loader2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { Modal } from '../ui'
import { ApiError } from '../../lib/api'
import { generateQuiz, ManagerStep, QuizQ, saveQuiz } from '../../lib/onboarding'
import { confirmDialog, toast } from '../../store/ui'

const blank = (): QuizQ => ({ question: '', options: ['', '', '', ''], answer: 0 })

export default function QuizEditor({ step, onClose, onSaved }: { step: ManagerStep; onClose: () => void; onSaved: (quiz: QuizQ[] | null, source: string | null) => void }) {
  const [list, setList] = useState<QuizQ[] | null>(step.quiz ? step.quiz.map((q) => ({ ...q, options: [...q.options] })) : null)
  const [busy, setBusy] = useState<'ai' | 'save' | null>(null)
  const [aiErr, setAiErr] = useState<string | null>(null)

  async function ai() {
    setBusy('ai'); setAiErr(null)
    try {
      const r = await generateQuiz(step.id)
      setList(r.quiz.map((q) => ({ ...q, options: [...q.options] })))
      onSaved(r.quiz, 'ai')
      toast.ok('AI đã soạn 3 câu hỏi. Xem lại và sửa nếu cần.')
    } catch (e) {
      const m = e instanceof ApiError ? e.status === 503 || e.status === 429 ? 'AI đang tắt hoặc đã hết hạn mức. Bạn có thể tự nhập câu hỏi.' : e.full : String(e)
      setAiErr(m); if (!list) setList([blank()])
    } finally { setBusy(null) }
  }

  const set = (i: number, q: Partial<QuizQ>) => setList((l) => (l || []).map((x, j) => (j === i ? { ...x, ...q } : x)))
  const clean = (l: QuizQ[]) => l.map((q) => {
    const opts = q.options.map((o) => o.trim())
    const kept = opts.map((o, k) => ({ o, k })).filter((x) => x.o)
    return { question: q.question.trim(), options: kept.map((x) => x.o), answer: Math.max(0, kept.findIndex((x) => x.k === q.answer)) }
  })
  const problems = (l: QuizQ[]) => clean(l).map((q, i) => (q.question.length < 5 ? `Câu ${i + 1}: viết câu hỏi` : q.options.length < 2 ? `Câu ${i + 1}: cần ít nhất 2 phương án` : !l[i].options[l[i].answer]?.trim() ? `Câu ${i + 1}: chọn đáp án đúng` : '')).filter(Boolean)

  async function save() {
    if (!list) return
    const p = problems(list)
    if (p.length) { toast.warn(p[0]); return }
    setBusy('save')
    try { const r = await saveQuiz(step.id, clean(list)); onSaved(r.quiz, r.quiz_source); toast.ok('Đã lưu câu hỏi'); onClose() }
    catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(null) }
  }
  async function remove() {
    if (!(await confirmDialog('Bỏ câu hỏi kiểm tra?', 'Người học sẽ chỉ cần bấm “Đã hiểu” ở bước này.', { danger: true, okText: 'Bỏ câu hỏi' }))) return
    setBusy('save')
    try { await saveQuiz(step.id, []); onSaved(null, null); toast.ok('Đã bỏ câu hỏi'); onClose() }
    catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(null) }
  }

  return (
    <Modal size="lg" title="Câu hỏi kiểm tra" onClose={onClose}
      footer={list ? <>
        {step.quiz && <button className="btn ghost mr-auto" disabled={!!busy} onClick={() => void remove()}><Trash2 size={15} />Bỏ câu hỏi</button>}
        <button className="btn outline" onClick={onClose}>Đóng</button>
        <button className="btn" disabled={!!busy} onClick={() => void save()}>{busy === 'save' && <Loader2 size={16} className="animate-spin" />}Lưu câu hỏi</button>
      </> : <button className="btn outline" onClick={onClose}>Đóng</button>}>
      <div className="ob-qe">
        <p className="ob-qe-doc">{step.item?.title}</p>
        {!list && (
          <div className="ob-qe-start">
            <p>Người học trả lời đúng ít nhất 2/3 số câu thì bước này mới xong. Có thể bỏ qua nếu tài liệu ngắn.</p>
            <div className="ob-qe-choices">
              <button className="btn" disabled={!step.can_generate_quiz || !!busy} onClick={() => void ai()} title={step.can_generate_quiz ? undefined : 'Tài liệu Hạn chế không gửi cho AI'}>
                {busy === 'ai' ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}AI soạn 3 câu
              </button>
              <button className="btn outline" disabled={!!busy} onClick={() => setList([blank(), blank(), blank()])}>Tự nhập</button>
            </div>
            <small className="text-muted">AI đọc tài liệu này một lần để soạn (tốn một ít chi phí AI), rồi lưu lại để dùng mãi.</small>
          </div>)}
        {aiErr && <p className="ob-qe-err">{aiErr}</p>}
        {list && (
          <ol className="ob-qe-list">
            {list.map((q, i) => (
              <li key={i} className="ob-qe-item">
                <div className="ob-qe-row">
                  <input className="input" value={q.question} maxLength={300} placeholder={`Câu hỏi ${i + 1}`} aria-label={`Câu hỏi ${i + 1}`} onChange={(e) => set(i, { question: e.target.value })} />
                  {list.length > 1 && <button className="icon-btn" aria-label={`Xóa câu ${i + 1}`} onClick={() => setList((l) => (l || []).filter((_, j) => j !== i))}><Trash2 size={16} /></button>}
                </div>
                <div className="ob-qe-opts">
                  {q.options.map((o, k) => (
                    <label key={k} className={clsx('ob-qe-opt', q.answer === k && 'on')}>
                      <input type="radio" name={`ans${i}`} checked={q.answer === k} onChange={() => set(i, { answer: k })} aria-label={`Đáp án đúng là phương án ${k + 1}`} />
                      <input className="input" value={o} maxLength={200} placeholder={`Phương án ${k + 1}${k > 1 ? ' (không bắt buộc)' : ''}`} onChange={(e) => set(i, { options: q.options.map((x, m) => (m === k ? e.target.value : x)) })} />
                    </label>))}
                </div>
              </li>))}
          </ol>)}
        {list && list.length < 5 && <button className="btn ghost sm self-start" onClick={() => setList((l) => [...(l || []), blank()])}><Plus size={15} />Thêm câu</button>}
        {list && <small className="text-muted">Chấm tròn đánh dấu đáp án đúng. Người học không thấy đáp án.</small>}
      </div>
    </Modal>)
}
