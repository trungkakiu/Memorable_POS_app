// Danh sách mục ở khung giữa: ba kiểu xem, đổi độ rộng cột, kéo khung chọn từ vùng trống.
import { DragEvent, MouseEvent as ReactMouse, ReactNode, RefObject, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, Folder, MoreHorizontal } from 'lucide-react'
import { FileIcon, fmtDate, fmtDay, fmtSize, loadPref, savePref, uiScale } from './common'
import { STATE_LABEL, STATE_TONE, fileName, kindLabel } from './entries'
import type { Entry, ItemEntry, Sort, SortKey, ViewMode } from './types'
import { isItem, keyOf } from './types'

interface Col { key: SortKey; label: string; width: number; cls?: string }
const COLS: Col[] = [
  { key: 'name', label: 'Tên', width: 290 }, // tổng độ rộng mặc định vừa khung ở màn hình 1280px
  { key: 'where', label: 'Vị trí', width: 200 },
  { key: 'date', label: 'Ngày sửa', width: 135, cls: 'dv-c-date' },
  { key: 'kind', label: 'Loại', width: 85, cls: 'dv-c-kind' },
  { key: 'size', label: 'Cỡ', width: 70 },
  { key: 'state', label: 'Trạng thái', width: 120 },
]
const MIN_COL = 60

export interface RowEvents {
  onMouseDown: (e: ReactMouse) => void
  onClick: (e: ReactMouse) => void
  onDoubleClick: (e: ReactMouse) => void
  onContextMenu: (e: ReactMouse) => void
}
interface DropBag { onDragOver: (e: DragEvent) => void; onDragLeave: (e: DragEvent) => void; onDrop: (e: DragEvent) => void }
interface DragBag { draggable: boolean; onDragStart: (e: DragEvent) => void }

interface Props {
  entries: Entry[]; view: ViewMode; sel: ReadonlySet<string>; focus: string | null; cut: ReadonlySet<string>; dropOn: string | null
  renaming: string | null; sort: Sort; searching: boolean; empty: string
  listRef: RefObject<HTMLDivElement | null>
  listDrop: DropBag; itemDrop: (e: Entry) => DropBag | object; itemDrag: (e: ItemEntry) => DragBag | object
  rowEvents: (e: Entry) => RowEvents; renderRename: (e: Entry) => ReactNode; whereOf: (e: Entry) => string
  onSort: (k: SortKey) => void; onBlankClick: () => void; onBlankMenu: (e: ReactMouse) => void
  onBand: (keys: string[]) => void
  /** Điện thoại: danh sách dạng thẻ, thao tác qua nút "⋯" của từng dòng. */
  phone?: boolean
  onItemMenu?: (ev: ReactMouse, e: Entry) => void
}

/** Tìm kiếm khớp cả tên tệp gốc: hiện thêm tên đó để người dùng hiểu vì sao mục này nằm trong kết quả. */
const altName = (e: Entry, searching: boolean) => (searching && e.kind === 'file' && e.file.filename && e.file.filename !== e.name ? e.file.filename : '')
const icon = (e: Entry, size: number) => (e.kind === 'file' ? <FileIcon name={fileName(e)} size={size} className="dv-file" /> : <Folder size={size} className="dv-folder" />)

