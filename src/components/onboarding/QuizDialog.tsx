// Người học làm câu hỏi kiểm tra của một bước: chọn phương án, nộp, máy chủ chấm (chỉ trả đúng/sai, không lộ đáp án). Làm lại được.
import { useState } from 'react'
import clsx from 'clsx'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { Modal } from '../ui'
import { ApiError } from '../../lib/api'
import { answerQuiz, MyAssignment, MyStep } from '../../lib/onboarding'
import { toast } from '../../store/ui'

export default function QuizDialog({ step, field, onClose, onDone }: { step: MyStep; field?: boolean; onClose: () => void; onDone: (a: MyAssignment, passed: boolean) => void }) {
  const qs = step.quiz?.questions || []
  const [picked, setPicked] = useState<(number | null)[]>(qs.map(() => null))
  const [result, setResult] = useState<{ score: number; total: number; passed: boolean; results: { correct: boolean }[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const ready = picked.every((p) => p !== null)

  async function submit() {
    setBusy(true)
    try {
      const r = await answerQuiz(step.id, picked.map((p) => p ?? -1))
      setResult(r)
      onDone(r.assignment, r.passed)
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  const retry = () => { setResult(null); setPicked(qs.map(() => null)) }

  const foot = result ? (
    result.passed
      ? <button className={field ? 'fd-btn primary' : 'btn'} onClick={onClose}>Xong</button>
      : <><button className={field ? 'fd-btn soft' : 'btn outline'} onClick={onClose}>Đọc lại tài liệu</button><button className={field ? 'fd-btn primary' : 'btn'} onClick={retry}>Làm lại</button></>
  ) : (
    <><button className={field ? 'fd-btn soft' : 'btn outline'} onClick={onClose}>Để sau</button>
      <button className={field ? 'fd-btn primary' : 'btn'} disabled={!ready || busy} onClick={() => void submit()}>{busy && <Loader2 size={16} className="animate-spin" />}Nộp bài</button></>
  )

  return (
    <Modal title="Câu hỏi kiểm tra" onClose={onClose} footer={foot}>
      <div className={clsx('ob-quiz', field && 'field')}>
        <p className="ob-quiz-doc">{step.item?.title}</p>
        {result && (
          <p className={clsx('ob-quiz-res', result.passed ? 'ok' : 'bad')}>
            {result.passed ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
            Đúng {result.score}/{result.total} câu. {result.passed ? 'Bước này đã xong.' : `Cần đúng ít nhất ${Math.ceil(result.total * 2 / 3)} câu. Đọc lại rồi làm lại nhé.`}
          </p>)}
        <ol className="ob-quiz-list">
          {qs.map((q, i) => (
            <li key={i} className={clsx(result && (result.results[i]?.correct ? 'ok' : 'bad'))}>
              <p className="ob-quiz-q">{q.question}</p>
              <div className="ob-quiz-opts" role="radiogroup" aria-label={`Câu ${i + 1}`}>
                {q.options.map((o, k) => (
                  <label key={k} className={clsx('ob-opt', picked[i] === k && 'on')}>
                    <input type="radio" name={`q${i}`} checked={picked[i] === k} disabled={!!result} onChange={() => setPicked((p) => p.map((v, j) => (j === i ? k : v)))} />
                    <span>{o}</span>
                  </label>))}
              </div>
              {result && <small className="ob-quiz-mark">{result.results[i]?.correct ? 'Đúng' : 'Chưa đúng'}</small>}
            </li>))}
        </ol>
      </div>
    </Modal>)
}
