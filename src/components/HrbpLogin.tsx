// Đăng nhập bằng tài khoản nhân sự (HRBP). Mặc định: số điện thoại, nhận mã 6 số qua Zalo, nhập mã.
// Phụ: dùng tên đăng nhập và mật khẩu của hệ thống nhân sự. Thành công thì phiên lưu giống hệt đăng nhập thường (store/auth.ts).
import { useEffect, useRef, useState } from 'react'
import { KeyRound, Lock, MessageCircle, Phone, User } from 'lucide-react'
import { ApiError, api } from '../lib/api'
import { useAuth } from '../store/auth'

const RESEND_SECONDS = 60

/** Lời báo lỗi dễ hiểu. Lời của hệ thống nhân sự (câu tiếng Việt) giữ nguyên. */
function hrbpError(x: unknown) {
  if (!(x instanceof ApiError)) return 'Không có kết nối mạng. Vui lòng kiểm tra Wi-Fi hoặc dữ liệu di động.'
  if (x.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.'
  if (x.status === 503) return 'Đăng nhập bằng tài khoản nhân sự đang tạm tắt. Vui lòng dùng email và mật khẩu.'
  if (x.status === 502 || x.status === 0 || x.status >= 500) return 'Chưa kết nối được hệ thống nhân sự. Vui lòng thử lại sau ít phút.'
  if (x.status === 403) return x.message || 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.'
  return x.message || 'Chưa đăng nhập được. Vui lòng kiểm tra lại thông tin.'
}

/** Hỏi máy chủ có bật đăng nhập nhân sự không; lỗi hoặc tắt thì không hiện nút. */
export function useHrbpEnabled() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let alive = true
    api<{ enabled?: boolean }>('GET', '/auth/hrbp/status', { auth: false })
      .then((r) => { if (alive) setOn(r?.enabled === true) })
      .catch(() => { if (alive) setOn(false) })
    return () => { alive = false }
  }, [])
  return on
}

