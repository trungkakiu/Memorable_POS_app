// Các lời gọi dùng chung của hộp Tải lên: gửi một tệp, xem trước bảng tra cứu, theo dõi việc đọc tệp.
import type { SuggestedPlace } from '../../lib/nghiepVu'
import { LocalFile, UPLOAD_MB, checkFile, deskApi, get, getToken } from '../../lib/api'

export interface FileState { id: number; title: string; suggested_title: string; summary: string; suggested_summary: string; state: string; suggested_space_id?: number | null; suggested_space_confidence?: number | null; suggested_space_reason?: string | null; suggested_space_uncertain?: boolean; suggested_placement?: SuggestedPlace | null; attachment: { ingest_status: string | null; ingest_error: string | null } | null }
export interface SpaceRef { id: number; name: string; default_sensitivity_level?: 'internal' | 'restricted' | null }
export interface SpaceHint { id: number; confidence: number; reason: string; uncertain?: boolean }
export interface UploadResult { ok: boolean; itemId?: number; dup?: boolean; msg?: string; dupItem?: { id: number; title: string } }

const isVi = (m?: string | null) => !!m && /[À-ỹ]/.test(m)
export const viReason = (m?: string | null, fallback = 'Không tải lên được tệp này. Hãy kiểm tra tệp rồi thử lại.') => (isVi(m) ? m! : fallback)

/** Gửi một tệp lên kho (mục nháp chờ xác nhận). Lỗi trả bằng tiếng Việt, không ném. */
export async function uploadOne(file: LocalFile, fields: Record<string, string | number | boolean | undefined>, allowDuplicate = false, onProgress?: (pct: number) => void): Promise<UploadResult> {
  const bad = checkFile(file) || (file.bytes ? null : 'Không đọc được nội dung tệp')
  if (bad) return { ok: false, msg: viReason(bad) }
  const r = await deskApi().uploadForm({ path: '/drive/upload', token: getToken(), files: [{ name: file.name, bytes: file.bytes! }], fields: { ...fields, allow_duplicate: allowDuplicate ? 'true' : undefined }, onProgress })
  if (!r.ok || !r.data) return { ok: false, msg: viReason(r.error, 'Mất kết nối khi gửi tệp. Hãy kiểm tra mạng rồi thử lại.') }
  if (r.data.ok) {
    const u = (r.data.json?.RD as { uploaded?: { item_id?: number }[] } | null)?.uploaded?.[0]
    return u?.item_id ? { ok: true, itemId: u.item_id } : { ok: false, msg: 'Không tải lên được tệp này.' }
  }
  const rd = (r.data.json?.RD || null) as { rejected?: { duplicate?: { item_id?: number | null; title?: string }; message?: string }[] } | null
  const rej = rd?.rejected?.[0]
  const msg = rej?.message || r.data.json?.RM
  if (rej?.duplicate) return { ok: false, dup: true, msg: 'Đã có trong kho', dupItem: rej.duplicate.item_id ? { id: rej.duplicate.item_id, title: rej.duplicate.title || `bài số ${rej.duplicate.item_id}` } : undefined }
  const byStatus = r.data.status === 415 ? 'Loại tệp này không được nhận, hoặc tệp bị hỏng.' : r.data.status === 413 ? `Tệp quá lớn (tối đa ${UPLOAD_MB} MB).` : r.data.status === 400 ? 'Tệp rỗng hoặc không đọc được.' : r.data.status === 429 ? 'Máy chủ đang bận, hãy thử lại sau ít giây.' : undefined
  return { ok: false, msg: viReason(msg, byStatus) }
}

export const fileState = (id: number) => get<FileState>(`/drive/files/${id}`)

export interface BizColumn { name: string; type: 'number' | 'date' | 'text' }
export interface BizSheet { index: number; name: string; row_count: number; col_count: number; truncated?: boolean; columns: BizColumn[]; sample: string[][] }
export interface BizPreview { filename: string; readable: boolean; reason?: string; sheets: BizSheet[]; data_as_of: { date: string | null; source: 'filename' | 'column' | null }; suggested_name: string; suggested_space?: SpaceHint | null; suggested_placement?: SuggestedPlace | null }

/** Xem trước bảng tra cứu (chưa lưu gì, không AI). */
export async function previewBusiness(file: LocalFile): Promise<BizPreview> {
  if (!file.bytes) throw new Error('Không đọc được nội dung tệp')
  const r = await deskApi().uploadForm({ path: '/drive/business/preview', token: getToken(), files: [{ name: file.name, bytes: file.bytes }], fields: {} })
  if (!r.ok || !r.data) throw new Error(viReason(r.error, 'Chưa xem trước được tệp này.'))
  if (!r.data.ok) throw new Error(viReason(r.data.json?.RM, 'Chưa xem trước được tệp này.'))
  return r.data.json?.RD as BizPreview
}

export const BIZ_EXT = /\.(xlsx|xls|csv)$/i
export const showDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso)

/** Tệp quy trình vừa chọn ở "Từ tệp": giữ lại để form soạn đính kèm đúng tệp gốc vào bài khi lưu */
let sopSource: LocalFile | null = null
export const stashSopSource = (f: LocalFile | null) => { sopSource = f }
export const peekSopSource = () => sopSource
