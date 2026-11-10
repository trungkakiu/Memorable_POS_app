// Menu chuột phải dùng chung của Kho tệp: mở ở lớp trên cùng, không tràn màn hình, đúng vị trí khi có CSS zoom.
import { CSSProperties, ReactNode, Ref, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Check, ChevronRight } from 'lucide-react'
import { uiScale } from './common'

export interface MenuAction { label: string; icon?: ReactNode; shortcut?: string; danger?: boolean; disabled?: boolean; on?: boolean; children?: MenuItem[]; onClick?: () => void }
export type MenuItem = MenuAction | 'sep'
export interface MenuState { x: number; y: number; items: MenuItem[] }
const EDGE = 6

const canRun = (i: MenuItem | undefined): i is MenuAction => !!i && i !== 'sep' && !i.disabled

/** Bỏ mục rỗng và các đường kẻ thừa ở đầu, cuối hoặc nằm liền nhau. */
export function cleanMenu(items: (MenuItem | false | null | undefined)[]): MenuItem[] {
  const out: MenuItem[] = []
  for (const i of items) {
    if (!i) continue
    if (i === 'sep' && (!out.length || out[out.length - 1] === 'sep')) continue
    out.push(i)
  }
  if (out[out.length - 1] === 'sep') out.pop()
  return out
}

function Panel({ items, active, style, panelRef, onHover, onRun }: { items: MenuItem[]; active: number; style: CSSProperties; panelRef: Ref<HTMLDivElement>; onHover: (i: number, el: HTMLElement) => void; onRun: (i: number, el: HTMLElement) => void }) {
  return (
    <div className="dv-ctx" role="menu" ref={panelRef} style={style} onContextMenu={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
      {items.map((it, i) => (it === 'sep'
        ? <div key={`s${i}`} className="dv-ctx-sep" role="separator" />
        : (
          <button key={it.label} type="button" role="menuitem" data-i={i} disabled={it.disabled} aria-haspopup={it.children ? 'menu' : undefined} className={clsx(i === active && 'act', it.danger && 'danger')}
            onMouseEnter={(e) => onHover(i, e.currentTarget)} onClick={(e) => onRun(i, e.currentTarget)}>
            <span className="dv-ctx-ico">{it.on ? <Check size={15} /> : it.icon}</span>
            <span className="dv-ctx-label">{it.label}</span>
            {it.shortcut && <span className="dv-ctx-key">{it.shortcut}</span>}
            {it.children && <ChevronRight size={14} className="dv-ctx-more" />}
          </button>)))}
    </div>)
}

export default function ContextMenu({ x, y, items, onClose }: MenuState & { onClose: () => void }) {
  const scale = uiScale()
  const root = useRef<HTMLDivElement>(null)
  const sub = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x / scale, top: y / scale, ready: false })
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState<{ index: number; rect: DOMRect } | null>(null)
  const [subActive, setSubActive] = useState(-1)
  const [subPos, setSubPos] = useState<{ left: number; top: number } | null>(null)
  const subItems = open ? (items[open.index] as MenuAction).children || [] : []

  // Đo kích thước thật rồi mới dời vào trong màn hình. innerWidth và rect đều tính theo điểm ảnh màn hình.
  useLayoutEffect(() => {
    const r = root.current!.getBoundingClientRect()
    const dx = Math.max(0, r.right - window.innerWidth + EDGE)
    const dy = Math.max(0, r.bottom - window.innerHeight + EDGE)
    setPos({ left: Math.max(EDGE, x - dx) / scale, top: Math.max(EDGE, y - dy) / scale, ready: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y])
  useLayoutEffect(() => {
    if (!open || !sub.current) { setSubPos(null); return }
    const r = sub.current.getBoundingClientRect()
    const fitsRight = open.rect.right + r.width <= window.innerWidth - EDGE
    const left = fitsRight ? open.rect.right - 2 : Math.max(EDGE, open.rect.left - r.width + 2)
    const top = Math.max(EDGE, Math.min(open.rect.top - 5, window.innerHeight - r.height - EDGE))
    setSubPos({ left: left / scale, top: top / scale })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const latest = useRef({ items, active, open, subActive, subItems, onClose })
  latest.current = { items, active, open, subActive, subItems, onClose }

  const run = (it: MenuAction) => { onClose(); it.onClick?.() }
  const openSub = (index: number, el: HTMLElement) => { setOpen((o) => (o?.index === index ? o : { index, rect: el.getBoundingClientRect() })); setSubActive(-1) }

  useEffect(() => {
    const inside = (t: EventTarget | null) => t instanceof Node && (!!root.current?.contains(t) || !!sub.current?.contains(t))
    const close = (e: Event) => { if (!inside(e.target)) latest.current.onClose() }
    const closeAll = () => latest.current.onClose()
    const step = (list: MenuItem[], from: number, d: number) => {
      let i = from
      for (let n = 0; n < list.length; n++) {
        i = (i + d + list.length) % list.length
        if (canRun(list[i])) return i
      }
      return from
    }
    const key = (e: KeyboardEvent) => {
      const s = latest.current
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
      e.preventDefault(); e.stopImmediatePropagation()
      const inSub = !!s.open && s.subActive >= 0
      if (e.key === 'Escape') {
        if (s.open) { setOpen(null); setSubActive(-1) } else s.onClose()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const d = e.key === 'ArrowDown' ? 1 : -1
        if (inSub) setSubActive(step(s.subItems, s.subActive, d))
        else { setOpen(null); setActive(step(s.items, s.active < 0 && d < 0 ? 0 : s.active, d)) }
      } else if (e.key === 'ArrowLeft') {
        setOpen(null); setSubActive(-1)
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        const cur = inSub ? s.subItems[s.subActive] : s.items[s.active]
        if (!canRun(cur)) return
        if (cur.children && !inSub) {
          const el = root.current?.querySelector<HTMLElement>(`[data-i="${s.active}"]`)
          if (el) { setOpen({ index: s.active, rect: el.getBoundingClientRect() }); setSubActive(step(cur.children, -1, 1)) }
        } else if (e.key === 'Enter') { s.onClose(); cur.onClick?.() }
      } else s.onClose()
    }
    window.addEventListener('mousedown', close, true)
    window.addEventListener('wheel', close, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', closeAll)
    window.addEventListener('blur', closeAll)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('mousedown', close, true)
      window.removeEventListener('wheel', close, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', closeAll)
      window.removeEventListener('blur', closeAll)
      window.removeEventListener('keydown', key, true)
    }
  }, [])

  const maxHeight = (window.innerHeight - EDGE * 2) / scale
  return createPortal(
    <>
      <Panel items={items} active={active} panelRef={root} style={{ left: pos.left, top: pos.top, maxHeight, visibility: pos.ready ? 'visible' : 'hidden' }}
        onHover={(i, el) => { setActive(i); const it = items[i] as MenuAction; if (it.children && !it.disabled) openSub(i, el); else { setOpen(null); setSubActive(-1) } }}
        onRun={(i, el) => { const it = items[i] as MenuAction; if (it.children) openSub(i, el); else run(it) }} />
      {open && (
        <Panel items={subItems} active={subActive} panelRef={sub} style={{ left: subPos?.left ?? 0, top: subPos?.top ?? 0, maxHeight, visibility: subPos ? 'visible' : 'hidden' }}
          onHover={(i) => setSubActive(i)} onRun={(i) => run(subItems[i] as MenuAction)} />)}
    </>, document.body)
}
