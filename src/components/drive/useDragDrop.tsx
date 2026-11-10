// Kéo thả trong Kho tệp: mục trong kho vào thư mục, nút cây, đường dẫn, Thùng rác; tệp từ máy tính vào danh sách hoặc thư mục.
import { DragEvent, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { uiScale } from './common'
import { wouldNest } from './entries'
import type { FolderNode, ItemEntry, Target } from './types'

const DRAG = 'application/x-memorable-drive'
const EXPAND_MS = 700
// Ảnh kéo của trình duyệt không đổi được giữa chừng; dùng ảnh trong suốt và nhãn riêng để nhãn đổi theo phím Ctrl và nơi thả
const BLANK = new Image()
BLANK.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export interface DropTarget { key: string; label: string; target: Target | null; trash?: boolean; expand?: () => void }
interface Options {
  writable: boolean
  folderById: Map<number, FolderNode>
  /** Các mục sẽ được kéo khi bắt đầu kéo từ mục này. */
  dragSet: (e: ItemEntry, solo: boolean) => ItemEntry[]
  onMove: (items: ItemEntry[], target: Target) => void
  onCopy: (items: ItemEntry[], target: Target) => void
  onTrash: (items: ItemEntry[]) => void
  onFiles: (dt: DataTransfer, target: Target | null) => void
}

const leaving = (e: DragEvent) => !(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))

export function useDragDrop(options: Options) {
  const o = useRef(options)
  o.current = options
  const [dropOn, setDropOn] = useState<string | null>(null)
  const drag = useRef<ItemEntry[] | null>(null)
  const tag = useRef<HTMLDivElement>(null)
  const hover = useRef<{ key: string; timer: number } | null>(null)

  const stopHover = useCallback(() => { if (hover.current) { clearTimeout(hover.current.timer); hover.current = null } }, [])
  const hideTag = () => { if (tag.current) tag.current.style.display = 'none' }

  useEffect(() => {
    // Chạy ở pha bắt để đặt nhãn mặc định trước, rồi đích thả đè nhãn cụ thể
    const over = (e: globalThis.DragEvent) => {
      const items = drag.current; const el = tag.current
      if (!items || !el) return
      const s = uiScale()
      el.style.display = 'block'
      el.style.left = `${e.clientX / s + 14}px`
      el.style.top = `${e.clientY / s + 18}px`
      el.textContent = `${e.ctrlKey ? 'Sao chép' : 'Di chuyển'} ${items.length} mục`
    }
    const end = () => { drag.current = null; hideTag(); setDropOn(null); stopHover() }
    window.addEventListener('dragover', over, true)
    window.addEventListener('drop', hideTag, true)
    window.addEventListener('dragend', end)
    return () => {
      window.removeEventListener('dragover', over, true)
      window.removeEventListener('drop', hideTag, true)
      window.removeEventListener('dragend', end)
      stopHover()
    }
  }, [stopHover])

  /** Không cho thả vào chính nó hoặc con của nó; chuyển vào đúng chỗ đang ở thì không làm gì. */
  function allowed(t: DropTarget, ctrl: boolean) {
    const items = drag.current
    if (!items) return false
    if (t.trash) return true
    if (!t.target) return false
    if (wouldNest(items, t.target.folderId, (id) => o.current.folderById.get(id)?.parent_id)) return false
    if (ctrl) return true
    const { spaceId, folderId } = t.target
    return !items.every((i) => i.spaceId === spaceId && i.parentId === folderId)
  }

  /** Thuộc tính gắn lên phần tử kéo được. `solo`: chỉ kéo đúng mục này (nút cây), không theo vùng chọn. */
  const dragProps = (e: ItemEntry, solo = false) => ({
    draggable: true,
    onDragStart: (ev: DragEvent) => {
      ev.stopPropagation()
      const items = o.current.dragSet(e, solo)
      if (!items.length) { ev.preventDefault(); return }
      drag.current = items
      ev.dataTransfer.effectAllowed = 'copyMove'
      ev.dataTransfer.setData(DRAG, String(items.length))
      ev.dataTransfer.setDragImage(BLANK, 0, 0)
    },
  })

  /** Thuộc tính gắn lên nơi nhận thả. */
  const dropProps = (t: DropTarget) => ({
    // Theo chuẩn HTML, nơi nhận thả phải chấp nhận ngay từ lúc con trỏ vừa vào, không chỉ khi con trỏ đang di chuyển bên trên
    onDragEnter: (e: DragEvent) => {
      const types = e.dataTransfer.types
      if (types.includes(DRAG) ? allowed(t, e.ctrlKey) : types.includes('Files') && o.current.writable && t.target) { e.preventDefault(); e.stopPropagation() }
    },
    onDragOver: (e: DragEvent) => {
      const types = e.dataTransfer.types
      if (types.includes(DRAG)) {
        e.stopPropagation() // đích con không nhận thì cũng không rơi xuống danh sách phía dưới
        if (!allowed(t, e.ctrlKey)) {
          e.dataTransfer.dropEffect = 'none'
          setDropOn((k) => (k === t.key ? null : k))
          if (tag.current && t.target) tag.current.textContent = 'Không thả vào đây được'
          return
        }
        e.preventDefault()
        e.dataTransfer.dropEffect = e.ctrlKey && !t.trash ? 'copy' : 'move'
        const n = drag.current?.length ?? 0
        if (tag.current) tag.current.textContent = t.trash ? `Xóa ${n} mục` : `${e.ctrlKey ? 'Sao chép' : 'Di chuyển'} ${n} mục vào ${t.label}`
      } else if (types.includes('Files') && o.current.writable && t.target) {
        e.preventDefault(); e.stopPropagation()
        e.dataTransfer.dropEffect = 'copy'
      } else return
      setDropOn(t.key)
      if (t.expand && hover.current?.key !== t.key) {
        stopHover()
        const expand = t.expand
        hover.current = { key: t.key, timer: window.setTimeout(expand, EXPAND_MS) }
      }
    },
    onDragLeave: (e: DragEvent) => {
      if (!leaving(e)) return
      setDropOn((k) => (k === t.key ? null : k))
      if (hover.current?.key === t.key) stopHover()
    },
    onDrop: (e: DragEvent) => {
      const types = e.dataTransfer.types
      if (!types.includes(DRAG) && !types.includes('Files')) return
      e.preventDefault(); e.stopPropagation()
      setDropOn(null); stopHover()
      if (types.includes(DRAG)) {
        const items = drag.current
        const ok = allowed(t, e.ctrlKey)
        drag.current = null
        if (!items || !ok) return
        if (t.trash) o.current.onTrash(items)
        else if (e.ctrlKey) o.current.onCopy(items, t.target!)
        else o.current.onMove(items, t.target!)
      } else o.current.onFiles(e.dataTransfer, t.target)
    },
  })

  const dragLayer = createPortal(<div ref={tag} className="dv-drag-tag" style={{ display: 'none' }} />, document.body)
  return { dropOn, dragProps, dropProps, dragLayer }
}
