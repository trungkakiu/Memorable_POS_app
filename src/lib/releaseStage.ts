import { create } from 'zustand'
import { get, put } from './api'
import type { Role } from './types'

export type ReleaseStage = 1 | 2 | 3

export interface ReleaseStageInfo {
  stage: ReleaseStage
  version: string
  name: string
  shortLabel: string
  summary: string
  targetUsers: string
  highlights: string[]
}

export const RELEASE_STAGES: ReleaseStageInfo[] = [
  {
    stage: 1,
    version: 'Phiên bản 1.0',
    name: 'Cấp độ 1 (Lớp 1 – Enterprise Knowledge Brain): Đầu vào, Đầu ra & Quy trình Tài liệu',
    shortLabel: 'Cấp độ 1 (v1.0)',
    summary: 'Xây dựng Kho tri thức tập trung (Memory/Knowledge) & Kiểm soát (Governance): chuẩn hóa đầu vào, phân loại lĩnh vực/thẻ, quy trình duyệt 4 bước, tra cứu chuẩn, hỏi đáp với trợ lý AI có trích nguồn và điều hành kỷ luật thực thi của CEO.',
    targetUsers: 'Toàn bộ phòng ban (Soạn thảo & Tra cứu), Kiểm duyệt viên (Duyệt & Chính thống), CEO (Giám sát kho, Tài liệu kiểm soát, Tài liệu hạn chế & Giao chỉ đạo chuẩn hóa), Admin',
    highlights: [
      'Kho tri thức tập trung (Cây thư mục, tải tệp, OCR chuẩn hóa dữ liệu đầu vào)',
      'Governance: Quy trình duyệt 4 bước (Nháp → Chờ duyệt → Chính thức → Rà soát định kỳ)',
      'Phân loại Lĩnh vực, Thẻ, Mẫu nội dung & Tài liệu kiểm soát bắt buộc đọc',
      'Hỏi đáp với trợ lý AI có trích nguồn (văn phòng gõ, xưởng nói hoặc chụp ảnh để hỏi)',
      'CEO tham gia từ Cấp độ 1: Giám sát độ phủ kho, kiểm soát % đã đọc SOP, xem tài liệu Hạn chế & giao Chỉ đạo (/chi-dao) cho các phòng ban',
    ],
  },
  {
    stage: 2,
    version: 'Phiên bản 2.0',
    name: 'Cấp độ 2 (Lớp 2 – Enterprise AI Harness): Tác nghiệp Phòng ban & Điều hành CEO Chủ động',
    shortLabel: 'Cấp độ 2 (v2.0)',
    summary: 'Kích hoạt Bộ điều hành AI (HARNESS + LLM) cho khối Kinh doanh (CRM), Nhân sự (HRBP), Sản xuất (FMRP) và Bàn điều hành phân tích chủ động cho CEO.',
    targetUsers: 'Phòng Kinh doanh, Tài chính, Nhân sự, Sản xuất/Kiểm nghiệm, Quản lý & Giám đốc (CEO)',
    highlights: [
      'Phòng ban & Sản xuất: Chuyển âm thanh, So sánh tài liệu, Báo hỏng & Hướng dẫn xử lý, Lộ trình người mới',
      'CEO & Quản lý: Bản tin sáng/tuần, Tri thức công ty (Luồng tri thức, Sức khỏe, Điểm mù, Người chủ chốt, ROI)',
      'Cố vấn điều hành chủ động: Chỉ ra điểm mạnh/yếu thực trạng tri thức, gợi ý giải pháp, giao Chỉ đạo & Rút tri thức',
    ],
  },
  {
    stage: 3,
    version: 'Phiên bản 3.0',
    name: 'Cấp độ 3 (Lớp 3 – Business AI Agents): Bến cảng Tri thức & Hệ sinh thái Agent / API',
    shortLabel: 'Cấp độ 3 (v3.0)',
    summary: 'Mở Bến cảng Tri thức (Module kiến thức, Bộ não 3D, Quy tắc tự động) và Cổng tích hợp (/integration/v1/*) cho các Agent CRM, HRBP, FMRP, ChatMQL, Truy xuất nguồn gốc & Kiểm nghiệm.',
    targetUsers: 'Business AI Agents (CRM, HRBP, FMRP, ChatMQL, Truy xuất nguồn gốc, Kiểm nghiệm), CEO & Admin',
    highlights: [
      'Tự động băm tài liệu thành Module kiến thức chuẩn hóa & Bản đồ Bộ não tri thức 3D',
      'Trợ lý chuyên trách theo nghiệp vụ, Quy tắc tự động hóa & Việc AI đề xuất',
      'Trung tâm Agent & Cổng Tích hợp Dữ liệu có khóa (/agent-gateway & /integration/v1/* — 38 API)',
    ],
  },
]

