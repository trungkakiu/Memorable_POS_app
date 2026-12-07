import { FormEvent, useState } from 'react'
import { ApiError } from '../lib/api'
import { hrbpSendOtp, useAuth } from '../store/auth'

/** Đăng nhập bằng tài khoản HRBP: OTP Zalo (mặc định) hoặc tên đăng nhập + mật khẩu HRBP. `field` = giao diện khối Sản xuất. */
export default function HrbpLogin({ field, onBack }: { field?: boolean; onBack: () => void }) {
  const loginWithHrbp = useAuth((s) => s.loginWithHrbp)
  const [tab, setTab] = useState<'otp' | 'pw'>('otp')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  const [user, setUser] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const msg = (x: unknown) => (x instanceof ApiError ? (x.status === 0 || x.status >= 500 ? 'Không kết nối được hệ thống nhân sự. Vui lòng thử lại sau.' : x.message) : 'Không có kết nối mạng.')
  async function run(fn: () => Promise<void>) { setErr(''); setInfo(''); setBusy(true); try { await fn() } catch (x) { setErr(msg(x)) } finally { setBusy(false) } }
  const sendOtp = () => run(async () => { await hrbpSendOtp(phone.trim()); setSent(true); setInfo('Đã gửi mã OTP qua Zalo. Mã có hiệu lực 5 phút.') })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (tab === 'otp') { if (!sent) return void sendOtp(); return void run(() => loginWithHrbp({ phone: phone.trim(), otp: otp.trim() })) }
    return void run(() => loginWithHrbp({ username: user.trim(), password: pw }))
  }
  const ok = tab === 'otp' ? (sent ? !!otp.trim() : phone.trim().length >= 8) : !!user.trim() && !!pw
  const cls = field
    ? { field: 'au-field', btn: 'au-btn', err: 'au-err', hint: 'au-hint', link: 'au-switch' }
    : { field: 'field', btn: 'btn lg block', err: 'bg-red-50 text-red-700 border border-red-200 rounded-lg px-3 py-2 text-sm font-semibold', hint: 'text-sm text-muted', link: 'text-center text-sm' }
  const input = (v: string, set: (s: string) => void, p: object = {}) => <input {...(field ? {} : { className: 'input !rounded-lg' })} value={v} onChange={(e) => set(e.target.value)} {...p} />
  const Fld = ({ label, children }: { label: string; children: React.ReactNode }) => field ? <label className={cls.field}><span>{label}</span>{children}</label> : <div className={cls.field}><label>{label}</label>{children}</div>

  return (
    <form onSubmit={submit} className={field ? 'au-form' : 'flex flex-col gap-4'} noValidate>
      <div className={cls.hint}>Đăng nhập bằng tài khoản nhân sự (HRBP) của công ty.</div>
      <div className="flex gap-2">
        <button type="button" className={tab === 'otp' ? 'btn sm' : 'btn sm ghost'} onClick={() => { setTab('otp'); setErr('') }}>Mã OTP Zalo</button>
        <button type="button" className={tab === 'pw' ? 'btn sm' : 'btn sm ghost'} onClick={() => { setTab('pw'); setErr('') }}>Mật khẩu HRBP</button>
      </div>
      {tab === 'otp' ? (<>
        <Fld label="Số điện thoại đã đăng ký ở HRBP">{input(phone, (v) => { setPhone(v); setSent(false) }, { inputMode: 'tel', autoFocus: true, placeholder: '0912345678', autoComplete: 'tel' })}</Fld>
        {sent && <Fld label="Mã OTP (6 số)">{input(otp, setOtp, { inputMode: 'numeric', autoFocus: true, autoComplete: 'one-time-code', maxLength: 10 })}</Fld>}
      </>) : (<>
        <Fld label="Tên đăng nhập HRBP">{input(user, setUser, { autoFocus: true, autoComplete: 'username' })}</Fld>
        <Fld label="Mật khẩu HRBP">{input(pw, setPw, { type: 'password', autoComplete: 'current-password' })}</Fld>
      </>)}
      {info && <div className={cls.hint}>{info}</div>}
      {err && <div className={cls.err} role="alert">{err}</div>}
      <button className={cls.btn} disabled={busy || !ok}>{busy ? 'Đang xử lý…' : tab === 'otp' && !sent ? 'Gửi mã OTP' : 'Đăng nhập'}</button>
      {tab === 'otp' && sent && <button type="button" className="btn sm ghost" disabled={busy} onClick={() => void sendOtp()}>Gửi lại mã</button>}
      <div className={cls.link}><button type="button" onClick={onBack}>← Dùng email và mật khẩu của Memorable</button></div>
    </form>)
}
