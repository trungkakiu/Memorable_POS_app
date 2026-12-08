import { ReactNode } from 'react'
import { BookOpenCheck, Eraser, ShieldCheck, Activity, AudioLines, BarChart3, BookCheck, Bot, Boxes, Brain, ClipboardCheck, ClipboardList, Clock, Compass, FileInput, FilePenLine, FileText, FolderTree, GitCompare, Globe, Gauge, HeartPulse, History, LayoutDashboard, Library, Megaphone, MessageCircleQuestion, MessagesSquare, Newspaper, NotebookPen, Route as RouteIcon, Search, Settings, Siren, Sparkles, Tags, Languages, LayoutTemplate, Upload, Users, Waypoints, Workflow, Wrench, Plug, ListChecks, FileSpreadsheet, Briefcase } from 'lucide-react'
import { can, type Cap } from './permissions'
import { isPathReleased } from './releaseStage'
import type { Role } from './types'

/** `notCap`: ẩn với người đã có một trong các quyền này (để một vị trí trên thanh bên đổi tên hoặc trang đích theo quyền).
 *  `only` / `not`: chỉ hiện cho các vai trò này / ẩn với các vai trò này. Thanh bên được cắt riêng cho từng vai trò để gọn (tối đa 15 mục);
 *  trang bị ẩn không mất: vẫn nằm ở Công cụ khác (ADMIN_HUB), ở Ctrl+K và ở các liên kết trong trang. */
export interface NavLeaf { id: string; to: string; label: string; icon: ReactNode; cap: Cap; notCap?: Cap | Cap[]; only?: Role[]; not?: Role[] }
export interface NavGroup { id: string; label?: string; /** Nhãn mảnh, không bấm thu gọn được (thanh bên theo bốn chặng) */ flat?: boolean; /** Ghim ở chân thanh bên */ pin?: boolean; items: NavLeaf[] }

const ICON = 20
const SM = 20

// Thanh bên của giao diện Quản lý, lọc theo quyền và theo vai trò; nhóm không còn mục nào thì không hiện, nhóm thu gọn được.
// Admin thiên về quản trị hệ thống, kiểm duyệt, Agent, dữ liệu; Giám đốc thiên về điều hành, báo cáo, chỉ đạo, tri thức;
// Kiểm duyệt viên về duyệt và lĩnh vực; Người đóng góp, Người đọc về việc của mình và học; Người bảo trợ về báo cáo.
// Admin và Giám đốc tối đa 15 mục. Mục tab của trang Tri thức công ty (`/tri-thuc?tab=...`) chỉ tìm bằng Ctrl+K.
const NOT_CEO: Cap = 'command'

