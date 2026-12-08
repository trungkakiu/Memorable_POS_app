// Bản tin tuần: GET /executive/weekly?week=YYYY-Www (máy chủ: services/executive/weekly.js)
import type { Decision } from '../types'

export interface WeeklyRisk { key: string; level: 'high' | 'medium'; title: string; why: string; to: string }
export interface WeeklyFigure { key: string; label: string; unit: string; better: 'up' | 'down'; to: string; value: number; prev: number | null; delta: number | null }
/** Số liệu lộ trình nhân viên mới (W2-3), null khi chưa có */
export interface WeeklyOnboarding { learning: number; completed_week: number | null; median_days_to_complete: number | null }
export interface WeeklyPayload {
  version: number; week: string; label: string; period: { from: string; to: string } | null; generated_at: string
  risks: WeeklyRisk[]; decisions: Decision[] | null; figures: WeeklyFigure[]; onboarding: WeeklyOnboarding | null
}
export interface WeeklyResponse {
  week: string; label: string; current: boolean; saved_at: string
  brief: WeeklyPayload
  proposals: { id: number; title: string; why: string }[]
  assigned: string[]
  pulse: { questions_open: number; repeat_incidents_90d: number } | null
  weeks: { week: string; label: string }[]
  chat_text: string
}

/** Tuần ISO (YYYY-Www) của một thời điểm theo giờ Việt Nam: dùng để mở bản tin từ thông báo thứ Hai. */
export function isoWeekOf(at: string | Date): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(at))
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((d.getTime() - first.getTime()) / 86400000 + 1) / 7)).padStart(2, '0')}`
}
