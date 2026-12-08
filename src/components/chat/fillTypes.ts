// Kiểu dữ liệu và bộ nhớ tạm cho luồng điền nhiều tệp (hỏi chiều, nhiều bản ghi, xem và sửa trên bản gốc).
import type { LocalFile } from '../../lib/api'

export interface FillAskOption { label: string; primary?: boolean; params?: Record<string, string | number | boolean>; action?: 'view_original' | 'type' }
export interface FillAskInfo { kind: string; question: string; options: FillAskOption[]; base?: Record<string, string | number | boolean> }
export interface FillSlot {
  key: string; label: string; full_label: string; group?: string; type?: string; value: string
  location: { kind: string; p?: number; start?: number; end?: number; ref?: string; row?: number; col?: number; key?: string }
}
export interface FillWarn { key: string; level: 'warn' | 'review'; text: string }
/** Một kết quả điền (khi điền hai chiều hoặc mỗi người một tệp có nhiều kết quả) */
export interface FillResult { name: string; kind: string; runId: number; filename: string; label?: string; slots?: FillSlot[]; warnings?: FillWarn[] }
/** Phần bổ sung của thẻ điền */
export interface FillExtra {
  ask?: FillAskInfo
  slots?: FillSlot[]
  warnings?: FillWarn[]
  review?: string[]
  fromImage?: boolean
  results?: FillResult[]
  bundle?: { runIds: number[]; count: number; filename: string }
  /** Câu dẫn của trợ lý (tiếng Việt thường) do máy chủ soạn */
  say?: string
}

/** Tệp và lời nhắn của lượt điền đang mở, để bấm nút hỏi lại mà không bắt người dùng chọn lại tệp (chỉ trong bộ nhớ, không lưu) */
export const fillFilesByMsg = new Map<number, { files: LocalFile[]; text: string }>()