export const NAV: NavGroup[] = [
  {
    id: 'top', items: [
      { id: 'home', to: '/', label: 'Tổng quan', icon: <LayoutDashboard size={ICON} />, cap: 'overview' },
      { id: 'home-plain', to: '/', label: 'Trang chủ', icon: <LayoutDashboard size={ICON} />, cap: 'read', notCap: 'overview' },
      { id: 'ask', to: '/ai', label: 'Hỏi đáp', icon: <MessageCircleQuestion size={ICON} />, cap: 'ask', notCap: NOT_CEO },
      // Giám đốc: trợ lý hỏi được cả tài liệu lẫn số liệu điều hành
      { id: 'ask-ceo', to: '/ai', label: 'Trợ lý', icon: <MessageCircleQuestion size={ICON} />, cap: 'command' },
    ]
  },
  {
    id: 'knowledge', label: 'Tri thức', items: [
      // Cây thư mục bên trái, danh sách tài liệu bên phải (cùng trang với Kho tệp /kho-tep): admin và Giám đốc; Giám đốc xem và tải lên
      // Một mục duy nhất: chọn kho trước, trong trang có Cây thư mục và Danh sách tài liệu (thay cho mục "Tài liệu" cũ). Vai không xem được cây chỉ có Danh sách
      { id: 'kho-tri-thuc', to: '/kho-tri-thuc', label: 'Kho tri thức', icon: <FolderTree size={ICON} />, cap: 'drive' },
      { id: 'kho-tri-thuc-list', to: '/kho-tri-thuc', label: 'Kho tri thức', icon: <FolderTree size={ICON} />, cap: 'read', notCap: 'drive' },
      // Trang do phiên bản đồ 3D làm: mô hình nơ-ron và danh sách tri thức đã chia module
      { id: 'so-tay', to: '/so-tay', label: 'Sổ tay xử lý lỗi', icon: <BookOpenCheck size={ICON} />, cap: 'read', not: ['ceo'] },
      { id: 'bo-nao', to: '/bo-nao-tri-thuc', label: 'Bộ não tri thức', icon: <Brain size={ICON} />, cap: 'drive' },
      { id: 'modules', to: '/kho-kien-thuc', label: 'Module kiến thức', icon: <Boxes size={ICON} />, cap: 'modules' },
      { id: 'catalog', to: '/spaces', label: 'Lĩnh vực', icon: <Library size={ICON} />, cap: 'moderate', not: ['admin'] },
      { id: 'controlled', to: '/tai-lieu-kiem-soat', label: 'Tài liệu kiểm soát', icon: <BookCheck size={ICON} />, cap: 'audit', not: ['admin'] },
    ]
  },
  {
    id: 'ceo', label: 'Điều hành', items: [
      { id: 'weekly', to: '/ban-tin', label: 'Bản tin tuần', icon: <Newspaper size={ICON} />, cap: 'executive', not: ['admin'] },
      // Luồng tri thức, Sức khỏe, Điểm mù, Người chủ chốt, Giá trị đầu tư là các tab của trang này (cũng tìm được bằng Ctrl+K)
      { id: 'company-knowledge', to: '/tri-thuc', label: 'Tri thức công ty', icon: <Waypoints size={ICON} />, cap: 'command' },
      { id: 'directives', to: '/chi-dao', label: 'Chỉ đạo', icon: <Megaphone size={ICON} />, cap: 'command' },
    ]
  },
  {
    id: 'work', label: 'Công việc', items: [
      { id: 'review', to: '/reviews', label: 'Cần duyệt', icon: <ClipboardCheck size={ICON} />, cap: 'moderate' },
      { id: 'tasks', to: '/tasks', label: 'Việc của tôi', icon: <ClipboardList size={ICON} />, cap: 'write', notCap: 'moderate' },
      { id: 'my-path', to: '/lo-trinh', label: 'Lộ trình của tôi', icon: <RouteIcon size={ICON} />, cap: 'learn', only: ['reader', 'contributor'] },
      { id: 'ask-experts', to: '/hoi-nguoi-biet', label: 'Câu hỏi chờ trả lời', icon: <MessagesSquare size={ICON} />, cap: 'ask', not: ['admin', 'ceo'] },
      { id: 'capture', to: '/rut-tri-thuc', label: 'Rút tri thức', icon: <NotebookPen size={ICON} />, cap: 'capture', only: ['moderator'] },
      { id: 'onboarding', to: '/lo-trinh-nhan-vien', label: 'Lộ trình người mới', icon: <RouteIcon size={ICON} />, cap: 'moderate', only: ['moderator'] },
      { id: 'my-directives', to: '/chi-dao', label: 'Chỉ đạo', icon: <Megaphone size={ICON} />, cap: 'write', not: ['admin'] },
      { id: 'incident', to: '/incidents', label: 'Sự cố', icon: <Siren size={ICON} />, cap: 'read' },
    ]
  },
  {
    id: 'analysis', label: 'Phân tích', items: [
      { id: 'report', to: '/reports', label: 'Báo cáo', icon: <BarChart3 size={ICON} />, cap: 'report' },
      { id: 'gaps', to: '/cau-hoi-chua-co-dap-an', label: 'Chưa có đáp án', icon: <MessageCircleQuestion size={ICON} />, cap: 'gaps' },
    ]
  },
  {
    id: 'system', label: 'Hệ thống', items: [
      { id: 'users', to: '/users', label: 'Người dùng', icon: <Users size={ICON} />, cap: 'admin' },
      { id: 'settings', to: '/admin-settings', label: 'Cài đặt', icon: <Settings size={ICON} />, cap: 'admin' },
      { id: 'agents-center', to: '/trung-tam-agent', label: 'Trung tâm Agent', icon: <Bot size={ICON} />, cap: 'agents' },
      { id: 'audit', to: '/audit', label: 'Nhật ký thao tác', icon: <History size={ICON} />, cap: 'audit', only: ['admin', 'ceo'] },
      { id: 'safety', to: '/an-toan-he-thong', label: 'An toàn hệ thống', icon: <ShieldCheck size={ICON} />, cap: 'admin' },
      // Admin và Giám đốc có quyền Điều hành nên cần dòng riêng; vai trò khác dùng dòng chung
      { id: 'more-admin', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'admin' },
      { id: 'more-ceo', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'command' },
      { id: 'more', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'read', notCap: ['admin', 'executive'] },
    ]
  },
]

