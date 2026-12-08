import { useCite } from './chat/citeContext'
import { Children, Fragment, ReactNode, useEffect, useRef, useState } from 'react'
import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeUnderline from '../lib/rehypeUnderline'
import clsx from 'clsx'
import { AlertCircle, Bot, ChevronLeft, ChevronRight, Loader2, ShieldAlert, Lock } from 'lucide-react'
import { ApiError } from '../lib/api'
import { friendlyError } from '../lib/friendlyError'
import { FRESH_LABEL, FRESH_TONE, RISK_LABEL, RISK_TONE, SENS_LABEL, STATUS_LABEL, STATUS_TONE, TIER_LABEL, TIER_PLAIN, TIER_TONE, TYPE_LABEL } from '../lib/format'
import type { ItemRow, Tag } from '../lib/types'
import { Pill } from './ui'
import { toast } from '../store/ui'
import { AttachImage } from './Attachments'

export const Loading = ({ text = 'Đang tải…' }: { text?: string }) =>
  <div className="empty"><Loader2 className="animate-spin text-brand-fg" size={30} /><div>{text}</div></div>

export function ErrorBox({ error, onRetry }: { error: ApiError | string | null; onRetry?: () => void }) {
  if (!error) return null
  const e = typeof error === 'string' ? null : error
  const forbidden = e?.status === 403
  const busy = !!e?.retryable
  return (
    <div className={clsx('rounded-lg border p-4 flex items-start gap-3', forbidden ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-red-50 border-red-200 text-red-800')}>
      {forbidden ? <ShieldAlert size={20} className="shrink-0 mt-0.5" /> : <AlertCircle size={20} className="shrink-0 mt-0.5" />}
      <div className="flex-1">
        <div className="font-bold">{forbidden ? 'Vai trò của bạn không đủ quyền' : busy ? 'Chưa tải được' : 'Không tải được dữ liệu'}</div>
        <div className="text-sm opacity-90">{typeof error === "string" ? error : friendlyError(error)}</div>
      </div>
      {onRetry && !forbidden && <button className="btn outline sm" onClick={onRetry}>Thử lại</button>}
    </div>
  )
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total?: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null // một trang thì không cần phân trang
  return (
    // Vừa màn hình điện thoại: chữ co lại được, hai nút không co và xuống hàng khi chật (không tràn lề phải)
    <div className="pager flex items-center justify-between flex-wrap gap-x-3 gap-y-2 mt-4 text-sm min-w-0 max-w-full">
      <span className="text-muted min-w-0">{total != null && `${total.toLocaleString('vi-VN')} bản ghi · `}Trang {page}/{Math.max(1, pages)}</span>
      <div className="flex gap-2 shrink-0 ml-auto">
        <button className="btn outline sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={14} />Trước</button>
        <button className="btn outline sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau<ChevronRight size={14} /></button>
      </div>
    </div>
  )
}

export const StatusPill = ({ s }: { s: string }) => <Pill sm tone={STATUS_TONE[s] || 'gray'}>{STATUS_LABEL[s] || s}</Pill>
export const FreshPill = ({ f }: { f?: string }) => f ? <Pill sm tone={FRESH_TONE[f] || 'gray'}>{FRESH_LABEL[f] || f}</Pill> : null
export const RiskPill = ({ r }: { r: string }) => <Pill sm tone={RISK_TONE[r] || 'gray'}>{RISK_LABEL[r] || r}</Pill>
export const TierPill = ({ tier, plain }: { tier?: string; plain?: boolean }) => tier ? <Pill sm tone={TIER_TONE[tier] || 'gray'}>{(plain ? TIER_PLAIN : TIER_LABEL)[tier] || tier}</Pill> : null
export const TypePill = ({ t, kind }: { t: string; kind?: string | null }) => <Pill sm tone="soft">{kind === 'business' ? 'Nghiệp vụ' : TYPE_LABEL[t] || t}</Pill>

/** compact: dùng trong danh sách — chỉ loại + trạng thái, hạn kiểm tra lại chỉ hiện khi sắp/quá hạn, bỏ mức rủi ro */
export function ItemBadges({ it, compact }: { it: Pick<ItemRow, 'type' | 'status' | 'risk_level' | 'freshness' | 'sensitivity_level'>; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <TypePill t={it.type} kind={(it as { data_kind?: string | null }).data_kind} /><StatusPill s={it.status} />{!compact && <RiskPill r={it.risk_level} />}{(!compact || (it.freshness && it.freshness !== 'fresh')) && <FreshPill f={it.freshness} />}
      {it.sensitivity_level === 'restricted' && <Pill sm tone="bad"><Lock size={11} />{SENS_LABEL.restricted}</Pill>}
    </span>
  )
}

export function Tags({ tags, max }: { tags?: Tag[]; max?: number }) {
  const [all, setAll] = useState(false)
  if (!tags?.length) return null
  // Nhóm kiến thức đứng trước; thẻ do AI gắn có viền nét đứt và độ tin cậy
  const sorted = [...tags].sort((a, b) => (a.kind === 'category' ? 0 : 1) - (b.kind === 'category' ? 0 : 1))
  const hidden = max && !all ? Math.max(0, sorted.length - max) : 0
  return <span className="inline-flex gap-1 flex-wrap">{(hidden ? sorted.slice(0, max) : sorted).map((t) => (
    <span key={t.id} title={t.source === 'ai' ? `AI gắn${t.confidence != null ? ` · độ tin cậy ${Math.round(Number(t.confidence) * 100)}%` : ''}` : t.kind === 'category' ? 'Nhóm kiến thức' : 'Chủ đề'}
      className={clsx('text-xs font-bold rounded-md px-2 py-0.5 inline-flex items-center gap-1', t.kind === 'category' ? 'text-white bg-brand-600 border border-brand-600' : 'text-brand-fg-strong bg-brand-50 border border-brand-200', t.source === 'ai' && '!border-dashed')}>
      {t.kind === 'category' ? '' : '#'}{t.name}{t.source === 'ai' && <Bot size={11} className="opacity-70" />}</span>))}
    {hidden > 0 && <button type="button" className="text-xs font-bold rounded-md px-2 py-0.5 border border-dashed border-brand-300 text-brand-fg-strong bg-card cursor-pointer" title={sorted.slice(max).map((t) => t.name).join(', ')} onClick={(e) => { e.stopPropagation(); setAll(true) }}>+{hidden}</button>}</span>
}

/** Chuẩn hóa trích dẫn nguồn trong câu trả lời AI thành liên kết mở bài:
 *  [doc:12] luôn đổi; [12] hoặc [12, 14] chỉ đổi khi số đó đúng là nguồn của câu trả lời (citeIds) — tránh đụng ngoặc số thường. */
export function linkCitations(text: string, citeIds?: number[], titles?: Record<number, string>, chips?: boolean, seed?: number[]) {
  if (chips) return chipCitations(text, citeIds, titles, seed)
  const label = (n: number) => { const t = titles?.[n]; return t ? `📄 ${t.length > 42 ? t.slice(0, 40) + '…' : t}`.replace(/[[\]]/g, '') : `tài liệu #${n}` }
  const gap = (str: string, off: number) => (off > 0 && !/\s|\(/.test(str[off - 1]) ? ' ' : '')
  let s = text.replace(/\[doc:(\d+)\]/g, (_m, n: string, off: number, str: string) => `${gap(str, off)}[${label(Number(n))}](#/items/${n})`)
  if (citeIds && citeIds.length) {
    const ok = new Set(citeIds)
    s = s.replace(/\[(\d+(?:\s*[,;]\s*\d+)*)\](?!\()/g, (all, list: string, off: number, str: string) => {
      const ids = list.split(/\s*[,;]\s*/).map(Number)
      return ids.every((n) => ok.has(n)) ? gap(str, off) + ids.map((n) => `[${label(n)}](#/items/${n})`).join(' ') : all
    })
  }
  return s
}

/** Biến thể gọn cho hỏi đáp: mỗi nguồn chỉ một chip số nhỏ [1] [2] (đánh số theo thứ tự xuất hiện, lần lặp bị bỏ),
 *  tên tài liệu nằm trong tooltip, bấm để mở. Không chèn tên dài giữa câu. */
export function chipCitations(text: string, citeIds?: number[], titles?: Record<number, string>, seed?: number[]) {
  const ok = citeIds && citeIds.length ? new Set(citeIds) : null
  const shown = new Set<number>()
  const seedNo = new Map((seed || []).map((n, i) => [n, i + 1])) // số chip cố định theo thứ tự trong cả câu trả lời (văn bản + khối)
  let extra = seed ? seed.length : 0
  const chip = (n: number) => {
    if (shown.has(n)) return ''
    shown.add(n)
    const no = seedNo.get(n) ?? ++extra
    const t = (titles?.[n] || `Tài liệu #${n}`).replace(/["[\]\r\n]/g, ' ').trim()
    return `[${no}](#/items/${n} "${t}")`
  }
  const put = (ids: number[], off: number, str: string) => {
    const out = ids.map(chip).filter(Boolean).join(' ')
    return out ? (off > 0 && !/\s|\(/.test(str[off - 1]) ? ' ' : '') + out : ''
  }
  let s = text.replace(/\[doc:(\d+)\](?!\()/g, (_all, n: string, off: number, str: string) => put([Number(n)], off, str))
  if (ok) {
    s = s.replace(/\[(\d+(?:\s*[,;]\s*\d+)*)\](?!\()/g, (all, list: string, off: number, str: string) => {
      const ids = list.split(/\s*[,;]\s*/).map(Number)
      return ids.every((n) => ok.has(n)) ? put(ids, off, str) : all
    })
  }
  return s.replace(/[ \t]+([.,;:!?])/g, '$1')
}

const PLAIN_TERMS: [RegExp, string][] = [
  [/\b(?:source\s+)?tier\s+official\b/gi, 'nguồn chính thống'], [/\b(?:source\s+)?tier\s+reviewed\b/gi, 'nguồn đã kiểm duyệt'],
  [/\b(?:source\s+)?tier\s+unreviewed\b/gi, 'nguồn chưa được kiểm duyệt'], [/\b(?:source\s+)?tier\s+stale\b/gi, 'nguồn đã cũ, cần kiểm tra lại lại'],
  [/\bunreviewed\b/gi, 'chưa kiểm duyệt'], [/\breviewed\b/gi, 'đã kiểm duyệt'], [/\bstale\b/gi, 'đã cũ'],
  [/\bsource_policy\b/gi, 'cách chọn nguồn'], [/\bgrounded\b/gi, 'có căn cứ'], [/\bpassages?\b/gi, 'đoạn trích'], [/\bchunks?\b/gi, 'đoạn'],
  [/\bitem\s*#?(\d+)/gi, 'bài #$1'], [/\bOCR\b/g, 'đọc chữ từ ảnh'],
]
/** Thay vài thuật ngữ kỹ thuật AI hay dùng bằng lời thường cho người đọc. */
export const plainWords = (s: string) => PLAIN_TERMS.reduce((acc, [re, to]) => acc.replace(re, to), s)

// Câu trả lời AI đôi khi chứa chuỗi "\n" dạng chữ (chép từ câu lệnh mẫu): đổi thành xuống dòng thật, trừ trong khối mã
const fixNewlines = (t: string) => (t.includes('\\n') ? t.split('```').map((part, i) => (i % 2 ? part : part.replace(/\\n/g, '\n'))).join('```') : t)

// Checklist trong tài liệu: người đọc tick được ngay trên máy (lưu localStorage theo tài liệu + phiên bản, không gửi máy chủ)
const ckKey = (c: { docId: number; version?: number }) => `memorable.checklist.${c.docId}.v${c.version ?? 0}`
const ckLoad = (c: { docId: number; version?: number }): Record<number, boolean> => { try { const v = JSON.parse(localStorage.getItem(ckKey(c)) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
const ckSave = (c: { docId: number; version?: number }, v: Record<number, boolean>) => { try { if (Object.keys(v).length) localStorage.setItem(ckKey(c), JSON.stringify(v)); else localStorage.removeItem(ckKey(c)) } catch { /* trình duyệt chặn lưu: vẫn tick được trong phiên này */ } }
const HAS_TASKS = /^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]/m

// Ô bảng có xuống dòng dạng chữ <br> (chữ trích từ Word/PDF): đổi thành xuống dòng thật, KHÔNG render HTML tùy ý
const BR = /<br\s*\/?>/i
const brNodes = (c: ReactNode): ReactNode => Children.map(c, (n) => (typeof n === 'string' && BR.test(n)
  ? n.split(/<br\s*\/?>/i).map((part, i) => <Fragment key={i}>{i > 0 && <br />}{part}</Fragment>)
  : n))

export function Md({ children, citeIds, citeTitles, chips, citeSeed, checklist }: { children: string; citeIds?: number[]; citeTitles?: Record<number, string>; chips?: boolean; citeSeed?: number[]; checklist?: { docId: number; version?: number } }) {
  children = fixNewlines(children || '')
  const tasks = !!checklist && HAS_TASKS.test(children)
  const [marks, setMarks] = useState<Record<number, boolean>>({})
  useEffect(() => { setMarks(checklist && tasks ? ckLoad(checklist) : {}) }, [checklist?.docId, checklist?.version, tasks]) // eslint-disable-line react-hooks/exhaustive-deps
  const cite = useCite()
  const counter = useRef(0)
  counter.current = 0
  const flip = (i: number, base: boolean) => {
    if (!checklist) return
    setMarks((m) => { const n = { ...m, [i]: !(i in m ? m[i] : base) }; ckSave(checklist, n); return n })
  }
  return (
    <div className="md-body">
      {tasks && <p className="md-ck-note">Đánh dấu này chỉ lưu trên máy bạn.{Object.keys(marks).length > 0 && <> <button type="button" className="md-ck-reset" onClick={() => { setMarks({}); if (checklist) ckSave(checklist, {}) }}>Bỏ hết dấu</button></>}</p>}
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeUnderline]}
        urlTransform={(url) => (url.startsWith('attachment:') ? url : defaultUrlTransform(url))}
        components={{
          input: (props) => {
            if (!tasks || props.type !== 'checkbox') return <input {...(props as object)} />
            const i = counter.current++
            const on = i in marks ? marks[i] : !!props.checked
            return <input type="checkbox" className="md-ck" checked={on} onChange={() => flip(i, !!props.checked)} aria-label="Đánh dấu đã làm" />
          },
          li: ({ children: c, className, node: _n, ...rest }) => {
            void _n
            if (!tasks || !String(className || '').includes('task-list-item')) return <li className={className} {...(rest as object)}>{c}</li>
            return <li className={className} onClick={(e) => { const t = e.target as HTMLElement; if (t.closest('a,input,button')) return; (e.currentTarget.querySelector('input.md-ck') as HTMLInputElement | null)?.click() }}>{c}</li>
          },
          td: ({ children: c, node: _n, ...rest }) => { void _n; return <td {...(rest as object)}>{brNodes(c)}</td> },
          th: ({ children: c, node: _n, ...rest }) => { void _n; return <th {...(rest as object)}>{brNodes(c)}</th> },
          a: ({ href, title, children: c }) => (href && href.startsWith('#/')
            ? (() => {
              const isNum = Boolean(chips && /^\d{1,2}$/.test(String(c ?? '').trim()))
              return <a href={href} title={isNum ? title : undefined} onClick={(e) => { e.preventDefault(); const id = Number(/^#\/items\/(\d+)/.exec(href)?.[1]); if (isNum && cite && id) cite.openCite(id); else window.location.hash = href }} className={isNum ? 'cite cite-n' : 'cite'}>{c}</a>
            })()
            : <a href={href} target="_blank" rel="noreferrer noopener">{c}</a>),
          img: ({ src, alt }) => { const m = typeof src === 'string' ? /^attachment:(\d+)$/.exec(src) : null; return m ? <AttachImage id={Number(m[1])} alt={alt} className="max-w-full rounded-md border border-line" /> : <img src={src as string} alt={alt} /> },
        }}>{linkCitations(children, citeIds, citeTitles, chips, citeSeed)}</Markdown>
    </div>
  )
}

export function TagPicker({ all, value, onChange }: { all: Tag[]; value: number[]; onChange: (v: number[]) => void }) {
  const [q, setQ] = useState('')
  const list = all.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()))
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : value.length >= 20 ? (toast.warn('Tối đa 20 thẻ'), value) : [...value, id])
  return (
    <div className="border-[1.5px] border-line rounded-lg p-3 flex flex-col gap-2">
      <input className="input !py-1.5" placeholder="Lọc thẻ…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex flex-wrap gap-1.5 max-h-32 overflow-auto">
        {list.length === 0 && <span className="text-muted text-sm">Chưa có thẻ nào{all.length === 0 ? ' (kiểm duyệt viên có thể tạo ở mục Thẻ)' : ''}</span>}
        {list.map((t) => (
          <button type="button" key={t.id} onClick={() => toggle(t.id)}
            className={clsx('text-xs font-bold rounded-md px-3 py-1 border cursor-pointer', value.includes(t.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-card text-brand-fg-strong border-brand-200 hover:bg-brand-50')}>
            #{t.name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Chạy một thao tác bất đồng bộ với trạng thái busy + toast kết quả. */
export function useBusy() {
  const [busy, setBusy] = useState(false)
  async function run<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> {
    setBusy(true)
    try { const r = await fn(); if (okMsg) toast.ok(okMsg); return r } catch (e) { toast.error(e instanceof ApiError ? e.full : e); return undefined } finally { setBusy(false) }
  }
  return { busy, run }
}

export const Spin = () => <Loader2 size={15} className="animate-spin" />
export function Section({ title, sub, right, children, className }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('panel', className)}>
      <div className="panel-head"><div className="min-w-0"><div className="panel-title">{title}</div>{sub && <div className="text-xs text-muted mt-0.5 font-normal normal-case tracking-normal">{sub}</div>}</div>{right && <div className="flex items-center gap-2 flex-wrap">{right}</div>}</div>
      <div className="panel-body">{children}</div>
    </section>
  )
}
export const KV = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="kv"><span className="k">{k}</span><span className="v">{v ?? '—'}</span></div>
)
