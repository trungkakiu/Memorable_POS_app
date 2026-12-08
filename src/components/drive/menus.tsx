// Nội dung menu chuột phải theo ngữ cảnh: một mục, nhiều mục, nút cây, vùng trống.
import { Bot, BotOff, ArrowDown, ArrowUp, ClipboardPaste, Copy, Download, Eye, ExternalLink, FolderOpen, FolderPlus, Info, LayoutGrid, Link2, List, Pencil, RefreshCw, Rows3, Scissors, Trash2, Upload } from 'lucide-react'
import { MenuItem, cleanMenu } from './ContextMenu'
import type { Entry, FileEntry, ItemEntry, Sort, SortKey, Target, ViewMode } from './types'
import { isItem, targetOf } from './types'

export interface MenuActs {
  writable: boolean; canUpload: boolean; canPaste: boolean; searching: boolean; view: ViewMode; sort: Sort
  editable: (e: Entry) => boolean
  open: (e: Entry) => void; preview: (e: Entry) => void; openContaining: (e: Entry) => void
  download: (list: ItemEntry[]) => void; cut: (list: ItemEntry[]) => void; copy: (list: ItemEntry[]) => void
  paste: (t?: Target) => void; rename: (e: Entry, inTree: boolean) => void; remove: (list: ItemEntry[]) => void
  copyPath: (e: Entry) => void; properties: (list: Entry[]) => void
  newFolder: (t?: Target) => void; upload: (t?: Target) => void; refresh: () => void
  /** Tắt / bật lại tài liệu cho trợ lý (chỉ Quản trị viên). Không có thì menu không hiện mục này. */
  aiToggle?: (files: FileEntry[], on: boolean) => void
  /** Tắt / bật trợ lý cho cả một lĩnh vực hoặc thư mục (chỉ Quản trị viên) */
  aiGroup?: { isOff: (e: Entry) => boolean; toggle: (e: Entry, on: boolean) => void }
  selectAll: () => void; setView: (v: ViewMode) => void; setSort: (s: Sort) => void
}

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Tên' }, { key: 'date', label: 'Ngày sửa' }, { key: 'kind', label: 'Loại' }, { key: 'size', label: 'Cỡ' }, { key: 'state', label: 'Trạng thái' },
]

export function itemMenu(list: Entry[], a: MenuActs, inTree = false): MenuItem[] {
  const single = list.length === 1 ? list[0] : null
  const items = list.filter(isItem)
  const allEditable = items.length > 0 && items.length === list.length && items.every(a.editable)
  const into = single ? targetOf(single) : null
  const isFile = single?.kind === 'file'
  const att = isFile && single.kind === 'file' ? single.file.attachment_id : null
  const files = list.filter((e): e is FileEntry => e.kind === 'file')
  const anyOn = files.some((f) => !f.file.ai_excluded); const anyOff = files.some((f) => f.file.ai_excluded)
  return cleanMenu([
    single && { label: 'Mở', shortcut: inTree ? undefined : 'Enter', icon: <FolderOpen size={15} />, onClick: () => a.open(single) },
    isFile && { label: 'Xem trước', icon: <Eye size={15} />, disabled: !att, onClick: () => a.preview(single!) },
    a.searching && single && isItem(single) && !inTree && { label: 'Mở vị trí chứa tệp', icon: <ExternalLink size={15} />, onClick: () => a.openContaining(single) },
    items.length === list.length && { label: list.length > 1 ? `Tải về ${list.length} mục` : 'Tải về', icon: <Download size={15} />, onClick: () => a.download(items) },
    a.aiGroup && single && (single.kind === 'space' || single.kind === 'folder') && (a.aiGroup.isOff(single)
      ? { label: `Bật lại cho trợ lý (cả ${single.kind === 'space' ? 'lĩnh vực' : 'thư mục'})`, icon: <Bot size={15} />, onClick: () => a.aiGroup!.toggle(single, true) }
      : { label: `Tắt khỏi trợ lý (cả ${single.kind === 'space' ? 'lĩnh vực' : 'thư mục'})`, icon: <BotOff size={15} />, onClick: () => a.aiGroup!.toggle(single, false) }),
    a.aiToggle && files.length > 0 && anyOn && { label: files.length > 1 ? `Tắt khỏi trợ lý (${files.length} tệp)` : 'Tắt khỏi trợ lý', icon: <BotOff size={15} />, onClick: () => a.aiToggle!(files.filter((f) => !f.file.ai_excluded), false) },
    a.aiToggle && files.length > 0 && anyOff && { label: files.length > 1 ? 'Bật lại cho trợ lý' : 'Bật lại cho trợ lý', icon: <Bot size={15} />, onClick: () => a.aiToggle!(files.filter((f) => f.file.ai_excluded), true) },
    'sep',
    allEditable && { label: 'Cắt', shortcut: inTree ? undefined : 'Ctrl+X', icon: <Scissors size={15} />, onClick: () => a.cut(items) },
    a.writable && items.length === list.length && { label: 'Sao chép', shortcut: inTree ? undefined : 'Ctrl+C', icon: <Copy size={15} />, onClick: () => a.copy(items) },
    a.writable && into && { label: 'Dán vào đây', shortcut: inTree ? undefined : 'Ctrl+V', icon: <ClipboardPaste size={15} />, disabled: !a.canPaste, onClick: () => a.paste(into) },
    'sep',
    a.writable && into && inTree && { label: 'Thư mục mới', icon: <FolderPlus size={15} />, onClick: () => a.newFolder(into) },
    a.canUpload && single?.kind === 'space' && { label: 'Tải lên', icon: <Upload size={15} />, onClick: () => a.upload(into!) },
    single && a.editable(single) && { label: 'Đổi tên', shortcut: inTree ? undefined : 'F2', icon: <Pencil size={15} />, onClick: () => a.rename(single, inTree) },
    allEditable && { label: list.length > 1 ? `Xóa ${list.length} mục` : 'Xóa', shortcut: inTree ? undefined : 'Delete', danger: true, icon: <Trash2 size={15} />, onClick: () => a.remove(items) },
    'sep',
    single && { label: 'Sao chép đường dẫn', icon: <Link2 size={15} />, onClick: () => a.copyPath(single) },
    { label: 'Thuộc tính', shortcut: inTree ? undefined : 'Alt+Enter', icon: <Info size={15} />, onClick: () => a.properties(list) },
  ])
}