// ---- Thu gọn giao diện Admin (20/11/2026): Admin chỉ lo tài liệu, quy trình duyệt bài và quản lý (người dùng, cài đặt).
// Đặt ADMIN_FOCUS = true để trả lại toàn bộ thanh bên, Công cụ khác và Tổng quan cũ của Admin. Không xóa trang hay route nào;
// chỉ ẩn khỏi thanh bên, Công cụ khác và Tổng quan. Vai khác không bị ảnh hưởng, quyền ở máy chủ không đổi.
export const ADMIN_FOCUS = true
/** Mục chỉ có trong thanh bên theo bốn chặng (không có trong NAV chung, nên vai khác và chế độ đầy đủ không bị đổi). */
const EXTRA: NavLeaf[] = [
  { id: 'f-import', to: '/import-knowledge', label: 'Dán văn bản để AI soạn', icon: <FilePenLine size={ICON} />, cap: 'write' },
  { id: 'f-batches', to: '/lo-tai-len', label: 'Lô tải gần đây', icon: <Upload size={ICON} />, cap: 'read' },
  { id: 'f-capture', to: '/rut-tri-thuc', label: 'Rút tri thức', icon: <NotebookPen size={ICON} />, cap: 'capture' },
  { id: 'f-periodic', to: '/ra-soat-dinh-ky', label: 'Rà soát định kỳ', icon: <ClipboardCheck size={ICON} />, cap: 'executive' },
  { id: 'f-nghiep-vu', to: '/nghiep-vu-ai', label: 'Lĩnh vực và nghiệp vụ mới', icon: <Briefcase size={ICON} />, cap: 'moderate' },
  { id: 'f-cost', to: '/reports?tab=cost', label: 'Chi phí AI', icon: <Gauge size={ICON} />, cap: 'report' },
  { id: 'f-asks', to: '/hoi-nguoi-biet', label: 'Câu hỏi chờ trả lời', icon: <MessagesSquare size={ICON} />, cap: 'ask' },
  { id: 'f-cleanup', to: '/don-du-lieu-thu', label: 'Dọn dữ liệu thử', icon: <Eraser size={ICON} />, cap: 'admin' },
  { id: 'f-weekly', to: '/ban-tin', label: 'Bản tin tuần', icon: <Newspaper size={ICON} />, cap: 'executive' },
]
/** Thanh bên theo bốn chặng của tri thức: Nhận vào, Kiểm soát, Vận hành, Kết quả; Cài đặt và Công cụ khác ghim cuối. Mục: id trong NAV hoặc EXTRA, hoặc { id, label } để đổi tên.
 *  Mọi trang khác nằm ở Công cụ khác (FLOW_HUB) và Ctrl+K; không xóa route nào. */
