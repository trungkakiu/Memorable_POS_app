// Câu trả lời cho công nhân: ngắn, chia từng bước, chữ to. Câu trả lời có danh sách đánh số thì dùng đúng các bước đó;
// không thì tách theo câu (tối đa 6 bước). Không gọi AI, chỉ trình bày lại chữ đã có.
import { Fragment } from 'react'
import { Md } from '../components/shared'

const LINE = /^\s*(?:\d{1,2}[.)]|[-*•])\s+(.*\S)\s*$/
const bold = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^#+\s*/, '').trim()

/** Tách câu trả lời thành lời dẫn và các bước. */
export function splitSteps(text: string): { lead: string; steps: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd())
  const steps: string[] = []; const lead: string[] = []
  for (const l of lines) {
    const m = LINE.exec(l)
    if (m) steps.push(bold(m[1]))
    else if (l.trim() && !steps.length) lead.push(bold(l))
    else if (l.trim() && steps.length && /^\s{2,}\S/.test(l)) steps[steps.length - 1] += ` ${bold(l)}` // dòng nối của bước trước
  }
  if (steps.length >= 2) return { lead: lead.join(' '), steps: steps.slice(0, 8) }
  // Không có danh sách: tách theo câu
  const plain = bold(lines.join(' ').replace(/\s+/g, ' '))
  const sentences = plain.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ỹ0-9])/).map((s) => s.trim()).filter(Boolean)
  if (sentences.length >= 3) return { lead: '', steps: sentences.slice(0, 6) }
  return { lead: plain, steps: [] }
}

export default function StepsAnswer({ text }: { text: string }) {
  const { lead, steps } = splitSteps(text)
  if (!steps.length) return <Md>{text}</Md>
  return (
    <Fragment>
      {lead && <p className="fd-lead">{lead}</p>}
      <ol className="fd-steps">
        {steps.map((s, i) => <li key={i}><span className="n" aria-hidden>{i + 1}</span><span className="t">{s}</span></li>)}
      </ol>
    </Fragment>)
}