export default function ItemList(p: Props) {
  const { entries, view, sel, focus, cut, dropOn, renaming, sort, searching, listRef } = p
  const [widths, setWidths] = useState<Partial<Record<SortKey, number>>>(() => loadPref('cols', {}))
  const band = useRef<HTMLDivElement>(null)
  const suppressClick = useRef(false)
  const stopBand = useRef<(() => void) | null>(null)
  const resized = useRef(0)
  useEffect(() => () => stopBand.current?.(), [])

  const cols = useMemo(() => COLS.filter((c) => c.key !== 'where' || searching), [searching])
  const widthOf = (c: Col) => widths[c.key] ?? c.width
  const tableWidth = cols.reduce((a, c) => a + widthOf(c), 0)

  function startResize(ev: ReactMouse, c: Col) {
    ev.preventDefault(); ev.stopPropagation()
    const s = uiScale(listRef.current)
    const x0 = ev.clientX; const w0 = widthOf(c)
    let latest = widths
    const move = (m: MouseEvent) => {
      latest = { ...latest, [c.key]: Math.max(MIN_COL, Math.round(w0 + (m.clientX - x0) / s)) }
      setWidths(latest)
    }
    const up = () => {
      document.removeEventListener('mousemove', move)
      document.removeEventListener('mouseup', up)
      document.body.style.cursor = ''
      resized.current = Date.now()
      savePref('cols', latest)
    }
    document.body.style.cursor = 'col-resize'
    document.addEventListener('mousemove', move)
    document.addEventListener('mouseup', up)
  }

  /** Khung chọn: lưu theo tọa độ nội dung (đã chia tỷ lệ zoom, cộng phần đã cuộn) để cuộn theo vẫn đúng. */
  function startBand(ev: ReactMouse<HTMLDivElement>) {
    const t = ev.target as HTMLElement
    if (ev.button !== 0 || t.closest('th,input,button,[draggable="true"]')) return
    const el = listRef.current
    if (!el) return
    const s = uiScale(el)
    const r = el.getBoundingClientRect()
    if ((ev.clientX - r.left) / s > el.clientWidth || (ev.clientY - r.top) / s > el.clientHeight) return // bấm vào thanh cuộn
    const toContent = (cx: number, cy: number) => ({ x: (cx - r.left) / s + el.scrollLeft, y: (cy - r.top) / s + el.scrollTop })
    const start = toContent(ev.clientX, ev.clientY)
    const base = ev.ctrlKey || ev.metaKey ? new Set(sel) : new Set<string>()
    let mouse = { x: ev.clientX, y: ev.clientY }
    let active = false
    let last: string | null = null // lần vẽ đầu luôn báo, để bỏ vùng chọn cũ ngay khi bắt đầu kéo khung
    const paint = () => {
      const c = toContent(mouse.x, mouse.y)
      const x = Math.max(0, Math.min(start.x, c.x)); const y = Math.max(0, Math.min(start.y, c.y))
      const w = Math.min(el.scrollWidth, Math.max(start.x, c.x)) - x; const h = Math.min(el.scrollHeight, Math.max(start.y, c.y)) - y
      const b = band.current
      if (b) { b.style.display = 'block'; b.style.left = `${x}px`; b.style.top = `${y}px`; b.style.width = `${w}px`; b.style.height = `${h}px` }
      const hit: string[] = []
      el.querySelectorAll<HTMLElement>('[data-key]').forEach((node) => {
        const n = node.getBoundingClientRect()
        const nx = (n.left - r.left) / s + el.scrollLeft; const ny = (n.top - r.top) / s + el.scrollTop
        const nw = n.width / s; const nh = n.height / s
        const inside = nx < x + w && nx + nw > x && ny < y + h && ny + nh > y
        const k = node.dataset.key!
        if (inside !== base.has(k)) hit.push(k)
      })
      const sig = hit.join()
      if (sig !== last) { last = sig; p.onBand(hit) }
    }
    const scroller = window.setInterval(() => {
      if (!active) return
      const m = 26
      let moved = false
      if (mouse.y < r.top + m) { el.scrollTop -= 18; moved = true } else if (mouse.y > r.bottom - m) { el.scrollTop += 18; moved = true }
      if (mouse.x < r.left + m) { el.scrollLeft -= 18; moved = true } else if (mouse.x > r.right - m) { el.scrollLeft += 18; moved = true }
      if (moved) paint()
    }, 40)
    const move = (m: MouseEvent) => {
      mouse = { x: m.clientX, y: m.clientY }
      if (!active && Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < 4) return
      active = true
      paint()
    }
    const stop = () => {
      clearInterval(scroller)
      document.removeEventListener('mousemove', move)
      document.removeEventListener('mouseup', up)
      if (band.current) band.current.style.display = 'none'
      stopBand.current = null
    }
    const up = () => { if (active) suppressClick.current = true; stop() }
    stopBand.current = stop
    document.addEventListener('mousemove', move)
    document.addEventListener('mouseup', up)
  }

  const cell = (e: Entry) => clsx(sel.has(keyOf(e)) && 'sel', focus === keyOf(e) && 'focus', dropOn === keyOf(e) && 'drop', cut.has(keyOf(e)) && 'cut')

  /** Phần kéo được: cả ô ở Biểu tượng và Danh sách; riêng ô Tên ở Chi tiết, như Windows, để cột khác dùng cho khung chọn. */
  const dragOf = (e: Entry) => (isItem(e) && renaming !== keyOf(e) ? p.itemDrag(e) : {})

  return (
    <div className={clsx('dv-list', dropOn === 'list' && 'drop')} ref={listRef}
      onMouseDown={startBand}
      onClickCapture={(e) => { if (suppressClick.current) { suppressClick.current = false; e.stopPropagation() } }}
      onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) p.onBlankClick() }}
      onContextMenu={p.onBlankMenu}
      {...p.listDrop}>
      {p.phone && (
        <div className="dv-cards" role="list">
          {entries.map((e) => {
            const key = keyOf(e)
            const f = e.kind === 'file' ? e.file : null
            const { onMouseDown: _md, ...ev } = p.rowEvents(e)
            const date = f ? fmtDay(f.updated_at) : e.kind === 'folder' ? fmtDay(e.date) : ''
            const where = searching ? p.whereOf(e) : ''
            return (
              <div key={key} data-key={key} role="listitem" className={clsx('dv-card', cell(e))} {...ev} {...p.itemDrop(e)}>
                {icon(e, 26)}
                <div className="dv-card-main">
                  {renaming === key ? p.renderRename(e) : <span className="dv-card-name">{e.name}</span>}
                  <span className="dv-card-meta">
                    {f ? <>
                      {fmtSize(f.filesize) && <span>{fmtSize(f.filesize)}</span>}
                      <span className={clsx('dv-state', STATE_TONE[f.state])}>{STATE_LABEL[f.state]}</span>
                    </> : <span>{kindLabel(e)}</span>}
                    {date && <span>{date}</span>}
                  </span>
                  {where && <span className="dv-card-where">{where}</span>}
                </div>
                {p.onItemMenu && (
                  <button type="button" className="dv-card-more" aria-label={`Thao tác với ${e.name}`} aria-haspopup="menu"
                    onClick={(ev2) => { ev2.stopPropagation(); p.onItemMenu!(ev2, e) }} onDoubleClick={(ev2) => ev2.stopPropagation()}><MoreHorizontal size={20} /></button>)}
              </div>)
          })}
        </div>)}
      {!p.phone && view === 'details' && (
        <table className="dv-table" style={{ width: tableWidth }}>
          <thead><tr onClick={(e) => e.stopPropagation()}>
            {cols.map((c) => (
              <th key={c.key} className={c.cls} style={{ width: widthOf(c) }} onClick={() => { if (Date.now() - resized.current > 200) p.onSort(c.key) }}>
                {c.label}{sort.key === c.key && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                <span className="dv-col-grip" onMouseDown={(ev) => startResize(ev, c)} onClick={(ev) => ev.stopPropagation()} />
              </th>))}
            <th className="dv-c-fill" />
          </tr></thead>
          <tbody>
            {entries.map((e) => {
              const key = keyOf(e)
              const f = e.kind === 'file' ? e.file : null
              const ev = p.rowEvents(e)
              const { onMouseDown, ...rest } = ev
              return (
                <tr key={key} data-key={key} className={cell(e)} {...rest} {...p.itemDrop(e)}>
                  <td title={altName(e, searching) ? `${e.name}\n${altName(e, searching)}` : e.name}>
                    <span className="dv-name" onMouseDown={onMouseDown} {...dragOf(e)}>{icon(e, 20)}{renaming === key ? p.renderRename(e) : <span className="dv-ellipsis">{e.name}{altName(e, searching) && <span className="dv-sub dv-alt">{altName(e, searching)}</span>}</span>}</span>
                  </td>
                  {searching && <td className="dv-sub" title={p.whereOf(e)}>{p.whereOf(e)}</td>}
                  <td className="dv-sub dv-c-date">{f ? fmtDate(f.updated_at) : e.kind === 'folder' ? fmtDate(e.date) : ''}</td>
                  <td className="dv-sub dv-c-kind">{kindLabel(e)}</td>
                  <td className="dv-sub">{f ? fmtSize(f.filesize) : ''}</td>
                  <td>{f && <span className={clsx('dv-state', STATE_TONE[f.state])} title={f.error || undefined}>{STATE_LABEL[f.state]}</span>}{(f?.ai_excluded || f?.ai_blocked_by) && <span className="bk-aioff" title="Trợ lý không dùng tài liệu này">Trợ lý không dùng{!f.ai_excluded && f.ai_blocked_by ? ` (${f.ai_blocked_by})` : ''}</span>}</td>
                  <td className="dv-c-fill" />
                </tr>)
            })}
          </tbody>
        </table>)}
      {!p.phone && view === 'icons' && (
        <div className="dv-grid">
          {entries.map((e) => (
            <div key={keyOf(e)} data-key={keyOf(e)} className={clsx('dv-cell', cell(e))} {...p.rowEvents(e)} {...p.itemDrop(e)} {...dragOf(e)}>
              {icon(e, 46)}
              {renaming === keyOf(e) ? p.renderRename(e) : <span className="dv-cell-name" title={searching ? `${e.name}\n${p.whereOf(e)}` : e.name}>{e.name}</span>}
              {altName(e, searching) && <span className="dv-sub dv-cell-alt" title={altName(e, searching)}>{altName(e, searching)}</span>}
              {e.kind === 'file' && <span className={clsx('dv-state', STATE_TONE[e.file.state])}>{STATE_LABEL[e.file.state]}</span>}{e.kind === 'file' && (e.file.ai_excluded || e.file.ai_blocked_by) && <span className="bk-aioff">Trợ lý không dùng{!e.file.ai_excluded && e.file.ai_blocked_by ? ` (${e.file.ai_blocked_by})` : ''}</span>}
            </div>))}
        </div>)}
      {!p.phone && view === 'list' && (
        <div className="dv-flow">
          {entries.map((e) => (
            <div key={keyOf(e)} data-key={keyOf(e)} className={clsx('dv-flow-item', cell(e))} title={searching ? `${e.name}\n${p.whereOf(e)}` : e.name} {...p.rowEvents(e)} {...p.itemDrop(e)} {...dragOf(e)}>
              {icon(e, 18)}
              {renaming === keyOf(e) ? p.renderRename(e) : <span className="dv-ellipsis">{e.name}{altName(e, searching) && <span className="dv-sub dv-alt">{altName(e, searching)}</span>}</span>}
            </div>))}
        </div>)}
      {!entries.length && <div className="dv-empty">{p.empty}</div>}
      <div className="dv-band" ref={band} />
    </div>)
}

/** Số mục trên một hàng (Biểu tượng) hoặc một cột (Danh sách), đo từ vị trí thật để phím mũi tên đi đúng. */
export function itemsPerLine(list: HTMLElement | null, view: ViewMode) {
  if (!list || view === 'details') return 1
  const nodes = list.querySelectorAll<HTMLElement>('[data-key]')
  if (!nodes.length) return 1
  let n = 0
  for (const node of nodes) {
    if (view === 'icons' ? node.offsetTop !== nodes[0].offsetTop : node.offsetLeft !== nodes[0].offsetLeft) break
    n++
  }
  return Math.max(1, n)
}