type FlowItem = string | { id: string; label: string }
interface FlowGroupSpec { id: string; label?: string; pin?: boolean; ids: FlowItem[] }
export const ADMIN_FOCUS_NAV: FlowGroupSpec[] = [
  { id: 'top', ids: [{ id: 'home', label: 'Tổng quan' }] },
  { id: 'st-1', label: 'Nhận vào', ids: ['kho-tri-thuc'] },
  { id: 'st-2', label: 'Kiểm soát', ids: ['review', 'users'] },
  { id: 'st-3', label: 'Vận hành', ids: ['ask', 'f-cost'] },
  { id: 'st-4', label: 'Kết quả', ids: ['gaps', 'report'] },
  { id: 'pin', pin: true, ids: ['settings', 'more-admin'] },
]
/** Giám đốc: chỉ những mục Giám đốc có quyền và đã mở ở cấp độ hiện tại. */
export const CEO_FLOW_NAV: FlowGroupSpec[] = [
  { id: 'top', ids: [{ id: 'home', label: 'Tổng quan' }] },
  { id: 'st-1', label: 'Nhận vào', ids: ['kho-tri-thuc'] },
  { id: 'st-3', label: 'Vận hành', ids: ['ask-ceo'] },
  { id: 'st-4', label: 'Kết quả', ids: ['directives', 'gaps', 'report'] },
  { id: 'pin', pin: true, ids: ['more-ceo'] },
]
/** Công cụ khác của Admin khi ADMIN_FOCUS: chỉ các trang phục vụ tài liệu và duyệt bài (đường dẫn gốc, không kèm query). */
export const ADMIN_FOCUS_HUB = ['/tags', '/synonyms', '/templates', '/lo-tai-len', '/audit', '/spaces', '/nghiep-vu-ai', '/knowledge']
export const isAdminFocus = (role: Role | undefined) => ADMIN_FOCUS && role === 'admin'
/** Thanh bên gom theo bốn chặng: Admin (cùng cờ ADMIN_FOCUS) và Giám đốc. */
const isFlowMenu = (role: Role | undefined) => isAdminFocus(role) || role === 'ceo'

/** Các nhóm của thanh bên theo quyền, vai trò và cấp độ phiên bản đã phát hành, không có nhóm rỗng. */
export const navFor = (role: Role | undefined): NavGroup[] =>
  isFlowMenu(role) ? navForFocus(role) : navForAll(role)

const navForFocus = (role: Role | undefined): NavGroup[] => {
  const byId = new Map([...NAV.flatMap((g) => g.items), ...EXTRA].map((i) => [i.id, i]))
  return (role === 'ceo' ? CEO_FLOW_NAV : ADMIN_FOCUS_NAV).map((g) => ({
    id: g.id, label: g.label, flat: !!g.label, pin: g.pin,
    items: g.ids.map((x) => {
      const leaf = byId.get(typeof x === 'string' ? x : x.id)
      return leaf && typeof x !== 'string' ? { ...leaf, label: x.label } : leaf
    }).filter((i): i is NavLeaf => !!i && can(role, i.cap) && isPathReleased(i.to, role)),
  })).filter((g) => g.items.length)
}

const navForAll = (role: Role | undefined): NavGroup[] =>
  NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => can(role, i.cap) && ![i.notCap ?? []].flat().some((c) => can(role, c))
      && (!i.only || (!!role && i.only.includes(role))) && !(role && i.not?.includes(role))
      && isPathReleased(i.to, role)),
  })).filter((g) => g.items.length)

/** `paletteOnly`: chỉ để tìm bằng Ctrl+K, không hiện ở trang Công cụ khác (ví dụ các tab của trang Tri thức công ty). */
export interface HubLink { to: string; label: string; hint: string; cap: Cap; icon?: ReactNode; paletteOnly?: boolean }
export interface HubSection { title: string; about: string; links: HubLink[] }

