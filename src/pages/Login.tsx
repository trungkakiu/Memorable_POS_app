import { FormEvent, useEffect, useState } from 'react'
import { Clock, Eye, EyeOff, Lock, Mail, Server, User } from 'lucide-react'
import { ApiError, api, deskApi } from '../lib/api'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import { APP_CONFIG } from '../lib/appConfig'
import { HrbpLogin, useHrbpEnabled } from '../components/HrbpLogin'

const LOGO_HORIZONTAL = './brand/logo-tdvn-horizontal.png'
const LOGO_VERTICAL = './brand/logo-tdvn-vertical.png'

/** Đổi mã lỗi của máy chủ thành câu thông báo rõ nghĩa, viết bằng văn viết */
function friendlyError(x: unknown, mode: 'in' | 'up') {
  if (!(x instanceof ApiError)) return 'Không có kết nối mạng. Vui lòng kiểm tra Wi-Fi hoặc dữ liệu di động.'
  if (x.status === 401) return 'Email hoặc mật khẩu không chính xác.'
  if (x.status === 429) return 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.'
  if (x.status === 409) return 'Địa chỉ email này đã được đăng ký. Vui lòng chọn Đăng nhập.'
  if (x.status === 403) return /duyệt/i.test(x.message) ? 'Tài khoản đang chờ quản trị viên phê duyệt. Bạn có thể đăng nhập sau khi được phê duyệt.' : 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.'
  if (x.status === 400 && mode === 'up') return 'Thông tin chưa hợp lệ: họ tên tối thiểu 2 ký tự, email đúng định dạng, mật khẩu tối thiểu 10 ký tự.'
  if (x.status === 422) return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại email và mật khẩu.'
  if (x.status === 0 || x.status >= 500) return 'Không kết nối được tới máy chủ. Vui lòng thử lại sau ít phút.'
  return x.full
}

