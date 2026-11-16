// Lần đầu đăng nhập: người dùng chọn mình làm ở khối nào. Mỗi khối có giao diện và việc cần làm khác nhau.
// Chọn một lần; muốn đổi thì nhờ quản trị viên (máy chủ chặn tự đổi).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Briefcase, CheckCircle2, Loader2, LogOut, Sprout } from 'lucide-react'
import { ApiError } from '../lib/api'
import type { Audience } from '../lib/types'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'

export default function AudiencePicker() {
  const nav = useNavigate()
  const setAudience = useAuth((s) => s.setAudience)
  const logout = useAuth((s) => s.logout)
  const [pick, setPick] = useState<Audience | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!pick) return
    setBusy(true)
    try { await setAudience(pick); nav('/', { replace: true }) } catch (e) { toast.error(e instanceof ApiError ? e.full : e) } finally { setBusy(false) }
  }
  return (
    <div className="rd ap-wrap">
      <div className="ap-card">
        <h1>Bạn làm ở đâu?</h1>
        <div className="ap-opts">
          <button className={clsx('ap-opt', pick === 'office' && 'on')} onClick={() => setPick('office')} aria-pressed={pick === 'office'}>
            <span className="ico office"><Briefcase size={40} /></span>
            <b>Văn phòng</b>
            {pick === 'office' && <CheckCircle2 className="tick" size={30} />}
          </button>
          <button className={clsx('ap-opt', pick === 'field' && 'on')} onClick={() => setPick('field')} aria-pressed={pick === 'field'}>
            <span className="ico field"><Sprout size={40} /></span>
            <b>Sản xuất</b>
            {pick === 'field' && <CheckCircle2 className="tick" size={30} />}
          </button>
        </div>
        <button className="rd-btn lg w-full" disabled={!pick || busy} onClick={() => void save()}>{busy ? <Loader2 size={22} className="animate-spin" /> : null}{pick ? 'Tiếp tục' : 'Chọn một ô ở trên'}</button>
        <p className="ap-note">Chọn một lần, quản trị đổi lại được</p>
        <button className="ap-out" onClick={() => { logout(); nav('/login') }}><LogOut size={18} />Đăng xuất</button>
      </div>
    </div>)
}