// Mọi trang không có mục trên thanh bên của một vai trò đều nằm ở đây, nhóm theo mục đích. Trang vẫn hoạt động như cũ, chỉ gom về một chỗ.
// Mục đã có trên thanh bên của người đang xem thì hubFor bỏ đi; người không có mục đó vẫn vào từ đây (và từ Ctrl+K).
export const ADMIN_HUB: HubSection[] = [
  {
    title: 'Tri thức', about: 'Tài liệu, kho, lĩnh vực và dữ liệu nguồn', links: [
      { to: '/kho-tri-thuc', label: 'Kho tri thức', hint: 'Chọn kho, xem cây thư mục hoặc danh sách tài liệu', cap: 'read', icon: <FolderTree size={SM} /> },
      { to: '/bo-nao-tri-thuc', label: 'Bộ não tri thức', hint: 'Bản đồ các mảng tri thức đã chia', cap: 'drive', icon: <Brain size={SM} /> },
      { to: '/kho-kien-thuc', label: 'Module kiến thức', hint: 'Tài liệu được AI chia thành phần nhỏ, xếp theo chủ đề cho trợ lý tìm', cap: 'modules', icon: <Boxes size={SM} /> },
      { to: '/kho-tri-thuc?kho=all&xem=ds&type=runbook', label: 'Hướng dẫn xử lý', hint: 'Các bước làm theo khi gặp lỗi máy hoặc quy trình', cap: 'read', icon: <ListChecks size={SM} /> },
      { to: '/tai-lieu-kiem-soat', label: 'Tài liệu kiểm soát', hint: 'Tài liệu bắt buộc đọc, ai đã xác nhận', cap: 'audit', icon: <BookCheck size={SM} /> },
      { to: '/search', label: 'Tìm kiếm', hint: 'Tìm theo từ khóa trong toàn bộ kho', cap: 'read', icon: <Search size={SM} /> },
      { to: '/spaces', label: 'Lĩnh vực', hint: 'Các lĩnh vực nội dung của công ty', cap: 'read', icon: <Library size={SM} /> },
      { to: '/nghiep-vu-ai', label: 'Lĩnh vực và nghiệp vụ mới', hint: 'AI mới thêm khi tải tài liệu: giữ, đổi tên, gộp, lưu trữ', cap: 'moderate', icon: <Briefcase size={SM} /> },
      { to: '/tags', label: 'Thẻ và nhóm kiến thức', hint: 'Phân loại tài liệu', cap: 'read', icon: <Tags size={SM} /> },
      { to: '/synonyms', label: 'Từ đồng nghĩa', hint: 'Giúp tìm kiếm hiểu từ địa phương', cap: 'read', icon: <Languages size={SM} /> },
      { to: '/templates', label: 'Mẫu nội dung', hint: 'Mẫu dùng khi soạn tài liệu', cap: 'read', icon: <LayoutTemplate size={SM} /> },
      { to: '/lo-tai-len', label: 'Lô tải gần đây', hint: 'Các lần tải tài liệu lên và kết quả từng lô', cap: 'read', icon: <Upload size={SM} /> },
      { to: '/import-knowledge', label: 'Dán văn bản để AI soạn', hint: 'Email, biên bản, ghi chú: AI soạn sẵn bản nháp', cap: 'write', icon: <FilePenLine size={SM} /> },
      { to: '/runbooks/import', label: 'Nhập hướng dẫn xử lý', hint: 'Nhập hàng loạt từ tệp mẫu', cap: 'write', icon: <FileInput size={SM} /> },
      { to: '/web-sources', label: 'Nguồn Internet đã học', hint: 'Kiểm tra thông tin AI lấy từ Internet', cap: 'moderate', icon: <Globe size={SM} /> },
      { to: '/knowledge', label: 'Sức khỏe dữ liệu', hint: 'Tệp đã đọc, tệp lỗi, tài liệu mâu thuẫn', cap: 'admin', icon: <HeartPulse size={SM} /> },
    ]
  },
  {
    title: 'Điều hành', about: 'Số liệu, báo cáo và chỉ đạo của ban giám đốc', links: [
      { to: '/dieu-hanh', label: 'Điểm cần chú ý', hint: 'Những điểm cần chú ý của kho tài liệu', cap: 'executive', icon: <Gauge size={SM} /> },
      { to: '/ban-tin', label: 'Bản tin tuần', hint: 'Rủi ro, việc cần quyết và con số của tuần, lưu mỗi sáng thứ Hai', cap: 'executive', icon: <Newspaper size={SM} /> },
      { to: '/chi-dao', label: 'Chỉ đạo', hint: 'Việc được giao và theo dõi tiến độ', cap: 'write', icon: <Megaphone size={SM} /> },
      { to: '/reports', label: 'Báo cáo', hint: 'Mức dùng, chi phí AI, hiệu quả theo thời gian', cap: 'report', icon: <BarChart3 size={SM} /> },
      { to: '/audit', label: 'Nhật ký thao tác', hint: 'Ai đã làm gì, khi nào', cap: 'audit', icon: <History size={SM} /> },
      // Tab của trang Tri thức công ty: tìm được bằng Ctrl+K, không lặp ở Công cụ khác
      { to: '/tri-thuc?tab=luong', label: 'Luồng tri thức', hint: 'Ai đóng góp, ai đang tìm hiểu, lĩnh vực thiếu tài liệu', cap: 'command', paletteOnly: true },
      { to: '/tri-thuc?tab=suc-khoe', label: 'Sức khỏe tri thức', hint: 'Tài liệu còn hiệu lực, có chủ, được dùng', cap: 'command', paletteOnly: true },
      { to: '/tri-thuc?tab=diem-mu', label: 'Điểm mù', hint: 'Chủ đề được tìm mà kho chưa có', cap: 'command', paletteOnly: true },
      { to: '/tri-thuc?tab=nguoi', label: 'Người chủ chốt', hint: 'Ai giữ nhiều tài liệu, nghỉ thì mất gì', cap: 'command', paletteOnly: true },
      { to: '/tri-thuc?tab=gia-tri', label: 'Giá trị đầu tư', hint: 'Giờ tiết kiệm so với chi phí AI', cap: 'command', paletteOnly: true },
    ]
  },
  {
    title: 'Công việc', about: 'Việc đang chờ bạn và việc bạn giao', links: [
      { to: '/reviews', label: 'Cần duyệt', hint: 'Tài liệu chờ duyệt hoặc trả lại', cap: 'moderate', icon: <ClipboardCheck size={SM} /> },
      { to: '/phieu-thang', label: 'Phiếu tháng', hint: 'Phiếu tổng hợp tháng của nhân viên: nhận xét, chốt và xem', cap: 'read', icon: <FileText size={SM} /> },
      { to: '/ai-de-xuat', label: 'Việc AI đề xuất', hint: 'Đề xuất của AI chờ bạn đồng ý hoặc bỏ qua', cap: 'ask', icon: <Sparkles size={SM} /> },
      { to: '/cau-hoi-chua-co-dap-an', label: 'Câu hỏi chưa có đáp án', hint: 'Câu hỏi trong chat mà tài liệu chưa trả lời được', cap: 'gaps', icon: <MessagesSquare size={SM} /> },
      { to: '/hoi-nguoi-biet', label: 'Câu hỏi chờ trả lời', hint: 'Câu hỏi nhân viên gửi người biết, chưa có câu trả lời', cap: 'ask', icon: <MessagesSquare size={SM} /> },
      { to: '/incidents', label: 'Sự cố', hint: 'Sự cố đang mở, bài học sau sự cố', cap: 'read', icon: <Siren size={SM} /> },
      { to: '/rut-tri-thuc', label: 'Rút tri thức', hint: 'Phỏng vấn người lâu năm để giữ kinh nghiệm', cap: 'capture', icon: <NotebookPen size={SM} /> },
      { to: '/lo-trinh-nhan-vien', label: 'Lộ trình người mới', hint: 'Tài liệu người mới cần đọc theo vị trí', cap: 'moderate', icon: <RouteIcon size={SM} /> },
      { to: '/tasks', label: 'Việc kiểm tra lại của tôi', hint: 'Tài liệu đến hạn cần xác nhận', cap: 'read', icon: <ClipboardList size={SM} /> },
      { to: '/lo-trinh', label: 'Lộ trình của tôi', hint: 'Tài liệu người mới cần đọc, đã hiểu đến đâu', cap: 'learn', icon: <Compass size={SM} /> },
      { to: '/timelogs', label: 'Ghi giờ công', hint: 'Ghi và xem giờ làm', cap: 'timelog', icon: <Clock size={SM} /> },
    ]
  },
  {
    title: 'AI và Agent', about: 'Trợ lý, Agent và công cụ do AI làm giúp', links: [
      // 20/11/2026: ẩn mục "Điền giấy tờ" (/autofill) khỏi Công cụ khác; trang vẫn còn, chức năng đang chuyển vào khung chat.
      { to: '/transcribe', label: 'Chuyển âm thanh', hint: 'Chuyển ghi âm cuộc họp, cuộc gọi thành văn bản', cap: 'ask', icon: <AudioLines size={SM} /> },
      { to: '/compare', label: 'So sánh tài liệu', hint: 'Đối chiếu 2 đến 5 tài liệu', cap: 'ask', icon: <GitCompare size={SM} /> },
      { to: '/trung-tam-agent', label: 'Trung tâm Agent', hint: 'Agent đang chạy, kết quả và nhật ký', cap: 'agents', icon: <Bot size={SM} /> },
      { to: '/tro-ly-chuyen-trach', label: 'Trợ lý chuyên trách', hint: 'Trợ lý riêng cho từng mảng việc', cap: 'admin', icon: <Brain size={SM} /> },
      { to: '/quy-tac-tu-dong', label: 'Quy tắc tự động', hint: 'Việc hệ thống tự làm khi có điều kiện', cap: 'admin', icon: <Workflow size={SM} /> },
    ]
  },
  {
    title: 'Hệ thống', about: 'Tài khoản, cài đặt, thiết bị và dữ liệu', links: [
      { to: '/users', label: 'Người dùng', hint: 'Tài khoản, quyền, duyệt đăng ký', cap: 'admin', icon: <Users size={SM} /> },
      { to: '/admin-settings', label: 'Cài đặt', hint: 'AI, ngân sách, bảo trì', cap: 'admin', icon: <Settings size={SM} /> },
      { to: '/an-toan-he-thong', label: 'An toàn hệ thống', hint: 'Sao lưu, đăng nhập lạ, ai xem tài liệu', cap: 'admin', icon: <ShieldCheck size={SM} /> },
      { to: '/ra-soat-dinh-ky', label: 'Rà soát định kỳ', hint: 'Xác nhận quyền theo quý, tài liệu không ai xem', cap: 'executive', icon: <ClipboardCheck size={SM} /> },
      { to: '/don-du-lieu-thu', label: 'Dọn dữ liệu thử', hint: 'Tài liệu, lĩnh vực, chỉ đạo thử còn sót lại', cap: 'admin', icon: <Eraser size={SM} /> },
      { to: '/devices', label: 'Cảm biến', hint: 'Thiết bị đo và số đo', cap: 'admin', icon: <Activity size={SM} /> },
      { to: '/data', label: 'Nhập và xuất dữ liệu', hint: 'Nhập CSV hoặc JSON, xuất dữ liệu mục', cap: 'moderate', icon: <Upload size={SM} /> },
      { to: '/connection', label: 'Kết nối và tài khoản', hint: 'Tình trạng máy chủ, mật khẩu', cap: 'read', icon: <Plug size={SM} /> },
    ]
  },
]