export function HrbpLogin({ onBack }: { onBack: () => void }) {
  const loginHrbp = useAuth((s) => s.loginHrbp)
  const [way, setWay] = useState<'otp' | 'password'>('otp')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  const [wait, setWait] = useState(0)
  const [userName, setUserName] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const otpRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])
  useEffect(() => { if (sent) otpRef.current?.focus() }, [sent])

  const phoneOk = phone.replace(/\D/g, '').length >= 9

  async function sendCode() {
    if (!phoneOk || busy || wait > 0) return
    setErr(''); setBusy(true)
    try {
      await api('POST', '/auth/hrbp/otp/send', { body: { phone: phone.trim() }, auth: false })
      setSent(true); setOtp(''); setWait(RESEND_SECONDS)
    } catch (x) { setErr(hrbpError(x)) } finally { setBusy(false) }
  }
  async function submit() {
    if (busy) return
    setErr(''); setBusy(true)
    try {
      if (way === 'otp') await loginHrbp('otp', phone.trim(), otp.trim())
      else await loginHrbp('password', userName.trim(), password)
    } catch (x) { setErr(hrbpError(x)) } finally { setBusy(false) }
  }
  const enter = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); fn() } }
  const switchWay = (w: 'otp' | 'password') => { setWay(w); setErr('') }

  return (
    <div className="flex flex-col gap-4" data-testid="hrbp-login">
      <div>
        <h3 className="m-0 text-lg font-extrabold text-ink">Đăng nhập bằng tài khoản nhân sự</h3>
        <p className="m-0 mt-1 text-sm text-muted leading-snug">
          {way === 'otp'
            ? 'Nhập số điện thoại đã đăng ký với phòng nhân sự. Mã đăng nhập sẽ được gửi qua Zalo.'
            : 'Dùng tên đăng nhập và mật khẩu bạn vẫn dùng ở hệ thống nhân sự.'}
        </p>
      </div>

      {way === 'otp' ? (
        <>
          <div className="field">
            <label htmlFor="hrbp-phone">Số điện thoại</label>
            <div className="search-box">
              <Phone size={17} />
              <input id="hrbp-phone" className="input !rounded-xl !min-h-[48px]" type="tel" inputMode="tel" autoComplete="tel" autoFocus
                value={phone} disabled={sent && busy} onChange={(e) => setPhone(e.target.value)} onKeyDown={enter(sent ? () => undefined : sendCode)}
                placeholder="Ví dụ 0912 345 678" />
            </div>
          </div>

          {!sent ? (
            <button type="button" className="btn lg block !rounded-xl !min-h-[48px] font-bold" disabled={!phoneOk || busy} onClick={sendCode}>
              <MessageCircle size={18} className="inline -mt-0.5 mr-2" aria-hidden />{busy ? 'Đang gửi…' : 'Gửi mã qua Zalo'}
            </button>
          ) : (
            <>
              <div className="field">
                <label htmlFor="hrbp-otp">Mã 6 số trong tin nhắn Zalo</label>
                <div className="search-box">
                  <KeyRound size={17} />
                  <input id="hrbp-otp" ref={otpRef} className="input !rounded-xl !min-h-[48px] tracking-[0.35em] font-bold text-lg" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                    value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={enter(() => { if (otp.length === 6) void submit() })}
                    placeholder="______" />
                </div>
              </div>
              <button type="button" className="btn lg block !rounded-xl !min-h-[48px] font-bold" disabled={otp.length !== 6 || busy} onClick={submit}>
                {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </button>
              <div className="flex items-center justify-between gap-3 text-sm">
                <button type="button" className="bg-transparent border-0 p-0 min-h-[44px] font-bold text-brand-fg-strong cursor-pointer disabled:opacity-50 disabled:cursor-default" disabled={wait > 0 || busy} onClick={sendCode}>
                  {wait > 0 ? `Gửi lại mã sau ${wait} giây` : 'Gửi lại mã'}
                </button>
                <button type="button" className="bg-transparent border-0 p-0 min-h-[44px] text-muted cursor-pointer" onClick={() => { setSent(false); setOtp(''); setErr('') }}>Đổi số điện thoại</button>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="hrbp-user">Tên đăng nhập nhân sự</label>
            <div className="search-box">
              <User size={17} />
              <input id="hrbp-user" className="input !rounded-xl !min-h-[48px]" autoFocus autoComplete="username" value={userName} onChange={(e) => setUserName(e.target.value)} onKeyDown={enter(submit)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="hrbp-pass">Mật khẩu nhân sự</label>
            <div className="search-box">
              <Lock size={17} />
              <input id="hrbp-pass" className="input !rounded-xl !min-h-[48px]" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={enter(submit)} />
            </div>
          </div>
          <button type="button" className="btn lg block !rounded-xl !min-h-[48px] font-bold" disabled={!userName.trim() || !password || busy} onClick={submit}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </>
      )}

      {err && <div role="alert" className="bg-red-50 text-red-700 border border-red-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold leading-snug">{err}</div>}

      <div className="flex flex-col items-center gap-0.5 text-sm">
        {way === 'otp'
          ? <button type="button" className="bg-transparent border-0 p-0 min-h-[44px] font-bold text-brand-fg-strong cursor-pointer" onClick={() => switchWay('password')}>Dùng tên đăng nhập và mật khẩu HRM</button>
          : <button type="button" className="bg-transparent border-0 p-0 min-h-[44px] font-bold text-brand-fg-strong cursor-pointer" onClick={() => switchWay('otp')}>Nhận mã qua Zalo</button>}
        <button type="button" className="bg-transparent border-0 p-0 min-h-[44px] text-muted cursor-pointer" onClick={onBack}>Quay lại đăng nhập bằng email</button>
      </div>
    </div>
  )
}