const STORAGE_KEY = 'memorable.release_stage'

const readInitialStage = (): ReleaseStage => {
  try {
    const raw = Number(localStorage.getItem(STORAGE_KEY))
    if (raw === 1 || raw === 2 || raw === 3) return raw
  } catch { /* bỏ qua */ }
  // Chưa biết cấp độ (máy mới, máy chủ đang bận): hiện ít tính năng nhất cho tới khi hỏi được máy chủ, tránh lộ tính năng chưa mở
  return 1
}

interface ReleaseStageState {
  stage: ReleaseStage
  adminPreview: ReleaseStage | null
  loading: boolean
  setStageLocal: (stage: ReleaseStage) => void
  setAdminPreview: (stage: ReleaseStage | null) => void
  fetchStage: () => Promise<ReleaseStage>
  updateStageOnServer: (stage: ReleaseStage) => Promise<void>
}

export const useReleaseStage = create<ReleaseStageState>((set) => ({
  stage: readInitialStage(),
  adminPreview: null,
  loading: false,
  setStageLocal: (stage) => {
    try { localStorage.setItem(STORAGE_KEY, String(stage)) } catch { /* bỏ qua */ }
    set({ stage })
  },
  setAdminPreview: (adminPreview) => set({ adminPreview }),
  fetchStage: async () => {
    try {
      const r = await get<{ release_stage: number }>('/user/release')
      const s: ReleaseStage = r?.release_stage === 1 || r?.release_stage === 2 ? r.release_stage : 3
      try { localStorage.setItem(STORAGE_KEY, String(s)) } catch { /* bỏ qua */ }
      set({ stage: s })
      return s
    } catch {
      return readInitialStage()
    }
  },
  updateStageOnServer: async (stage) => {
    set({ loading: true })
    try {
      await put('/admin/settings/release_stage', {
        value: String(stage),
        description: 'Cấp độ phiên bản hệ thống hiện tại do Admin cấp phát (1, 2 hoặc 3)',
      })
      try { localStorage.setItem(STORAGE_KEY, String(stage)) } catch { /* bỏ qua */ }
      set({ stage, loading: false })
    } catch (e) {
      set({ loading: false })
      throw e
    }
  },
}))

/** Sự cố ẨN với MỌI vai (20/11/2026, chủ sản phẩm: chưa cần thiết). Đặt true để mở lại: thanh bên, Công cụ khác, các ô số, huy hiệu,
 *  thông báo và liên kết trỏ tới sự cố cùng hiện lại. Mã, route và dữ liệu không bị xóa; mở thẳng đường dẫn thì hiện "Tính năng này chưa mở". */
export const INCIDENTS_ENABLED = false
/** Công tắc nút "Nhắc người nhận" (Chỉ đạo), "Nhắc kiểm duyệt" (Phòng nào chậm) và dòng "Đã nhắc lúc …". Đang BẬT (20/11/2026: chủ sản phẩm giữ nguyên ứng dụng). Đổi false để ẩn. */
export const NUDGE_ENABLED = true
const INCIDENT_PATHS = ['/incidents', '/su-co']
export const isIncidentPath = (to: string) => {
  const clean = (to || '/').split('?')[0].replace(/\/+$/, '') || '/'
  return INCIDENT_PATHS.some((p) => clean === p || clean.startsWith(p + '/'))
}

