// Hàng chip "Mọi người hay tìm" dưới ô tìm kiếm. Lấy từ GET /search/popular (không AI, máy chủ nhớ đệm 10 phút).
// Không có gì để gợi ý hoặc lỗi tải thì không hiện gì.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { get } from '../lib/api'

export interface Chip { text: string; kind: 'popular' | 'space'; space_id?: number }

const TTL = 10 * 60 * 1000
let cache: { at: number; items: Chip[] } | null = null
let inflight: Promise<Chip[]> | null = null

async function load(): Promise<Chip[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.items
  inflight ||= get<{ items: Chip[] }>('/search/popular', { limit: 8 })
    .then((r) => { cache = { at: Date.now(), items: r.items || [] }; return cache.items })
    .catch(() => [] as Chip[])
    .finally(() => { inflight = null })
  return inflight
}

/** `onPick`: nhận chữ của chip; không truyền thì mở trang Tìm kiếm với chữ đó. `field`: chữ to cho xưởng. */
export default function SearchChips({ onPick, field, className }: { onPick?: (text: string) => void; field?: boolean; className?: string }) {
  const nav = useNavigate()
  const [items, setItems] = useState<Chip[]>(() => (cache && Date.now() - cache.at < TTL ? cache.items : []))
  useEffect(() => {
    let live = true
    void load().then((x) => { if (live) setItems(x) })
    return () => { live = false }
  }, [])
  if (!items.length) return null
  const pick = (t: string) => (onPick ? onPick(t) : nav(`/search?q=${encodeURIComponent(t)}`))
  return (
    <div className={clsx('flex items-center gap-2', field ? 'flex-wrap' : 'flex-nowrap overflow-hidden', className)} role="group" aria-label="Từ khóa nhiều người tìm">
      {/* Văn phòng: gọn một hàng, nhãn ngắn cùng dòng, chip nhỏ, tối đa 6 (21/11/2026). Xưởng giữ chip to. */}
      <span className={clsx('font-semibold text-muted', field ? 'basis-full text-[1.02em]' : 'text-[0.85em] mr-0.5 shrink-0 whitespace-nowrap')}>{field ? 'Mọi người hay tìm' : 'Hay tìm:'}</span>
      {(field ? items : items.slice(0, 6)).map((c) => (
        <button key={`${c.kind}-${c.text}`} type="button" onClick={() => pick(c.text)} title={c.text}
          className={clsx('inline-flex items-center rounded-full border border-line bg-card cursor-pointer hover:bg-brand-50 text-ink',
            field ? 'min-h-[52px] px-5 text-[1.05em] font-semibold' : 'min-h-[36px] px-3 text-[0.86em] font-medium', !field && (c.text.length <= 16 ? 'shrink-0' : 'min-w-0 shrink'))}>
          <span className="truncate">{c.text}</span>
        </button>))}
    </div>)
}
