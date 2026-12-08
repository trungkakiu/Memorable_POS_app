// Nghiệp vụ = một đầu việc cụ thể trong lĩnh vực (Nhập kho nguyên liệu, Tính lương...). Kiểu dữ liệu, cây lĩnh vực > nghiệp vụ (nhớ tạm), luật nhỏ dùng chung khi tải lên.
import { useCallback, useEffect, useState } from 'react'
import { get } from './api'

export interface NghiepVu { id: number; space_id: number; name: string; description: string; created_by_ai: boolean; item_count: number }
export interface NvSpace { id: number; name: string; created_by_ai: boolean; restricted: boolean; nghiep_vu: NghiepVu[]; nghiep_vu_count: number; item_count: number }

/** Gợi ý của máy chủ cho một tệp: lĩnh vực và nghiệp vụ (id = null nghĩa là sẽ tạo mới khi lưu) */
export interface SuggestedPlace {
  space: { id: number | null; name: string; is_new: boolean; confidence: number; uncertain: boolean; reason: string } | null
  business: { id: number | null; name: string; is_new: boolean } | null
  by?: string
}
/** Lựa chọn của người dùng: "Để AI xếp" (auto) hoặc chọn tay lĩnh vực (và nghiệp vụ nếu có) */
export interface Placement { auto: boolean; spaceId: number | null; businessId: number | null }
export const AUTO_PLACE: Placement = { auto: true, spaceId: null, businessId: null }

let cache: NvSpace[] | null = null
let inflight: Promise<NvSpace[]> | null = null
const listeners = new Set<(s: NvSpace[]) => void>()
const fetchTree = (force = false): Promise<NvSpace[]> => {
  if (!force && cache) return Promise.resolve(cache)
  if (!inflight) inflight = get<{ spaces: NvSpace[] }>('/nghiep-vu/tree').then((r) => { cache = r.spaces; listeners.forEach((f) => f(r.spaces)); return r.spaces }).finally(() => { inflight = null })
  return inflight
}
/** Cây lĩnh vực > nghiệp vụ. `reload()` sau khi tạo, đổi tên, gộp. */
export function useNghiepVuTree() {
  const [spaces, setSpaces] = useState<NvSpace[] | null>(cache)
  const [error, setError] = useState('')
  useEffect(() => {
    listeners.add(setSpaces)
    fetchTree(true).catch((e) => setError(e?.full || e?.message || 'Không tải được danh sách nghiệp vụ'))
    return () => { listeners.delete(setSpaces) }
  }, [])
  const reload = useCallback(() => fetchTree(true), [])
  return { spaces, error, reload }
}

/** Chữ hiện ở ô chọn: "Sản xuất › Nhập kho" (chọn tay) */
export const placeText = (spaces: NvSpace[] | null, p: Placement) => {
  const s = spaces?.find((x) => x.id === p.spaceId)
  if (!s) return ''
  const b = s.nghiep_vu.find((x) => x.id === p.businessId)
  return b ? `${s.name} › ${b.name}` : s.name
}
/** Chữ gợi ý của máy: "Sản xuất › Nhập kho (mới)" */
export const suggestText = (s: SuggestedPlace | null | undefined) => {
  if (!s || !s.space) return ''
  const sp = `${s.space.name}${s.space.is_new ? ' (mới)' : ''}`
  return s.business ? `${sp} › ${s.business.name}${s.business.is_new ? ' (mới)' : ''}` : `${sp} › Chưa xếp nghiệp vụ`
}
/** Phần gửi lên máy chủ cho một lựa chọn. "Để AI xếp" mà chưa có gợi ý thì không có phần nào (nơi gọi bắt chọn tay). */
export const placeFields = (p: Placement, s: SuggestedPlace | null | undefined): { space_id?: number; business_id?: number; placement?: Record<string, unknown> } => {
  if (!p.auto) return p.spaceId ? { space_id: p.spaceId, ...(p.businessId ? { business_id: p.businessId } : {}) } : {}
  if (!s || !s.space) return {}
  return { placement: {
    ...(s.space.id ? { space_id: s.space.id } : { space_name: s.space.name }),
    ...(s.business ? (s.business.id ? { business_id: s.business.id } : { business_name: s.business.name }) : {}),
  } }
}
export const placeReady = (p: Placement, s: SuggestedPlace | null | undefined) => (p.auto ? !!(s && s.space) : !!p.spaceId)
