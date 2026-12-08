import { FormEvent, useState } from 'react'
import { Lock } from 'lucide-react'
import { ApiError } from '../lib/api'
import { useAuth } from '../store/auth'
import { AuthShell } from '../components/AuthShell'
import { toast } from '../store/ui'

/** Màn "Đặt mật khẩu mới": hiện ngay sau khi đăng nhập bằng mật khẩu tạm do quản trị cấp. Đặt xong mới vào được ứng dụng. */
export default function FirstPassword() {
  const user = useAuth((s) => s.user)
  const changePassword = useAuth((s) => s.changePassword)
  const logout = useAuth((s) => s.logout)
  const [cur, setCur] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const short = pw.length > 0 && pw.length < 10
  const mismatch = pw2.length > 0 && pw !== pw2
  const ok = !!cur && pw.length >= 10 && pw === pw2 && pw !== cur && !busy

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ok) return
    setErr(''); setBusy(true)
    try { await changePassword(cur, pw); toast.ok('Đã đặt mật khẩu mới') }
    catch (x) { setErr(x instanceof ApiError ? x.full : 'Chưa kết nối được. Bạn thử lại nhé.') }
    finally { setBusy(false) }
  }
  const inp = { minHeight: 44 } as const
  return (
    <AuthShell>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <h2 className="m-0 text-2xl font-black text-brand-fg-strong">Đặt mật khẩu mới</h2>
          <p className="text-muted mt-1 mb-0">Xin chào {user?.name}. Bạn đang dùng mật khẩu tạm, hãy đặt mật khẩu riêng để tiếp tục.</p>
        </div>
        <div className="field"><label>Mật khẩu tạm đã nhận</label>
          <div className="search-box"><Lock size={17} /><input className="input !rounded-lg" style={inp} type="password" autoComplete="current-password" autoFocus value={cur} onChange={(e) => setCur(e.target.value)} /></div></div>
        <div className="field"><label>Mật khẩu mới (từ 10 ký tự)</label>
          <div className="search-box"><Lock size={17} /><input className="input !rounded-lg" style={inp} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          {short && <span className="text-xs text-red-600 font-semibold">Cần ít nhất 10 ký tự</span>}</div>
        <div className="field"><label>Nhập lại mật khẩu mới</label>
          <div className="search-box"><Lock size={17} /><input className="input !rounded-lg" style={inp} type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          {mismatch && <span className="text-xs text-red-600 font-semibold">Hai mật khẩu chưa giống nhau</span>}</div>
        {err && <div className="bg-red-50 text-red-700 border border-red-200 rounded-lg px-3 py-2 text-sm font-semibold" role="alert">{err}</div>}
        <button className="btn lg block" style={inp} disabled={!ok}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</button>
        <button type="button" className="bg-transparent border-0 p-0 min-h-[44px] text-muted cursor-pointer" onClick={() => logout()}>Đăng xuất</button>
      </form>
    </AuthShell>)
}
