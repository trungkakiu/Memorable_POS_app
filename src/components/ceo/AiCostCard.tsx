// Thẻ "Chi phí AI tháng này" trên trang chủ Giám đốc: tổng tháng, dự báo cuối tháng (ghi rõ là dự báo), so ngân sách, một dòng giá trị.
// Số lấy từ GET /executive/ai-cost (tính theo luật, không gọi AI); hiện ở mọi Cấp độ phát hành.
import { useState } from 'react'
import clsx from 'clsx'
import { ChevronDown, Wallet } from 'lucide-react'
import { useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { CeoTile, moneyShort, NoData, usdText } from './parts'

export interface AiCost {
  month_label: string; spent_usd: number; spent_vnd: number; usd_vnd: number; rate_is_default: boolean
  day_of_month: number; days_in_month: number
  budget_usd: number | null; budget_used_pct: number | null
  forecast_usd: number | null; forecast_vnd: number | null; forecast_over_budget: boolean | null; forecast_budget_pct: number | null
  questions: number; free_questions: number; avg_cost_usd: number | null; avg_cost_vnd: number | null; value_line: string
}

/** Ô số trong hàng KPI: chi phí AI tháng này và dự báo cuối tháng (cùng nguồn với thẻ chi tiết bên dưới). */
export function AiCostTile({ className }: { className?: string } = {}) {
  const { data: c, loading, error } = useGet<AiCost>('/executive/ai-cost')
  if (error && !c) return null
  const over = c?.forecast_over_budget
  const pct = c?.budget_used_pct ?? null
  // Đỏ chỉ khi ĐÃ vượt ngân sách; cam khi dự báo sẽ vượt hoặc đã dùng từ 80%.
  const tone = pct != null && pct >= 100 ? 'bad' : over || (pct != null && pct >= 80) ? 'warn' : undefined
  return (
    <CeoTile className={className} icon={<Wallet size={16} />} label="Chi phí AI tháng" loading={loading} tone={tone} title={c ? `${num(c.spent_vnd)} đồng` : undefined}
      tip={c?.forecast_usd != null ? `Dự báo cuối tháng khoảng ${usdText(c.forecast_usd)}${c.forecast_budget_pct != null ? `, bằng ${c.forecast_budget_pct}% ngân sách` : ''}` : undefined}
      value={c ? usdText(c.spent_usd) : null}
      note={!c || c.forecast_usd == null ? null : `Dự báo ${usdText(c.forecast_usd)}`} />)
}

export default function AiCostCard() {
  const { data: c, loading, error } = useGet<AiCost>('/executive/ai-cost')
  const [open, setOpen] = useState(false)
  if (error && !c) return null // chưa đọc được thì không chiếm chỗ; các khối khác vẫn hiện
  const pct = c?.budget_used_pct ?? null
  const tone = pct != null && pct >= 100 ? 'bad' : c?.forecast_over_budget || (pct != null && pct >= 80) ? 'warn' : ''
  return (
    <section className="ov-card ceo-cost" aria-label="Chi phí AI tháng này">
      <button type="button" className="ov-card-h cc-toggle" aria-expanded={open} aria-controls="ceo-cost-body" onClick={() => setOpen(!open)}>
        <span className="cc-t">Chi phí AI tháng này{c ? ` (${c.month_label})` : ''}</span>
        <span className="cc-s">{c ? `${usdText(c.spent_usd)}${pct != null ? `, ${pct}% ngân sách` : ''}` : ''}</span>
        <ChevronDown size={16} className={clsx('ov-extra-c', open && 'on')} aria-hidden />
      </button>
      {open && <div id="ceo-cost-body" className="cc-body flex flex-col gap-3">
        {!c ? (loading ? <i className="hm-skel" aria-label="Đang tải" /> : <NoData />) : (<>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="ceo-tile-num text-[26px] font-extrabold" title={`${num(c.spent_vnd)} đồng`}>{usdText(c.spent_usd)}</span>
            <span className="text-sm text-muted">khoảng {moneyShort(c.spent_vnd)} (1 USD = {num(c.usd_vnd)} đồng)</span>
          </div>
          {c.budget_usd != null && pct != null && (
            <div>
              <div className="h-2 rounded-full bg-line-soft overflow-hidden" role="img" aria-label={`Đã dùng ${pct}% ngân sách tháng`}>
                <div className={clsx('h-full rounded-full', tone === 'bad' ? 'bg-red-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-brand-500')} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
              <p className="text-sm text-muted mt-1 mb-0">Ngân sách tháng {usdText(c.budget_usd)}: đã dùng <b className="text-ink">{pct}%</b>.</p>
            </div>)}
          {c.budget_usd == null && <p className="text-sm text-muted m-0">Chưa đặt ngân sách tháng cho AI.</p>}
          <p className={clsx('text-sm m-0', c.forecast_over_budget ? 'text-amber-700 font-semibold' : 'text-muted')}>
            {c.forecast_usd == null
              ? 'Dự báo cuối tháng: chưa đủ số liệu (cần ít nhất 1 ngày).'
              : <>Dự báo cuối tháng (ước tính theo nhịp {c.day_of_month}/{c.days_in_month} ngày đã qua): khoảng <b className="text-ink">{usdText(c.forecast_usd)}</b>{c.forecast_vnd != null && <> (≈ {moneyShort(c.forecast_vnd)})</>}
                {c.forecast_over_budget ? <>, <b>vượt ngân sách</b>{c.forecast_budget_pct != null && ` (${c.forecast_budget_pct}%)`}.</> : c.forecast_budget_pct != null ? <>, bằng {c.forecast_budget_pct}% ngân sách.</> : '.'}</>}
          </p>
          <p className="text-sm m-0">{c.value_line}</p>
        </>)}
      </div>}
    </section>)
}
