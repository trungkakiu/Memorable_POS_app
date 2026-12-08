import { useEffect, useMemo, useState } from 'react'
import { Check, ListChecks } from 'lucide-react'
import clsx from 'clsx'
import { checklistKey, loadTicks, saveTicks, safeBlocks, type AnsBlock } from '../../lib/blocks'
import { Md } from '../shared'
import { emphasize } from '../../lib/emphasize'

type CiteCtx = { citeIds: number[]; citeTitles: Record<number, string>; citeSeed: number[] }

// Chữ trong khối: Markdown gọn một dòng, trích dẫn là chip số nhỏ đánh số liền mạch với câu trả lời
function T({ children, c }: { children: string; c: CiteCtx }) {
  return <span className="blk-t"><Md chips citeIds={c.citeIds} citeTitles={c.citeTitles} citeSeed={c.citeSeed}>{emphasize(children, Object.values(c.citeTitles || {}))}</Md></span>
}

function Head({ icon, title, right }: { icon?: boolean; title?: string; right?: React.ReactNode }) {
  if (!title && !right) return null
  return (
    <div className="blk-head">
      {icon && <ListChecks size={15} className="shrink-0 text-brand-fg" />}
      <b className="blk-title">{title}</b>
      {right && <span className="blk-tools">{right}</span>}
    </div>)
}

function Checklist({ b, question, c }: { b: Extract<AnsBlock, { type: 'checklist' }>; question?: string; c: CiteCtx }) {
  const key = useMemo(() => checklistKey(question, b), [question, b])
  const [ticks, setTicks] = useState<Set<number>>(() => loadTicks(key, b.items.length))
  useEffect(() => { setTicks(loadTicks(key, b.items.length)) }, [key, b.items.length])
  useEffect(() => { const h = () => setTicks(loadTicks(key, b.items.length)); window.addEventListener('blk-ticks-reset', h); return () => window.removeEventListener('blk-ticks-reset', h) }, [key, b.items.length])
  const set = (next: Set<number>) => { setTicks(next); saveTicks(key, next) }
  const toggle = (i: number) => { const n = new Set(ticks); if (n.has(i)) n.delete(i); else n.add(i); set(n) }
  const done = ticks.size, total = b.items.length
  return (
    <section className="blk blk-check" aria-label={b.title || 'Danh sách việc cần làm'}>
      <Head icon title={b.title || 'Danh sách việc cần làm'} right={<span className="blk-count" role="status">{done}/{total}{done === total ? ' ✓' : ''}</span>} />
      <ul className="blk-list">
        {b.items.map((it, i) => (
          <li key={i}>
            <label className={clsx('blk-row', ticks.has(i) && 'on')}>
              <input type="checkbox" checked={ticks.has(i)} onChange={() => toggle(i)} />
              <span className="blk-box" aria-hidden><Check size={15} strokeWidth={3} /></span>
              <span className="blk-body"><T c={c}>{it.text}</T>{it.note && <span className="blk-note"><T c={c}>{it.note}</T></span>}</span>
            </label>
          </li>))}
      </ul>
    </section>)
}

function Steps({ b, c }: { b: Extract<AnsBlock, { type: 'steps' }>; c: CiteCtx }) {
  return (
    <section className="blk" aria-label={b.title || 'Các bước'}>
      <Head title={b.title || 'Các bước thực hiện'} />
      <ol className="blk-steps">
        {b.items.map((it, i) => (
          <li key={i}>
            <span className="blk-line"><span className="blk-no" aria-hidden>{i + 1}</span><span className="blk-t"><T c={c}>{it.text}</T></span></span>
            {it.detail && <span className="blk-note"><T c={c}>{it.detail}</T></span>}</li>))}
      </ol>
    </section>)
}

function Table({ b, c }: { b: Extract<AnsBlock, { type: 'table' }>; c: CiteCtx }) {
  return (
    <section className="blk" aria-label={b.title || 'Bảng'}>
      <Head title={b.title} />
      <div className="blk-scroll" tabIndex={0} role="region" aria-label={`${b.title || 'Bảng'} (vuốt ngang để xem thêm)`}>
        <table className="blk-table">
          <thead><tr>{b.columns.map((h, i) => <th key={i} scope="col"><T c={c}>{h}</T></th>)}</tr></thead>
          <tbody>{b.rows.map((r, ri) => <tr key={ri}>{r.map((v, ci) => (ci === 0 ? <th key={ci} scope="row"><T c={c}>{v}</T></th> : <td key={ci}><T c={c}>{v}</T></td>))}</tr>)}</tbody>
        </table>
      </div>
    </section>)
}

function Facts({ b, c }: { b: Extract<AnsBlock, { type: 'facts' }>; c: CiteCtx }) {
  return (
    <section className="blk" aria-label={b.title || 'Số liệu chính'}>
      <Head title={b.title} />
      <dl className="blk-facts">
        {b.items.map((f, i) => (<div key={i} className="blk-fact"><dt>{f.label}</dt><dd><T c={c}>{f.value}</T></dd></div>))}
      </dl>
    </section>)
}

/** Các khối trình bày dưới câu dẫn của câu trả lời: checklist tick được, quy trình, bảng, số liệu chính. */
export function AnswerBlocks({ blocks, question, citeIds, citeTitles, citeSeed }: { blocks?: unknown; question?: string } & Partial<CiteCtx>) {
  const list = useMemo(() => safeBlocks(blocks), [blocks])
  if (!list.length) return null
  const c: CiteCtx = { citeIds: citeIds || [], citeTitles: citeTitles || {}, citeSeed: citeSeed || [] }
  return (
    <div className="blk-wrap">
      {list.map((b, i) => b.type === 'checklist' ? <Checklist key={i} b={b} question={question} c={c} />
        : b.type === 'steps' ? <Steps key={i} b={b} c={c} />
          : b.type === 'table' ? <Table key={i} b={b} c={c} />
            : <Facts key={i} b={b} c={c} />)}
    </div>)
}
