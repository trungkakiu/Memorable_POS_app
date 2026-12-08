// Cây bên trái: Kho tri thức > Lĩnh vực > Thư mục, cuối cây là Thùng rác.
import { DragEvent, MouseEvent as ReactMouse, ReactNode } from 'react'
import clsx from 'clsx'
import { BotOff, ChevronDown, ChevronRight, Database, Folder, FolderOpen, Trash2 } from 'lucide-react'
import type { DropTarget } from './useDragDrop'
import type { Entry, FolderEntry, FolderNode, ItemEntry, Loc, SpaceNode, Target } from './types'
import { ROOT, TRASH, sameLoc } from './types'

interface Props {
  spaces: SpaceNode[]
  childrenOf: (spaceId: number, parentId: number | null) => FolderNode[]
  open: ReadonlySet<string>; loc: Loc; dropOn: string | null; cut: ReadonlySet<string>; renaming: string | null
  onToggle: (key: string) => void; onExpand: (key: string) => void; onGo: (l: Loc) => void; onMenu: (e: ReactMouse, entry: Entry | null, trash?: boolean) => void
  dropProps: (t: DropTarget) => { onDragOver: (e: DragEvent) => void; onDragLeave: (e: DragEvent) => void; onDrop: (e: DragEvent) => void }
  dragProps: (e: ItemEntry, solo?: boolean) => object
  renderRename: (e: Entry) => ReactNode
  canEdit: boolean
  /** Đang xem một kho cụ thể (không phải Kho chung): nhánh không còn tài liệu nào của kho đó thì hiện mờ */
  scoped?: boolean
  /** Lĩnh vực hoặc thư mục đã tắt khỏi trợ lý (chỉ Quản trị viên có): hiện biểu tượng nhỏ */
  aiOff?: (e: Entry) => boolean
}

export const folderEntry = (f: FolderNode): FolderEntry => ({ kind: 'folder', id: f.id, name: f.name, spaceId: f.space_id, parentId: f.parent_id })

export default function TreePane(p: Props) {
  const { open, loc, dropOn, renaming } = p

  const node = (key: string, entry: Entry, target: Target, name: string, kids: FolderNode[], indent: number, children: ReactNode, total?: number) => {
    const dim = !!p.scoped && total === 0
    const isOpen = open.has(key)
    const active = sameLoc(loc, target)
    const entryKey = `${entry.kind}:${entry.id}`
    return (
      <div key={key}>
        <div className={clsx('dv-node', active && 'on', dropOn === key && 'drop', p.cut.has(entryKey) && 'cut', dim && 'dim')} title={dim ? 'Chưa có tài liệu của kho này' : undefined} style={{ paddingLeft: indent }} onClick={() => p.onGo(target)} onContextMenu={(e) => p.onMenu(e, entry)}
          {...p.dropProps({ key, label: name, target, expand: kids.length && !isOpen ? () => p.onExpand(key) : undefined })}
          {...(entry.kind === 'folder' && p.canEdit && renaming !== `tree:${entryKey}` ? p.dragProps(entry, true) : {})}>
          <button className="dv-chev" style={{ visibility: kids.length ? 'visible' : 'hidden' }} aria-label={isOpen ? 'Thu gọn' : 'Mở rộng'} onClick={(e) => { e.stopPropagation(); p.onToggle(key) }}>{isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>
          {active ? <FolderOpen size={16} className="dv-folder" /> : <Folder size={16} className="dv-folder" />}
          {renaming === `tree:${entryKey}` ? p.renderRename(entry) : <span className="dv-node-name" title={name}>{name}</span>}
          {p.aiOff?.(entry) && <BotOff size={13} className="dv-aioff" aria-label="Trợ lý không dùng" />}
        </div>
        {isOpen && children}
      </div>)
  }
  const branch = (f: FolderNode, depth: number): ReactNode => {
    const kids = p.childrenOf(f.space_id, f.id)
    return node(`f${f.id}`, folderEntry(f), { spaceId: f.space_id, folderId: f.id }, f.name, kids, 4 + depth * 14, kids.map((k) => branch(k, depth + 1)), f.total_count)
  }
  const atRoot = sameLoc(loc, ROOT)
  return (
    <div className="dv-tree">
      <div className="dv-tree-scroll">
        <div className={clsx('dv-node', atRoot && 'on')} onClick={() => p.onGo(ROOT)} onContextMenu={(e) => p.onMenu(e, null)}>
          <span className="dv-chev" /><Database size={16} className="dv-folder" /><span className="dv-node-name">Kho tri thức</span>
        </div>
        {p.spaces.map((s) => {
          const kids = p.childrenOf(s.id, null)
          return node(`s${s.id}`, { kind: 'space', id: s.id, name: s.name }, { spaceId: s.id, folderId: null }, s.name, kids, 18, kids.map((k) => branch(k, 2)), s.total_count)
        })}
      </div>
      {p.canEdit && <div className={clsx('dv-node dv-node-trash', loc.trash && 'on', dropOn === 'trash' && 'drop')} onClick={() => p.onGo(TRASH)} onContextMenu={(e) => p.onMenu(e, null, true)}
        {...p.dropProps({ key: 'trash', label: 'Thùng rác', target: null, trash: true })}>
        <span className="dv-chev" /><Trash2 size={16} className="dv-file" /><span className="dv-node-name">Thùng rác</span>
      </div>}
    </div>)
}
