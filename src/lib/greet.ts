/**
 * Tên gọi dùng trong lời chào.
 * - Bỏ phần trong ngoặc: "Nguyễn Văn An (xuất)" → "Nguyễn Văn An".
 * - Lấy tên gọi cuối của họ tên tiếng Việt: "Nguyễn Văn An" → "An".
 * - Tên đăng nhập thô (kho-admin, an.nguyen2, a@b.c) hoặc rỗng → "" (không chèn tên).
 */
const TITLE_RE = /^(chuyên viên|nhân viên|bộ phận|phòng|trưởng|phó|quản lý|quản trị|giám đốc|kế toán|thủ kho|kiểm duyệt|người|đóng góp|công nhân|tài khoản|sản xuất|văn phòng|cộng tác viên)(\s|$)/i

export function greetName(name: string | undefined | null): string {
  const cleaned = String(name ?? '')
    .replace(/[(（［\[][^)）］\]]*[)）］\]]?/g, ' ') // cả "(xuất)" lẫn ngoặc bị mở dở "(xuất"
    .replace(/[()（）［］\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return ''
  // Tên dạng "Chức danh (Vai)" ("Chuyên viên (Đóng góp)") hoặc chỉ là chức danh ("Quản trị viên", "Thủ kho"): không phải tên người, chào chung chung
  if (TITLE_RE.test(cleaned)) return ''
  if (!/\s/.test(cleaned) && /[-_.@0-9]/.test(cleaned)) return ''
  return cleaned.split(' ').slice(-1)[0]
}

/** Lời chào theo giờ, kèm tên nếu có: "Chào buổi sáng, An". */
export function greetingLine(name: string | undefined | null, d = new Date()): string {
  const h = d.getHours()
  const base = h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
  const n = greetName(name)
  return n ? `${base}, ${n}` : base
}

/** Chào ngắn không theo giờ: "Chào An" hoặc "Chào bạn". */
export function helloName(name: string | undefined | null): string {
  const n = greetName(name)
  return n ? `Chào ${n}` : 'Chào bạn'
}

/** Chữ cái đầu của tên gọi cho hình đại diện; không có thì lấy chữ đầu của tên. */
export function avatarLetter(name: string | undefined | null): string {
  const n = greetName(name) || String(name ?? '').replace(/[()（）]/g, '').trim()
  return n.charAt(0).toUpperCase() || '?'
}

// Kiểm tay (không có khung test): gọi trong console `__greetSelfTest()` — trả mảng các ca sai (rỗng là đạt).
export function greetSelfTest(): string[] {
  const cases: [string | null | undefined, string][] = [
    ['Nguyễn Văn An', 'An'], ['Trần Thị Hạnh (xuất)', 'Hạnh'], ['Lê Văn Bình (góp)', 'Bình'], ['Phạm Minh (duyệt)', 'Minh'],
    ['Quang', 'Quang'], ['  ', ''], [null, ''], [undefined, ''], ['(xuất)', ''], ['kho-admin', ''], ['nt-con', ''], ['an.nguyen2', ''],
    ['Đỗ Đăng Chung  ', 'Chung'], ['Hà (xuất', 'Hà'],
    ['Chuyên viên (Đóng góp)', ''], ['Quản trị viên', ''], ['Thủ kho', ''], ['Giám đốc', ''], ['Trưởng phòng Kinh doanh', ''], ['Phạm Thị Hà (Sản xuất)', 'Hà'],
  ]
  return cases.flatMap(([i, want]) => { const got = greetName(i); return got === want ? [] : [`greetName(${JSON.stringify(i)}) = ${JSON.stringify(got)}, cần ${JSON.stringify(want)}`] })
}
if (typeof window !== 'undefined') (window as unknown as { __greetSelfTest?: () => string[] }).__greetSelfTest = greetSelfTest
