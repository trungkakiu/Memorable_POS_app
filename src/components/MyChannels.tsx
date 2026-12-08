// Hồ sơ cá nhân: chọn nhận thông báo của mình qua email hoặc Zalo (mặc định tắt). Chỉ có tác dụng khi quản trị đã bật kênh và quy tắc.
import { useEffect, useState } from 'react'
import { Mail } from 'lucide-react'
import { get, put } from '../lib/api'
import { toast } from '../store/ui'

interface Prefs { email: boolean; zalo: boolean; zalo_id: string; email_address: string; email_available: boolean; zalo_available: boolean }

export default function MyChannels() {
  const [p, setP] = useState<Prefs | null>(null)
  const [zid, setZid] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { void get<Prefs>('/channels/me').then((r) => { setP(r); setZid(r.zalo_id) }).catch(() => setP(null)) }, [])
  if (!p) return null
  const save = async (patch: Partial<Pick<Prefs, 'email' | 'zalo' | 'zalo_id'>>) => {
    setBusy(true)
    try { const r = await put<Prefs>('/channels/me', patch); setP((o) => (o ? { ...o, ...r } : o)); toast.ok('Đã lưu') } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  const none = !p.email_available && !p.zalo_available
  return (
    <section className="ma-block" id="my-channels">
      <h3><span className="ma-ic" aria-hidden><Mail size={15} /></span>Nhận thông báo ngoài hệ thống</h3>
      {none && <p className="ma-note">Quản trị chưa bật gửi thông báo qua email hoặc Zalo.</p>}
      <label className="ma-toggle">
        <input type="checkbox" checked={p.email} disabled={busy} onChange={(e) => void save({ email: e.target.checked })} />
        <span className="ma-sw" aria-hidden />
        <span>Gửi email cho tôi{p.email_address ? ` (${p.email_address})` : ''}</span>
      </label>
      <label className="ma-toggle">
        <input type="checkbox" checked={p.zalo} disabled={busy || !p.zalo_id} onChange={(e) => void save({ zalo: e.target.checked })} />
        <span className="ma-sw" aria-hidden />
        <span>Gửi Zalo cho tôi</span>
      </label>
      <div className="ma-choice">
        <span className="ma-l">Mã Zalo (tùy chọn)</span>
        <div className="flex gap-2">
          <input className="input" value={zid} maxLength={64} spellCheck={false} aria-label="Mã Zalo" onChange={(e) => setZid(e.target.value)} />
          <button type="button" className="btn outline sm" disabled={busy || zid.trim() === p.zalo_id} onClick={() => void save({ zalo_id: zid.trim() })}>Lưu</button>
        </div>
      </div>
      <p className="ma-note">Không gửi trong giờ yên lặng. Thông báo vẫn luôn có trong chuông của ứng dụng.</p>
    </section>)
}
