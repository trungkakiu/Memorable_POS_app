// Chọn nhiều kiểu Windows: bấm, Ctrl, Shift, phím mũi tên. Điểm neo cố định để Shift mở rộng đúng dải.
import { useCallback, useEffect, useRef, useState } from 'react'

const EMPTY: ReadonlySet<string> = new Set()

export function useSelection(keys: string[]) {
  const [sel, setSel] = useState<ReadonlySet<string>>(EMPTY)
  const [focus, setFocus] = useState<string | null>(null)
  const anchor = useRef<string | null>(null)
  const latest = useRef({ keys, sel, focus })
  latest.current = { keys, sel, focus }

  // Mục đã biến mất (chuyển đi, xóa, đổi thư mục) thì tự bỏ chọn
  useEffect(() => {
    setSel((s) => {
      if (!s.size) return s
      const alive = new Set(keys)
      const next = new Set([...s].filter((k) => alive.has(k)))
      return next.size === s.size ? s : next
    })
  }, [keys])

  const clear = useCallback(() => { setSel(EMPTY); setFocus(null); anchor.current = null }, [])
  const one = useCallback((k: string) => { setSel(new Set([k])); setFocus(k); anchor.current = k }, [])
  const toggle = useCallback((k: string) => {
    setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
    setFocus(k); anchor.current = k
  }, [])
  const range = useCallback((k: string, add = false) => {
    const { keys: all, sel: cur } = latest.current
    const a = anchor.current && all.includes(anchor.current) ? anchor.current : k
    const i = all.indexOf(a); const j = all.indexOf(k)
    const part = all.slice(Math.min(i, j), Math.max(i, j) + 1)
    setSel(new Set(add ? [...cur, ...part] : part))
    setFocus(k); anchor.current = a
  }, [])
  const all = useCallback(() => { setSel(new Set(latest.current.keys)) }, [])
  const setMany = useCallback((list: string[]) => {
    setSel(new Set(list))
    if (list.length) { setFocus(list[list.length - 1]); anchor.current = list[0] }
  }, [])
  /** Đi tới vị trí tuyệt đối trong danh sách. Shift mở rộng, Ctrl chỉ dời ô đang đứng mà không đổi vùng chọn. */
  const moveTo = useCallback((index: number, o: { shift?: boolean; ctrl?: boolean } = {}) => {
    const { keys: list } = latest.current
    if (!list.length) return
    const k = list[Math.max(0, Math.min(list.length - 1, index))]
    if (o.shift) range(k, o.ctrl)
    else if (o.ctrl) setFocus(k)
    else one(k)
  }, [one, range])
  const moveBy = useCallback((delta: number, o: { shift?: boolean; ctrl?: boolean } = {}) => {
    const { keys: list, focus: f } = latest.current
    const i = f ? list.indexOf(f) : -1
    moveTo(i < 0 ? (delta > 0 ? 0 : list.length - 1) : i + delta, o)
  }, [moveTo])

  return { sel, focus, clear, one, toggle, range, all, setMany, moveTo, moveBy }
}
