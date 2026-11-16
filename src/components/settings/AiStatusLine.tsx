import { useEffect } from 'react'
import clsx from 'clsx'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useGet } from '../../lib/api'

/** Cầu dao AI: nhà cung cấp báo hết hạn mức (quota) hoặc khóa sai (credentials) thì máy chủ tạm dừng mọi lượt gọi 15 phút */
export interface AiPause { paused: boolean; reason?: 'quota' | 'credentials'; provider?: string | null; provider_name?: string | null; until?: string; message?: string }
export interface AiStatus { ready: boolean; api_key_configured: boolean; enabled: boolean; data_policy_approved: boolean; budget_set: boolean; paused?: AiPause; features?: string[]; features_off?: string[] }

const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '')
/** Câu ngắn khi AI đang tạm dừng vì tài khoản nhà cung cấp, null nếu không dừng */
export const pauseText = (p?: AiPause) => {
  if (!p?.paused) return null
  const who = p.provider_name || 'nhà cung cấp AI'
  return p.reason === 'credentials' ? `Tạm dừng: khóa ${who} không hợp lệ` : `Tạm dừng: tài khoản ${who} hết hạn mức`
}
interface AiUsage { spent_usd: number; budget_usd: number; remaining_usd: number | null; calls: number }

const usd = (n: number) => `${n.toFixed(n > 0 && n < 1 ? 4 : 2)} USD`

/** Dòng trạng thái đầu danh mục AI: sẵn sàng hay thiếu gì, đã dùng bao nhiêu so với ngân sách. */
export function AiStatusLine({ status, refreshKey, onGo }: { status: AiStatus | undefined; refreshKey: number; onGo: (cat: 'ai' | 'bao-mat' | 'tro-ly-ai', key: string) => void }) {
  const usage = useGet<AiUsage>('/ai/usage')
  const reloadUsage = usage.reload
  useEffect(() => { if (refreshKey) void reloadUsage() }, [refreshKey, reloadUsage])
  if (!status) return null
  const u = usage.data
  const budget = u?.budget_usd ?? 0
  const used = u?.spent_usd ?? 0
  const pct = budget > 0 ? Math.min(100, (used / budget) * 100) : 0
  const exhausted = budget > 0 && used >= budget
  const missing: { text: string; go?: () => void }[] = []
  if (!status.api_key_configured) missing.push({ text: 'chưa có khóa nhà cung cấp AI', go: () => onGo('tro-ly-ai', '') })
  if (!status.enabled) missing.push({ text: 'chưa bật AI', go: () => onGo('ai', 'ai_enabled') })
  if (!status.data_policy_approved) missing.push({ text: 'chưa duyệt việc gửi nội dung ra ngoài', go: () => onGo('bao-mat', 'ai_data_policy_approved') })
  if (!status.budget_set) missing.push({ text: 'chưa đặt ngân sách tháng', go: () => onGo('ai', 'ai_monthly_budget_usd') })
  const paused = pauseText(status.paused)
  const good = status.ready && !exhausted && !paused
  return (
    <div className={clsx('st-status', good ? 'ok' : 'warn')} role="status">
      <div className="st-status-main">
        {good ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
        <div className="min-w-0">
          <strong>{good ? 'AI đang sẵn sàng' : paused && status.ready ? paused : exhausted && status.ready ? 'AI đã dừng vì hết ngân sách tháng này' : 'AI chưa sẵn sàng'}</strong>
          {paused && status.ready && status.paused?.until && (
            <span className="st-status-missing">{` Tự thử lại lúc ${hhmm(status.paused.until)}. ${status.paused.reason === 'credentials' ? 'Kiểm tra khóa ở mục Trợ lý AI.' : `Cần nạp thêm tiền vào tài khoản ${status.paused?.provider_name || 'nhà cung cấp AI'}.`}`}</span>)}
          {missing.length > 0 && (
            <span className="st-status-missing">
              {' Còn thiếu: '}
              {missing.map((m, i) => (
                <span key={m.text}>{i > 0 && ', '}{m.go ? <button type="button" className="st-link" onClick={m.go}>{m.text}</button> : m.text}</span>))}
              .
            </span>)}
        </div>
      </div>
      {u && (
        <div className="st-meter">
          <div className="st-meter-text">Tháng này đã dùng <b>{usd(used)}</b>{budget > 0 ? <> trên <b>{usd(budget)}</b></> : ', chưa đặt ngân sách'}</div>
          {budget > 0 && <div className="st-meter-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Mức đã dùng so với ngân sách"><span className={clsx(pct >= 100 ? 'bad' : pct >= 80 && 'warn')} style={{ width: `${pct}%` }} /></div>}
        </div>)}
    </div>)
}
