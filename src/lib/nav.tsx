import { ReactNode } from 'react'
import { BarChart3, BookCheck, ClipboardCheck, ClipboardList, Coins, Compass, EyeOff, FileText, FolderTree, HeartPulse, History, KeyRound, LayoutDashboard, Library, Megaphone, MessageCircleQuestion, Route as RouteIcon, MessagesSquare, Newspaper, NotebookPen, Settings, Siren, Users, Waypoints, Wrench } from 'lucide-react'
import { can, type Cap } from './permissions'
import type { Role } from './types'

/** `notCap`: ẩn với người đã có một trong các quyền này (để một vị trí trên thanh bên đổi tên hoặc trang đích theo quyền). */
export interface NavLeaf { id: string; to: string; label: string; icon: ReactNode; cap: Cap; notCap?: Cap | Cap[] }
export interface NavGroup { id: string; label?: string; items: NavLeaf[] }

const ICON = 20

// Thanh bên của giao diện Quản lý, lọc theo quyền; nhóm không còn mục nào thì không hiện.
// Mọi trang còn lại nằm ở trang Công cụ khác (ADMIN_HUB).
export const NAV: NavGroup[] = [
  { id: 'top', items: [
    { id: 'home', to: '/', label: 'Tổng quan', icon: <LayoutDashboard size={ICON} />, cap: 'overview' },
    { id: 'home-plain', to: '/', label: 'Trang chủ', icon: <LayoutDashboard size={ICON} />, cap: 'read', notCap: 'overview' },
    { id: 'ask', to: '/ai', label: 'Hỏi đáp', icon: <MessageCircleQuestion size={ICON} />, cap: 'ask' },
  ] },
  { id: 'ceo', label: 'Điều hành', items: [
    { id: 'weekly', to: '/ban-tin', label: 'Bản tin tuần', icon: <Newspaper size={ICON} />, cap: 'command' },
    { id: 'flow', to: '/luong-tri-thuc', label: 'Luồng tri thức', icon: <Waypoints size={ICON} />, cap: 'command' },
    { id: 'health', to: '/suc-khoe', label: 'Sức khỏe tri thức', icon: <HeartPulse size={ICON} />, cap: 'command' },
    { id: 'key-people', to: '/nguoi-chu-chot', label: 'Người chủ chốt', icon: <KeyRound size={ICON} />, cap: 'command' },
    { id: 'value', to: '/gia-tri', label: 'Giá trị đầu tư', icon: <Coins size={ICON} />, cap: 'command' },
    { id: 'blind', to: '/diem-mu', label: 'Điểm mù', icon: <EyeOff size={ICON} />, cap: 'command' },
    { id: 'directives', to: '/chi-dao', label: 'Chỉ đạo', icon: <Megaphone size={ICON} />, cap: 'command' },
  ] },
  // Nội dung: nơi chứa tri thức. Công việc: những thứ đang chờ người dùng xử lý (có huy hiệu số).
  { id: 'content', label: 'Nội dung', items: [
    { id: 'drive', to: '/kho-tep', label: 'Kho tệp', icon: <FolderTree size={ICON} />, cap: 'admin' },
    { id: 'docs', to: '/items', label: 'Tài liệu', icon: <FileText size={ICON} />, cap: 'read' },
    { id: 'catalog', to: '/spaces', label: 'Danh mục', icon: <Library size={ICON} />, cap: 'moderate' },
    { id: 'controlled', to: '/tai-lieu-kiem-soat', label: 'Tài liệu kiểm soát', icon: <BookCheck size={ICON} />, cap: 'audit' },
  ] },
  { id: 'work', label: 'Công việc', items: [
    { id: 'review', to: '/reviews', label: 'Cần duyệt', icon: <ClipboardCheck size={ICON} />, cap: 'moderate' },
    { id: 'tasks', to: '/tasks', label: 'Việc của tôi', icon: <ClipboardList size={ICON} />, cap: 'write', notCap: 'moderate' },
    { id: 'ask-experts', to: '/hoi-nguoi-biet', label: 'Câu hỏi chờ trả lời', icon: <MessagesSquare size={ICON} />, cap: 'ask' },
    { id: 'capture', to: '/rut-tri-thuc', label: 'Rút tri thức', icon: <NotebookPen size={ICON} />, cap: 'capture' },
    { id: 'onboarding', to: '/lo-trinh-nhan-vien', label: 'Lộ trình người mới', icon: <RouteIcon size={ICON} />, cap: 'moderate' },
    { id: 'my-directives', to: '/chi-dao', label: 'Chỉ đạo', icon: <Megaphone size={ICON} />, cap: 'write' },
    { id: 'incident', to: '/incidents', label: 'Sự cố', icon: <Siren size={ICON} />, cap: 'read' },
  ] },
  { id: 'analysis', label: 'Phân tích', items: [
    { id: 'report', to: '/reports', label: 'Báo cáo', icon: <BarChart3 size={ICON} />, cap: 'report' },
    { id: 'exec', to: '/dieu-hanh', label: 'Điều hành', icon: <Compass size={ICON} />, cap: 'executive', notCap: 'command' },
    // Admin xem được Bản tin tuần (Giám đốc có mục này đầu nhóm Điều hành)
    { id: 'weekly-admin', to: '/ban-tin', label: 'Bản tin tuần', icon: <Newspaper size={ICON} />, cap: 'executive', notCap: 'command' },
    { id: 'exec-ceo', to: '/dieu-hanh', label: 'Điểm cần chú ý', icon: <Compass size={ICON} />, cap: 'command' },
  ] },
  { id: 'system', label: 'Hệ thống', items: [
    { id: 'users', to: '/users', label: 'Người dùng', icon: <Users size={ICON} />, cap: 'admin' },
    { id: 'settings', to: '/admin-settings', label: 'Cài đặt', icon: <Settings size={ICON} />, cap: 'admin' },
    { id: 'audit', to: '/audit', label: 'Nhật ký thao tác', icon: <History size={ICON} />, cap: 'audit' },
    // Giám đốc có quyền Điều hành nhưng không có mục này; Admin có cả hai nên cần dòng riêng
    { id: 'more-admin', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'admin' },
    { id: 'more', to: '/quan-tri', label: 'Công cụ khác', icon: <Wrench size={ICON} />, cap: 'read', notCap: ['admin', 'executive'] },
  ] },
]

