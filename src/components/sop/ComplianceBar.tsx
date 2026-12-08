// Thanh "Độ đạt chuẩn": điểm, phần bắt buộc còn thiếu (bấm để nhảy tới ô), gợi ý nên bổ sung. Dùng ở form, trang chi tiết và phiếu duyệt.
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronRight, X } from 'lucide-react'
import clsx from 'clsx'
import type { Compliance } from '../../lib/sopCompliance'
import type { Contradiction } from '../../lib/sopContradictions'

/** Cuộn tới ô của một phần thiếu (id dạng sop-field-<tên>) và đặt con trỏ vào đó */
export function jumpToSopField(field: string) {
  const el = document.getElementById(`sop-field-${field}`) || document.getElementById('sop-field-steps')
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  const inp = el.matches('input,textarea,select') ? el : el.querySelector('input,textarea,select,button')
  window.setTimeout(() => (inp as HTMLElement | null)?.focus?.({ preventScroll: true }), 350)
}

const tone = (n: number) => (n >= 90 ? 'good' : n >= 70 ? 'mid' : 'low')
const REQUIRED_TOTAL = 6
const CHIP: Record<string, string> = { code: 'Mã', purpose: 'Mục đích', scope: 'Phạm vi', steps: 'Các bước', completion: 'Tiêu chí', flow: 'Sơ đồ', params: 'Thông số', records: 'Hồ sơ', safety: 'An toàn', io: 'Đầu vào/ra' }
const chipLabel = (f: string, label: string) => CHIP[f] || label

/** Một dòng mỏng: thanh tiến độ + "Còn thiếu N mục" + ›. Bấm mở tấm trượt từ dưới liệt kê mục thiếu (bấm một mục để nhảy tới ô), rồi gợi ý. */
export function ComplianceBar({ c, compact = false, onJump, className, sticky = true, contradictions = [] }: { c: Compliance; compact?: boolean; onJump?: (field: string) => void; className?: string; sticky?: boolean; contradictions?: Contradiction[] }) {
  const jump = onJump || jumpToSopField
  const [open, setOpen] = useState(false)
  const pushed = useRef(false)
  const done = Math.max(0, REQUIRED_TOTAL - c.missing.length)
  const pct = Math.round((done / REQUIRED_TOTAL) * 100)
  const show = () => { try { window.history.pushState({ sopSheet: 1 }, ''); pushed.current = true } catch { /* bỏ qua */ } setOpen(true) }
  const hide = (after?: () => void) => {
    setOpen(false)
    if (pushed.current) { pushed.current = false; try { window.history.back() } catch { /* bỏ qua */ } }
    if (after) window.setTimeout(after, 120)
  }
  useEffect(() => {
    if (!open) return
    const onPop = () => { pushed.current = false; setOpen(false) } // nút Back của điện thoại
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('popstate', onPop); window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('keydown', onKey) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const label = c.ready ? 'Đã đủ' : `Còn thiếu ${c.missing.length} mục`
  return (
    <>
      <button type="button" className={clsx('sop-thin', c.ready && 'full', className)} style={sticky ? undefined : { position: 'static' }} aria-haspopup="dialog" aria-expanded={open} aria-label={`Độ đạt chuẩn ${done} trên ${REQUIRED_TOTAL}. ${label}`} onClick={show}>
        <span className="sop-thin-bar" aria-hidden><i style={{ width: `${pct}%` }} /></span>
        <span className="sop-thin-t">{c.ready ? <><CheckCircle2 size={16} aria-hidden />Đã đủ</> : label}{!compact && contradictions.length > 0 && <small> · {contradictions.length} chỗ ghi lệch</small>}</span>
        <ChevronRight size={18} aria-hidden />
      </button>
      {open && (
        <div className="sop-sheet-wrap" onClick={() => hide()}>
          <div className="sop-bsheet" role="dialog" aria-modal="true" aria-label="Mục cần hoàn thiện" onClick={(e) => e.stopPropagation()}>
            <div className="sop-bsheet-head"><b>{c.ready ? 'Đã đủ các mục bắt buộc' : `Còn thiếu ${c.missing.length} mục`}</b><button type="button" className="btn ghost icon" aria-label="Đóng" onClick={() => hide()}><X size={18} /></button></div>
            {c.missing.length > 0 && (
              <ul className="sop-bsheet-list">
                {c.missing.map((m) => (<li key={m.field}><button type="button" onClick={() => hide(() => jump(m.field))}><span><b>{chipLabel(m.field, m.label)}</b>{m.hint && <small>{m.hint}</small>}</span><ChevronRight size={16} aria-hidden /></button></li>))}
              </ul>)}
            {c.warnings.length > 0 && (
              <>
                <div className="sop-bsheet-sub">Nên bổ sung thêm</div>
                <ul className="sop-bsheet-list soft">
                  {c.warnings.map((m, i) => (<li key={m.field + i}><button type="button" onClick={() => hide(() => jump(m.field))}><span><b>{chipLabel(m.field, m.label)}</b>{m.hint && <small>{m.hint}</small>}</span><ChevronRight size={16} aria-hidden /></button></li>))}
                </ul>
              </>)}
            {!compact && contradictions.length > 0 && (
              <>
                <div className="sop-bsheet-sub">Chỗ ghi lệch nhau</div>
                <ContradictionList items={contradictions} />
              </>)}
          </div>
        </div>)}
    </>)
}

/** Danh sách chỗ quy trình tự mâu thuẫn số liệu (chỉ cảnh báo, không chặn duyệt) */
export function ContradictionList({ items, className }: { items: Contradiction[]; className?: string }) {
  if (!items.length) return null
  return (
    <ul className={clsx('sop-clash-list', className)} aria-label="Chỗ ghi lệch nhau">
      {items.map((x) => (
        <li key={x.id}>
          <b>{typeof x.step === 'number' ? `Bước ${x.step}` : `Nhánh ${x.step}`}{x.step_title ? ` · ${x.step_title}` : ''}</b>
          <span className="sop-clash-what">{x.label} ghi không thống nhất:</span>
          <span className="sop-clash-vals">{x.values.map((v, i) => <em key={i}>{v.value}<small> ({v.where})</small></em>)}</span>
        </li>))}
    </ul>)
}

/** Phiếu kiểm chuẩn cho người duyệt: đạt/thiếu từng phần */
export function ComplianceSheet({ c, contradictions = [] }: { c: Compliance; contradictions?: Contradiction[] }) {
  const REQUIRED: { field: string; label: string }[] = [
    { field: 'code', label: 'Mã quy trình' }, { field: 'purpose', label: 'Mục đích' }, { field: 'scope', label: 'Phạm vi áp dụng' },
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
      {contradictions.length > 0 && (
        <div className="sop-clash-box">
          <div className="sop-clash-head"><AlertTriangle size={15} aria-hidden /><b>Quy trình tự mâu thuẫn ({contradictions.length} chỗ)</b><small>Chỉ là cảnh báo, vẫn duyệt được. Hãy hỏi người soạn con số nào đúng.</small></div>
          <ContradictionList items={contradictions} />
        </div>)}
    </section>)
}
