// Màu nhấn của khung quản trị (Admin, Giám đốc). Đổi phương án: sửa ADM_SKIN ('a' xanh lá đậm, 'b' xám than).
// Khi xem thử có thể đặt localStorage 'memorable.admSkin' = 'a' | 'b' để thay mà không sửa mã. Người đọc/công nhân luôn giữ tím.
export type AdmSkin = 'a' | 'b'
export const ADM_SKIN: AdmSkin = 'a'
export const ADM_SKIN_KEY = 'memorable.admSkin'
export const admSkinNow = (): AdmSkin => {
  try { const v = localStorage.getItem(ADM_SKIN_KEY); if (v === 'a' || v === 'b') return v } catch { /* bỏ qua */ }
  return ADM_SKIN
}
// Admin, Giám đốc và Kiểm duyệt viên (trưởng phòng) dùng khung quản trị; Người đọc/Người đóng góp giữ tím.
export const isAdmRole = (role?: string) => role === 'admin' || role === 'ceo' || role === 'moderator'
