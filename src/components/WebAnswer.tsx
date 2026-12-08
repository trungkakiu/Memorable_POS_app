// Hiển thị câu trả lời tìm trên Internet: trích dẫn [n] bấm được, mức xác minh, thẻ nguồn (hạng nguồn, liên kết còn mở được không),
// câu hỏi gợi ý tiếp theo, đánh giá hữu ích. `plain`: lời lẽ cho người đọc; không plain: thêm số liệu kỹ thuật cho quản trị.
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { AlertTriangle, BadgeCheck, CircleHelp, ExternalLink, Globe2, History, Link2Off, Lock, RefreshCw, ShieldAlert, ShieldCheck, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Md } from './shared'
import type { LearnedRef, WebCitation, WebInfo } from '../store/chat'

export const TIER_STYLE: Record<WebCitation['tier'], { label: string; cls: string; icon: ReactNode }> = {
  official: { label: 'Chính thống', cls: 'bg-green-50 text-green-800 border-green-200', icon: <BadgeCheck size={13} /> },
  trusted: { label: 'Đáng tin', cls: 'bg-sky-50 text-sky-800 border-sky-200', icon: <ShieldCheck size={13} /> },
  unverified: { label: 'Chưa xác minh', cls: 'bg-slate-100 text-slate-700 border-slate-200', icon: <CircleHelp size={13} /> },
  blocked: { label: 'Bị chặn', cls: 'bg-red-50 text-red-800 border-red-200', icon: <ShieldAlert size={13} /> },
}
export const LINK_TEXT: Record<string, { t: string; bad?: boolean }> = {
  ok: { t: 'Liên kết mở được' }, restricted: { t: 'Trang chặn kiểm tra tự động' }, broken: { t: 'Liên kết hỏng', bad: true }, unreachable: { t: 'Không mở được', bad: true },
  refused: { t: 'Không kiểm tra' }, skipped: { t: 'Không kiểm tra' },
}
export const LEVEL = { high: { t: 'Cao', c: '#16a34a' }, medium: { t: 'Khá', c: '#d97706' }, low: { t: 'Thấp', c: '#dc2626' } }