/** Trang Công cụ khác theo quyền và cấp độ phát hành: bỏ các trang đã có đúng đường dẫn đó trên thanh bên của người đang xem và các mục chỉ dành cho Ctrl+K. */
const L = (to: string, label: string, hint: string, cap: Cap): HubLink => ({ to, label, hint, cap })
/** Trang Công cụ khác của Admin và Giám đốc: 4 khối theo chặng và khối Nền móng, mỗi dòng một công cụ kèm cụm 3-5 chữ. Lọc theo quyền và cấp độ phát hành. */
export const FLOW_HUB: Record<'admin' | 'ceo', HubSection[]> = {
  admin: [
    { title: 'Nhận vào', about: '', links: [
      L('/import-knowledge', 'Dán văn bản AI', 'AI soạn bản nháp', 'write'),
      L('/runbooks/import', 'Nhập hàng loạt', 'Nhập nhiều tệp mẫu', 'write'),
      L('/lo-tai-len', 'Lô tải', 'Kết quả các lần tải', 'read'),
      L('/rut-tri-thuc', 'Rút tri thức', 'Phỏng vấn người lâu năm', 'capture'),
      L('/so-tay', 'Sổ tay xử lý lỗi', 'Các bước khi gặp lỗi', 'read'),
      L('/kho-kien-thuc', 'Module kiến thức', 'Tài liệu chia theo chủ đề', 'modules'),
      L('/bo-nao-tri-thuc', 'Bộ não tri thức', 'Bản đồ các mảng', 'drive'),
      L('/knowledge', 'Sức khỏe dữ liệu', 'Tệp đọc lỗi, mâu thuẫn', 'admin'),
    ] },
    { title: 'Kiểm soát', about: '', links: [
      L('/ra-soat-dinh-ky', 'Rà soát định kỳ', 'Xác nhận quyền theo quý', 'executive'),
      L('/tai-lieu-kiem-soat', 'Tài liệu kiểm soát', 'Ai đã đọc xác nhận', 'audit'),
      L('/nghiep-vu-ai', 'Lĩnh vực và nghiệp vụ', 'Giữ, đổi tên, gộp', 'moderate'),
      L('/spaces', 'Lĩnh vực', 'Các mảng nội dung', 'read'),
      L('/tags', 'Thẻ', 'Phân loại tài liệu', 'read'),
      L('/synonyms', 'Từ đồng nghĩa', 'Giúp tìm hiểu từ lạ', 'read'),
      L('/templates', 'Mẫu', 'Mẫu soạn tài liệu', 'read'),
    ] },
    { title: 'Vận hành', about: '', links: [
      L('/trung-tam-agent', 'Trung tâm Agent', 'Agent đang chạy', 'agents'),
    ] },
    { title: 'Kết quả', about: '', links: [
      L('/hoi-nguoi-biet', 'Câu hỏi chờ trả lời', 'Người biết trả lời', 'ask'),
      L('/ban-tin', 'Bản tin tuần', 'Tổng kết mỗi tuần', 'executive'),
    ] },
    { title: 'Nền móng', about: '', links: [
      L('/an-toan-he-thong', 'An toàn hệ thống', 'Sao lưu, đăng nhập lạ', 'admin'),
      L('/audit', 'Nhật ký thao tác', 'Ai làm gì, khi nào', 'audit'),
      L('/don-du-lieu-thu', 'Dọn dữ liệu thử', 'Xóa dữ liệu thử', 'admin'),
    ] },
  ],
  ceo: [
    { title: 'Nhận vào', about: '', links: [
      L('/kho-kien-thuc', 'Module kiến thức', 'Tài liệu chia theo chủ đề', 'modules'),
      L('/rut-tri-thuc', 'Rút tri thức', 'Phỏng vấn người lâu năm', 'capture'),
      L('/bo-nao-tri-thuc', 'Bộ não tri thức', 'Bản đồ các mảng', 'drive'),
    ] },
    { title: 'Kiểm soát', about: '', links: [
      L('/tai-lieu-kiem-soat', 'Tài liệu kiểm soát', 'Ai đã đọc xác nhận', 'audit'),
      L('/ra-soat-dinh-ky', 'Rà soát định kỳ', 'Xác nhận quyền theo quý', 'executive'),
    ] },
    { title: 'Vận hành', about: '', links: [
      L('/trung-tam-agent', 'Trung tâm Agent', 'Agent đang chạy', 'agents'),
    ] },
    { title: 'Kết quả', about: '', links: [
      L('/ban-tin', 'Bản tin tuần', 'Tổng kết mỗi tuần', 'executive'),
      L('/tri-thuc', 'Tri thức công ty', 'Sức khỏe, điểm mù, giá trị', 'command'),
      L('/dieu-hanh', 'Điểm cần chú ý', 'Việc kho cần xem', 'executive'),
      L('/reports?tab=cost', 'Chi phí AI', 'Chi tiêu so ngân sách', 'report'),
    ] },
    { title: 'Nền móng', about: '', links: [
      L('/audit', 'Nhật ký thao tác', 'Ai làm gì, khi nào', 'audit'),
    ] },
  ],
}

/** Trang Công cụ khác theo quyền và cấp độ phát hành: bỏ các trang đã có đúng đường dẫn đó trên thanh bên của người đang xem và các mục chỉ dành cho Ctrl+K. */
export const hubFor = (role: Role | undefined): HubSection[] => {
  const onSidebar = new Set(navFor(role).flatMap((g) => g.items.map((i) => i.to)))
  const base = isAdminFocus(role) ? FLOW_HUB.admin : role === 'ceo' ? FLOW_HUB.ceo : ADMIN_HUB
  return base
    .map((s) => ({ ...s, links: s.links.filter((l) => can(role, l.cap) && !l.paletteOnly && !onSidebar.has(l.to) && isPathReleased(l.to.split('?')[0], role)) }))
    .filter((s) => s.links.length)
}