/** Xác định một đường dẫn thuộc Cấp độ phát hành tối thiểu nào (1, 2 hay 3). */
export function minStageForPath(to: string): ReleaseStage {
  const clean = (to || '/').split('?')[0].replace(/\/+$/, '') || '/'

  // Cấp độ 3: Bến cảng Tri thức & Hệ sinh thái Agent
  const stage3Prefixes = [
    '/bo-nao-tri-thuc',
    '/kho-kien-thuc',
    '/trung-tam-agent',
    '/phong-agent',
    '/phieu-thang',
    '/tro-ly-chuyen-trach',
    '/quy-tac-tu-dong',
    '/ai-de-xuat',
    '/agents',
    '/tro-ly',
    '/connection',
  ]
  if (stage3Prefixes.some((p) => clean === p || clean.startsWith(p + '/'))) {
    return 3
  }

  // Đăng hướng dẫn xử lý lỗi (runbook) là đăng tài liệu: mở từ Cấp độ 1 (20/11/2026). Trung tâm sự cố vẫn riêng và đang tắt.
  if (clean === '/runbooks/import') return 1

  // Cấp độ 2: Xử lý thông minh theo vai trò phòng ban & Điều hành CEO chủ động
  // Chat AI (/ai, /hoi của khối Sản xuất) thuộc Cấp độ 1 theo chốt của chủ sản phẩm 13/11/2026.
  // Báo hỏng của xưởng (/bao-hong) tạm ẨN theo chủ sản phẩm 20/11/2026: chuyển lên Cấp độ 2 (bật lại = đưa về Cấp độ 1 hoặc bật Cấp độ 2).
  // /su-co và /incidents (trung tâm sự cố) vẫn ở Cấp độ 2.
  // 21/11/2026 (chủ sản phẩm): /transcribe (Chuyển âm thanh), /compare (So sánh tài liệu) và /doc-thanh-tieng (Đọc thành tiếng) mở từ Cấp độ 1, cùng Hoàn thành tài liệu và Mẫu câu hỏi ở menu Tiện ích.
  const stage2Prefixes = [
    '/bao-hong',
    '/autofill',
    '/incidents',
    '/su-co',
    '/so-lieu',
    '/hoi-nguoi-biet',
    '/rut-tri-thuc',
    '/lo-trinh',
    '/lo-trinh-nhan-vien',
    '/ghi-kinh-nghiem',
    '/import-knowledge',
    '/runbooks',
    '/web-sources',
    '/ban-tin',
    '/tri-thuc',
    '/research',
  ]
  if (stage2Prefixes.some((p) => clean === p || clean.startsWith(p + '/'))) {
    return 2
  }

  // Cấp độ 1 (rút gọn, không cần AI): /reports mở cho kiểm duyệt viên, admin, người bảo trợ, giám đốc; các phần cần AI ẩn ngay trong trang.

  // Cấp độ 1: Nền tảng Đầu vào - Đầu ra, Kho tệp, Tài liệu, Kiểm duyệt, Danh mục, Tra cứu chuẩn
  return 1
}

/** Kiểm tra một đường dẫn có được mở cho vai trò hiện tại ở Phiên bản phát hành hiện hành hay không. */
export function isPathReleased(
  to: string,
  role?: Role,
  stage: ReleaseStage = useReleaseStage.getState().stage,
  adminPreview: ReleaseStage | null = useReleaseStage.getState().adminPreview,
): boolean {
  if (!role) return false
  if (!INCIDENTS_ENABLED && isIncidentPath(to)) return false
  const clean = (to || '/').split('?')[0].replace(/\/+$/, '') || '/'
  // Admin luôn truy cập được trang gốc, cài đặt, người dùng, công cụ khác; nếu không bật chế độ xem thử thì thấy toàn bộ
  if (role === 'admin') {
    if (!adminPreview) return true
    if (clean === '/' || clean === '/admin-settings' || clean === '/users' || clean === '/quan-tri') return true
    return minStageForPath(to) <= adminPreview
  }
  return minStageForPath(to) <= stage
}
