// Kho tệp: quản lý tệp tải lên theo kiểu File Explorer của Windows. Cây Lĩnh vực > Thư mục > Tệp.
// Mọi tệp đi qua một cửa: chọn hoặc kéo thả -> khai báo (loại dữ liệu, mức nhạy cảm) -> gửi -> theo dõi trạng thái.
// Trang này chỉ ghép các phần lại; chi tiết nằm trong components/drive.
import { DragEvent, MouseEvent as ReactMouse, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowLeft, ArrowRight, ArrowUp, ClipboardPaste, Copy, Eye, FilePlus, Files, FolderOpen, FolderPlus, FolderTree, LayoutGrid, List, Lock, RefreshCw, Rows3, Scissors, Search, Siren, Trash2, Upload, X } from 'lucide-react'
import { LocalFile, download, fromBrowserFile, get, pickLocalFiles, post, useGet } from '../lib/api'
import { can } from '../lib/permissions'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { bulkWithConfirm } from '../lib/bulkItems'
import { toggleAiGroup, type AiScopeOverview } from '../lib/aiScope'
import { Modal, MoreMenu } from '../components/ui'
import PageHead from '../components/layout/PageHead'
import { PreviewModal } from '../components/FileViewer'
import AddressBar, { Crumb } from '../components/drive/AddressBar'
import ConfirmDialog from '../components/drive/ConfirmDialog'
import ContextMenu, { MenuState } from '../components/drive/ContextMenu'
import ItemList, { itemsPerLine } from '../components/drive/ItemList'
import PreviewPane from '../components/drive/PreviewPane'
import PropertiesDialog, { PropsTarget } from '../components/drive/PropertiesDialog'
import TrashView from '../components/drive/TrashView'
import TreePane from '../components/drive/TreePane'
import UploadHub from '../components/upload/UploadHub'
import BusinessList from '../components/business/BusinessList'
import { copyText, fmtSize, friendly, loadPref, savePref, usePhone } from '../components/drive/common'
import { collectDropped } from '../components/drive/dropFiles'
import type { Kho } from '../components/knowledge/kho'
import { fileName, matchTyped, resolvePath, sortEntries, wouldNest } from '../components/drive/entries'
import { MenuActs, blankMenu, itemMenu } from '../components/drive/menus'
import type { Entry, FileEntry, FolderNode, ItemEntry, Listing, Loc, Manifest, Notice, SearchResult, Sort, SortKey, SpaceNode, Target, ViewMode } from '../components/drive/types'
import { ROOT, TRASH, isItem, isLive, keyOf, refOf, sameLoc, targetOf } from '../components/drive/types'
import { useDragDrop } from '../components/drive/useDragDrop'
import { useOps } from '../components/drive/useOps'
import { useSelection } from '../components/drive/useSelection'
import { useShortcuts } from '../components/drive/useShortcuts'
import { MAX_ZIP_BYTES, ZipCancelled, buildZip, saveBlob } from '../components/drive/zip'

const ATTENTION = ['confirm', 'unreadable', 'error']
const NO_KEYS: ReadonlySet<string> = new Set()
const SEARCH_DEBOUNCE_MS = 300

interface Clip { mode: 'cut' | 'copy'; items: ItemEntry[] }
interface Incoming { files: LocalFile[]; subPaths?: string[][]; target: Target }

