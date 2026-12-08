// Chế độ "Làm theo": một bước một màn hình, nút to, dùng ở xưởng. Chỉ chạy trong phiên, không ghi gì lên máy chủ (cấp độ 1).
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronRight, RotateCcw, X } from 'lucide-react'
import clsx from 'clsx'
import { useBackClose } from '../../lib/useBackClose'
import { ParamTable, RoleChip } from './SopSteps'
import { branchLabel, targetText } from './sopModel'
import type { SopDetail, SopTarget } from './sopModel'

type Pos = { kind: 'step'; no: number } | { kind: 'branch'; key: string } | { kind: 'done' }
const same = (a: Pos, b: Pos) => JSON.stringify(a) === JSON.stringify(b)

export default function SopRunner({ detail, title, onClose, startAt }: { detail: SopDetail; title: string; onClose: () => void; startAt?: number }) {
  const n = detail.steps.length
  const [pos, setPos] = useState<Pos>({ kind: 'step', no: startAt && startAt >= 1 && startAt <= n ? Math.floor(startAt) : 1 }) // vào từ thẻ quy trình của chat: nhảy thẳng tới bước liên quan
  const [trail, setTrail] = useState<Pos[]>([])
  const [ticks, setTicks] = useState<Record<string, boolean>>({})
  const [doneSteps, setDoneSteps] = useState<number[]>([])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  useBackClose(onClose)
  useEffect(() => { document.getElementById('sop-run-body')?.scrollTo({ top: 0 }) }, [pos])

  const go = (to: SopTarget | undefined, markDone?: number) => {
    setTrail((t) => [...t, pos])
    if (markDone) setDoneSteps((d) => (d.includes(markDone) ? d : [...d, markDone]))
    if (to === undefined || to === 'end') return setPos({ kind: 'done' })
    if (typeof to === 'number') return setPos(to >= 1 && to <= n ? { kind: 'step', no: to } : { kind: 'done' })
    return setPos({ kind: 'branch', key: to })
  }
  const back = () => { setTrail((t) => { const p = t[t.length - 1]; if (p) setPos(p); return t.slice(0, -1) }) }
  const restart = () => { setPos({ kind: 'step', no: 1 }); setTrail([]); setTicks({}); setDoneSteps([]) }

  const progress = pos.kind === 'done' ? 100 : Math.round(((pos.kind === 'step' ? pos.no - 1 : trail.length ? Math.max(...doneSteps, 0) : 0) / Math.max(1, n)) * 100)

  const step = pos.kind === 'step' ? detail.steps[pos.no - 1] : undefined
  const branch = pos.kind === 'branch' ? detail.branches.find((b) => b.key === pos.key) : undefined
  const tickKey = (suffix: string) => `${pos.kind === 'step' ? `s${pos.no}` : pos.kind === 'branch' ? `b${pos.key}` : 'x'}:${suffix}`
  const items = useMemo(() => {
    if (!step) return []
    return [{ id: 'how', text: 'Tôi đã làm đúng cách làm ở trên' }, ...(step.params || []).map((p, i) => ({ id: `p${i}`, text: `Đã kiểm ${p.name}${p.target ? `: ${p.target}${p.unit ? ` ${p.unit}` : ''}` : ''}` })), ...(step.warning ? [{ id: 'w', text: 'Tôi đã đọc cảnh báo an toàn' }] : [])]
  }, [step])
  const allTicked = items.every((it) => ticks[tickKey(it.id)])

  return createPortal(
    <div className="sop-run" role="dialog" aria-modal="true" aria-label={`Làm theo: ${title}`}>
      <header className="sop-run-top">
        <button className="sop-run-x" onClick={onClose} aria-label="Đóng"><X size={22} /></button>
        <div className="sop-run-title"><b>{title}</b><small>{pos.kind === 'step' ? `Bước ${pos.no} / ${n}` : pos.kind === 'branch' ? 'Xử lý khi không đạt' : 'Hoàn thành'}</small></div>
        {trail.length > 0 && pos.kind !== 'done' && <button className="sop-run-back" onClick={back}><ArrowLeft size={18} />Quay lại</button>}
      </header>
      <div className="sop-run-bar"><i style={{ width: `${progress}%` }} /></div>
      <div className="sop-run-body" id="sop-run-body">
        {step && pos.kind === 'step' && (
          <div className="sop-run-card">
            <div className="sop-run-who"><span>Việc của</span><RoleChip step={step} />{step.minutes ? <span>⏱ {step.minutes} phút</span> : null}</div>
            <h2>{step.title}</h2>
            {step.how && <p className="sop-run-how">{step.how}</p>}
            <ParamTable params={step.params || []} />
            {step.warning && <div className="sop-warn big"><AlertTriangle size={24} /><span>{step.warning}</span></div>}
            {step.form && <div className="sop-form">Biểu mẫu cần điền: <b>{step.form}</b></div>}
            <ul className="sop-run-ticks">
              {items.map((it) => (
                <li key={it.id}><label className={clsx(ticks[tickKey(it.id)] && 'on')}><input type="checkbox" checked={!!ticks[tickKey(it.id)]} onChange={(e) => setTicks({ ...ticks, [tickKey(it.id)]: e.target.checked })} /><span>{it.text}</span></label></li>))}
            </ul>
          </div>)}
        {branch && pos.kind === 'branch' && (
          <div className="sop-run-card branch">
            <div className="sop-run-who"><span className="sop-role warn">Không đạt</span></div>
            <h2>{branchLabel(branch)}</h2>
            {branch.how && <p className="sop-run-how">{branch.how}</p>}
            <p className="sop-run-note">{branch.back_to ? `Làm xong thì quay lại bước ${branch.back_to} để kiểm tra lại.` : 'Làm xong thì kết thúc quy trình.'}</p>
          </div>)}
        {pos.kind === 'branch' && !branch && <div className="sop-run-card"><h2>Nhánh chưa được khai báo</h2></div>}
        {pos.kind === 'done' && (
          <div className="sop-run-card done">
            <CheckCircle2 size={56} />
            <h2>Đã xong quy trình</h2>
            {detail.completion && <p className="sop-run-how"><b>Kết quả mong đợi:</b> {detail.completion}</p>}
            {detail.records.length > 0 && <div className="sop-run-rec"><b>Nhớ lưu hồ sơ</b><ul>{detail.records.map((r, i) => <li key={i}>{r.name}{r.keep ? ` — lưu ${r.keep}` : ''}</li>)}</ul></div>}
          </div>)}
      </div>
      <footer className="sop-run-foot">
        {step && pos.kind === 'step' && !allTicked && <p className="sop-run-hint" role="status">Tích hết các ô để tiếp tục</p>}
        {step && pos.kind === 'step' && (step.check
          ? <>
            <button className="sop-run-btn ok" disabled={!allTicked} onClick={() => go(step.check!.yes ?? (pos.no < n ? pos.no + 1 : 'end'), pos.no)}><Check size={22} />Đạt <small>{targetText(detail, step.check.yes)}</small></button>
            <button className="sop-run-btn no" disabled={!allTicked} onClick={() => go(step.check!.no, pos.no)}><X size={22} />Không đạt <small>{targetText(detail, step.check.no)}</small></button>
          </>
          : <button className="sop-run-btn main" disabled={!allTicked} onClick={() => go(pos.no < n ? pos.no + 1 : 'end', pos.no)}>Xong bước này<ChevronRight size={24} /></button>)}
        {branch && pos.kind === 'branch' && <button className="sop-run-btn main" onClick={() => go(branch.back_to ?? 'end')}>{branch.back_to ? `Xong, quay lại bước ${branch.back_to}` : 'Xong'}<ChevronRight size={24} /></button>}
        {pos.kind === 'branch' && !branch && <button className="sop-run-btn main" onClick={back}>Quay lại</button>}
        {pos.kind === 'done' && <><button className="sop-run-btn outline" onClick={restart}><RotateCcw size={20} />Làm lại từ đầu</button><button className="sop-run-btn main" onClick={onClose}>Đóng</button></>}
      </footer>
    </div>, document.body)
}
void same
