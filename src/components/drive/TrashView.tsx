// Thùng rác: xem các mục đã xóa và khôi phục. Không có xóa vĩnh viễn.
import { MouseEvent as ReactMouse, useCallback, useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { Folder, RotateCcw } from 'lucide-react'
import { get } from '../../lib/api'
import ContextMenu, { MenuState } from './ContextMenu'
import { FileIcon, fmtDate, fmtSize, friendly } from './common'
import type { TrashEntry } from './types'
import { keyOf } from './types'
import { useSelection } from './useSelection'
import { inExplorer, isTyping } from './useShortcuts'

interface Props { refreshSignal: number; writable: boolean; onRestore: (items: { kind: 'file' | 'folder'; id: number }[]) => Promise<boolean> }

export default function TrashView({ refreshSignal, writable, onRestore }: Props) {
  const [rows, setRows] = useState<TrashEntry[] | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState<MenuState | null>(null)
  const keys = useMemo(() => (rows || []).map(keyOf), [rows])
  const s = useSelection(keys)

  const load = useCallback(async () => {
    try {
      const r = await get<{ entries: TrashEntry[]; truncated: boolean }>('/drive/trash')
      setRows(r.entries); setTruncated(r.truncated); setError('')
    } catch (e) { setRows([]); setError(friendly(e, 'Chưa mở được Thùng rác. Hãy thử lại sau.')) }
  }, [])
  useEffect(() => { void load() }, [load, refreshSignal])

  const picked = (rows || []).filter((r) => s.sel.has(keyOf(r)))
  const restore = async (list: TrashEntry[]) => { if (await onRestore(list.map((r) => ({ kind: r.kind, id: r.id })))) await load() }
  const total = picked.reduce((a, r) => a + (r.filesize || 0), 0)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('.modal-backdrop') || isTyping(e.target) || !inExplorer(e.target)) return
      const ctrl = e.ctrlKey || e.metaKey
      const done = (fn: () => void) => { e.preventDefault(); fn() }
      if (ctrl && e.key.toLowerCase() === 'a') return done(s.all)
      if (e.key === 'Escape') return s.clear()
      if (e.altKey) return
      if (e.key === 'ArrowDown') return done(() => s.moveBy(1, { shift: e.shiftKey, ctrl }))
      if (e.key === 'ArrowUp') return done(() => s.moveBy(-1, { shift: e.shiftKey, ctrl }))
      if (e.key === 'Home') return done(() => s.moveTo(0, { shift: e.shiftKey }))
      if (e.key === 'End') return done(() => s.moveTo(keys.length - 1, { shift: e.shiftKey }))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [s.all, s.clear, s.moveBy, s.moveTo, keys.length])

  const openMenu = (ev: ReactMouse, r: TrashEntry) => {
    ev.preventDefault(); ev.stopPropagation()
    const list = s.sel.has(keyOf(r)) ? picked : [r]
    if (!s.sel.has(keyOf(r))) s.one(keyOf(r))
    if (!writable) return
    setMenu({ x: ev.clientX, y: ev.clientY, items: [{ label: list.length > 1 ? `Khôi phục ${list.length} mục` : 'Khôi phục', icon: <RotateCcw size={15} />, onClick: () => void restore(list) }] })
  }

  return (
    <div className="dv-trash">
      <div className="dv-trash-bar">
        <span className="text-muted">Mục đã xóa được giữ ở đây, bạn có thể đưa về chỗ cũ bất cứ lúc nào.</span>
        {writable && <button className="btn sm" disabled={!picked.length} onClick={() => void restore(picked)}><RotateCcw size={15} />Khôi phục{picked.length > 1 ? ` ${picked.length} mục` : ''}</button>}
      </div>
      {error && <div className="dv-error">{error}</div>}
      <div className="dv-list" onClick={() => s.clear()}>
        <table className="dv-table dv-table-fluid">
          <thead><tr><th style={{ width: '38%' }}>Tên</th><th style={{ width: '32%' }}>Vị trí cũ</th><th style={{ width: '18%' }}>Ngày xóa</th><th style={{ width: '12%' }}>Cỡ</th></tr></thead>
          <tbody>
            {(rows || []).map((r) => {
              const k = keyOf(r)
              return (
                <tr key={k} data-key={k} className={clsx(s.sel.has(k) && 'sel', s.focus === k && 'focus')} onContextMenu={(e) => openMenu(e, r)}
                  onClick={(e) => { e.stopPropagation(); if (e.ctrlKey || e.metaKey) s.toggle(k); else if (e.shiftKey) s.range(k); else s.one(k) }}>
                  <td title={r.name}><span className="dv-name">{r.kind === 'file' ? <FileIcon name={r.name} size={20} className="dv-file" /> : <Folder size={20} className="dv-folder" />}<span className="dv-ellipsis">{r.name}</span></span></td>
                  <td className="dv-sub" title={r.original_path}>{r.original_path || r.space_name}</td>
                  <td className="dv-sub">{fmtDate(r.deleted_at)}</td>
                  <td className="dv-sub">{r.kind === 'folder' ? `${r.file_count} tệp` : fmtSize(r.filesize)}</td>
                </tr>)
            })}
          </tbody>
        </table>
        {rows && !rows.length && !error && <div className="dv-empty">Thùng rác trống.</div>}
        {!rows && <div className="dv-empty">Đang mở Thùng rác...</div>}
      </div>
      <div className="dv-status">
        <span>{rows?.length ?? 0} mục</span>
        {picked.length > 0 && <span>Đã chọn {picked.length} mục{total ? `, ${fmtSize(total)}` : ''}</span>}
        {truncated && <span>Chỉ hiện các mục mới nhất</span>}
      </div>
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
    </div>)
}
