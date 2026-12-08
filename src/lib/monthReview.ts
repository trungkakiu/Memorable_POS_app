import { ApiError, get, patch, post } from './api'

// Phiếu tháng (máy chủ: /hcns/month-reviews). Trợ lý HCNS chỉ tổng hợp số liệu và quan sát; nhận xét và xếp loại là của trưởng phòng và CEO.
export type MrStatus = 'draft' | 'manager_done' | 'ceo_done'
export type MrGrade = 'A' | 'B' | 'C' | 'D'
export interface MrCan { view: boolean; manager_edit: boolean; manager_send: boolean; ceo_edit: boolean; ceo_finalize: boolean; set_show_agent: boolean }
export interface MrItem {
  id: number; month: string; status: MrStatus; status_label: string
  employee: { code: string; name: string | null; job_title: string | null }
  department: { code: string | null; name: string | null }
  route: 'manager' | 'ceo'; skip_reason: string | null; skip_reason_label: string | null
  deadline_day: string | null; overdue: boolean; has_manager_comment: boolean
  manager_grade: MrGrade | null; ceo_grade: MrGrade | null; show_agent_to_employee: boolean
  observation_flag: string | null; observation_flag_label: string | null; insufficient_data: boolean
  updated_at: string | null; can?: MrCan
}
export type MrFigureGroup = 'chuyen_can' | 'nop_bao_cao' | 'chat_luong_bao_cao' | 'ke_hoach_tuan'
export type MrTrend = 'tang' | 'giam' | 'nhu_cu'
export interface MrObservation { text: string; citations?: ({ ngay?: string } | string)[]; kind?: string }
export interface MrComment { comment: string | null; grade: MrGrade | null; at: string | null; by: string | null }
export interface MrGoal { noi_dung: string; ket_qua: 'co_bang_chung' | 'chua_thay' | 'khong_ro' | 'chua_doi_chieu'; ngay: string[] }
export interface MrEvidence {
  chuyen_can?: {
    ngay_den_muon?: { ngay: string; gio_vao: string; moc_chot: string | null }[]
    ngay_chua_cham_cong?: { ngay: string; da_giai_trinh: boolean }[]
    ngay_phep_cong_tac?: { ngay: string; loai: string }[]
    ngay_lam_tai_nha?: string[]
  }
  nop_bao_cao?: { khong_nop?: string[]; nop_bu?: string[] }
  chat_luong_bao_cao?: { chung_chung?: { ngay: string; diem: number }[]; tieu_bieu?: { ngay: string; diem: number; loai: string }[] }
  ke_hoach_tuan?: { tuan: string; tu_ngay: string; muc_tieu: MrGoal[] }[]
}
export interface MrDetail extends MrItem {
  figures: Partial<Record<MrFigureGroup, Record<string, unknown>>>
  compare: Partial<Record<MrFigureGroup, Record<string, MrTrend>>> | null
  meta: { so_ngay_lam_viec_thang?: number; so_ngay_co_du_lieu?: number; so_ngay_di_lam?: number; du_lieu_chua_du?: boolean; bao_cao_hom_nay_chua_tinh?: boolean } | null
  evidence: MrEvidence | null
  excerpts: { ngay: string; diem: number; loai: string; noi_dung: string | null }[]
  observations: MrObservation[]
  observations_hidden: boolean
  manager: MrComment
  ceo: MrComment
}
export interface MrDeptCount { code: string | null; name: string | null; total: number; draft: number; manager_done: number; ceo_done: number }
export interface MrSummary { month: string | null; total: number; by_status: Record<MrStatus, number>; direct_to_ceo: number; overdue_manager: number; by_department?: MrDeptCount[] }
export interface MrBody { comment?: string | null; grade?: MrGrade | null; show_agent_to_employee?: boolean }

const BASE = '/hcns/month-reviews'
export const listReviews = (month?: string) => get<{ month: string | null; items: MrItem[] }>(BASE, month ? { month } : undefined).then((r) => r.items)
export const summaryOf = (month?: string) => get<MrSummary>(`${BASE}/summary`, month ? { month } : undefined)
export const myReviews = () => get<{ items: MrDetail[] }>(`${BASE}/mine`).then((r) => r.items)
export const reviewDetail = (id: number) => get<MrDetail>(`${BASE}/${id}`)
export const saveManager = (id: number, b: MrBody) => patch<MrDetail>(`${BASE}/${id}/manager`, b)
export const sendToCeo = (id: number, b: MrBody) => post<MrDetail>(`${BASE}/${id}/send-ceo`, b)
export const saveCeo = (id: number, b: MrBody) => patch<MrDetail>(`${BASE}/${id}/ceo`, b)
export const finalizeReview = (id: number, b: MrBody) => post<MrDetail>(`${BASE}/${id}/finalize`, b)

/** Lỗi dễ hiểu cho người dùng (409 khi trạng thái không cho phép, 422 khi nhận xét có khóa hay mật khẩu). */
export function reviewError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 409) return e.message || 'Phiếu đã đổi trạng thái nên chưa làm được việc này. Bạn tải lại trang để xem phiếu mới nhất.'
    if (e.status === 422) return e.message || 'Nội dung nhận xét chưa hợp lệ, bạn kiểm tra lại.'
    if (e.status === 403) return 'Bạn không có quyền làm việc này với phiếu.'
    if (e.status === 404) return 'Không tìm thấy phiếu này, có thể phiếu đã đổi.'
    if (e.message) return e.message
  }
  return 'Chưa làm được, bạn thử lại sau ít giây nhé.'
}

