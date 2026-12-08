// Danh sách tệp mẫu tải về (sinh bằng backend: node scripts/make-templates.js; tệp nằm ở public/mau/).
export type TemplateKind = 'process' | 'business' | 'document'
export interface TemplateFile { label: string; file: string; format: 'Word' | 'Excel' }
export interface TemplateSet { name: string; desc: string; files: TemplateFile[] }

export const TEMPLATES: Record<TemplateKind, TemplateSet> = {
  process: {
    name: 'Mẫu quy trình chuẩn',
    desc: 'Có sẵn mục đích, phạm vi, vai trò, thông số, các bước "nếu… thì…", hồ sơ. Nhập lại được ngay.',
    files: [
      { label: 'Word (.docx)', file: 'mau-quy-trinh.docx', format: 'Word' },
      { label: 'Excel (.xlsx)', file: 'mau-quy-trinh.xlsx', format: 'Excel' },
    ],
  },
  business: {
    name: 'Mẫu bảng tra cứu',
    desc: 'Sheet hướng dẫn, tiêu đề cột cố định, 3 dòng ví dụ. Chọn bảng bạn cần.',
    files: [
      { label: 'Bảng giá', file: 'mau-bang-gia.xlsx', format: 'Excel' },
      { label: 'Định mức nguyên liệu', file: 'mau-dinh-muc-nguyen-lieu.xlsx', format: 'Excel' },
      { label: 'Thông số máy', file: 'mau-thong-so-may.xlsx', format: 'Excel' },
    ],
  },
  document: {
    name: 'Mẫu tài liệu',
    desc: 'Khung gồm mục đích, nội dung chính, bảng biểu, người chịu trách nhiệm.',
    files: [{ label: 'Word (.docx)', file: 'mau-tai-lieu.docx', format: 'Word' }],
  },
}

/** Đường dẫn tệp mẫu (tĩnh, cùng nơi với giao diện). */
export const templateUrl = (file: string) => `${import.meta.env.BASE_URL}mau/${file}`
