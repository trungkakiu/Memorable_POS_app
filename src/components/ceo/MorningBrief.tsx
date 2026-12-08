// Bản tin sáng ở đầu trang chủ Giám đốc (GET /executive/morning): một câu tóm tắt và tối đa 2 việc quan trọng nhất hôm nay.
// Mỗi việc có lý do và một nút: "Giao việc" (mở hộp chỉ đạo đã điền sẵn) hoặc "Xem" (mở trang liên quan).
// Dòng nhỏ cho biết ai viết: "Viết bởi AI lúc hh:mm" hoặc "Tổng hợp tự động" khi AI tắt. Làm mới tối đa 3 lần mỗi ngày.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { RefreshCw, Send, Sunrise } from 'lucide-react'
import { ApiError, get, useGet } from '../../lib/api'
import { toast } from '../../store/ui'
import { ChartSkeleton } from '../overview/charts'
import type { DirectivePreset } from './types'

export interface MorningItem { title: string; why: string; to: string; action?: 'assign' | 'open'; directive?: DirectivePreset | null }
export interface Morning { day: string; headline: string; items: MorningItem[]; text: string; ai: boolean; created_at: string; refreshes_left: number }

const hhmm = (iso: string) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))

export default function MorningBrief({ onAssign, onLoaded }: { onAssign: (p: DirectivePreset) => void; onLoaded?: (items: MorningItem[]) => void }) {
  const r = useGet<Morning>('/executive/morning')
  const [busy, setBusy] = useState(false)
  const m = r.data
  useEffect(() => { if (m) onLoaded?.(m.items) }, [m]) // eslint-disable-line
  const refresh = async () => {
    setBusy(true)
    try {
      r.setData(await get<Morning>('/executive/morning', { refresh: 1 }))
    } catch (e) {
      toast.error(e instanceof ApiError && e.status === 429 ? 'Hôm nay đã làm mới đủ 3 lần, sáng mai sẽ có bản mới.' : 'Chưa làm mới được bản tin. Thử lại sau.')
    } finally { setBusy(false) }
  }
  if (!m && r.loading) return <section className="hm-sec ceo-mb" aria-busy="true"><ChartSkeleton height={132} /></section>
  if (!m) {
    if (r.error?.status === 403) return null
    return (
      <section className="hm-sec ceo-mb">
        <p className="ceo-mb-fail">Chưa tải được bản tin sáng. <button type="button" className="ov-link" onClick={() => void r.reload()}>Thử lại</button></p>
      </section>)
  }
  return (
    <section className={clsx('hm-sec ceo-mb', busy && 'stale')} aria-labelledby="ceo-mb-h" aria-busy={busy}>
      <div className="ceo-mb-top">
        <h2 className="hm-h" id="ceo-mb-h"><Sunrise size={18} aria-hidden />Bản tin sáng</h2>
        <span className="ceo-mb-by">{m.ai ? `Viết bởi AI lúc ${hhmm(m.created_at)}` : 'Tổng hợp tự động'}</span>
        <button type="button" className="ceo-mb-refresh" onClick={() => void refresh()} disabled={busy || m.refreshes_left <= 0}
          aria-label="Làm mới bản tin sáng" title={m.refreshes_left > 0 ? `Làm mới (còn ${m.refreshes_left} lần hôm nay)` : 'Hôm nay đã làm mới đủ 3 lần'}>
          <RefreshCw size={15} className={clsx(busy && 'spin')} aria-hidden />
        </button>
      </div>
      <p className="ceo-mb-head">{m.headline}</p>
      {m.items.length > 0 && (
        <ol className="ceo-mb-items">
          {m.items.map((it, i) => (
            <li key={`${it.to}:${i}`}>
              <div className="ceo-mb-t">
                <b>{it.title}</b>
                <p>{it.why}</p>
              </div>
              <div className="ceo-mb-act">
                {it.action === 'assign' && it.directive
                  ? <button type="button" className={clsx('btn sm', i > 0 && 'outline')} onClick={() => onAssign(it.directive as DirectivePreset)}><Send size={14} aria-hidden />Giao việc</button>
                  : <Link to={it.to} className={clsx('btn sm', i > 0 && 'outline')}>Xem</Link>}
              </div>
            </li>))}
        </ol>)}
      {m.text && <p className="ceo-mb-text">{m.text}</p>}
    </section>)
}
