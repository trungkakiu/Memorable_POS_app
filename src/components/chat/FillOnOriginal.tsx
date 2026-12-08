// "Xem trên biểu mẫu": hiện TỆP ĐÃ ĐIỀN bằng trình xem bản gốc, các giá trị vừa điền được tô vàng nhạt đúng chỗ.
// Bấm một giá trị tô vàng (hoặc một dòng trong danh sách) để sửa ngay tại chỗ; Lưu thì máy chủ cập nhật lần điền và tệp được vẽ lại.
// Điện thoại: hai thẻ "Biểu mẫu" và "Danh sách"; danh sách luôn dùng được (bấm dòng là nhảy tới và nhấp nháy vị trí đó trên bản gốc).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { AlertTriangle, Check, FileText, ListChecks, Loader2, Pencil, X } from 'lucide-react'
import OriginalView from '../viewer/OriginalView'
import { ApiError, deskApi, get, getToken, patch } from '../../lib/api'
import { base64ToBytes } from '../../lib/preview'
import { toast } from '../../store/ui'
import type { FillSlot, FillWarn } from './fillTypes'

interface SlotsRes { run_id: number; filename: string; kind: string; editable: boolean; slots: FillSlot[]; warnings: FillWarn[] }
export interface FillOnOriginalProps {
  /** Lần điền cần xem; bỏ trống khi chỉ xem tệp gốc chưa điền (dùng `local`) */
  runId?: number
  local?: { name: string; bytes: Uint8Array }
  title?: string
  onClose: () => void
}

const refToRC = (ref: string) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) return null; return { r: Number(m[2]), c: m[1].split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 } }

/** Bọc đoạn chữ [from, to) của một đoạn văn trong thẻ mark (qua nhiều nút chữ nếu cần) */
function wrapRange(para: HTMLElement, from: number, to: number): HTMLElement | null {
  const walker = document.createTreeWalker(para, NodeFilter.SHOW_TEXT)
  let pos = 0; let sn: Text | null = null; let so = 0; let en: Text | null = null; let eo = 0
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const len = n.data.length
    if (!sn && from < pos + len) { sn = n; so = from - pos }
    if (sn && to <= pos + len) { en = n; eo = to - pos; break }
    pos += len
  }
  if (!sn || !en) return null
  const range = document.createRange(); range.setStart(sn, so); range.setEnd(en, eo)
  const mark = document.createElement('mark'); mark.className = 'fo-hl'
  try { mark.appendChild(range.extractContents()); range.insertNode(mark) } catch { return null }
  return mark
}

/** Tô các giá trị đã điền trên bản Word đã vẽ. Trả về thẻ mark theo thứ tự ô. */
function markDocx(root: HTMLElement, slots: FillSlot[]): (HTMLElement | null)[] {
  const paras = Array.from(root.querySelectorAll<HTMLElement>('section.docx article p, .docx-wrapper article p'))
  const out: (HTMLElement | null)[] = slots.map(() => null)
  const cursor = new Map<HTMLElement, number>()
  let loose = 0 // vị trí đoạn đã dùng khi phải dò lại
  const order = slots.map((s, i) => i).sort((a, b) => (slots[a].location.p ?? 0) - (slots[b].location.p ?? 0) || (slots[a].location.start ?? 0) - (slots[b].location.start ?? 0))
  for (const i of order) {
    const s = slots[i]; const v = String(s.value || '')
    if (!v) continue
    const tryPara = (p: HTMLElement | undefined) => {
      if (!p) return false
      const text = p.textContent || ''
      const from = cursor.get(p) ?? 0
      let idx = text.indexOf(v, from)
      if (idx < 0) return false
      if (s.location.start !== undefined && s.location.kind === 'docx-run') { // nhiều chỗ giống nhau: lấy chỗ gần vị trí cũ nhất
        let best = idx; let k = idx
        while (k >= 0) { if (Math.abs(k - s.location.start) < Math.abs(best - s.location.start)) best = k; k = text.indexOf(v, k + 1) }
        idx = best
      }
      const m = wrapRange(p, idx, idx + v.length)
      if (!m) return false
      cursor.set(p, idx + v.length)
      out[i] = m
      return true
    }
    const byIndex = s.location.p !== undefined ? paras[s.location.p] : undefined
    if (tryPara(byIndex)) { loose = Math.max(loose, s.location.p ?? 0); continue }
    for (let k = loose; k < paras.length; k++) if (tryPara(paras[k])) { loose = k; break }
  }
  return out
}

