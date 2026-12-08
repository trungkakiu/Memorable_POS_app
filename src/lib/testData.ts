// Nhận ra tiêu đề dữ liệu thử ở giao diện quản trị (cùng quy tắc với Memorable-drive-merge/src/utils/testData.js).
// Admin có công tắc "Hiện dữ liệu thử"; mặc định ẩn để danh sách chỉ còn dữ liệu thật. Chỉ ẩn khi xem, không xóa gì.
import { useRememberedState } from './viewState'

const PREFIX = /^\s*(?:\[\s*(?:qa|costtest|test|thu\s*nghiem)[\w\s-]*\]|\[\s*[tm]\d+\s*\]|qa\d*[-_:]|vesinh-(?:xuong-qa|b)\s*$|MAT-TC-999(?!\d))/i
const STAMP_TAIL = /\s1[5-9]\d{11}\s*$/

export const isTestTitle = (title: string | null | undefined): boolean => !!title && (PREFIX.test(title) || STAMP_TAIL.test(title))

/** Công tắc hiện dữ liệu thử, nhớ theo trình duyệt. Mặc định tắt. */
// Công tắc "Hiện dữ liệu thử" đã ẩn (21/11/2026): luôn ẩn dữ liệu thử, bỏ qua giá trị cũ đã nhớ trong máy.
export const useShowTest = (): [boolean, (v: boolean) => void] => { useRememberedState<boolean>('adm:show-test', false); return [false, () => {}] }