/** Các nhóm của thanh bên theo quyền, không có nhóm rỗng. */
export const navFor = (role: Role | undefined): NavGroup[] =>
  NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(role, i.cap) && ![i.notCap ?? []].flat().some((c) => can(role, c))) })).filter((g) => g.items.length)

export interface HubLink { to: string; label: string; hint: string; cap: Cap }
export interface HubSection { title: string; links: HubLink[] }

// Các trang không có mục riêng trên thanh bên. Trang vẫn hoạt động như cũ, chỉ gom về một chỗ.
// Mục đã có trên thanh bên của người đang xem thì hubFor bỏ đi; người không có mục đó vẫn vào từ đây.
export const ADMIN_HUB: HubSection[] = [
  { title: 'Tài liệu', links: [
    { to: '/items', label: 'Danh sách tài liệu', hint: 'Tìm, lọc và xem mọi tài liệu của nhóm', cap: 'read' },
    { to: '/items?type=runbook', label: 'Hướng dẫn xử lý', hint: 'Các bước xử lý khi có sự cố', cap: 'read' },
    { to: '/import-knowledge', label: 'Dán văn bản để AI soạn', hint: 'Email, biên bản, ghi chú: AI soạn sẵn bản nháp', cap: 'write' },
    { to: '/runbooks/import', label: 'Nhập hướng dẫn xử lý', hint: 'Nhập hàng loạt từ tệp mẫu', cap: 'write' },
    { to: '/search', label: 'Tìm kiếm', hint: 'Tìm theo từ khóa trong toàn bộ kho', cap: 'read' },
    { to: '/knowledge', label: 'Sức khỏe dữ liệu', hint: 'Tệp đã đọc, tệp lỗi, tài liệu mâu thuẫn', cap: 'read' },
  ] },
  { title: 'Công cụ', links: [
    { to: '/autofill', label: 'Điền giấy tờ', hint: 'AI điền mẫu Word, Excel, CSV', cap: 'ask' },
    { to: '/transcribe', label: 'Chép lời ghi âm', hint: 'Chuyển file ghi âm thành chữ', cap: 'ask' },
    { to: '/compare', label: 'So sánh tài liệu', hint: 'Đối chiếu 2 đến 5 tài liệu', cap: 'ask' },
    { to: '/timelogs', label: 'Ghi giờ công', hint: 'Ghi và xem giờ làm', cap: 'timelog' },
  ] },
  { title: 'Duyệt và kiểm tra lại', links: [
    { to: '/tasks', label: 'Việc kiểm tra lại của tôi', hint: 'Tài liệu đến hạn cần xác nhận', cap: 'read' },
    { to: '/lo-trinh', label: 'Lộ trình của tôi', hint: 'Tài liệu người mới cần đọc, đã hiểu đến đâu', cap: 'learn' },
    { to: '/web-sources', label: 'Nguồn Internet đã học', hint: 'Kiểm tra thông tin AI lấy từ Internet', cap: 'moderate' },
  ] },
  { title: 'Danh mục', links: [
    { to: '/spaces', label: 'Lĩnh vực', hint: 'Các lĩnh vực nội dung của công ty', cap: 'read' },
    { to: '/tags', label: 'Thẻ và nhóm kiến thức', hint: 'Phân loại tài liệu', cap: 'read' },
    { to: '/synonyms', label: 'Từ đồng nghĩa', hint: 'Giúp tìm kiếm hiểu từ địa phương', cap: 'read' },
    { to: '/templates', label: 'Mẫu nội dung', hint: 'Mẫu dùng khi soạn tài liệu', cap: 'read' },
  ] },
  { title: 'Hệ thống', links: [
    { to: '/users', label: 'Người dùng và vai trò', hint: 'Tài khoản, quyền, duyệt đăng ký', cap: 'admin' },
    { to: '/devices', label: 'Cảm biến', hint: 'Thiết bị đo và số đo', cap: 'admin' },
    { to: '/admin-settings', label: 'Cài đặt', hint: 'AI, ngân sách, bảo trì', cap: 'admin' },
    { to: '/dieu-hanh', label: 'Điều hành', hint: 'Những điểm cần chú ý của kho tài liệu', cap: 'executive' },
    { to: '/ban-tin', label: 'Bản tin tuần', hint: 'Rủi ro, việc cần quyết và con số của tuần, lưu mỗi sáng thứ Hai', cap: 'executive' },
    { to: '/audit', label: 'Nhật ký thao tác', hint: 'Ai đã làm gì, khi nào', cap: 'audit' },
    { to: '/data', label: 'Nhập và xuất dữ liệu', hint: 'Nhập CSV hoặc JSON, xuất dữ liệu mục', cap: 'moderate' },
    { to: '/connection', label: 'Kết nối và tài khoản', hint: 'Tình trạng máy chủ, mật khẩu', cap: 'read' },
  ] },
]

/** Trang Công cụ khác theo quyền: bỏ các trang đã có đúng đường dẫn đó trên thanh bên của người đang xem. */
export const hubFor = (role: Role | undefined): HubSection[] => {
  const onSidebar = new Set(navFor(role).flatMap((g) => g.items.map((i) => i.to)))
  return ADMIN_HUB
    .map((s) => ({ ...s, links: s.links.filter((l) => can(role, l.cap) && !onSidebar.has(l.to)) }))
    .filter((s) => s.links.length)
}
