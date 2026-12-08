import { Link } from 'react-router-dom'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { useGet } from '../../lib/api'
import { bytes } from '../../lib/format'
import { Pill } from '../ui'
import { agoText, type BackupStatus } from './BackupCard'

interface Summary { backup: BackupStatus; logins: { ok_24h: number; failed_24h: number; suspicious: number } }

/** Thẻ tóm tắt "An toàn hệ thống" để gắn vào trang chủ quản trị: tình trạng sao lưu, số đăng nhập sai 24 giờ, liên kết tới trang chi tiết. */
export function SecuritySummaryCard({ className = '' }: { className?: string }) {
  const { data, error, loading } = useGet<Summary>('/admin/safety/summary')
  const b = data?.backup
  const l = data?.logins
  const bad = !!b && (b.stale || b.last?.status === 'error')
  const backupText = !b ? '' : !b.enabled ? 'Chưa bật sao lưu tự động' : b.last_ok ? `Sao lưu gần nhất ${agoText(b.hours_since_ok)} (${bytes(b.last_ok.size_bytes)})` : 'Chưa có bản sao lưu nào'
  return (
    <Link to="/an-toan-he-thong" className={`card !p-4 flex items-center gap-3 no-underline text-inherit min-h-[64px] ${bad ? '!border-red-300 !bg-red-50' : ''} ${className}`} aria-label="Mở trang An toàn hệ thống">
      <ShieldCheck size={22} className={bad ? 'text-red-700 shrink-0' : 'text-brand-fg-strong shrink-0'} />
      <div className="flex-1 min-w-0">
        <div className="font-bold flex items-center gap-2 flex-wrap">An toàn hệ thống
          {b && (b.stale ? <Pill sm tone="bad">Quá {b.stale_hours} giờ chưa sao lưu</Pill> : b.last?.status === 'error' ? <Pill sm tone="bad">Sao lưu lỗi</Pill> : !b.enabled ? <Pill sm tone="warn">Chưa bật sao lưu</Pill> : <Pill sm tone="ok">Sao lưu ổn</Pill>)}</div>
        {error ? <div className="text-xs text-muted">Không lấy được số liệu</div> : loading && !data ? <div className="text-xs text-muted">Đang tải…</div> : <>
          <div className="text-sm text-muted">{backupText}</div>
          <div className={`text-sm ${l && l.suspicious > 0 ? 'text-red-700 font-semibold' : 'text-muted'}`}>{l ? `${l.failed_24h} lần đăng nhập sai trong 24 giờ${l.suspicious > 0 ? `, ${l.suspicious} nơi sai nhiều lần` : ''}` : ''}</div></>}
      </div>
      <ChevronRight size={18} className="text-muted shrink-0" />
    </Link>)
}

export default SecuritySummaryCard