function markSheet(root: HTMLElement, slots: FillSlot[]): (HTMLElement | null)[] {
  return slots.map((s) => {
    const rc = s.location.ref ? refToRC(s.location.ref) : s.location.row !== undefined ? { r: s.location.row, c: s.location.col ?? 0 } : null
    if (!rc) return null
    const td = root.querySelector<HTMLElement>(`td[data-r="${rc.r}"][data-c="${rc.c}"]`)
    if (td) td.classList.add('fo-hl', 'fo-cell')
    return td
  })
}

export default function FillOnOriginal({ runId, local, title, onClose }: FillOnOriginalProps) {
  const [info, setInfo] = useState<SlotsRes | null>(null)
  const [bytes, setBytes] = useState<Uint8Array | null>(local ? local.bytes : null)
  const [rev, setRev] = useState(0)
  const [err, setErr] = useState('')
  const [edit, setEdit] = useState(false)
  const [tab, setTab] = useState<'doc' | 'list'>('doc')
  const [pop, setPop] = useState<{ i: number; x: number; y: number } | null>(null)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const marks = useRef<(HTMLElement | null)[]>([])
  const name = local ? local.name : info?.filename || title || 'Biểu mẫu'
  const slots = useMemo(() => info?.slots || [], [info])
  const warnBy = useMemo(() => new Map((info?.warnings || []).map((w) => [w.key, w])), [info])

  const loadFile = useCallback(async () => {
    if (!runId) return
    const b = await deskApi().blob({ path: `/fill/runs/${runId}/download`, token: getToken() })
    if (!b.ok || !b.data?.ok || !b.data.base64) throw new ApiError(b.data?.error || b.error || 'Không mở được tệp đã điền', b.data?.status || 0)
    setBytes(base64ToBytes(b.data.base64)); setRev((x) => x + 1)
  }, [runId])
  useEffect(() => {
    if (!runId) return
    let on = true
    void (async () => {
      try { const r = await get<SlotsRes>(`/fill/runs/${runId}/slots`); if (!on) return; setInfo(r); await loadFile() } catch (e) { if (on) setErr(e instanceof ApiError ? e.full : 'Không mở được tệp đã điền. Anh/chị thử lại nhé.') }
    })()
    return () => { on = false }
  }, [runId, loadFile])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (pop) setPop(null); else onClose() } }
    window.addEventListener('keydown', h, true); document.body.classList.add('ov-noscroll')
    return () => { window.removeEventListener('keydown', h, true); document.body.classList.remove('ov-noscroll') }
  }, [onClose, pop])

  // Tô giá trị sau khi bản gốc vẽ xong (và vẽ lại sau mỗi lần lưu)
  useEffect(() => {
    const root = wrap.current
    if (!root || !slots.length || !bytes) return
    let timer = 0
    const apply = () => {
      const host = root.querySelector<HTMLElement>('.ov-body'); if (!host) return
      if (host.querySelector('mark.fo-hl, td.fo-hl')) return
      const isSheet = !!host.querySelector('table.ov-sheet')
      const isDocx = !!host.querySelector('section.docx')
      if (!isSheet && !isDocx) return
      mo.disconnect()
      const m = isSheet ? markSheet(host, slots) : markDocx(host, slots)
      marks.current = m
      m.forEach((el, i) => { if (!el) return; el.dataset.i = String(i); const w = warnBy.get(slots[i].key); if (w) el.classList.add(w.level === 'warn' ? 'fo-warn' : 'fo-review'); if (w) el.title = w.text })
      mo.observe(root, { childList: true, subtree: true })
    }
    const mo = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(apply, 120) })
    mo.observe(root, { childList: true, subtree: true })
    timer = window.setTimeout(apply, 300)
    return () => { window.clearTimeout(timer); mo.disconnect() }
  }, [slots, bytes, rev, warnBy, tab])

  function flash(i: number) {
    const el = marks.current[i]
    if (!el) { toast.info('Em chưa tìm thấy chỗ này trên bản gốc, anh/chị xem ở danh sách nhé.'); return }
    setTab('doc')
    window.setTimeout(() => { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('fo-flash'); void el.offsetWidth; el.classList.add('fo-flash') }, 60)
  }
  function openPop(i: number, el: HTMLElement) {
    const r = el.getBoundingClientRect()
    setDraft(slots[i].value); setPop({ i, x: r.left, y: r.bottom })
  }
  const onClickDoc = (e: React.MouseEvent) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')
    if (!t || !edit || !info?.editable) return
    openPop(Number(t.dataset.i), t)
  }

  async function save(i: number, value: string) {
    const s = slots[i]; if (!runId || saving || value === s.value) { setPop(null); return }
    setSaving(true)
    try {
      const r = await patch<SlotsRes>(`/fill/runs/${runId}`, { values: { [s.key]: value } })
      setInfo(r); setPop(null); marks.current = []; await loadFile(); toast.ok('Đã sửa trên biểu mẫu')
    } catch (e) { toast.error(e) } finally { setSaving(false) }
  }

  const body = (
    <div className="fo-back" role="dialog" aria-modal="true" aria-label={`Xem trên biểu mẫu: ${name}`}>
      <div className="fo-sheet">
        <div className="fo-head">
          <FileText size={20} aria-hidden />
          <b className="fo-title" title={name}>{name}</b>
          {info?.editable && <button type="button" className={clsx('fo-btn', edit && 'on')} onClick={() => { setEdit(!edit); setPop(null) }} aria-pressed={edit}><Pencil size={17} aria-hidden /><span>{edit ? 'Đang sửa' : 'Sửa trên biểu mẫu'}</span></button>}
          <button type="button" className="fo-btn" onClick={onClose} aria-label="Đóng"><X size={20} aria-hidden /><span>Đóng</span></button>
        </div>
        {slots.length > 0 && <div className="fo-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'doc'} className={clsx(tab === 'doc' && 'on')} onClick={() => setTab('doc')}><FileText size={16} aria-hidden />Biểu mẫu</button>
          <button type="button" role="tab" aria-selected={tab === 'list'} className={clsx(tab === 'list' && 'on')} onClick={() => setTab('list')}><ListChecks size={16} aria-hidden />Danh sách ({slots.filter((s) => s.value).length})</button>
        </div>}
        {edit && tab === 'doc' && <div className="fo-hint">Bấm vào chữ tô vàng để sửa ngay tại chỗ.</div>}
        <div className={clsx('fo-main', 'tab-' + tab)}>
          <div className="fo-doc" ref={wrap} onClick={onClickDoc}>
            {err ? <div className="fo-err">{err}</div> : !bytes ? <div className="ov-busy"><Loader2 className="animate-spin" size={26} /><div>Đang mở biểu mẫu…</div></div>
              : <OriginalView key={rev} src={{ type: 'local', name: local ? local.name : info?.filename || 'tep', bytes }} height="100%" canDownload={false} compact />}
          </div>
          {slots.length > 0 && <div className="fo-list">
            <div className="fo-list-h">Vị trí trong biểu mẫu → giá trị</div>
            <ul>
              {slots.map((s, i) => {
                const w = warnBy.get(s.key)
                return (
                  <li key={`${s.key}-${i}`} className={clsx(!s.value && 'empty')}>
                    <button type="button" className="fo-row" onClick={() => flash(i)}>
                      <span className="fo-lab">{s.full_label}</span>
                      <span className="fo-val">{s.value || <i>chưa điền</i>}</span>
                    </button>
                    {w && <div className={clsx('fo-w', w.level)}><AlertTriangle size={14} aria-hidden />{w.text}</div>}
                    {edit && info?.editable && <RowEdit value={s.value} saving={saving} onSave={(v) => void save(i, v)} />}
                  </li>)
              })}
            </ul>
          </div>}
        </div>
        {pop && slots[pop.i] && <div className="fo-pop" style={{ left: Math.max(8, Math.min(pop.x, window.innerWidth - 300)), top: Math.min(pop.y + 6, window.innerHeight - 170) }} role="dialog" aria-label="Sửa giá trị">
          <div className="fo-pop-l">{slots[pop.i].full_label}</div>
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(pop.i, draft.trim()) }} aria-label={slots[pop.i].full_label} />
          <div className="fo-pop-a"><button type="button" className="fo-btn pri" disabled={saving} onClick={() => void save(pop.i, draft.trim())}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}Lưu</button><button type="button" className="fo-btn" onClick={() => setPop(null)}>Hủy</button></div>
        </div>}
      </div>
    </div>)
  return createPortal(body, document.body)
}

function RowEdit({ value, saving, onSave }: { value: string; saving: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <div className="fo-edit">
      <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onSave(v.trim()) }} aria-label="Giá trị mới" />
      <button type="button" className="fo-btn pri" disabled={saving || v.trim() === value} onClick={() => onSave(v.trim())}>Lưu</button>
    </div>)
}