/** Hai menu con Xem và Sắp xếp theo dùng chung cho vùng trống. */
function viewItems(a: MenuActs): MenuItem[] {
  return [
    { label: 'Xem', icon: <LayoutGrid size={15} />, children: [
      { label: 'Chi tiết', shortcut: 'Ctrl+Shift+1', on: a.view === 'details', onClick: () => a.setView('details') },
      { label: 'Biểu tượng lớn', shortcut: 'Ctrl+Shift+2', on: a.view === 'icons', onClick: () => a.setView('icons') },
      { label: 'Danh sách', shortcut: 'Ctrl+Shift+3', on: a.view === 'list', onClick: () => a.setView('list') },
    ] },
    { label: 'Sắp xếp theo', icon: <Rows3 size={15} />, children: cleanMenu([
      ...[...(a.searching ? [{ key: 'where' as SortKey, label: 'Vị trí' }] : []), ...SORTS].map((s) => ({ label: s.label, on: a.sort.key === s.key, onClick: () => a.setSort({ key: s.key, dir: a.sort.dir }) })),
      'sep',
      { label: 'Tăng dần', icon: <ArrowUp size={15} />, on: a.sort.dir === 1, onClick: () => a.setSort({ ...a.sort, dir: 1 }) },
      { label: 'Giảm dần', icon: <ArrowDown size={15} />, on: a.sort.dir === -1, onClick: () => a.setSort({ ...a.sort, dir: -1 }) },
    ]) },
  ]
}

export function blankMenu(a: MenuActs, inSpace: boolean): MenuItem[] {
  const canAdd = a.writable && inSpace && !a.searching
  return cleanMenu([
    canAdd && { label: 'Thư mục mới', shortcut: 'Ctrl+Shift+N', icon: <FolderPlus size={15} />, onClick: () => a.newFolder() },
    a.canUpload && inSpace && !a.searching && { label: 'Tải lên', icon: <Upload size={15} />, onClick: () => a.upload() },
    canAdd && { label: 'Dán', shortcut: 'Ctrl+V', icon: <ClipboardPaste size={15} />, disabled: !a.canPaste, onClick: () => a.paste() },
    'sep',
    { label: 'Chọn tất cả', shortcut: 'Ctrl+A', icon: <List size={15} />, onClick: a.selectAll },
    { label: 'Làm mới', shortcut: 'F5', icon: <RefreshCw size={15} />, onClick: a.refresh },
    'sep',
    ...viewItems(a),
  ])
}
