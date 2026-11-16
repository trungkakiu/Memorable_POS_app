// Các phép tính thuần trên danh sách mục: sắp xếp, tìm theo chữ đầu, phân giải đường dẫn gõ tay.
import { KIND_LABEL } from './common'
import type { Entry, FileRow, FolderNode, Loc, Sort, SpaceNode } from './types'
import { TRASH } from './types'

export const STATE_LABEL: Record<FileRow['state'], string> = { saved: 'Đã lưu', reading: 'Đang đọc', confirm: 'Chờ xác nhận', unreadable: 'Không đọc được', error: 'Lỗi', draft: 'Nháp', review: 'Chờ duyệt', stored: 'Đã vào kho' }
export const STATE_TONE: Record<FileRow['state'], string> = { saved: 'run', reading: 'run', confirm: 'warn', unreadable: 'warn', error: 'bad', draft: 'mute', review: 'warn', stored: 'ok' }
const STATE_ORDER = Object.keys(STATE_LABEL)

export const kindLabel = (e: Entry) => (e.kind === 'file' ? (e.file.data_kind ? KIND_LABEL[e.file.data_kind] : 'Tài liệu') : e.kind === 'space' ? 'Lĩnh vực' : 'Thư mục')
/** Tên dùng để suy loại tệp: tên tệp gốc có đuôi, còn tiêu đề thì có thể không có. */
export const fileName = (e: { name: string; file: FileRow }) => e.file.filename || e.name

/** Thư mục luôn đứng trước tệp, rồi theo cột đang sắp xếp; trùng giá trị thì theo tên. */
export function sortEntries(list: Entry[], sort: Sort, whereOf: (e: Entry) => string) {
  const value = (e: Entry): string | number => {
    switch (sort.key) {
      case 'date': return e.kind === 'file' ? e.file.updated_at : e.kind === 'folder' ? e.date || '' : ''
      case 'size': return e.kind === 'file' ? e.file.filesize : 0
      case 'state': return e.kind === 'file' ? STATE_ORDER.indexOf(e.file.state) : -1
      case 'kind': return kindLabel(e)
      case 'where': return whereOf(e)
      default: return e.name
    }
  }
  const rank = (e: Entry) => (e.kind === 'file' ? 1 : 0)
  return [...list].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b)
    const x = value(a); const y = value(b)
    const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi')
    return (d * sort.dir) || a.name.localeCompare(b.name, 'vi')
  })
}

/** Đích nằm trong (hoặc chính là) một thư mục đang được chuyển: không cho thả, không cho dán. */
export function wouldNest(items: { kind: string; id: number }[], folderId: number | null, parentOf: (id: number) => number | null | undefined) {
  const moving = new Set(items.filter((i) => i.kind === 'folder').map((i) => i.id))
  let cur = folderId
  for (let guard = 0; cur && guard < 100; guard++) {
    if (moving.has(cur)) return true
    cur = parentOf(cur) ?? null
  }
  return false
}

export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

/** Gõ chữ để nhảy tới mục: gõ lại cùng một chữ thì đi vòng qua các mục bắt đầu bằng chữ đó. */
export function matchTyped(names: string[], typed: string, fromIndex: number) {
  const q = plain(typed)
  if (!q || !names.length) return -1
  const cycling = q.length > 1 && [...q].every((c) => c === q[0])
  const needle = cycling ? q[0] : q
  const start = q.length === 1 || cycling ? fromIndex + 1 : Math.max(fromIndex, 0)
  for (let i = 0; i < names.length; i++) {
    const at = (start + i) % names.length
    if (plain(names[at]).startsWith(needle)) return at
  }
  return -1
}

const same = (a: string, b: string) => a.replace(/\s*\/\s*/g, '/').trim().toLowerCase() === b.replace(/\s*\/\s*/g, '/').trim().toLowerCase()

/**
 * Phân giải đường dẫn người dùng gõ (dùng / hoặc \, có thể bắt đầu bằng "Kho tệp").
 * Tên có thể chứa dấu /, nên ở mỗi cấp thử ghép nhiều đoạn liền nhau.
 * `rest` là phần còn lại chưa khớp thư mục nào: có thể là tên tệp.
 */
export function resolvePath(text: string, spaces: SpaceNode[], folders: FolderNode[]): { loc: Loc; rest: string[] } | null {
  const tokens = text.replace(/\\/g, '/').split('/').map((t) => t.trim()).filter(Boolean)
  if (tokens.length && (same(tokens[0], 'Kho tri thức') || same(tokens[0], 'Kho tệp'))) tokens.shift()
  if (!tokens.length) return { loc: { spaceId: null, folderId: null }, rest: [] }
  if (tokens.length === 1 && same(tokens[0], 'Thùng rác')) return { loc: TRASH, rest: [] }
  const take = <T extends { name: string }>(from: number, list: T[]): { node: T; next: number } | null => {
    for (let n = tokens.length - from; n >= 1; n--) {
      const cand = tokens.slice(from, from + n).join('/')
      const node = list.find((x) => same(x.name, cand))
      if (node) return { node, next: from + n }
    }
    return null
  }
  const first = take(0, spaces)
  if (!first) return null
  const spaceId = first.node.id
  let folderId: number | null = null
  let i = first.next
  while (i < tokens.length) {
    const parent: number | null = folderId
    const hit: { node: FolderNode; next: number } | null = take(i, folders.filter((f) => f.space_id === spaceId && f.parent_id === parent))
    if (!hit) break
    folderId = hit.node.id; i = hit.next
  }
  return { loc: { spaceId, folderId }, rest: tokens.slice(i) }
}
