// Lời cho khối Sản xuất (nông dân, công nhân): không dùng chữ "sự cố", dùng "báo hỏng" cho thống nhất với nút Báo hỏng.
// Giao diện Quản lý vẫn giữ "Sự cố". Chỉ đổi chữ hiển thị, không đổi route hay mã.
import { useIsField } from './persona'

export function fieldWords(text: string): string {
  return text
    .replace(/Lỗi tôi đã báo/g, 'Đã báo trước đây')
    .replace(/Sự cố (?=[#«“])/g, 'Phiếu báo hỏng ')
    .replace(/sự cố (?=[#«“])/g, 'phiếu báo hỏng ')
    .replace(/bị từ chối xử lý/g, 'chưa được xử lý')
    .replace(/Về trang xử lý sự cố/g, 'Về trang Báo hỏng')
    .replace(/Việc sau sự cố/g, 'Việc sau khi báo hỏng')
    .replace(/Hướng dẫn xử lý sự cố/g, 'Hướng dẫn sửa chỗ hỏng')
    .replace(/Xử lý sự cố/g, 'Sửa chỗ hỏng')
    .replace(/Sự cố vẫn mở/g, 'Phiếu báo hỏng vẫn còn mở')
    .replace(/Sự cố đã được đóng/g, 'Phiếu báo hỏng đã được đóng')
    .replace(/gặp sự cố/g, 'gặp chỗ hỏng')
    .replace(/Sự cố/g, 'Báo hỏng')
    .replace(/sự cố/g, 'báo hỏng')
}

/** Hàm đổi chữ: giao diện Sản xuất đổi sang lời báo hỏng, giao diện khác giữ nguyên */
export function useFieldWords(): (text: string) => string {
  const field = useIsField()
  return field ? fieldWords : (t) => t
}
