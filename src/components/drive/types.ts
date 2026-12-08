// Kiểu dữ liệu của Kho tệp, khớp với các đường /drive/* của máy chủ.
import type { DataKind, FileState, Sens } from './common'

export interface SpaceNode { id: number; name: string; default_sensitivity_level: Sens | null; file_count: number; total_count?: number }
export interface FolderNode { id: number; space_id: number; parent_id: number | null; name: string; created_by: number; file_count: number; total_count?: number }
export interface FileRow {
  id: number; title: string; filename: string | null; filetype: string | null; filesize: number; scope?: string | null; data_kind: DataKind | null; data_as_of: string | null
  sensitivity_level: Sens | null; intake: boolean; state: FileState; error: string | null; updated_at: string; can_edit: boolean; attachment_id?: number | null
  space_id?: number; folder_id?: number | null; path?: string; ai_excluded?: boolean; ai_blocked_by?: string | null
}
export interface Listing { folders: { id: number; name: string; created_at: string }[]; files: FileRow[]; truncated: boolean }
export interface SearchResult { folders: { id: number; name: string; space_id: number; parent_id: number | null; created_at: string; path: string }[]; files: FileRow[]; truncated: boolean }

/** Vị trí đang xem: gốc kho, một lĩnh vực, một thư mục hoặc Thùng rác. */
export interface Loc { spaceId: number | null; folderId: number | null; trash?: boolean }
export const ROOT: Loc = { spaceId: null, folderId: null }
export const TRASH: Loc = { spaceId: null, folderId: null, trash: true }
export const sameLoc = (a: Loc, b: Loc) => a.spaceId === b.spaceId && a.folderId === b.folderId && !a.trash === !b.trash

/** Nơi nhận tệp hoặc mục: luôn thuộc một lĩnh vực. */
export interface Target { spaceId: number; folderId: number | null }

export interface SpaceEntry { kind: 'space'; id: number; name: string }
export interface FolderEntry { kind: 'folder'; id: number; name: string; date?: string; spaceId: number; parentId: number | null }
export interface FileEntry { kind: 'file'; id: number; name: string; file: FileRow; spaceId: number; parentId: number | null }
export type ItemEntry = FolderEntry | FileEntry
export type Entry = SpaceEntry | ItemEntry

export const keyOf = (e: { kind: string; id: number }) => `${e.kind}:${e.id}`
export const isItem = (e: Entry): e is ItemEntry => e.kind !== 'space'
export const refOf = (e: ItemEntry) => ({ kind: e.kind, id: e.id })
/** Tệp đang được dùng cho Hỏi đáp. Tệp chờ duyệt không tính: máy chủ từ chối xóa và nêu lý do. */
export const isLive = (e: Entry) => e.kind === 'file' && e.file.state === 'stored'
export const targetOf = (e: Entry): Target | null => (e.kind === 'space' ? { spaceId: e.id, folderId: null } : e.kind === 'folder' ? { spaceId: e.spaceId, folderId: e.id } : null)

export type ViewMode = 'details' | 'icons' | 'list'
export type SortKey = 'name' | 'where' | 'date' | 'kind' | 'size' | 'state'
export interface Sort { key: SortKey; dir: 1 | -1 }

export interface Rejected { kind: string; id: number; name: string; message: string }
export interface MoveResult { moved: { kind: 'file' | 'folder'; id: number; name: string; renamed: boolean; raised_count?: number; from: { space_id: number; folder_id: number | null } }[]; skipped: { kind: string; id: number; name: string }[]; rejected: Rejected[] }
export interface CopyResult { copied: { kind: 'file' | 'folder'; id: number; name: string; source_id: number }[]; rejected: Rejected[] }
export interface TrashResult { trashed: { kind: 'file' | 'folder'; id: number; name: string; was_live: boolean }[]; rejected: Rejected[] }
export interface RestoreResult { restored: { kind: 'file' | 'folder'; id: number; name: string; space_id: number; folder_id: number | null; renamed: boolean; needs_review: boolean }[]; rejected: Rejected[] }
export interface TrashEntry { kind: 'file' | 'folder'; id: number; name: string; space_id: number; space_name: string; original_path: string; deleted_at: string; filesize: number; file_count: number }
export interface Manifest { files: { attachment_id: number; path: string; filename: string; filesize: number }[]; total_size: number; truncated: boolean }

/** Thông báo chi tiết sau thao tác lô, hiện thành dải đóng được khi có mục cần chú ý. */
export interface Notice { tone: 'warn' | 'bad'; lines: string[] }
