import { ReactNode } from 'react'
import { Activity, AudioLines, BarChart3, BookCheck, Bot, Boxes, Brain, ClipboardCheck, ClipboardList, Clock, Compass, FileInput, FilePenLine, FileText, FolderTree, GitCompare, Globe, Gauge, HeartPulse, History, LayoutDashboard, Library, Megaphone, MessageCircleQuestion, MessagesSquare, Newspaper, NotebookPen, Route as RouteIcon, Search, Settings, Siren, Sparkles, Tags, Languages, LayoutTemplate, Upload, Users, Waypoints, Workflow, Wrench, Plug, ListChecks, FileSpreadsheet } from 'lucide-react'
import { can, type Cap } from './permissions'
import { isPathReleased } from './releaseStage'
import type { Role } from './types'

/** `notCap`: ẩn với người đã có một trong các quyền này (để một vị trí trên thanh bên đổi tên hoặc trang đích theo quyền).
 *  `only` / `not`: chỉ hiện cho các vai trò này / ẩn với các vai trò này. Thanh bên được cắt riêng cho từng vai trò để gọn (tối đa 15 mục);
 *  trang bị ẩn không mất: vẫn nằm ở Công cụ khác (ADMIN_HUB), ở Ctrl+K và ở các liên kết trong trang. */
export interface NavLeaf { id: string; to: string; label: string; icon: ReactNode; cap: Cap; notCap?: Cap | Cap[]; only?: Role[]; not?: Role[] }
export interface NavGroup { id: string; label?: string; items: NavLeaf[] }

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
      // Admin và Giám đốc có quyền Điều hành nên cần dòng riêng; vai trò khác dùng dòng chung
      { id: 'more-admin', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'admin' },
      { id: 'more-ceo', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'command' },
      { id: 'more', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'read', notCap: ['admin', 'executive'] },
    ]
  },
]

/** Các nhóm của thanh bên theo quyền, vai trò và cấp độ phiên bản đã phát hành, không có nhóm rỗng. */
export const navFor = (role: Role | undefined): NavGroup[] =>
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
      { to: '/kho-tri-thuc?kho=all&xem=ds&type=runbook', label: 'Hướng dẫn xử lý', hint: 'Các bước xử lý khi có sự cố', cap: 'read', icon: <ListChecks size={SM} /> },
      { to: '/tai-lieu-kiem-soat', label: 'Tài liệu kiểm soát', hint: 'Tài liệu bắt buộc đọc, ai đã xác nhận', cap: 'audit', icon: <BookCheck size={SM} /> },
      { to: '/search', label: 'Tìm kiếm', hint: 'Tìm theo từ khóa trong toàn bộ kho', cap: 'read', icon: <Search size={SM} /> },
      { to: '/spaces', label: 'Lĩnh vực', hint: 'Các lĩnh vực nội dung của công ty', cap: 'read', icon: <Library size={SM} /> },
      { to: '/tags', label: 'Thẻ và nhóm kiến thức', hint: 'Phân loại tài liệu', cap: 'read', icon: <Tags size={SM} /> },
      { to: '/synonyms', label: 'Từ đồng nghĩa', hint: 'Giúp tìm kiếm hiểu từ địa phương', cap: 'read', icon: <Languages size={SM} /> },
      { to: '/templates', label: 'Mẫu nội dung', hint: 'Mẫu dùng khi soạn tài liệu', cap: 'read', icon: <LayoutTemplate size={SM} /> },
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
      { to: '/autofill', label: 'Điền giấy tờ', hint: 'AI điền mẫu Word, Excel, CSV', cap: 'ask', icon: <FileSpreadsheet size={SM} /> },
      { to: '/transcribe', label: 'Chép lời ghi âm', hint: 'Chuyển file ghi âm thành chữ', cap: 'ask', icon: <AudioLines size={SM} /> },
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
      { to: '/devices', label: 'Cảm biến', hint: 'Thiết bị đo và số đo', cap: 'admin', icon: <Activity size={SM} /> },
      { to: '/data', label: 'Nhập và xuất dữ liệu', hint: 'Nhập CSV hoặc JSON, xuất dữ liệu mục', cap: 'moderate', icon: <Upload size={SM} /> },
      { to: '/connection', label: 'Kết nối và tài khoản', hint: 'Tình trạng máy chủ, mật khẩu', cap: 'read', icon: <Plug size={SM} /> },
    ]
  },
]

/** Trang Công cụ khác theo quyền và cấp độ phát hành: bỏ các trang đã có đúng đường dẫn đó trên thanh bên của người đang xem và các mục chỉ dành cho Ctrl+K. */
export const hubFor = (role: Role | undefined): HubSection[] => {
  const onSidebar = new Set(navFor(role).flatMap((g) => g.items.map((i) => i.to)))
  return ADMIN_HUB
    .map((s) => ({ ...s, links: s.links.filter((l) => can(role, l.cap) && !l.paletteOnly && !onSidebar.has(l.to) && isPathReleased(l.to, role)) }))
    .filter((s) => s.links.length)
}

