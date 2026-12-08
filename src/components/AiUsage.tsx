import { useEffect, useMemo, useState } from 'react'
import { ApiError, get } from '../lib/api'
import { num } from '../lib/format'
import { aiFeatureLabel, biggestCostHint } from '../lib/aiFeatureLabels'
import { useAuth } from '../store/auth'
import { Stat } from './ui'
import AdmWrap from './AdmWrap'
import { ErrorBox, Loading, Section } from './shared'

interface Usage { month_start: string; spent_usd: number; budget_usd: number; remaining_usd: number; calls: number; by_feature: { feature: string; status: string; calls: number; cost_usd: number; input_tokens: number; output_tokens: number }[] }
interface Forecast { days_in_month: number; days_passed: number; month_elapsed_pct: number; per_day_usd: number; projected_usd: number; budget_usd: number; used_pct: number | null; projected_pct: number | null; over_budget: boolean }
interface Row { feature: string; calls: number; errors: number; cost: number; share: number }

const money = (v: number) => (v > 0 && v < 0.01 ? '< $0,01' : `$${num(v, 2)}`)

/** Mức dùng AI trong tháng: chi phí so với ngân sách, dự báo cuối tháng (Admin) và chi tiết theo tính năng bằng tên tiếng Việt. */
export default function AiUsage() {
  const admin = useAuth((s) => s.user?.role) === 'admin'
  const [usage, setUsage] = useState<Usage | null>(null)
  const [fc, setFc] = useState<Forecast | null>(null)
  const [err, setErr] = useState<ApiError | null>(null)
  useEffect(() => { get<Usage>('/ai/usage').then(setUsage).catch(setErr) }, [])
  // Dự báo chỉ Admin xem được; lỗi ở đây không làm mất bảng chi phí
  useEffect(() => { if (admin) get<{ forecast: Forecast }>('/admin-ops/ai-cost').then((r) => setFc(r.forecast)).catch(() => setFc(null)) }, [admin])

  const rows = useMemo<Row[]>(() => {
    if (!usage) return []
    const by = new Map<string, Row>()
    for (const f of usage.by_feature) {
      const r = by.get(f.feature) || { feature: f.feature, calls: 0, errors: 0, cost: 0, share: 0 }
      r.calls += f.calls; r.cost += f.cost_usd
      if (f.status !== 'ok') r.errors += f.calls
      by.set(f.feature, r)
    }
    const list = [...by.values()].sort((a, b) => b.cost - a.cost)
    const total = list.reduce((s, r) => s + r.cost, 0)
    return list.map((r) => ({ ...r, share: total > 0 ? Math.round((r.cost / total) * 1000) / 10 : 0 }))
  }, [usage])

  const failed = rows.reduce((n, r) => n + r.errors, 0)
  const pct = usage ? Math.min(100, (usage.spent_usd / Math.max(0.0001, usage.budget_usd)) * 100) : 0
  const hint = biggestCostHint(rows.map((r) => ({ feature: r.feature, share_pct: r.share })))
  return (
    <AdmWrap><Section title="Mức dùng AI trong tháng" sub="Chi phí AI so với ngân sách đã đặt; vượt ngân sách thì AI tạm dừng">
      {err ? <ErrorBox error={err} /> : !usage ? <Loading /> : (<>
        {failed > 0 && <div className="rd-callout bad mb-4 font-semibold">{num(failed)}/{num(usage.calls)} lần gọi AI trong tháng bị lỗi. Chi phí thấp có thể do AI không chạy được, hãy kiểm tra khóa và cấu hình.</div>}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
          <Stat label="Đã chi" value={money(usage.spent_usd)} /><Stat label="Ngân sách" value={money(usage.budget_usd)} /><Stat label="Còn lại" value={money(usage.remaining_usd)} /><Stat label="Số lần gọi" value={num(usage.calls)} />
        </div>
        <div className="progress mb-5"><i style={{ width: `${pct}%` }} /></div>
        {fc && usage.budget_usd > 0 && (
          <div className={`rd-callout ${fc.over_budget ? 'bad' : ''} mb-5`} role="note">
            <b>Dự báo cuối tháng (ước tính): {money(fc.projected_usd)}</b>
            {fc.projected_pct != null ? `, bằng ${fc.projected_pct}% ngân sách ${money(fc.budget_usd)}` : ''}.
            {fc.over_budget ? ' Nếu giữ nhịp này, ngân sách sẽ hết trước cuối tháng và AI sẽ tạm dừng.' : ' Với nhịp hiện tại, ngân sách đủ đến cuối tháng.'}
            <span className="block text-muted text-sm mt-1">Cách tính: chi phí đến nay chia cho {num(fc.days_passed, 1)} ngày đã qua ({money(fc.per_day_usd)} mỗi ngày), nhân {fc.days_in_month} ngày của tháng. Chỉ là dự báo đơn giản, nhập nhiều tài liệu một lúc sẽ làm số này lệch.</span>
          </div>)}
        {hint && <div className="rd-callout mb-5" role="note"><div className="min-w-0"><b>Gợi ý:</b> {hint}</div></div>}
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Tính năng</th><th className="num hidden sm:table-cell">Lần gọi</th><th className="num hidden sm:table-cell">Lỗi</th><th className="num">% tổng chi</th><th className="num">Chi phí</th></tr></thead><tbody>
          {rows.length === 0 && <tr><td colSpan={3} className="text-muted text-center">Tháng này chưa dùng AI</td></tr>}
          {rows.map((r) => <tr key={r.feature}><td className="font-bold">{aiFeatureLabel(r.feature)}</td><td className="num hidden sm:table-cell">{num(r.calls)}</td><td className="num hidden sm:table-cell">{r.errors ? num(r.errors) : '-'}</td><td className="num">{r.share ? `${num(r.share, 1)}%` : '-'}</td><td className="num font-bold">{money(r.cost)}</td></tr>)}
        </tbody></table></div></>)}
    </Section></AdmWrap>)
}
