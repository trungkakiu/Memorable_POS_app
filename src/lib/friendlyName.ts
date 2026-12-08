// Tên hiển thị cho người: tên đăng nhập kiểu "kho-admin", "nt-mod" đổi thành nhãn vai ("Quản trị viên"); tên thật giữ nguyên.
// Cùng quy tắc với friendlyName ở Memorable-drive-merge/src/services/executive/plainText.js.
const LOGIN = /^(?:nt|kho\d*|qa\d*)[-_][a-z0-9]+(?:[-_][a-z0-9]+)*$/i
export function friendlyName(name?: string | null): string {
  const raw = String(name || '')
  if (!LOGIN.test(raw)) return raw
  const tail = raw.toLowerCase().split(/[-_]/).pop() || ''
  if (/^(?:doc|reader|read)\d*$/.test(tail)) return 'Người đọc'
  if (/^(?:admin|quantri)\d*$/.test(tail)) return 'Quản trị viên'
  if (/^(?:sx|con|contrib|contributor|dongop)\d*$/.test(tail)) return 'Người đóng góp'
  if (/^(?:mod|kiemduyet|duyet|approver)\d*$/.test(tail)) return 'Người kiểm duyệt'
  return 'Người dùng'
}

/** Đổi mọi tên đăng nhập nằm trong một câu chữ ("Hãy liên hệ kho-admin") thành nhãn vai. */
export function plainLogins(text?: string | null): string {
  return String(text || '').replace(/(?<![\p{L}\p{N}_-])(?:nt|kho\d*|qa\d*)[-_][a-z0-9]+(?:[-_][a-z0-9]+)*(?![\p{L}\p{N}_-])/giu, (m) => friendlyName(m))
}
