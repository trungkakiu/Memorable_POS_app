// Thanh "Độ đạt chuẩn": điểm, phần bắt buộc còn thiếu (bấm để nhảy tới ô), gợi ý nên bổ sung. Dùng ở form, trang chi tiết và phiếu duyệt.
import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import clsx from 'clsx'
import type { Compliance } from '../../lib/sopCompliance'

/** Cuộn tới ô của một phần thiếu (id dạng sop-field-<tên>) và đặt con trỏ vào đó */
export function jumpToSopField(field: string) {
  const el = document.getElementById(`sop-field-${field}`) || document.getElementById('sop-field-steps')
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  const inp = el.matches('input,textarea,select') ? el : el.querySelector('input,textarea,select,button')
  window.setTimeout(() => (inp as HTMLElement | null)?.focus?.({ preventScroll: true }), 350)
}

const tone = (n: number) => (n >= 90 ? 'good' : n >= 70 ? 'mid' : 'low')
const REQUIRED_TOTAL = 7
const CHIP: Record<string, string> = { code: 'Mã', purpose: 'Mục đích', scope: 'Phạm vi', roles: 'Vai trò', steps: 'Các bước', completion: 'Tiêu chí', flow: 'Sơ đồ', params: 'Thông số', records: 'Hồ sơ', safety: 'An toàn', io: 'Đầu vào/ra' }
const chipLabel = (f: string, label: string) => CHIP[f] || label

/** Thanh mảnh: "5/7 · còn: Mục đích, Tiêu chí". Mỗi phần thiếu là một chip (bấm để cuộn tới ô); gợi ý khuyến nghị gom thành một chip. */
export function ComplianceBar({ c, compact = false, onJump, className, sticky = true }: { c: Compliance; compact?: boolean; onJump?: (field: string) => void; className?: string; sticky?: boolean }) {
  const jump = onJump || jumpToSopField
  const [tips, setTips] = useState(false)
  const done = Math.max(0, REQUIRED_TOTAL - c.missing.length)
  return (
    <div className={clsx('sop-thin', tone(c.score), className)} style={sticky ? undefined : { position: 'static' }} aria-label={`Độ đạt chuẩn ${done} trên ${REQUIRED_TOTAL}`}>
      <b className={clsx('sop-thin-n', tone(c.score))}>{done}/{REQUIRED_TOTAL}</b>
      {c.ready
        ? <span className="sop-ok"><CheckCircle2 size={16} aria-hidden />Đủ</span>
        : <span className="sop-thin-t">· còn:</span>}
      {!compact && c.missing.map((m) => (
        <button key={m.field} type="button" className="sop-chip" title={m.hint} onClick={() => jump(m.field)}>{chipLabel(m.field, m.label)}</button>))}
      {!compact && c.warnings.length > 0 && (
        <button type="button" className="sop-chip tip" aria-expanded={tips} onClick={() => setTips((v) => !v)}>{c.warnings.length} gợi ý</button>)}
      {tips && c.warnings.length > 0 && (
        <ul className="sop-tips">
          {c.warnings.map((m, i) => (<li key={m.field + i}><button type="button" onClick={() => { setTips(false); jump(m.field) }}>{m.hint || m.label}</button></li>))}
        </ul>)}
    </div>)
}

/** Phiếu kiểm chuẩn cho người duyệt: đạt/thiếu từng phần */
export function ComplianceSheet({ c }: { c: Compliance }) {
  const REQUIRED: { field: string; label: string }[] = [
    { field: 'code', label: 'Mã quy trình' }, { field: 'purpose', label: 'Mục đích' }, { field: 'scope', label: 'Phạm vi áp dụng' }, { field: 'roles', label: 'Vai trò tham gia' },
    { field: 'steps', label: 'Các bước (đủ tên, người làm, cách làm)' }, { field: 'completion', label: 'Tiêu chí hoàn thành' }, { field: 'flow', label: 'Sơ đồ luồng hợp lệ' },
  ]
  const miss = new Map(c.missing.map((m) => [m.field, m]))
  return (
    <section className="sop-sheet" aria-label="Phiếu kiểm chuẩn">
      <div className="sop-sheet-head"><b>Phiếu kiểm chuẩn</b><span className={clsx('sop-sheet-score', tone(c.score))}>{c.score}%</span></div>
      <ul>
        {REQUIRED.map((r) => { const m = miss.get(r.field); return (
          <li key={r.field} className={m ? 'bad' : 'ok'}>{m ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}<span>{r.label}{m && <small>{m.hint}</small>}</span></li>) })}
        {c.warnings.map((w, i) => <li key={w.field + i} className="warn"><AlertTriangle size={15} /><span>{w.label}<small>{w.hint}</small></span></li>)}
      </ul>
    </section>)
}