export default function Login() {
  const login = useAuth((s) => s.login)
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [server, setServer] = useState('')
  const [editSrv, setEditSrv] = useState(false)
  const [showSrv, setShowSrv] = useState(false)
  const [sent, setSent] = useState(false)
  const hrbpOn = useHrbpEnabled()
  const [method, setMethod] = useState<'email' | 'hrbp'>('email')

  useEffect(() => {
    deskApi().getConfig().then((r) => {
      if (r.data) {
        setServer(r.data.serverUrl)
        if (r.data.email) setEmail(r.data.email)
      }
    }).catch(() => undefined)
  }, [])

  async function saveServer() {
    const r = await deskApi().setConfig({ serverUrl: server })
    if (!r.ok) return toast.error(r.error)
    setServer(r.data!.serverUrl)
    setEditSrv(false)
    toast.ok('Đã lưu địa chỉ máy chủ')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (mode === 'up') {
        await api('POST', '/user/register', { body: { name, email, password }, auth: false })
        setSent(true)
        setPassword('')
        return
      }
      await login(email.trim(), password)
    } catch (x) {
      setErr(friendlyError(x, mode))
    } finally {
      setBusy(false)
    }
  }

  const toggleMode = () => {
    const next = mode === 'in' ? 'up' : 'in'
    setMode(next)
    setErr('')
    if (next === 'up') {
      setEmail('')
      setPassword('')
    }
  }

  const pwShort = mode === 'up' && password.length > 0 && password.length < 10
  const canGo = !busy && !!email && !!password && !(mode === 'up' && (!name || pwShort))

  if (sent) return (
    <div className="min-h-full grid place-items-center bg-surface p-6">
      <div className="card w-full max-w-md !p-8 flex flex-col items-center gap-4 text-center shadow-lg">
        <div className="bg-white rounded-2xl px-5 py-3">
          <img src={LOGO_HORIZONTAL} alt="Trà Dược Việt Nam — Bộ não thứ 2" className="h-10 w-auto object-contain block" />
        </div>
        <span className="w-14 h-14 rounded-full bg-green-50 text-green-700 grid place-items-center mt-1">
          <Clock size={30} />
        </span>
        <h2 className="m-0 text-2xl font-black text-ink">Đã gửi đăng ký</h2>
        <p className="m-0 text-muted leading-relaxed text-sm">
          Quản trị viên sẽ duyệt tài khoản <b className="text-ink">{email}</b>. Sau khi được duyệt, bạn đăng nhập bằng email và mật khẩu vừa tạo.
        </p>
        <button className="btn lg w-full mt-2" onClick={() => { setSent(false); setMode('in') }}>
          Về trang đăng nhập
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-full grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] bg-surface">
      {/* Cột trái: Nền aurora sinh động + đường cong mềm mại lấy cảm hứng từ logo Trà Dược */}
      <aside className="tdvn-hero hidden lg:flex flex-col justify-between p-14 xl:p-16 text-white">
        <div className="tdvn-hero-grid" />
        <div className="tdvn-orb tdvn-orb-gold" />
        <div className="tdvn-orb tdvn-orb-mint" />
        <div className="tdvn-orb tdvn-orb-warm" />

        {/* Các dải lụa cong mềm mại đồng điệu vòng cung logo */}
        <svg className="tdvn-waves" viewBox="0 0 900 1000" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="tdvn-w1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#34d399" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="tdvn-w2" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
              <stop offset="60%" stopColor="#6ee7b7" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#065f46" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M-120,690 C120,560 360,860 660,640 C800,540 880,440 980,380" fill="none" stroke="url(#tdvn-w1)" strokeWidth="2.2" />
          <path d="M-100,760 C170,620 410,920 710,690 C840,590 910,500 1000,450" fill="none" stroke="url(#tdvn-w2)" strokeWidth="1.6" />
          <path d="M-80,220 C190,110 420,360 720,170 C830,100 900,50 990,20" fill="none" stroke="url(#tdvn-w2)" strokeWidth="1.5" />
          <circle cx="715" cy="172" r="4" fill="#fde68a" fillOpacity="0.55" />
          <circle cx="660" cy="640" r="3.5" fill="#6ee7b7" fillOpacity="0.45" />
        </svg>

        {/* Giữ chỗ trống phía trên để tiêu đề vẫn nằm giữa cột (đã bỏ logo góc trái theo yêu cầu 07/12) */}
        <div className="relative z-10" aria-hidden="true" />

        {/* Tiêu đề & sứ mệnh chính — thoáng, rõ, dễ đọc ngay trong 2 giây */}
        <div className="relative z-10 my-auto max-w-lg">
          <h1 className="text-5xl xl:text-[54px] font-black leading-[1.14] tracking-tight m-0 text-white">
            Kho Tri Thức Nội Bộ
            <span className="block mt-2" style={{ color: '#a7f3d0' }}>Trà Dược Việt Nam</span>
          </h1>
          <p className="text-white/85 text-lg xl:text-xl leading-relaxed mt-6 mb-0">
            Tra cứu quy trình, biểu mẫu chuẩn và hỏi đáp trực tiếp cùng Trợ lý AI — nhanh chóng, chính xác, đúng bản đã duyệt.
          </p>
        </div>

        {/* Chân trang gọn */}
        <div className="relative z-10 text-white/65 text-sm">
          © {new Date().getFullYear()} Công ty Trà Dược Việt Nam
        </div>
      </aside>

      {/* Cột phải: Nền ánh sáng mềm mại + thẻ kính nổi tinh tế */}
      <main className="tdvn-form-pane flex flex-col items-center justify-center p-4 sm:p-8 min-w-0">
        <div className="relative z-10 w-full max-w-[420px] min-w-0 flex flex-col items-center gap-4">
          <div className="card tdvn-login-card w-full min-w-0 !p-7 sm:!p-9 flex flex-col gap-5">
            {/* Logo dọc + Tiêu đề chính */}
            <div className="flex flex-col items-center text-center gap-3 pb-1">
              <div className="inline-flex items-center justify-center bg-white rounded-2xl px-4 py-2.5">
                <img
                  src={LOGO_VERTICAL}
                  alt="Trà Dược Việt Nam — Bộ não thứ 2"
                  className="h-16 sm:h-[74px] w-auto object-contain block"
                />
              </div>
              <div>
                <h2 className="m-0 text-2xl sm:text-[28px] font-black text-ink tracking-tight">
                  {mode === 'in' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
                </h2>
                <p className="text-muted text-sm mt-1.5 mb-0">
                  {mode === 'in'
                    ? 'Kho Tri Thức & Trợ lý AI nội bộ'
                    : 'Gửi thông tin để quản trị viên phê duyệt'}
                </p>
              </div>
            </div>

            {method === 'hrbp' ? (
              <HrbpLogin onBack={() => setMethod('email')} />
            ) : (
            <form onSubmit={submit} className="flex flex-col gap-5">
            {/* Các ô nhập liệu chính */}
            <div className="flex flex-col gap-4">
              {mode === 'up' && (
                <div className="field">
                  <label>Họ và tên</label>
                  <div className="search-box">
                    <User size={17} />
                    <input
                      className="input !rounded-xl"
                      value={name}
                      minLength={2}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nguyễn Văn An"
                    />
                  </div>
                </div>
              )}

              <div className="field">
                <label>Email</label>
                <div className="search-box">
                  <Mail size={17} />
                  <input
                    className="input !rounded-xl"
                    type="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ten.ban@traduoc.vn"
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className="field">
                <label>Mật khẩu{mode === 'up' && ' (tối thiểu 10 ký tự)'}</label>
                <div className="search-box">
                  <Lock size={17} />
                  <input
                    className="input !rounded-xl !pr-11"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer bg-transparent border-0 p-1"
                    onClick={() => setShow(!show)}
                    aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {pwShort && (
                  <span className="text-xs text-red-600 font-semibold">
                    Mật khẩu cần ít nhất 10 ký tự
                  </span>
                )}
              </div>
            </div>

            {err && (
              <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold leading-snug">
                {err}
              </div>
            )}

            <button
              className="btn lg block !rounded-xl !py-3 font-bold shadow-sm mt-1"
              disabled={!canGo}
            >
              {busy ? 'Đang xử lý…' : mode === 'in' ? 'Đăng nhập' : 'Gửi đăng ký'}
            </button>
            </form>
            )}

            {hrbpOn && mode === 'in' && method === 'email' && (
              <>
                <div className="flex items-center gap-3 text-xs text-muted" aria-hidden><span className="flex-1 h-px bg-line" />hoặc<span className="flex-1 h-px bg-line" /></div>
                <button type="button" className="btn outline lg block !rounded-xl !h-auto !min-h-[48px] !py-2.5 !px-3 !whitespace-normal text-center leading-snug font-bold" onClick={() => { setErr(''); setMethod('hrbp') }} data-testid="hrbp-open">
                  Đăng nhập bằng tài khoản nhân sự (HRBP)
                </button>
              </>
            )}

            {method === 'email' && <p className="m-0 text-center text-sm text-muted">
              {mode === 'in' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
              <button
                type="button"
                className="bg-transparent border-0 p-0 font-bold text-brand-fg-strong cursor-pointer"
                onClick={toggleMode}
              >
                {mode === 'in' ? 'Đăng ký' : 'Đăng nhập'}
              </button>
            </p>}
          </div>

          {/* Cài đặt kết nối đặt kín đáo ngoài thẻ để không gây nhiễu */}
          <div className="w-full flex flex-col items-center gap-2">
            {!showSrv ? (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-xs text-muted/80 hover:text-ink bg-transparent border-0 cursor-pointer py-1 transition-colors"
                onClick={() => setShowSrv(true)}
              >
                <Server size={12} />
                <span>Cài đặt kết nối</span>
              </button>
            ) : !editSrv ? (
              <div className="w-full flex items-center gap-2 text-xs text-muted bg-card rounded-xl px-3.5 py-2 border border-line/70">
                <Server size={14} className="shrink-0" />
                <span className="truncate flex-1">
                  Máy chủ: <b className="text-ink">{server || 'Mặc định'}</b>
                </span>
                <button type="button" className="btn ghost sm" onClick={() => setEditSrv(true)}>Đổi</button>
              </div>
            ) : (
              <div className="w-full flex gap-2">
                <input
                  className="input !text-sm !rounded-xl"
                  value={server}
                  onChange={(e) => setServer(e.target.value)}
                  placeholder={APP_CONFIG.server}
                />
                <button type="button" className="btn sm" onClick={saveServer}>Lưu</button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
