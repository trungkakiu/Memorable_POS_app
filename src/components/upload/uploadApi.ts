// Các lời gọi dùng chung của hộp Tải lên: gửi một tệp, xem trước bảng số liệu, theo dõi việc đọc tệp.
import { LocalFile, checkFile, deskApi, get, getToken } from '../../lib/api'

export interface FileState { id: number; title: string; suggested_title: string; summary: string; suggested_summary: string; state: string; attachment: { ingest_status: string | null; ingest_error: string | null } | null }
export interface SpaceRef { id: number; name: string; default_sensitivity_level?: 'internal' | 'restricted' | null }
export interface UploadResult { ok: boolean; itemId?: number; dup?: boolean; msg?: string; dupItem?: { id: number; title: string } }

const isVi = (m?: string | null) => !!m && /[À-ỹ]/.test(m)
export const viReason = (m?: string | null, fallback = 'Không tải lên được tệp này. Hãy kiểm tra tệp rồi thử lại.') => (isVi(m) ? m! : fallback)

/** Gửi một tệp lên kho (mục nháp chờ xác nhận). Lỗi trả bằng tiếng Việt, không ném. */
export async function uploadOne(file: LocalFile, fields: Record<string, string | number | boolean | undefined>, allowDuplicate = false): Promise<UploadResult> {
  const bad = checkFile(file) || (file.bytes ? null : 'Không đọc được nội dung tệp')
  if (bad) return { ok: false, msg: viReason(bad) }
  const r = await deskApi().uploadForm({ path: '/drive/upload', token: getToken(), files: [{ name: file.name, bytes: file.bytes! }], fields: { ...fields, allow_duplicate: allowDuplicate ? 'true' : undefined } })
  if (!r.ok || !r.data) return { ok: false, msg: viReason(r.error) }
  if (r.data.ok) {
    const u = (r.data.json?.RD as { uploaded?: { item_id?: number }[] } | null)?.uploaded?.[0]
    return u?.item_id ? { ok: true, itemId: u.item_id } : { ok: false, msg: 'Không tải lên được tệp này.' }
  }
  const rd = (r.data.json?.RD || null) as { rejected?: { duplicate?: { item_id?: number | null; title?: string }; message?: string }[] } | null
  const rej = rd?.rejected?.[0]
  const msg = rej?.message || r.data.json?.RM
  if (rej?.duplicate) return { ok: false, dup: true, msg: 'Đã có trong kho', dupItem: rej.duplicate.item_id ? { id: rej.duplicate.item_id, title: rej.duplicate.title || `bài số ${rej.duplicate.item_id}` } : undefined }
  return { ok: false, msg: viReason(msg) }
}

export const fileState = (id: number) => get<FileState>(`/drive/files/${id}`)

export interface BizColumn { name: string; type: 'number' | 'date' | 'text' }
export interface BizSheet { index: number; name: string; row_count: number; col_count: number; truncated?: boolean; columns: BizColumn[]; sample: string[][] }
export interface BizPreview { filename: string; readable: boolean; reason?: string; sheets: BizSheet[]; data_as_of: { date: string | null; source: 'filename' | 'column' | null }; suggested_name: string }

/** Xem trước bảng số liệu (chưa lưu gì, không AI). */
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