function RenameInput({ value, onDone }: { value: string; onDone: (next: string | null) => void }) {
  const finished = useRef(false)
  const finish = (v: string | null) => { if (!finished.current) { finished.current = true; onDone(v) } }
  return (
    <input autoFocus className="dv-rename" defaultValue={value} onFocus={(e) => e.target.select()} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}
      onBlur={(e) => finish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') finish(e.currentTarget.value); if (e.key === 'Escape') finish(null) }} />)
}

/** `kho`: kho đang chọn ở trang Kho tri thức (máy chủ chỉ trả tài liệu thuộc kho đó); 'all' hoặc bỏ trống là Kho chung. Cây thư mục chỉ có ở Kho chung, Nghiệp vụ và Tài liệu / Bài viết. */
export default function Drive({ kho = 'all' }: { kho?: Kho }) {
  const apiScope = kho === 'business' ? 'kho_business' : kho === 'document' ? 'kho_document' : undefined
  const hubStart = kho === 'document' ? ('document' as const) : undefined // Nghiệp vụ gồm nhiều loại: để người dùng chọn trong hộp tải lên
  const nav = useNavigate()
  const role = useAuth((s) => s.user?.role)
  const phone = usePhone()
  // Sắp xếp (thư mục mới, đổi tên, chuyển, chép, xóa, thùng rác): chỉ quản trị. Tải lên: mọi vai trò có quyền upload, kể cả Giám đốc
  // (Giám đốc xem cây nhưng không sửa; tệp tải lên vào lĩnh vực đang mở, quản trị xếp thư mục khi duyệt).
  const writable = can(role, 'admin')
  // Quản trị viên: lĩnh vực / thư mục đã tắt khỏi trợ lý (hiện biểu tượng ở cây, menu chuột phải đổi được)
  const aiScope = useGet<AiScopeOverview>('/ai-scope', {}, writable)
  const aiOffGroup = (e: Entry) => !!aiScope.data && (e.kind === 'space' ? aiScope.data.off_spaces.some((s) => s.id === e.id) : e.kind === 'folder' ? aiScope.data.off_folders.some((f) => f.id === e.id) : false)
  const uploader = can(role, 'upload')
  const [spaces, setSpaces] = useState<SpaceNode[]>([])
  const [folders, setFolders] = useState<FolderNode[]>([])
  const [loc, setLoc] = useState<Loc>(ROOT)
  const [listing, setListing] = useState<Listing | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [back, setBack] = useState<Loc[]>([])
  const [fwd, setFwd] = useState<Loc[]>([])
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(['root']))
  const [renaming, setRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [view, setViewState] = useState<ViewMode>(() => loadPref('view', 'details'))
  const [previewOn, setPreviewOn] = useState<boolean>(() => loadPref('preview', false))
  const [sort, setSortState] = useState<Sort>(() => loadPref('sort', { key: 'name', dir: 1 }))
  const [q, setQ] = useState('')
  const [found, setFound] = useState<SearchResult | null>(null)
  const [findBusy, setFindBusy] = useState(false)
  const [findErr, setFindErr] = useState('')
  const [attentionOnly, setAttentionOnly] = useState(false)
  const [incoming, setIncoming] = useState<Incoming | null>(null)
  const [hub, setHub] = useState<Target | null>(null)
  const [confirming, setConfirming] = useState<number | null>(null)
  const [clip, setClip] = useState<Clip | null>(null)
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [editSignal, setEditSignal] = useState(0)
  const [pending, setPending] = useState<string[] | null>(null) // chọn các mục này khi chúng xuất hiện trong danh sách
  const [props, setProps] = useState<PropsTarget | null>(null)
  const [previewing, setPreviewing] = useState<FileEntry | null>(null)
  const [treeOpen, setTreeOpen] = useState(false) // điện thoại: cây thư mục mở dạng ngăn kéo khi bấm nút
  const [findOpen, setFindOpen] = useState(false) // điện thoại: ô tìm thu gọn thành biểu tượng
  const [zip, setZip] = useState<{ pct: number; label: string } | null>(null)
  const zipCancel = useRef(false)
  const seq = useRef(0)
  const box = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const refocus = () => box.current?.focus({ preventScroll: true })

  // ---- Tải dữ liệu
  const loadTree = useCallback(async () => {
    const t = await get<{ spaces: SpaceNode[]; folders: FolderNode[] }>('/drive/tree', { scope: apiScope })
    setSpaces(t.spaces); setFolders(t.folders)
  }, [apiScope])
  const loadList = useCallback(async () => {
    if (loc.spaceId === null) { setListing(null); return }
    const id = ++seq.current
    const r = await get<Listing>('/drive/files', { space_id: loc.spaceId, folder_id: loc.folderId ?? undefined, scope: apiScope })
    if (id === seq.current) setListing(r)
  }, [loc, apiScope])
  const reload = useCallback(async () => {
    try {
      setError('')
      await Promise.all([loadTree(), loadList()])
      setRefreshSignal((n) => n + 1)
    } catch (e) { setError(friendly(e, 'Chưa tải được dữ liệu. Hãy thử làm mới lại (F5).')) }
  }, [loadTree, loadList])
  useEffect(() => { void reload() }, [reload])

  const searching = q.trim() !== '' && !loc.trash
  // Tìm cả thư mục con như Windows, gọi máy chủ sau khi ngừng gõ
  useEffect(() => {
    const kw = q.trim()
    if (!kw || loc.trash) { setFound(null); setFindErr(''); setFindBusy(false); return }
    let on = true
    setFindBusy(true)
    const t = setTimeout(async () => {
      try {
        const r = await get<SearchResult>('/drive/search', { q: kw, space_id: loc.spaceId ?? undefined, folder_id: loc.folderId ?? undefined, scope: apiScope })
        if (on) { setFound(r); setFindErr('') }
      } catch (e) {
        if (on) { setFound({ folders: [], files: [], truncated: false }); setFindErr(friendly(e, 'Chưa tìm được lúc này. Hãy thử lại sau.')) }
      } finally { if (on) setFindBusy(false) }
    }, SEARCH_DEBOUNCE_MS)
    return () => { on = false; clearTimeout(t) }
  }, [q, loc.spaceId, loc.folderId, loc.trash, refreshSignal, apiScope])

  // Còn tệp đang xử lý thì tự cập nhật trạng thái
  const busy = !!listing?.files.some((f) => f.state === 'saved' || f.state === 'reading')
  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => { void loadList().catch(() => undefined) }, 4000)
    return () => clearInterval(t)
  }, [busy, loadList])

  // ---- Cây thư mục
  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders])
  const spaceById = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces])
  const childMap = useMemo(() => {
    const m = new Map<string, FolderNode[]>()
    for (const f of folders) { const k = `${f.space_id}:${f.parent_id ?? 0}`; m.set(k, [...(m.get(k) || []), f]) }
    return m
  }, [folders])
  const childrenOf = useCallback((spaceId: number, parentId: number | null) => childMap.get(`${spaceId}:${parentId ?? 0}`) || [], [childMap])
  const namesOf = useCallback((spaceId: number | null, folderId: number | null) => {
    const out: string[] = []
    let cur = folderId
    for (let guard = 0; cur && guard < 100; guard++) { const f = folderById.get(cur); if (!f) break; out.unshift(f.name); cur = f.parent_id }
    if (spaceId !== null) out.unshift(spaceById.get(spaceId)?.name || '...')
    return out
  }, [folderById, spaceById])
  const whereOf = useCallback((e: Entry) => (e.kind === 'space' ? '' : namesOf(e.spaceId, e.parentId).join(' / ')), [namesOf])
  const pathOf = (e: Entry) => [...(e.kind === 'space' ? [] : namesOf(e.spaceId, e.parentId)), e.name].join(' / ')

  // Thư mục đang mở vừa bị xóa hoặc chuyển sang lĩnh vực khác thì đi theo, không để trang báo lỗi
  useEffect(() => {
    if (!loc.folderId || !folders.length) return
    const f = folderById.get(loc.folderId)
    if (!f) setLoc({ spaceId: loc.spaceId, folderId: null })
    else if (f.space_id !== loc.spaceId) setLoc({ spaceId: f.space_id, folderId: f.id })
  }, [folders, folderById, loc])

  const trail = useMemo<Crumb[]>(() => {
    if (loc.trash) return [{ name: 'Kho tri thức', loc: ROOT }, { name: 'Thùng rác', loc: TRASH }]
    const out: Crumb[] = []
    let cur = loc.folderId
    for (let guard = 0; cur && guard < 100; guard++) { const f = folderById.get(cur); if (!f) break; out.unshift({ name: f.name, loc: { spaceId: f.space_id, folderId: f.id } }); cur = f.parent_id }
    if (loc.spaceId !== null) out.unshift({ name: spaceById.get(loc.spaceId)?.name || '...', loc: { spaceId: loc.spaceId, folderId: null } })
    return [{ name: 'Kho tri thức', loc: ROOT }, ...out]
  }, [loc, folderById, spaceById])

  // ---- Danh sách ở khung giữa
  const entries = useMemo<Entry[]>(() => {
    if (loc.trash) return []
    const attention = (f: { state: string }) => !attentionOnly || ATTENTION.includes(f.state)
    if (searching) {
      const rows: Entry[] = [
        ...(attentionOnly ? [] : (found?.folders || []).map((f): Entry => ({ kind: 'folder', id: f.id, name: f.name, date: f.created_at, spaceId: f.space_id, parentId: f.parent_id ?? null }))),
        ...(found?.files || []).filter(attention).map((f): Entry => ({ kind: 'file', id: f.id, name: f.title, file: f, spaceId: f.space_id!, parentId: f.folder_id ?? null })),
      ]
      return sortEntries(rows, sort, whereOf)
    }
    if (loc.spaceId === null) return sortEntries(spaces.map((s): Entry => ({ kind: 'space', id: s.id, name: s.name })), sort, whereOf)
    const spaceId = loc.spaceId
    const rows: Entry[] = [
      ...(attentionOnly ? [] : (listing?.folders || []).map((f): Entry => ({ kind: 'folder', id: f.id, name: f.name, date: f.created_at, spaceId, parentId: loc.folderId }))),
      ...(listing?.files || []).filter(attention).map((f): Entry => ({ kind: 'file', id: f.id, name: f.title, file: f, spaceId, parentId: loc.folderId })),
    ]
    return sortEntries(rows, sort, whereOf)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc, spaces, listing, found, searching, attentionOnly, sort, whereOf])
  const keys = useMemo(() => entries.map(keyOf), [entries])
  const s = useSelection(keys)
  const selected = useMemo(() => entries.filter((e) => s.sel.has(keyOf(e))), [entries, s.sel])
  const selItems = useMemo(() => selected.filter(isItem), [selected])
  const single = selected.length === 1 ? selected[0] : null
  const attentionCount = (listing?.files || []).filter((f) => ATTENTION.includes(f.state)).length
  const editable = (e: Entry) => writable && (e.kind === 'file' ? e.file.can_edit : e.kind === 'folder')
  const baseTarget: Target | null = loc.spaceId !== null ? { spaceId: loc.spaceId, folderId: loc.folderId } : null
  const listTarget = searching ? null : baseTarget

  useEffect(() => {
    if (!pending) return
    const here = pending.filter((k) => keys.includes(k))
    if (here.length) { s.setMany(here); setPending(null) }
  }, [pending, keys, s.setMany])
  // Luôn giữ mục đang đứng trong khung nhìn khi đi bằng bàn phím
  useEffect(() => {
    if (s.focus) listRef.current?.querySelector(`[data-key="${s.focus}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [s.focus])

  // ---- Điều hướng
  function go(next: Loc, history = true) {
    setTreeOpen(false)
    if (sameLoc(next, loc)) { setQ(''); return }
    if (history) { setBack((b) => [...b, loc]); setFwd([]) }
    setLoc(next); s.clear(); setRenaming(null); setQ(''); setFindOpen(false); setPending(null)
    // Mở các nhánh cha để cây luôn chỉ đúng vị trí
    setOpen((o) => {
      const n = new Set(o)
      if (next.spaceId !== null) n.add(`s${next.spaceId}`)
      let cur = next.folderId
      for (let guard = 0; cur && guard < 100; guard++) { n.add(`f${cur}`); cur = folderById.get(cur)?.parent_id ?? null }
      return n
    })
  }
  const parentLoc = (l: Loc): Loc | null => {
    if (l.trash) return ROOT
    if (l.spaceId === null) return null
    if (l.folderId === null) return ROOT
    return { spaceId: l.spaceId, folderId: folderById.get(l.folderId)?.parent_id ?? null }
  }
  const goBack = () => { const p = back[back.length - 1]; if (!p) return; setBack(back.slice(0, -1)); setFwd([...fwd, loc]); go(p, false) }
  const goForward = () => { const p = fwd[fwd.length - 1]; if (!p) return; setFwd(fwd.slice(0, -1)); setBack([...back, loc]); go(p, false) }
  const goUp = () => { const p = parentLoc(loc); if (p) go(p) }
  const toggle = (key: string) => setOpen((o) => { const n = new Set(o); if (n.has(key)) n.delete(key); else n.add(key); return n })

  async function submitPath(text: string) {
    const fail = () => { toast.warn(`Không tìm thấy "${text.trim()}". Hãy kiểm tra lại đường dẫn.`); return false }
    const r = resolvePath(text, spaces, folders)
    if (!r) return fail()
    if (!r.rest.length) { go(r.loc); return true }
    if (r.loc.spaceId === null) return fail()
    // Phần cuối không phải thư mục: thử xem có phải tên tệp, nếu có thì mở thư mục chứa và chọn tệp đó
    try {
      const l = await get<Listing>('/drive/files', { space_id: r.loc.spaceId, folder_id: r.loc.folderId ?? undefined, scope: apiScope })
      const name = r.rest.join('/').toLowerCase()
      const f = l.files.find((x) => x.title.toLowerCase() === name)
      if (!f) return fail()
      go(r.loc); setPending([`file:${f.id}`])
      return true
    } catch { return fail() }
  }

  function openEntry(e: Entry) {
    if (e.kind === 'space') go({ spaceId: e.id, folderId: null })
    else if (e.kind === 'folder') go({ spaceId: e.spaceId, folderId: e.id })
    else if (e.file.intake && e.file.can_edit) setConfirming(e.id) // tệp chờ xử lý: màn hình xác nhận gọn, không vào trang chi tiết đầy đủ
    else nav(`/items/${e.id}`)
  }
  function openContaining(e: Entry) {
    if (!isItem(e)) return
    go({ spaceId: e.spaceId, folderId: e.parentId })
    setPending([keyOf(e)])
  }

  // ---- Thao tác
  const ops = useOps({ reload, setNotice })

  async function newFolder(t?: Target) {
    const dest = t ?? baseTarget
    if (!dest) return toast.warn('Mở một lĩnh vực rồi mới tạo được thư mục')
    if (searching) setQ('')
    const taken = new Set(childrenOf(dest.spaceId, dest.folderId).map((f) => f.name.toLowerCase()))
    let name = 'Thư mục mới'
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `Thư mục mới (${n})`
    try {
      const f = await post<{ id: number }>('/drive/folders', { space_id: dest.spaceId, parent_id: dest.folderId ?? undefined, name })
      setOpen((o) => new Set(o).add(dest.folderId ? `f${dest.folderId}` : `s${dest.spaceId}`))
      await reload()
      const key = `folder:${f.id}`
      if (dest.spaceId === loc.spaceId && dest.folderId === loc.folderId) { setPending([key]); setRenaming(key) } else setRenaming(`tree:${key}`)
    } catch (e) { toast.error(friendly(e, 'Chưa tạo được thư mục. Hãy thử lại sau.')) }
  }
  function commitRename(e: Entry, value: string | null) {
    setRenaming(null); refocus()
    const name = (value ?? '').trim()
    if (!name || name === e.name || !isItem(e)) return
    void ops.rename(refOf(e), e.name, name)
  }
  async function remove(list: ItemEntry[]) {
    const items = list.filter(editable)
    if (!items.length) return
    const live = items.filter(isLive)
    const hasFolder = items.some((e) => e.kind === 'folder')
    const parts = [items.length === 1 ? `Đưa "${items[0].name}" vào Thùng rác?` : `Đưa ${items.length} mục vào Thùng rác?`]
    if (items.length < list.length) parts.push(`Có ${list.length - items.length} mục bạn không có quyền xóa sẽ được giữ nguyên.`)
    if (live.length) parts.push(`${live.length === 1 ? `"${live[0].name}" đang` : `Có ${live.length} tệp đang`} được dùng. Sau khi xóa sẽ ngừng dùng cho Hỏi đáp, và khi khôi phục phải duyệt lại mới dùng tiếp được.`)
    if (hasFolder) parts.push('Các tệp đang dùng nằm trong thư mục cũng sẽ ngừng dùng cho Hỏi đáp, khôi phục phải duyệt lại.')
    parts.push('Bạn có thể khôi phục trong Thùng rác.')
    if (await confirmDialog('Xóa', parts.join(' '), { danger: true, okText: 'Xóa' })) await ops.trash(items)
  }
  function setClipboard(mode: Clip['mode'], list: ItemEntry[]) {
    const items = mode === 'cut' ? list.filter(editable) : list
    if (!items.length) return null
    setClip({ mode, items })
    toast.info(`Đã ${mode === 'cut' ? 'cắt' : 'sao chép'} ${items.length} mục. Mở nơi cần đến rồi bấm Ctrl+V.`)
    // Ghi đè clipboard của máy để Ctrl+V không mở nhầm tệp đã sao chép từ trước
    const text = items.map((e) => pathOf(e)).join('\n')
    void navigator.clipboard?.writeText(text).catch(() => undefined)
    return text
  }
  async function paste(t?: Target) {
    if (!clip) return toast.info('Chưa có mục nào để dán.')
    const dest = t ?? listTarget
    if (!dest) return toast.warn(searching ? 'Thoát khỏi kết quả tìm rồi mới dán được' : 'Mở một lĩnh vực rồi mới dán được')
    if (wouldNest(clip.items, dest.folderId, (id) => folderById.get(id)?.parent_id)) return toast.warn('Không dán được một thư mục vào chính nó hoặc thư mục con của nó.')
    const toHere = dest.spaceId === loc.spaceId && dest.folderId === loc.folderId
    const done = clip.mode === 'cut' ? await ops.move(clip.items, dest) : await ops.copy(clip.items, dest)
    if (clip.mode === 'cut' && done.length) setClip(null)
    if (toHere && done.length) setPending(done)
  }
  function startUpload(files: LocalFile[], subPaths: string[][] | undefined, target: Target) {
    if (!uploader) return toast.warn('Tài khoản của bạn không có quyền tải tệp lên')
    // Không phải quản trị: không tạo thư mục, tệp vào thẳng lĩnh vực
    if (files.length) setIncoming(writable ? { files, subPaths, target } : { files, subPaths: undefined, target: { ...target, folderId: null } })
  }
  function uploadPicked(t?: Target) {
    const dest = t ?? baseTarget
    if (!dest) return toast.warn('Mở một lĩnh vực rồi mới tải tệp lên được')
    if (!uploader) return toast.warn('Tài khoản của bạn không có quyền tải tệp lên')
    setHub(writable ? dest : { ...dest, folderId: null })
  }
  async function receiveFiles(list: File[], target: Target) {
    try { startUpload(await Promise.all(list.map(fromBrowserFile)), undefined, target) } catch { toast.warn('Không đọc được một số tệp. Hãy thử lại.') }
  }
  /** Tệp hoặc thư mục kéo từ máy tính. collectDropped phải chạy ngay trong sự kiện thả, trước mọi lệnh chờ. */
  async function dropFromComputer(dt: DataTransfer, target: Target | null) {
    if (!uploader) return toast.warn('Tài khoản của bạn không có quyền tải tệp lên')
    if (!target) return toast.warn('Mở một lĩnh vực rồi mới tải tệp lên được')
    try {
      const r = await collectDropped(dt)
      if (r.tooBig) return toast.warn('Các tệp kéo vào quá nặng để gửi một lần. Hãy chia thành nhiều đợt nhỏ hơn.')
      if (!r.files.length) return toast.warn('Không có tệp nào để tải lên trong các mục vừa kéo vào.')
      if (r.overLimit) toast.warn('Mỗi lần chỉ nhận tối đa 200 tệp, các tệp sau đó được bỏ qua.')
      const locals = await Promise.all(r.files.map((x) => fromBrowserFile(x.file)))
      startUpload(locals, r.files.some((x) => x.sub.length) ? r.files.map((x) => x.sub) : undefined, target)
    } catch { toast.warn('Không đọc được một số mục. Hãy thử lại.') }
  }
  async function downloadItems(list: ItemEntry[]) {
    if (!list.length) return
    if (list.length === 1 && list[0].kind === 'file') {
      const e = list[0]
      if (!e.file.attachment_id) return toast.warn('Tệp này chưa có nội dung để tải về.')
      try { const r = await download(`/attachments/${e.file.attachment_id}/download`, undefined, fileName(e)); if (r.ok) toast.ok('Đã tải tệp') } catch (err) { toast.error(friendly(err, 'Chưa tải được tệp này. Hãy thử lại sau.')) }
      return
    }
    if (list.length > 200) return toast.warn('Mỗi lần chỉ tải được tối đa 200 mục. Hãy chọn ít hơn.')
    zipCancel.current = false
    setZip({ pct: 0, label: 'Đang chuẩn bị' })
    try {
      const m = await post<Manifest>('/drive/manifest', { items: list.map(refOf) })
      if (!m.files.length) return toast.info('Các mục đã chọn chưa có tệp nào để tải về.')
      if (m.total_size > MAX_ZIP_BYTES) return toast.warn(`Các mục đã chọn nặng ${fmtSize(m.total_size)}, vượt mức ${fmtSize(MAX_ZIP_BYTES)} tải được một lần. Hãy chọn ít hơn.`)
      const r = await buildZip(m, (pct, label) => setZip({ pct, label }), () => zipCancel.current)
      if (!r.blob) return toast.error('Chưa tải được các tệp đã chọn. Hãy thử lại sau.')
      const base = list.length === 1 ? list[0].name : `${trail[trail.length - 1].name} (${list.length} mục)`
      saveBlob(r.blob, `${base.replace(/[<>:"/\\|?*]/g, '_')}.zip`)
      const lines = r.failed.map((n) => `Chưa tải được "${n}".`)
      if (m.truncated) lines.push('Số tệp quá nhiều nên chỉ tải được 500 tệp đầu tiên.')
      setNotice(lines.length ? { tone: 'warn', lines } : null)
      toast.ok(`Đã nén và tải về ${m.files.length - r.failed.length} tệp.`)
    } catch (e) {
      if (e instanceof ZipCancelled) toast.info('Đã hủy tải về.')
      else toast.error(friendly(e, 'Chưa tải được các mục đã chọn. Hãy thử lại sau.'))
    } finally { setZip(null) }
  }
  async function copyPath(e: Entry) {
    if (await copyText(pathOf(e))) toast.ok('Đã sao chép đường dẫn')
    else toast.warn('Trình duyệt chưa cho phép sao chép.')
  }
  function showProps(list: Entry[]) {
    if (list.length === 1) setProps({ kind: list[0].kind, id: list[0].id, name: list[0].name })
    else if (list.length > 1) {
      const files = list.filter((e) => e.kind === 'file')
      setProps({ kind: 'many', name: `${list.length} mục`, files: files.length, folders: list.length - files.length, size: files.reduce((a, e) => a + (e.kind === 'file' ? e.file.filesize : 0), 0) })
    } else if (loc.spaceId !== null) {
      setProps(loc.folderId ? { kind: 'folder', id: loc.folderId, name: trail[trail.length - 1].name } : { kind: 'space', id: loc.spaceId, name: trail[trail.length - 1].name })
    }
  }
  const setView = (v: ViewMode) => { setViewState(v); savePref('view', v) }
  const setSort = (v: Sort) => { setSortState(v); savePref('sort', v) }
  const onSortCol = (key: SortKey) => setSort(sort.key === key ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: 1 })
  const togglePreview = () => setPreviewOn((v) => { savePref('preview', !v); return !v })

  // ---- Kéo thả
  const dnd = useDragDrop({
    writable: uploader, folderById, // chỉ dùng cho tệp kéo từ máy tính; kéo để chuyển mục đã lọc theo editable
    dragSet: (e, solo) => {
      if (solo) return [e].filter(editable)
      if (s.sel.has(keyOf(e))) return selItems.filter(editable)
      s.one(keyOf(e))
      return [e].filter(editable)
    },
    onMove: (items, t) => { void ops.move(items, t).then((k) => { if (k.length && t.spaceId === loc.spaceId && t.folderId === loc.folderId) setPending(k) }) },
    onCopy: (items, t) => { void ops.copy(items, t).then((k) => { if (k.length && t.spaceId === loc.spaceId && t.folderId === loc.folderId) setPending(k) }) },
    onTrash: (items) => { void remove(items) },
    onFiles: (dt, t) => { void dropFromComputer(dt, t) },
  })

  // ---- Menu chuột phải
  const acts: MenuActs = {
    writable, canUpload: uploader, canPaste: !!clip, searching, view, sort, editable,
    open: openEntry, openContaining,
    preview: (e) => { if (e.kind === 'file') setPreviewing(e) },
    download: (l) => void downloadItems(l), cut: (l) => { setClipboard('cut', l) }, copy: (l) => { setClipboard('copy', l) },
    paste: (t) => void paste(t), rename: (e, inTree) => setRenaming(inTree ? `tree:${keyOf(e)}` : keyOf(e)), remove: (l) => void remove(l),
    copyPath: (e) => void copyPath(e), properties: showProps,
    newFolder: (t) => void newFolder(t), upload: (t) => void uploadPicked(t), refresh: () => void reload(),
    aiGroup: can(role, 'admin') ? { isOff: (e) => aiOffGroup(e), toggle: (e, on) => void toggleAiGroup(e.kind === 'space' ? 'space' : 'folder', e.id, on, () => void aiScope.reload()) } : undefined,
    aiToggle: can(role, 'admin') ? (files, on) => void bulkWithConfirm({ ids: files.map((f) => f.id) }, on ? 'ai_on' : 'ai_off', undefined, () => void reload()).then((done) => { if (done) void reload() }) : undefined,
    selectAll: s.all, setView, setSort,
  }
  function openItemMenu(ev: ReactMouse, e: Entry) {
    ev.preventDefault(); ev.stopPropagation()
    const inSel = s.sel.has(keyOf(e))
    if (!inSel) s.one(keyOf(e))
    setMenu({ x: ev.clientX, y: ev.clientY, items: itemMenu(inSel ? selected : [e], acts) })
  }
  function openBlankMenu(ev: ReactMouse) {
    if ((ev.target as HTMLElement).closest('input')) return
    ev.preventDefault(); ev.stopPropagation()
    s.clear()
    setMenu({ x: ev.clientX, y: ev.clientY, items: blankMenu(acts, loc.spaceId !== null) })
  }
  function openTreeMenu(ev: ReactMouse, e: Entry | null, trash?: boolean) {
    ev.preventDefault(); ev.stopPropagation()
    const items = e ? itemMenu([e], acts, true) : [
      { label: 'Mở', icon: <FolderOpen size={15} />, onClick: () => go(trash ? TRASH : ROOT) },
      { label: 'Làm mới', shortcut: 'F5', icon: <RefreshCw size={15} />, onClick: () => void reload() },
    ]
    setMenu({ x: ev.clientX, y: ev.clientY, items })
  }

  // ---- Phím tắt
  const lineSize = () => itemsPerLine(listRef.current, view)
  useShortcuts({
    inTrash: !!loc.trash,
    back: goBack, forward: goForward, up: goUp, refresh: () => void reload(),
    focusSearch: () => { setFindOpen(true); searchRef.current?.focus(); searchRef.current?.select() },
    editAddress: () => setEditSignal((n) => n + 1),
    togglePreview, setView,
    undo: () => void ops.undo(), redo: () => void ops.redo(), newFolder: () => { if (writable) void newFolder() },
    selectAll: s.all,
    escape: () => { setClip((c) => (c?.mode === 'cut' ? null : c)); s.clear() },
    openFocused: () => {
      const e = single || (s.focus && !selected.length ? entries.find((x) => keyOf(x) === s.focus) : null)
      if (e) openEntry(e)
    },
    rename: () => { if (single && editable(single)) setRenaming(keyOf(single)) },
    remove: () => void remove(selItems),
    properties: () => showProps(selected),
    cut: () => (selItems.length ? setClipboard('cut', selItems) : null),
    copy: () => (writable && selItems.length ? setClipboard('copy', selItems) : null),
    paste: () => void paste(),
    pasteFiles: (files) => {
      if (!listTarget) { toast.warn('Mở một lĩnh vực rồi mới dán tệp được'); return }
      void receiveFiles(files, listTarget)
    },
    arrow: (k, shift, ctrl) => {
      const n = lineSize()
      const d = view === 'details' ? (k === 'Up' ? -1 : k === 'Down' ? 1 : 0)
        : view === 'icons' ? (k === 'Left' ? -1 : k === 'Right' ? 1 : k === 'Up' ? -n : n)
          : (k === 'Up' ? -1 : k === 'Down' ? 1 : k === 'Left' ? -n : n)
      if (d) s.moveBy(d, { shift, ctrl })
    },
    home: (shift) => s.moveTo(0, { shift }),
    end: (shift) => s.moveTo(keys.length - 1, { shift }),
    page: (dir, shift) => {
      const list = listRef.current
      const row = list?.querySelector<HTMLElement>('[data-key]')?.offsetHeight || 38
      const rows = Math.max(1, Math.floor((list?.clientHeight || 400) / row) - 1)
      s.moveBy(dir * (view === 'icons' ? rows * lineSize() : view === 'list' ? lineSize() : rows), { shift })
    },
    toggleFocused: () => { if (s.focus) s.toggle(s.focus) },
    typed: (text) => { const i = matchTyped(entries.map((e) => e.name), text, s.focus ? keys.indexOf(s.focus) : -1); if (i >= 0) s.moveTo(i) },
    contextKey: () => {
      const list = listRef.current
      const r = (s.focus && list?.querySelector(`[data-key="${s.focus}"]`)?.getBoundingClientRect()) || list?.getBoundingClientRect()
      if (!r) return
      setMenu({ x: r.left + 24, y: r.top + 18, items: selected.length ? itemMenu(selected, acts) : blankMenu(acts, loc.spaceId !== null) })
    },
  })

  // ---- Giao diện
  const atRoot = loc.spaceId === null && !loc.trash
  const canCut = selItems.length > 0 && selItems.length === selected.length && selItems.every(editable)
  const canCopy = writable && selItems.length > 0 && selItems.length === selected.length
  const cutKeys = useMemo<ReadonlySet<string>>(() => (clip?.mode === 'cut' ? new Set(clip.items.map(keyOf)) : NO_KEYS), [clip])
  const totalSel = selected.reduce((a, e) => a + (e.kind === 'file' ? e.file.filesize : 0), 0)
  const here = trail[trail.length - 1].name
  const emptyText = searching ? (findBusy && !found ? 'Đang tìm...' : findErr || 'Không tìm thấy mục nào khớp.')
    : attentionOnly ? 'Không có mục nào khớp.'
      : atRoot ? 'Chưa có lĩnh vực nào. Quản trị viên tạo lĩnh vực ở Danh mục > Lĩnh vực.'
        : uploader ? 'Thư mục trống. Kéo thả tệp vào đây hoặc bấm Tải lên.' : 'Thư mục trống.'
  const uploadSpace = incoming ? spaceById.get(incoming.target.spaceId) : undefined
  const hubSpace = hub ? spaceById.get(hub.spaceId) : undefined
  const keepFocus = (e: ReactMouse) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }
  const iconBtn = (title: string, Icon: typeof Copy, disabled: boolean, onClick: () => void, on = false) => (
    <button className={clsx('btn ghost sm icon', on && 'on')} title={title} aria-label={title} aria-pressed={on || undefined} disabled={disabled} onClick={onClick}><Icon size={15} /></button>)

  const closeFind = () => { setQ(''); setFindOpen(false); refocus() }
  const searchBox = (
    <div className="dv-search"><Search size={14} />
      <input ref={searchRef} maxLength={100} disabled={!!loc.trash} autoFocus={phone} placeholder={atRoot ? 'Tìm trong kho' : `Tìm trong ${here}`} aria-label="Tìm" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); if (phone) closeFind(); else { setQ(''); refocus() } }
          if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); refocus(); if (!s.focus && keys.length) s.moveTo(0) }
        }} />
      {(q || phone) && <button className="dv-search-x" aria-label={phone ? 'Đóng ô tìm' : 'Xóa ô tìm'} onClick={() => { if (phone) closeFind(); else { setQ(''); refocus() } }}><X size={14} /></button>}
    </div>)
  const importItems = [
    { label: 'Dán văn bản để AI soạn', icon: <ClipboardPaste size={15} />, hidden: !writable, onClick: () => nav('/import-knowledge') },
    { label: 'Tạo tài liệu thủ công', icon: <FilePlus size={15} />, hidden: !writable, onClick: () => nav('/items/new') },
    { label: 'Nhập hướng dẫn xử lý', icon: <Siren size={15} />, hidden: !writable, onClick: () => nav('/runbooks/import') },
    { label: 'Nhập từ CSV hoặc JSON', icon: <Files size={15} />, hidden: !can(role, 'moderate'), onClick: () => nav('/data') },
  ]
  // Điện thoại: chỉ giữ Tải lên và Thư mục mới; ô tìm thành biểu tượng; các nút phụ vào menu "⋯"
  const phoneCmd = (
    <div className="dv-cmd dv-cmd-phone" onMouseDown={keepFocus}>
      {!writable && uploader && <button className="btn sm" disabled={!baseTarget} title={baseTarget ? undefined : 'Mở một lĩnh vực trước khi tải tệp lên'} onClick={() => void uploadPicked()}><Upload size={15} />Tải lên</button>}
      {writable && <>
        <button className="btn sm" disabled={!baseTarget} title={baseTarget ? undefined : 'Mở một lĩnh vực trước khi tải tệp lên'} onClick={() => void uploadPicked()}><Upload size={15} />Tải lên</button>
        <button className="btn outline sm" onClick={() => void newFolder()}><FolderPlus size={15} />Thư mục mới</button>
      </>}
      <span className="dv-cmd-end">
        {iconBtn('Tìm', Search, false, () => (findOpen || q ? closeFind() : setFindOpen(true)), findOpen || !!q)}
        <MoreMenu label="" triggerClass="btn ghost sm icon" items={[
          { label: 'Dán vào đây', icon: <ClipboardPaste size={15} />, hidden: !writable || !clip, disabled: !listTarget, onClick: () => void paste() },
          { label: `Chỉ hiện mục cần xử lý (${attentionCount})`, icon: <Siren size={15} />, hidden: !attentionCount, on: attentionOnly, onClick: () => setAttentionOnly((v) => !v) },
          { label: 'Làm mới', icon: <RefreshCw size={15} />, onClick: () => void reload() },
          ...importItems,
        ]} />
      </span>
    </div>)

  return (
    <div className="dv-page">
      {/* Tiêu đề gọn một hàng; khung tệp trừ đúng chiều cao này (styles/_drive.scss .dv-page) */}
      <div className="dv" ref={box} tabIndex={0}
        onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('input,textarea,.dv-pv-body')) e.preventDefault() }}
        onDragOver={(e: DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'none' }}
        onDrop={(e: DragEvent) => e.preventDefault()}>
        {!loc.trash && phone && phoneCmd}
        {!loc.trash && phone && uploader && !baseTarget && <div className="dv-lockhint">Mở một lĩnh vực để tải tệp lên</div>}
        {!loc.trash && phone && uploader && !writable && <div className="dv-lockhint">Bạn xem và tải tệp lên được; sắp xếp thư mục do quản trị làm</div>}
        {!loc.trash && phone && (findOpen || q) && <div className="dv-findrow">{searchBox}</div>}
        {!loc.trash && !phone && (
          <div className="dv-cmd" onMouseDown={keepFocus}>
            {writable && <>
              <button className="btn outline sm" onClick={() => void newFolder()}><FolderPlus size={15} />Thư mục mới</button>
              <button className="btn sm" disabled={!baseTarget} title={baseTarget ? undefined : 'Mở một lĩnh vực trước khi tải tệp lên'} onClick={() => void uploadPicked()}><Upload size={15} />Tải lên</button>
              <span className="dv-sep" />
              {iconBtn('Cắt (Ctrl+X)', Scissors, !canCut, () => { setClipboard('cut', selItems) })}
              {iconBtn('Sao chép (Ctrl+C)', Copy, !canCopy, () => { setClipboard('copy', selItems) })}
              {iconBtn('Dán (Ctrl+V)', ClipboardPaste, !clip || !listTarget, () => void paste())}
              {iconBtn('Xóa (Delete)', Trash2, !canCut, () => void remove(selItems))}
            </>}
            {!writable && uploader && <>
              <button className="btn sm" disabled={!baseTarget} title={baseTarget ? undefined : 'Mở một lĩnh vực trước khi tải tệp lên'} onClick={() => void uploadPicked()}><Upload size={15} />Tải lên</button>
              <span className="dv-viewonly" title="Tạo thư mục, đổi tên, chuyển, xóa do quản trị làm"><Lock size={13} />Bạn xem và tải tệp lên được; sắp xếp thư mục do quản trị làm</span>
            </>}
            {importItems.some((i) => !i.hidden) && <MoreMenu triggerClass="btn outline sm" items={importItems} />}
            {attentionCount > 0 && <button className={clsx('btn sm', attentionOnly ? '' : 'outline')} onClick={() => setAttentionOnly((v) => !v)}>Cần xử lý ({attentionCount})</button>}
            <span className="dv-cmd-end">
              <MoreMenu label="Xem" triggerClass="btn ghost sm" icon={view === 'details' ? <List size={15} /> : view === 'icons' ? <LayoutGrid size={15} /> : <Rows3 size={15} />} items={[
                { label: 'Chi tiết (Ctrl+Shift+1)', icon: <List size={15} />, on: view === 'details', onClick: () => setView('details') },
                { label: 'Biểu tượng lớn (Ctrl+Shift+2)', icon: <LayoutGrid size={15} />, on: view === 'icons', onClick: () => setView('icons') },
                { label: 'Danh sách (Ctrl+Shift+3)', icon: <Rows3 size={15} />, on: view === 'list', onClick: () => setView('list') },
              ]} />
              {iconBtn('Khung xem trước (Alt+P)', Eye, false, togglePreview, previewOn)}
            </span>
          </div>)}

        <div className="dv-nav" onMouseDown={keepFocus}>
          <button className={clsx('btn ghost sm icon dv-tree-btn', treeOpen && 'on')} title="Cây thư mục" aria-label="Cây thư mục" aria-expanded={treeOpen} onClick={() => setTreeOpen((v) => !v)}><FolderTree size={15} /></button>
          {!phone && iconBtn('Quay lại (Alt+Trái)', ArrowLeft, !back.length, goBack)}
          {!phone && iconBtn('Tiến (Alt+Phải)', ArrowRight, !fwd.length, goForward)}
          {iconBtn('Lên một cấp (Alt+Lên)', ArrowUp, atRoot, goUp)}
          <AddressBar trail={trail} dropOn={dnd.dropOn} editSignal={editSignal} onGo={go} onSubmit={submitPath} onDone={refocus} dropProps={dnd.dropProps} compact={phone} />
          {!phone && searchBox}
        </div>

        {error && <div className="dv-error">{error}</div>}
        {notice && (
          <div className={clsx('dv-notice', notice.tone)}>
            <div className="dv-notice-lines">{notice.lines.map((l, i) => <div key={i}>{l}</div>)}</div>
            <button aria-label="Đóng thông báo" onClick={() => setNotice(null)}><X size={15} /></button>
          </div>)}

        {!loc.trash && loc.spaceId !== null && kho === 'business' && <BusinessList spaceId={loc.spaceId} />}
        <div className={clsx('dv-body', previewOn && !loc.trash && 'pv', treeOpen && 'tree-open')}>
          {treeOpen && <div className="dv-tree-dim" onClick={() => setTreeOpen(false)} aria-hidden />}
          <TreePane spaces={spaces} childrenOf={childrenOf} open={open} loc={loc} dropOn={dnd.dropOn} cut={cutKeys} renaming={renaming} canEdit={writable} scoped={!!apiScope} aiOff={writable ? aiOffGroup : undefined}
            onToggle={toggle} onExpand={(k) => setOpen((o) => new Set(o).add(k))} onGo={go} onMenu={openTreeMenu}
            dropProps={dnd.dropProps} dragProps={dnd.dragProps} renderRename={(e) => <RenameInput value={e.name} onDone={(v) => commitRename(e, v)} />} />

          {loc.trash
            ? <TrashView refreshSignal={refreshSignal} writable={writable} onRestore={ops.restore} />
            : <ItemList entries={entries} view={view} sel={s.sel} focus={s.focus} cut={cutKeys} dropOn={dnd.dropOn} renaming={renaming} sort={sort} searching={searching} empty={emptyText} listRef={listRef}
              listDrop={dnd.dropProps({ key: 'list', label: here, target: listTarget })}
              itemDrop={(e) => { const t = targetOf(e); return t ? dnd.dropProps({ key: keyOf(e), label: e.name, target: t }) : {} }}
              itemDrag={(e) => (editable(e) ? dnd.dragProps(e) : {})}
              rowEvents={(e) => ({
                onMouseDown: (ev) => { if (ev.button === 0 && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !s.sel.has(keyOf(e))) s.one(keyOf(e)) },
                // Điện thoại: chạm một lần là mở, như ứng dụng tệp trên điện thoại
                onClick: (ev) => { ev.stopPropagation(); const k = keyOf(e); if (phone && renaming !== k) { s.one(k); openEntry(e) } else if (ev.ctrlKey || ev.metaKey) s.toggle(k); else if (ev.shiftKey) s.range(k); else s.one(k) },
                onDoubleClick: () => openEntry(e),
                onContextMenu: (ev) => openItemMenu(ev, e),
              })}
              renderRename={(e) => <RenameInput value={e.name} onDone={(v) => commitRename(e, v)} />} whereOf={whereOf}
              onSort={onSortCol} onBlankClick={s.clear} onBlankMenu={openBlankMenu} onBand={s.setMany}
              phone={phone} onItemMenu={(ev, e) => {
                ev.preventDefault(); s.one(keyOf(e))
                const r = (ev.currentTarget as HTMLElement).getBoundingClientRect() // mở ngay dưới nút "⋯", menu tự dời vào trong màn hình
                setMenu({ x: r.right, y: r.bottom, items: itemMenu([e], acts) })
              }} />}

          {previewOn && !loc.trash && <PreviewPane selected={selected} />}
        </div>

        {!loc.trash && (
          <div className="dv-status">
            <span>{entries.length} mục</span>
            {selected.length > 0 && <span>Đã chọn {selected.length} mục{totalSel ? `, ${fmtSize(totalSel)}` : ''}</span>}
            {single?.kind === 'file' && single.file.sensitivity_level === 'restricted' && <span>Hạn chế: không gửi cho AI</span>}
            {single?.kind === 'file' && single.file.data_as_of && <span>Số liệu tính đến {single.file.data_as_of.split('-').reverse().join('/')}</span>}
            {single?.kind === 'file' && single.file.error && <span className="dv-status-err">{single.file.error}</span>}
            {searching && findBusy && <span>Đang tìm...</span>}
            {searching && found?.truncated && <span>Chỉ hiện 200 kết quả đầu tiên</span>}
            {!searching && listing?.truncated && <span>Chỉ hiện 500 tệp đầu tiên</span>}
          </div>)}

        {dnd.dragLayer}
        {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
        {props && <PropertiesDialog target={props} onClose={() => setProps(null)} />}
        {previewing?.file.attachment_id && <PreviewModal src={{ type: 'att', id: previewing.file.attachment_id, name: fileName(previewing), size: previewing.file.filesize }} onClose={() => setPreviewing(null)} />}
        {zip && (
          <Modal title="Đang chuẩn bị tải về" size="sm" closable={false} footer={<button className="btn outline" onClick={() => { zipCancel.current = true }}>Hủy</button>} onClose={() => undefined}>
            <div className="dv-progress" role="progressbar" aria-valuenow={zip.pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${zip.pct}%` }} /></div>
            <div className="text-muted mt-2">{zip.label} ({zip.pct}%)</div>
          </Modal>)}
        {confirming !== null && <ConfirmDialog id={confirming} onOpenFull={() => { const id = confirming; setConfirming(null); nav(`/items/${id}`) }} onClose={() => { setConfirming(null); void reload() }} />}
        {incoming && uploadSpace && (
          <UploadHub start={hubStart} files={incoming.files} subPaths={incoming.subPaths} space={uploadSpace} folderId={incoming.target.folderId}
            onClose={() => { setIncoming(null); void reload() }} />)}
        {hub && hubSpace && <UploadHub start={hubStart} space={hubSpace} folderId={hub.folderId} onClose={() => { setHub(null); void reload() }} />}
      </div>
    </div>
  )
}
