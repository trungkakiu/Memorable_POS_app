// 5 kho hiển thị của Kho tri thức (28/11/2026). Khớp 4 loại "Đóng góp tài liệu nhanh" ở trang chủ + Kho chung.
// Chỉ là ánh xạ hiển thị trên dữ liệu cũ; máy chủ: services/items/kho.js (GET /items?kho=&loai=, GET /drive/scopes → kho_counts, business_kinds).
//   Kho cũ "Quy trình"       → Nghiệp vụ › Quy trình (quy trình SOP); Hướng dẫn xử lý lỗi (runbook) tách thành kho riêng
//   Kho cũ "Nghiệp vụ"       → Nghiệp vụ › Bảng tra cứu
//   Kho cũ "Tài liệu văn bản" → Tài liệu / Bài viết (mẫu câu hỏi tách riêng; tài liệu đã gắn một nghiệp vụ nằm trong Nghiệp vụ)
export type Kho = 'all' | 'business' | 'document' | 'runbook' | 'prompt'
export type Loai = 'process' | 'rule' | 'knowledge' | 'table'

export const KHO_LIST: { key: Kho; label: string; hint: string }[] = [
  { key: 'all', label: 'Kho chung', hint: 'Tất cả tài liệu' },
  { key: 'business', label: 'Nghiệp vụ', hint: 'Quy trình, quy tắc, bảng tra cứu' },
  { key: 'document', label: 'Tài liệu / Bài viết', hint: 'Văn bản và bài viết' },
  { key: 'runbook', label: 'Hướng dẫn xử lý lỗi', hint: 'Làm gì khi gặp lỗi' },
  { key: 'prompt', label: 'Mẫu câu hỏi', hint: 'Câu hỏi soạn sẵn' },
]
export const LOAI_LIST: { key: Loai; label: string }[] = [
  { key: 'process', label: 'Quy trình' },
  { key: 'rule', label: 'Quy tắc' },
  { key: 'knowledge', label: 'Kiến thức chuyên môn' },
  { key: 'table', label: 'Bảng tra cứu' },
]

export const isKho = (s: unknown): s is Kho => KHO_LIST.some((k) => k.key === s)
export const isLoai = (s: unknown): s is Loai => LOAI_LIST.some((k) => k.key === s)

/** Địa chỉ cũ (?kho=process|business|document theo 3 kho cũ) → kho mới + loại nhỏ. `business` cũ là bảng tra cứu nhưng nay là cả Nghiệp vụ. */
export function legacyKho(kho: string | null, loai: string | null): { kho: Kho | null; loai: Loai | null } {
  if (kho === 'process') return { kho: 'business', loai: 'process' }
  if (kho === 'business') return { kho: 'business', loai: isLoai(loai) ? loai : null }
  return { kho: isKho(kho) ? kho : null, loai: isLoai(loai) && kho === 'business' ? loai : null }
}

export interface KhoCounts {
  total?: number
  kho_counts?: { business: number; document: number; runbook: number; prompt: number }
  business_kinds?: Record<Loai, number>
}
export const khoCount = (c: KhoCounts | undefined, k: Kho): number | undefined => (!c ? undefined : k === 'all' ? c.total : c.kho_counts?.[k])