/** Đổi [n] trong câu trả lời thành liên kết tới nguồn tương ứng */
export const linkWebCites = (text: string, cites: WebCitation[]) =>
  text.replace(/\[(\d{1,2})\](?!\()/g, (m, n) => { const c = cites.find((x) => x.n === Number(n)); return c ? `[\\[${n}\\]](${c.url})` : m })

const fmtDate = (s?: string) => (s ? new Date(s).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '')

export function SourceCard({ c, plain }: { c: WebCitation; plain?: boolean }) {
  const t = TIER_STYLE[c.tier] || TIER_STYLE.unverified
  const link = LINK_TEXT[c.link || 'skipped']
  return (
    <a href={c.url} target="_blank" rel="noreferrer noopener" className={clsx('flex items-start gap-3 rounded-lg border bg-card no-underline text-ink hover:border-brand-300 hover:shadow-sm transition', plain ? 'p-3.5' : 'p-2.5', link?.bad && 'opacity-80')}>
      <span className={clsx('shrink-0 grid place-items-center rounded-md font-black text-brand-fg-strong bg-brand-50', plain ? 'w-8 h-8' : 'w-6 h-6 text-xs')}>{c.n}</span>
      <span className="min-w-0 flex-1">
        <span className={clsx('block font-bold leading-snug line-clamp-2', !plain && 'text-[13px]')}>{c.title || c.host}</span>
        <span className="flex flex-wrap items-center gap-1.5 mt-1 text-[0.8em]">
          <span className="text-muted">{c.host}</span>
          <span className={clsx('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold', t.cls)} title={c.source_name || undefined}>{t.icon}{t.label}</span>
          {link && <span className={clsx('inline-flex items-center gap-1', link.bad ? 'text-red-700 font-bold' : 'text-muted')}>{link.bad && <Link2Off size={12} />}{link.t}{!plain && c.http_status ? ` (${c.http_status})` : ''}</span>}
        </span>
        {!plain && c.source_name && <span className="block text-[11.5px] text-muted mt-0.5">{c.source_name}{c.rule === 'suffix' ? ' · theo đuôi tên miền' : ''}</span>}
      </span>
      <ExternalLink size={15} className="shrink-0 text-muted mt-1" />
    </a>)
}

export function VerifyMeter({ v: v0, plain }: { v: WebInfo['verification'] | undefined; plain?: boolean }) {
  const v = v0 || { score: 0, level: 'low' as const, notes: [] }
  const lv = LEVEL[v.level] || LEVEL.low
  return (
    <div className="rounded-lg border border-line-soft bg-card px-3.5 py-3 flex flex-col gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <ShieldCheck size={18} style={{ color: lv.c }} />
        <b>Độ tin cậy của nguồn: <span style={{ color: lv.c }}>{lv.t}</span></b>
        {!plain && <span className="text-muted text-xs">{v.score}/100</span>}
      </div>
      <div className="h-2 rounded-md bg-slate-100 overflow-hidden"><i className="block h-full rounded-md" style={{ width: `${Math.max(4, v.score)}%`, background: lv.c }} /></div>
      {v.notes?.length > 0 && <ul className="m-0 pl-5 text-[0.88em] text-ink-2 leading-relaxed">{v.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {!plain && v.coverage !== undefined && <div className="text-[11.5px] text-muted font-mono">chính thống {v.official ?? 0} · đáng tin {v.trusted ?? 0} · chưa xác minh {v.unverified ?? 0} · trang độc lập {v.sites ?? 0} · liên kết tốt {v.links_ok ?? 0}/hỏng {v.links_bad ?? 0} · độ phủ trích dẫn {Math.round((v.coverage || 0) * 100)}%</div>}
    </div>)
}

const cleanTitle = (s: string) => s.replace(/^[#\s>*-]+/, '').trim()

/** Bản gọn trong khung chat: một dòng mức tin cậy + danh sách nguồn nhỏ; chi tiết (ghi chú, số liệu kỹ thuật, từ khóa đã tìm) gấp lại. */
function WebSourcesCompact({ w, plain }: { w: WebInfo; plain?: boolean }) {
  const v = w.verification || { score: 0, level: 'low' as const, notes: [] }
  const lv = LEVEL[v.level] || LEVEL.low
  const cites = w.citations || []
  const official = cites.filter((c) => c.tier === 'official').length
  const summary = official ? `${official}/${cites.length} nguồn chính thống` : `${cites.length} nguồn`
  const tech = !plain && v.coverage !== undefined
    ? `chính thống ${v.official ?? 0} · đáng tin ${v.trusted ?? 0} · chưa xác minh ${v.unverified ?? 0} · trang độc lập ${v.sites ?? 0} · liên kết tốt ${v.links_ok ?? 0}/hỏng ${v.links_bad ?? 0} · độ phủ trích dẫn ${Math.round((v.coverage || 0) * 100)}%` : ''
  const searched = !plain && (w.queries?.length || w.consulted_count) ? `Đã tìm: ${(w.queries || []).map((q) => `“${q}”`).join(', ')}${w.consulted_count ? ` · xem qua ${w.consulted_count} trang` : ''} · phạm vi ${w.scope} → ${w.scope_used}` : ''
  const hasMore = (v.notes?.length || 0) > 0 || tech || searched
  return (
    <div className="wsrc">
      <details className="wsrc-head">
        <summary className={clsx(!hasMore && 'no-more')}>
          <ShieldCheck size={15} style={{ color: lv.c }} aria-hidden />
          <span>Độ tin cậy <b style={{ color: lv.c }}>{lv.t}</b>{!plain && <span className="wsrc-score"> {v.score}/100</span>}</span>
          <i className="wsrc-bar" aria-hidden><i style={{ width: `${Math.max(6, v.score)}%`, background: lv.c }} /></i>
          <span className="wsrc-sum">{summary}</span>
        </summary>
        {hasMore && <div className="wsrc-more">
          {v.notes?.map((n, i) => <div key={i}>{n}</div>)}
          {tech && <div className="wsrc-tech">{tech}</div>}
          {searched && <div className="wsrc-tech">{searched}</div>}
        </div>}
      </details>
      <ol className="wsrc-list">
        {cites.map((c) => {
          const t = TIER_STYLE[c.tier] || TIER_STYLE.unverified
          const link = LINK_TEXT[c.link || 'skipped']
          return (
            <li key={c.n}>
              <a href={c.url} target="_blank" rel="noreferrer noopener" title={[c.source_name, link?.t, c.http_status ? `HTTP ${c.http_status}` : ''].filter(Boolean).join(' · ')}>
                <span className="wsrc-n">{c.n}</span>
                <span className="wsrc-t">{cleanTitle(c.title || c.host)}</span>
                <span className="wsrc-h">{c.host}</span>
                <span className={clsx('wsrc-tier', `t-${c.tier}`)} title={t.label}>{t.icon}<span>{t.label}</span></span>
                {link?.bad && <span className="wsrc-bad" title={link.t}><Link2Off size={12} />{link.t}</span>}
                <ExternalLink size={13} className="wsrc-go" aria-hidden />
              </a>
            </li>)
        })}
      </ol>
    </div>)
}

/** Phần riêng của câu trả lời Internet (sau nội dung): chỉ còn ghi chú ngắn và vài câu gợi ý hỏi tiếp. Nguồn nằm trong "Nguồn (N)", 👍 👎 trong hàng thao tác chung. */
export function WebBlock({ w, onAsk, onOpenLearned, onRefresh, latest = true }: {
  w: WebInfo; plain?: boolean; onAsk?: (q: string) => void; onRate?: (helpful: boolean) => void; onOpenLearned?: (id: number) => void; onRefresh?: () => void; latest?: boolean
}) {
  const sugg = latest && onAsk ? w.suggestions.slice(0, 3) : []
  return (
    <div className="flex flex-col gap-2 w-full">
      {w.learned && (
        <div className="gk-label !my-0">Đã kiểm chứng ngày {fmtDate(w.learned.learned_at)}, có thể đã cũ.{onRefresh && <> <button type="button" className="ans-inline-btn" onClick={onRefresh}>Tìm lại thông tin mới nhất</button></>}</div>)}
      {w.fallback_used && <div className="gk-label !my-0">Các trang chính thống chưa có thông tin này nên đã tìm rộng hơn trên Internet.</div>}
      {(w.citations || []).length === 0 && !w.learned && <div className="gk-label !my-0">Chưa có nguồn đi kèm, chỉ nên tham khảo.</div>}
      {w.similar && w.similar.length > 0 && onOpenLearned && (
        <div className="fu-row" aria-label="Đã trả lời trước đây">{w.similar.slice(0, 2).map((s: LearnedRef) => <button key={s.id} type="button" className="fu-chip" title={`Chủ đề: ${s.topic}`} onClick={() => onOpenLearned(s.id)}>{s.question}</button>)}</div>)}
      {sugg.length > 0 && <div className="fu-row" aria-label="Hỏi tiếp">{sugg.map((s) => <button key={s} type="button" className="fu-chip" onClick={() => onAsk!(s)}>{s}</button>)}</div>}
    </div>)
}

/** Nội dung câu trả lời Internet (markdown, trích dẫn bấm được) */
import { emphasize } from '../lib/emphasize'
export function WebText({ text, w }: { text: string; w: WebInfo }) {
  return <Md>{emphasize(linkWebCites(text, w.citations || []))}</Md> // 21/11/2026: tự in đậm số liệu kèm đơn vị
}
