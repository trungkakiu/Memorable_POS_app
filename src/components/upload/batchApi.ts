// Lô tải lên: mã lô, đọc trạng thái từ máy chủ, và ghi nhớ trên máy các tệp không gửi được (máy chủ không có mục cho tệp bị từ chối).
import { get } from '../../lib/api'

export type Phase = 'reading' | 'confirm' | 'done' | 'failed' | 'removed'
export interface BatchFile { item_id: number; title: string; filename: string | null; filesize: number; state: string; phase: Phase; label: string; error: string | null; updated_at: string }
export interface BatchCounts { total: number; reading: number; confirm: number; done: number; failed: number; removed: number }
export interface BatchStatus { batch_id: string; started_at: string; space_id: number; space_name: string | null; counts: BatchCounts; settled: boolean; files: BatchFile[] }
export interface BatchSummary { batch_id: string; started_at: string; counts: BatchCounts; settled: boolean; first_filename: string | null }

export const newBatchId = () => `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
export const fetchBatch = (id: string) => get<BatchStatus>(`/drive/batches/${encodeURIComponent(id)}`)
export const fetchRecent = () => get<{ batches: BatchSummary[] }>('/drive/batches')

/** Tệp không gửi được lên máy chủ (bị từ chối, trùng, mất mạng): chỉ giữ tên và lý do để hiện lại trong lô. */
export interface LocalFail { name: string; msg: string; dup?: boolean }
export interface LocalBatch { id: string; at: number; total: number; failed: LocalFail[] }
const KEY = 'memorable.upload.batches'
const MAX = 12
const read = (): LocalBatch[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
export function saveLocalBatch(b: LocalBatch) {
  try {
    const rest = read().filter((x) => x.id !== b.id)
    localStorage.setItem(KEY, JSON.stringify([b, ...rest].slice(0, MAX)))
  } catch { /* bỏ qua: trình duyệt chặn lưu */ }
}
export const localBatch = (id: string): LocalBatch | undefined => read().find((x) => x.id === id)
export const localBatches = () => read()

export const PHASE_TEXT: Record<Phase, string> = { reading: 'Đang đọc', confirm: 'Chờ bạn xác nhận', done: 'Đã vào kho', failed: 'Không đọc được', removed: 'Đã gỡ' }
export const batchWhen = (iso: string | number) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
