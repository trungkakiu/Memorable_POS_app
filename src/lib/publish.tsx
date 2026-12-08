// Quản trị viên đăng thẳng (không qua duyệt): nhãn nút "Đăng" và ô "Nguồn chính thống" dùng chung cho mọi trang soạn / tải lên.
import { useState } from 'react'
import { useAuth } from '../store/auth'

export const useIsAdmin = () => useAuth((s) => (s.user?.account_role || s.user?.role) === 'admin')

/** Nhãn nút gửi: quản trị viên thấy "Đăng", người khác thấy "Gửi duyệt". */
export const useSubmitLabel = () => (useIsAdmin() ? 'Đăng' : 'Gửi duyệt')

export function OfficialTick({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="check text-sm pub-tick" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />Nguồn chính thống
    </label>
  )
}

/** Gom nhãn, ô tích và phần gửi kèm. `tick` là ô tích (null nếu không phải quản trị viên); `extra` gộp vào nội dung gửi. */
export function usePublishUi() {
  const admin = useIsAdmin()
  const [official, setOfficial] = useState(false)
  return {
    admin,
    label: admin ? 'Đăng' : 'Gửi duyệt',
    official: admin && official,
    extra: admin && official ? { official: true } : {},
    tick: admin ? <OfficialTick checked={official} onChange={setOfficial} /> : null,
  }
}
