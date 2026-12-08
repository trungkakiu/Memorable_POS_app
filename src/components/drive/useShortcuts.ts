// Phím tắt kiểu File Explorer. Không chạy khi đang gõ trong ô nhập, khi có hộp thoại đang mở, hoặc khi đang thao tác ở vùng khác của ứng dụng.
import { useEffect, useRef } from 'react'
import type { ViewMode } from './types'

export interface ShortcutHandlers {
  inTrash: boolean
  back: () => void; forward: () => void; up: () => void; refresh: () => void
  focusSearch: () => void; editAddress: () => void; togglePreview: () => void; setView: (v: ViewMode) => void
  undo: () => void; redo: () => void; newFolder: () => void
  selectAll: () => void; escape: () => void; openFocused: () => void; rename: () => void; remove: () => void; properties: () => void
  cut: () => string | null; copy: () => string | null
  paste: () => void; pasteFiles: (files: File[]) => void
  arrow: (key: 'Up' | 'Down' | 'Left' | 'Right', shift: boolean, ctrl: boolean) => void
  home: (shift: boolean) => void; end: (shift: boolean) => void; page: (dir: 1 | -1, shift: boolean) => void
  toggleFocused: () => void; typed: (text: string) => void; contextKey: () => void
}

export const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
/** Phím chỉ được xử lý khi người dùng đang ở Kho tệp: con trỏ nằm trong .dv hoặc chưa ở đâu cả. */
export const inExplorer = (t: EventTarget | null) => t === document.body || t === document.documentElement || (t instanceof HTMLElement && !!t.closest('.dv'))
const dialogOpen = () => !!document.querySelector('.modal-backdrop')
const hasTextSelection = () => { const s = window.getSelection(); return !!s && !s.isCollapsed && !!s.toString() }
const TYPE_RESET_MS = 800

export function useShortcuts(handlers: ShortcutHandlers) {
  const h = useRef(handlers)
  h.current = handlers

  useEffect(() => {
    let typedText = ''
    let typedAt = 0
    let pendingCopy: string | null = null
    let pasted = false

    const blocked = (e: Event) => dialogOpen() || isTyping(e.target) || !inExplorer(e.target)

    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || blocked(e)) return
      const a = h.current
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const done = (fn: () => void) => { e.preventDefault(); fn() }

      // Điều hướng và làm mới: dùng được cả trong Thùng rác
      if (e.altKey && !ctrl) {
        if (k === 'ArrowLeft') return done(a.back)
        if (k === 'ArrowRight') return done(a.forward)
        if (k === 'ArrowUp') return done(a.up)
        if (k === 'd') return done(a.editAddress)
        if (a.inTrash) return
        if (k === 'Enter') return done(a.properties)
        if (k === 'p') return done(a.togglePreview)
        return
      }
      if (k === 'F5') return done(a.refresh)
      if (k === 'Backspace' && !ctrl) return done(a.back)
      if (ctrl && !e.shiftKey && k === 'z') return done(a.undo)
      if (ctrl && (k === 'y' || (e.shiftKey && k === 'z'))) return done(a.redo)
      if (a.inTrash) return // Thùng rác tự xử lý phần còn lại

      if ((ctrl && !e.shiftKey && k === 'f') || k === 'F3') return done(a.focusSearch)
      if (ctrl && e.shiftKey) {
        if (k === 'n') return done(a.newFolder)
        // Shift đổi ký tự của phím số nên phải đọc mã phím
        if (e.code === 'Digit1') return done(() => a.setView('details'))
        if (e.code === 'Digit2') return done(() => a.setView('icons'))
        if (e.code === 'Digit3') return done(() => a.setView('list'))
      }
      if (ctrl && !e.shiftKey) {
        if (k === 'a') return done(a.selectAll)
        if (k === 'c' || k === 'x') {
          if (hasTextSelection()) return // đang bôi đen chữ ở khung xem trước
          pendingCopy = k === 'c' ? a.copy() : a.cut()
          window.setTimeout(() => { pendingCopy = null }, 100) // không để dính sang lần sao chép chữ về sau
          return // để trình duyệt phát sự kiện copy, ghi đè tệp cũ trong clipboard của máy
        }
        if (k === 'v') {
          pasted = false
          // Trình duyệt không phát sự kiện paste khi clipboard rỗng ở một số phiên bản
          window.setTimeout(() => { if (!pasted && !dialogOpen()) h.current.paste() }, 80)
          return
        }
      }
      if (k === 'Escape') return a.escape()
      if (k === 'F2') return done(a.rename)
      if (k === 'Delete') return done(a.remove)
      if (k === 'ContextMenu' || (k === 'F10' && e.shiftKey)) return done(a.contextKey)
      const onButton = e.target instanceof HTMLElement && !!e.target.closest('button,a,summary')
      if (k === 'Enter') { if (!onButton) done(a.openFocused); return }
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') return done(() => a.arrow(k.slice(5) as 'Up', e.shiftKey, ctrl))
      if (k === 'Home') return done(() => a.home(e.shiftKey))
      if (k === 'End') return done(() => a.end(e.shiftKey))
      if (k === 'PageDown') return done(() => a.page(1, e.shiftKey))
      if (k === 'PageUp') return done(() => a.page(-1, e.shiftKey))
      if (k === ' ' && ctrl) return done(a.toggleFocused)
      // Gõ chữ để nhảy tới mục theo tên
      if (e.key.length === 1 && !ctrl && !(k === ' ' && !typedText)) {
        if (onButton && k === ' ') return
        const now = Date.now()
        typedText = now - typedAt > TYPE_RESET_MS ? e.key : typedText + e.key
        typedAt = now
        e.preventDefault()
        a.typed(typedText)
      }
    }
    const copyEvent = (e: ClipboardEvent) => {
      if (pendingCopy === null) return
      e.clipboardData?.setData('text/plain', pendingCopy)
      e.preventDefault()
      pendingCopy = null
    }
    const paste = (e: ClipboardEvent) => {
      if (blocked(e) || h.current.inTrash) return
      pasted = true
      const files = Array.from(e.clipboardData?.files || [])
      e.preventDefault()
      if (files.length) h.current.pasteFiles(files)
      else h.current.paste()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('copy', copyEvent)
    window.addEventListener('cut', copyEvent)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('copy', copyEvent)
      window.removeEventListener('cut', copyEvent)
      window.removeEventListener('paste', paste)
    }
  }, [])
}