export const GRADES: { v: MrGrade; label: string; hint: string }[] = [
  { v: 'A', label: 'A, Xuất sắc', hint: 'Vượt kỳ vọng, đều đặn cả tháng, có kết quả nổi bật' },
  { v: 'B', label: 'B, Đạt', hint: 'Đạt yêu cầu công việc' },
  { v: 'C', label: 'C, Cần cải thiện', hint: 'Có điểm yếu rõ, cần trưởng phòng kèm cặp' },
  { v: 'D', label: 'D, Không đạt', hint: 'Chưa đạt yêu cầu, cần trao đổi nghiêm túc' },
]
export const gradeText = (g: MrGrade | null | undefined) => (g ? GRADES.find((x) => x.v === g)?.label ?? g : 'Không xếp loại')

/** Trạng thái dễ hiểu theo người xem. */
export function statusText(i: Pick<MrItem, 'status' | 'route'>, ceo: boolean): string {
  if (i.status === 'ceo_done') return 'Đã chốt'
  if (i.status === 'manager_done') return ceo ? 'Chờ CEO chốt' : 'Đã gửi CEO'
  return i.route === 'ceo' ? 'Chờ CEO nhận xét' : 'Chưa nhận xét'
}
export const statusTone = (i: Pick<MrItem, 'status'>): 'ok' | 'soft' | 'warn' => (i.status === 'ceo_done' ? 'ok' : i.status === 'manager_done' ? 'soft' : 'warn')

export const monthText = (m: string) => `Tháng ${m.slice(5, 7)}/${m.slice(0, 4)}`
export const dayText = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso)
export const dayFull = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso)
export const citeDay = (c: { ngay?: string } | string) => (typeof c === 'string' ? c : c.ngay || '')
/** Bỏ dấu, hạ chữ thường để tìm theo tên. */
export const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim()
export const lastMonths = (n: number, from = new Date()): string[] => Array.from({ length: n }, (_, k) => { const d = new Date(from.getFullYear(), from.getMonth() - k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })

/** Nhãn và đơn vị của từng số liệu (khóa lấy từ máy chủ, không hiện ra cho người dùng). */
export const GROUPS: { id: MrFigureGroup; title: string; unit: string; items: { k: string; label: string }[] }[] = [
  { id: 'chuyen_can', title: 'Chuyên cần', unit: 'ngày', items: [
    { k: 'ngay_phai_di', label: 'Ngày phải đi làm' }, { k: 'ngay_den_dung_gio', label: 'Đến trước 8h15' }, { k: 'ngay_den_muon', label: 'Đến sau 8h15' },
    { k: 'ngay_chua_cham_cong_da_giai_trinh', label: 'Chưa chấm công, đã giải trình' }, { k: 'ngay_chua_cham_cong_chua_giai_trinh', label: 'Chưa chấm công, chưa giải trình' },
    { k: 'ngay_phep_cong_tac', label: 'Phép, công tác đã duyệt' }, { k: 'ngay_lam_tai_nha', label: 'Làm tại nhà' }] },
  { id: 'nop_bao_cao', title: 'Nộp báo cáo ngày', unit: 'báo cáo', items: [
    { k: 'bao_cao_phai_nop', label: 'Báo cáo phải nộp' }, { k: 'nop_dung_ngay', label: 'Nộp đúng ngày' }, { k: 'nop_bu_sang_hom_sau', label: 'Nộp bù sáng hôm sau' }, { k: 'khong_nop', label: 'Không nộp' }] },
  { id: 'chat_luong_bao_cao', title: 'Nội dung báo cáo', unit: 'báo cáo', items: [
    { k: 'so_bao_cao_da_cham', label: 'Báo cáo đã xem' }, { k: 'co_viec_cu_the', label: 'Có việc cụ thể' }, { k: 'co_ket_qua_hoac_con_so', label: 'Có kết quả hoặc con số' },
    { k: 'co_vuong_mac_va_ke_hoach', label: 'Có vướng mắc và kế hoạch tiếp' }, { k: 'chung_chung', label: 'Chỉ ghi chung chung' }] },
  { id: 'ke_hoach_tuan', title: 'Kế hoạch tuần', unit: 'mục', items: [
    { k: 'so_tuan_co_ke_hoach', label: 'Số tuần có kế hoạch' }, { k: 'so_muc_tieu_da_dat', label: 'Mục tiêu đã đặt' }, { k: 'muc_tieu_dat', label: 'Có trong báo cáo (đối chiếu thứ Sáu)' },
    { k: 'muc_tieu_chua_dat', label: 'Chưa thấy trong báo cáo' }, { k: 'muc_tieu_khong_ro', label: 'Chưa rõ' }] },
]
export const OFF_LABEL: Record<string, string> = { annual: 'phép năm', sick: 'nghỉ ốm', unpaid: 'nghỉ không lương', business_trip: 'công tác', other: 'nghỉ có duyệt', wfh: 'làm tại nhà' }
export const GOAL_LABEL: Record<MrGoal['ket_qua'], string> = { co_bang_chung: 'Có trong báo cáo ngày', chua_thay: 'Chưa thấy trong báo cáo', khong_ro: 'Chưa rõ', chua_doi_chieu: 'Chưa đối chiếu' }
