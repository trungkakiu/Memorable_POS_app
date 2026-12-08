import { SubmissionList, useSubmissions } from '../components/Submissions'
import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { LIBRARY_BROWSE, useCanFeedback } from '../lib/account'
import { plainText } from '../lib/format'
import { useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom'
import { UploadCloud, ArrowLeft, ArrowRight, Layers, Clock, Compass, FileSearch, ShieldCheck, TextSearch, FolderOpen, Frown, Loader2, MessageCircleQuestion, Mic, Plus, Search, SearchX, Smile, ThumbsDown, ThumbsUp, Star, History, PlayCircle, LifeBuoy, Send } from 'lucide-react'
import { ApiError, get, post } from '../lib/api'
import type { ItemRow, ItemType, KSearchResult, Space } from '../lib/types'
import { PassageCard, PolicySelect, useIsOfficial } from '../components/Knowledge'
import { AttachStrip } from '../components/Attachments'
import SearchChips from '../components/SearchChips'
import type { IncidentRow } from '../lib/incident'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { toast } from '../store/ui'
import { useWorkspace } from './workspace'
import UploadButtons from '../components/drive/UploadButtons'
import { can } from '../lib/permissions'
import HomeChat from './HomeChat'
import MyAssistant from '../components/MyAssistant'
import { MyPathBlock } from '../components/onboarding/MyPathBlock'
import CaptureTasksBlock from '../components/capture/CaptureTasksBlock'
import { MyQuestions } from '../components/chat/AskExpert'
import { CatalogRetry } from '../components/CatalogRetry'
import { greetName } from '../lib/greet'
import { useHomeStarters, useUnitSpaceIds } from '../lib/home'
import ForYou from './ForYou'
import { INCIDENTS_ENABLED, isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { TOPIC_COLORS, TYPE_DESC, TYPE_ICON, TYPE_PLAIN, TYPE_SHORT, friendlyDate, typePlain } from './common'

const TYPES: ItemType[] = (['runbook', 'article', 'document', 'prompt'] as ItemType[]).filter((t) => INCIDENTS_ENABLED || t !== 'runbook')

function Loading({ text = 'Đang tải…' }: { text?: string }) {
  return <div className="rd-card p-10 flex flex-col items-center gap-3 text-muted"><Loader2 size={32} className="animate-spin text-brand-fg" />{text}</div>
}
function Problem({ text, retry }: { text: string; retry?: () => void }) {
  return <div className="rd-callout bad"><Frown size={22} className="shrink-0" /><div><b className="block">Chưa tải được</b>{text}{retry && <div className="mt-2"><button className="rd-btn secondary sm" onClick={retry}>Thử lại</button></div>}</div></div>
}
export function FavStar({ it, className }: { it: { id: number; title: string; type: ItemType }; className?: string }) {
  const on = useWorkspace((s) => s.favs.some((f) => f.id === it.id))
  return (
    <button className={`rd-star ${on ? 'on' : ''} ${className || ''}`} aria-pressed={on} title={on ? 'Bỏ đánh dấu sao' : 'Đánh dấu sao để tìm lại nhanh'}
      onClick={(e) => { e.stopPropagation(); const added = useWorkspace.getState().toggleFav(it); toast.ok(added ? 'Đã đánh dấu sao' : 'Đã bỏ đánh dấu sao') }}><Star size={22} /></button>)
}

/** Tên tệp (có đuôi hoặc dạng TEN_TEP_DAI) thì đổi "_" thành khoảng trắng cho dễ đọc. */
const niceTitle = (t: string) => (/\.[A-Za-z0-9]{2,5}$/.test(t) || (!/\s/.test(t) && t.includes('_')) ? t.replace(/_+/g, ' ').trim() : t)
/** Tô đậm từ khóa tìm trong đoạn trích. */
function Marked({ text, q }: { text: string; q?: string }) {
  const words = Array.from(new Set((q || '').split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter((w) => w.length >= 2)))
  if (!words.length) return <>{text}</>
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(${words.map(esc).join('|')})`, 'giu')
  return <>{text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>
}

export function ItemRowCard({ it, snippet, isNew, hideType, q }: { it: Pick<ItemRow, 'id' | 'type' | 'data_kind' | 'title' | 'summary' | 'updated_at' | 'next_review_date' | 'freshness' | 'status'> & { space?: { name: string } }; snippet?: string; isNew?: boolean; hideType?: boolean; q?: string }) {
  const nav = useNavigate()
  const Ico = TYPE_ICON[it.type]
  const old = it.freshness === 'overdue' || it.status === 'overdue'
  const official = useIsOfficial(it.id)
  const snip = plainText(snippet || it.summary || '').replace(/^[\s.…·•]+/, '').trim()
  return (
    <div className="rd-hit">
      <button className="rd-row" onClick={() => nav(`/items/${it.id}`)}>
        <span className="rd-ico lg"><Ico size={28} /></span>
        <span className="rd-hit-body">
          <span className="ttl">{niceTitle(it.title)}{isNew && <span className="rd-new ml-2">Mới</span>}</span>
          {snip && <span className="snip"><Marked text={snip} q={q} /></span>}
          <span className="meta">
            {!hideType && <span className="rd-chip sm">{typePlain(it.type, it.data_kind)}</span>}
            {official && <span className="rd-chip ok sm"><ShieldCheck size={12} />Chính thống</span>}
            {it.space?.name && <span className="sp"><FolderOpen size={14} /><span>{it.space.name}</span></span>}
            {it.updated_at && <span className="dt">{friendlyDate(it.updated_at)}</span>}
            {old && <span className="rd-chip warn sm">Có thể đã cũ</span>}
          </span>
        </span>
      </button>
      <FavStar it={it} className="rd-hit-star" />
    </div>)
}

function Section({ icon, title, sub, right, children }: { icon?: ReactNode; title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-end justify-between gap-3 mb-3.5 flex-wrap"><div><h2 className="rd-h2 !mb-0">{icon}{title}</h2>{sub && <p className="rd-sub !mb-0 mt-1">{sub}</p>}</div>{right}</div>
      {children}
    </section>)
}
export function MiniRow({ id, title, type, at }: { id: number; title: string; type: ItemType; at?: number }) {
  const nav = useNavigate(); const Ico = TYPE_ICON[type]
  return (
    <button className="flex items-center gap-3 w-full p-2.5 rounded-md bg-transparent border-0 cursor-pointer text-left hover:bg-brand-50 font-[inherit] text-inherit" onClick={() => nav(`/items/${id}`)}>
      <span className="rd-ico md" style={{ width: 40, height: 40 }}><Ico size={20} /></span>
      <span className="min-w-0 flex-1"><span className="block font-bold leading-snug line-clamp-2">{title}</span><span className="block text-[0.8em] text-muted">{TYPE_SHORT[type]}{at ? ` · ${friendlyDate(new Date(at).toISOString())}` : ''}</span></span>
    </button>)
}

// ====================================================================
//  Bàn làm việc (trang chủ): đi thẳng vào việc đang cần
// ====================================================================
export function ReaderHome() {
  const nav = useNavigate()
  const user = useAuth((s) => s.user)!
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', user.role, stage, adminPreview)
  const incAllowed = isPathReleased('/su-co', user.role, stage, adminPreview)
  const learnAllowed = isPathReleased('/lo-trinh', user.role, stage, adminPreview)
  const captureAllowed = isPathReleased('/rut-tri-thuc', user.role, stage, adminPreview)
  const [reported, setReported] = useState<IncidentRow[]>([])
  const starters = useHomeStarters(aiAllowed)
  const savedName = starters?.greeting.call_name
  const first = savedName ? ((starters?.greeting.address || 'anh/chị') !== 'anh/chị' ? `${starters?.greeting.address} ${savedName}` : savedName) : greetName(user.name)
  const openReports = incAllowed ? reported.filter((r) => r.status !== 'resolved' && r.status !== 'declined').slice(0, 3) : []

  // Trang chủ không hiện lỗi tải của hai danh sách phụ: thiếu thì ẩn, việc chính vẫn dùng được
  useEffect(() => {
    if (incAllowed) get<{ incidents: IncidentRow[] }>('/incidents', { mine: true, limit: 20 }).then((r) => setReported(r.incidents)).catch(() => undefined)
  }, [incAllowed])

  return (
    <div className="rd-home">
      <h1 className="rd-home-title">{starters?.greeting.title || (first ? `Chào ${first}, anh/chị cần gì?` : 'Anh/chị cần gì?')}</h1>
      {aiAllowed ? (
        <HomeChat />
      ) : (
        <div className="rd-card p-5 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <b className="block text-[1.08em]">Tra cứu & Đóng góp Tài liệu Chuẩn (Cấp độ 1)</b>
            <span className="text-muted text-[0.92em]">Tìm tài liệu chính thống hoặc tải tài liệu mới lên kho chờ kiểm duyệt.</span>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {LIBRARY_BROWSE && <button type="button" className="rd-btn sm" onClick={() => nav('/browse')}><Compass size={18} />Khám phá theo Lĩnh vực</button>}
            <button type="button" className="rd-btn secondary sm" onClick={() => nav('/search')}><Search size={18} />Tìm kiếm nâng cao</button>
          </div>
        </div>
      )}
      {aiAllowed && can(user.role, 'upload') && (
        <div className="up-mini-wrap">
          <div className="up-mini-cap"><UploadCloud size={15} aria-hidden />Đóng góp tài liệu nhanh</div>
          <UploadButtons big="mini" />
        </div>)}{/* màn trống: 4 thẻ đăng tài liệu (ẩn khi bắt đầu chat) */}
      {!aiAllowed && <SearchChips className="rd-home-chips" />}{/* Có trợ lý thì gợi ý nằm ngay dưới ô nhập (3 câu ngắn), không thêm hàng "Hay tìm" */}
      {learnAllowed && <MyPathBlock variant="reader" />}
      {captureAllowed && <CaptureTasksBlock variant="reader" />}

      <ForYou />{/* Dành cho bạn: việc dở, bắt buộc đọc, bài nháp, tài liệu mới hợp phòng ban (tối đa 5) */}
      {openReports.length > 0 && (
        <section>
          <h2 className="rd-home-h">Việc của tôi</h2>
          <div className="rd-worklist">
            {openReports.map((r) => (
              <button key={`inc-${r.id}`} onClick={() => nav('/su-co?tab=mine')}>
                <LifeBuoy size={18} /><span className="t">{r.title}</span><span className="s warn">{r.status_label}</span>
              </button>))}
          </div>
        </section>)}
    </div>)
}

// ====================================================================
//  Tài liệu của tôi: đang làm dở · đã lưu · đã xem gần đây
// ====================================================================
export function ReaderMe() {
  const nav = useNavigate()
  const meRoleNow = useAuth((s) => s.user?.role)
  const stageNow = useReleaseStage((s) => s.stage)
  const previewNow = useReleaseStage((s) => s.adminPreview)
  const open = (to: string) => isPathReleased(to, meRoleNow, stageNow, previewNow) // lối tắt tới trang chưa phát hành thì ẩn, không để người dùng vào ngõ cụt
  const [sp, setSp] = useSearchParams()
  const subs = useSubmissions()
  const nSent = subs.data?.counts?.returned ?? 0
  const tab = (sp.get('tab') || (nSent > 0 ? 'sent' : 'runs')) as 'runs' | 'saved' | 'recent' | 'questions' | 'ai' | 'sent'
  const { favs, recent, runs, clearRun, clearRecent } = useWorkspace()
  const runList = Object.values(runs).sort((a, b) => b.at - a.at)
  const go = (t: string) => setSp({ tab: t }, { replace: true })
  const sentAll = subs.data?.items.length ?? 0
  const tabs = [{ v: 'sent', l: nSent > 0 ? `Bài tôi gửi (${nSent} cần sửa)` : `Bài tôi gửi (${sentAll})` }, { v: 'runs', l: `Đang làm dở (${runList.length})` }, { v: 'saved', l: `Đã lưu (${favs.length})` }, { v: 'recent', l: 'Đã xem gần đây' }, { v: 'questions', l: 'Câu hỏi của tôi' }, { v: 'ai', l: 'Trợ lý của tôi' }]
  const empty = (icon: ReactNode, t: string, d: string) => <div className="rd-card p-12 text-center flex flex-col items-center gap-3 text-muted">{icon}<b className="text-ink text-[1.15em]">{t}</b><span className="max-w-[420px] leading-relaxed">{d}</span></div>
  return (
    <div className="flex flex-col gap-6">
      <h1 className="rd-h2 !text-[1.8em] !mb-0">Tài liệu của tôi</h1>
      {/* Lối tắt: liên kết chữ nhỏ (không tranh chỗ với tab); "Lộ trình của tôi" luôn có ở đây */}
      <nav className="rd-me-links" aria-label="Lối tắt">
        {open('/lo-trinh') && <button type="button" onClick={() => nav('/lo-trinh')}>Lộ trình của tôi</button>}
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('rd:time'))}>Ghi giờ làm</button>
        {open('/su-co') && <button type="button" onClick={() => nav('/su-co?tab=mine')}>Lỗi tôi đã báo</button>}
        {open('/memory') && <button type="button" onClick={() => nav('/memory')}>Sổ tay của tôi</button>}
      </nav>
      {/* Tab dạng gạch chân, khác hẳn nút bấm */}
      <div className="rd-utabs" role="tablist" aria-label="Mục của tôi">{tabs.map((t) => <button key={t.v} type="button" role="tab" aria-selected={tab === t.v} className={clsx(tab === t.v && 'on')} onClick={() => go(t.v)}>{t.l}</button>)}</div>
      {tab === 'sent' && (!subs.data ? <div className="text-muted flex items-center gap-2"><Loader2 size={18} className="animate-spin" />Đang tải…</div>
        : subs.data.items.length === 0 ? empty(<Send size={40} className="text-brand-300" />, 'Bạn chưa gửi bài nào', 'Tài liệu bạn gửi để kiểm duyệt sẽ hiện ở đây, kèm trạng thái: đang chờ kiểm duyệt, bị trả lại cần sửa hay đã duyệt.')
          : <SubmissionList items={subs.data.items} reader />)}
      {tab === 'ai' && <MyAssistant variant="reader" />}
      {tab === 'questions' && <MyQuestions variant="reader" />}
      {tab === 'runs' && (runList.length === 0 ? empty(<PlayCircle size={40} className="text-brand-300" />, 'Không có việc nào đang dở', 'Khi bạn bắt đầu “làm theo từng bước” ở một hướng dẫn rồi thoát giữa chừng, việc đó sẽ hiện ở đây để làm tiếp.')
        : <div className="flex flex-col gap-3.5">{runList.map((r) => { const done = Object.keys(r.results).length; return (
          <div key={r.itemId} className="rd-card rd-resume p-5 flex items-center gap-5 flex-wrap"><span className="rd-ico md g"><PlayCircle size={24} /></span>
            <div className="min-w-0 flex-1 basis-[240px]"><div className="font-black leading-snug">{r.title}</div><div className="text-[0.88em] text-muted mt-1">Đã làm {done}/{r.total} bước · {friendlyDate(new Date(r.at).toISOString())}</div><div className="rd-bar mt-2.5"><i style={{ width: `${(done / Math.max(1, r.total)) * 100}%` }} /></div></div>
            <button className="rd-btn" onClick={() => nav(`/items/${r.itemId}?resume=1`)}>Làm tiếp<ArrowRight size={18} /></button>
            <button className="rd-btn secondary" onClick={() => clearRun(r.itemId)}>Bỏ việc này</button></div>) })}</div>)}
      {tab === 'saved' && (favs.length === 0 ? empty(<Star size={40} className="text-amber-300" />, 'Chưa lưu bài nào', 'Bấm dấu ngôi sao cạnh tiêu đề bài (hoặc ở danh sách) để lưu những bài bạn hay dùng.')
        : <div className="flex flex-col gap-3">{favs.map((f) => (
          <ItemRowCard key={f.id} it={{ id: f.id, title: f.title, type: f.type, updated_at: f.at ? new Date(f.at).toISOString() : undefined } as any} hideType={false} />))}</div>)}
      {tab === 'recent' && (recent.length === 0 ? empty(<History size={40} className="text-brand-300" />, 'Chưa xem bài nào', 'Những bài bạn mở sẽ hiện ở đây.')
        : <><div className="flex justify-end"><button className="rd-btn secondary sm" onClick={clearRecent}>Xóa lịch sử</button></div>
          <div className="rd-card p-2 flex flex-col">{recent.map((r) => <MiniRow key={r.id} {...r} at={r.at} />)}</div></>)}
    </div>)
}

// ====================================================================
//  Kết quả tìm kiếm
// ====================================================================
interface Hit extends ItemRow { snippet?: string }
interface SResp { session_id: number; query: string; results: Hit[]; total: number; page: number; pages: number }
// ---------------------------------------------------------------- Đoạn khớp nhất (tìm theo nội dung bên trong tài liệu và tệp)
function PassagesBlock({ q }: { q: string }) {
  const nav = useNavigate()
  const { policy } = useChat()
  const [res, setRes] = useState<KSearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [all, setAll] = useState(false)
  useEffect(() => {
    const t = q.trim(); if (t.length < 3) { setRes(null); return }
    let dead = false; setLoading(true); setErr('')
    get<KSearchResult>('/knowledge/search', { q: t.slice(0, 300), limit: 8, expand: false, ...(policy !== 'auto' ? { source_policy: policy } : {}) })
      .then((r) => { if (!dead) setRes(r) }).catch((e) => { if (!dead) { setRes(null); setErr((e as ApiError).status === 503 || (e as ApiError).status === 404 ? '' : (e as ApiError).full) } }).finally(() => { if (!dead) setLoading(false) })
    return () => { dead = true }
  }, [q, policy])
  if (!loading && !res && !err) return null
  const list = res?.passages || []
  const shown = all ? list : list.slice(0, 3)
  return (
    <div className="rd-card p-5 flex flex-col gap-4">
      {loading && <Loading text="Đang tìm trong nội dung…" />}
      {err && <Problem text={err} />}
      {res && list.length === 0 && !loading && <div className="text-muted">Chưa thấy đoạn nào phù hợp trong nội dung.{res.stats.excluded_by_policy ? ` (${res.stats.excluded_by_policy} đoạn bị loại do bạn chọn chỉ dùng nguồn đáng tin hơn.)` : ''}</div>}
      <div className="flex flex-col gap-3">{shown.map((p) => <PassageCard key={p.chunk_id} p={p} q={q} plain onOpen={(id) => nav(`/items/${id}`)} />)}</div>
      {list.length > 3 && <button className="rd-btn secondary sm self-start" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${list.length - 3} đoạn`}</button>}
      {res && res.stats.excluded_by_policy > 0 && list.length > 0 && <div className="text-[0.82em] text-muted">{res.stats.excluded_by_policy} đoạn bị ẩn vì chưa phải nguồn đáng tin theo lựa chọn của bạn.</div>}
    </div>)
}

// Nhớ kết quả tìm kiếm gần nhất: mở một kết quả rồi bấm Quay lại thì còn nguyên danh sách, bộ lọc, các trang đã mở thêm và vị trí cuộn (không tìm lại, không nhảy lên đầu)
interface SearchSnap { key: string; data: SResp | null; more: Hit[]; page: number; inside: boolean; scroll: number; at: number }
let searchSnap: SearchSnap | null = null
const SNAP_TTL_MS = 30 * 60 * 1000
const scrollerNow = () => { const el = document.querySelector('.rd-scroll') as HTMLElement | null; return el && el.scrollHeight > el.clientHeight + 1 ? el : null }

export function ReaderSearch() {
  const nav = useNavigate()
  const navType = useNavigationType()
  const chat = useChat()
  const meRole = useAuth((s) => s.user)!.role
  const stageNow = useReleaseStage((s) => s.stage)
  const previewNow = useReleaseStage((s) => s.adminPreview)
  const aiOn = isPathReleased('/ai', meRole, stageNow, previewNow)
  const [sp, setSp] = useSearchParams()
  const q = sp.get('q') || ''; const type = (sp.get('type') || '') as ItemType | ''
  const snapKey = `${q.trim()}|${type}`
  const back = navType === 'POP' && !!searchSnap && searchSnap.key === snapKey && Date.now() - searchSnap.at < SNAP_TTL_MS && !!searchSnap.data
  const restored = useRef(back)
  const [data, setData] = useState<SResp | null>(back ? searchSnap!.data : null)
  const [more, setMore] = useState<Hit[]>(back ? searchSnap!.more : [])
  const [page, setPage] = useState(back ? searchSnap!.page : 1)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [fb, setFb] = useState<'yes' | 'no' | 'sent' | null>(null)
  const canFeedback = useCanFeedback()
  const [why, setWhy] = useState('')
  const [request, setRequest] = useState(true)
  const [inside, setInside] = useState(back ? searchSnap!.inside : false)

  useEffect(() => {
    if (!q.trim()) return
    if (restored.current) { restored.current = false; return } // quay lại từ một kết quả: dùng lại danh sách đã có
    setLoading(true); setErr(''); setData(null); setMore([]); setPage(1); setFb(null); setWhy(''); setInside(false)
    get<SResp>('/search', { q: q.trim(), limit: 20, page: 1, ...(type ? { type } : {}) }).then(setData).catch((e) => setErr((e as ApiError).full)).finally(() => setLoading(false))
  }, [q, type])

  useEffect(() => { if (q.trim()) searchSnap = { key: snapKey, data, more, page, inside, scroll: searchSnap?.key === snapKey ? searchSnap.scroll : 0, at: Date.now() } }, [snapKey, data, more, page, inside]) // eslint-disable-line
  useEffect(() => {
    const h = () => { if (searchSnap && searchSnap.key === snapKey) searchSnap.scroll = scrollerNow()?.scrollTop ?? window.scrollY }
    document.addEventListener('scroll', h, true)
    return () => document.removeEventListener('scroll', h, true)
  }, [snapKey])
  useEffect(() => {
    if (!back) return
    const y = searchSnap!.scroll
    if (y <= 0) return
    // thanh bên của trang tự cuộn lên đầu mỗi lần đổi trang: đặt lại vị trí sau đó
    const go = () => { const el = scrollerNow(); if (el) el.scrollTo({ top: y }); else window.scrollTo({ top: y }) }
    const t = [requestAnimationFrame(go), window.setTimeout(go, 80), window.setTimeout(go, 300)]
    return () => { cancelAnimationFrame(t[0]); clearTimeout(t[1]); clearTimeout(t[2]) }
  }, []) // eslint-disable-line

  async function loadMore() {
    const next = page + 1; setLoading(true)
    try { const r = await get<SResp>('/search', { q: q.trim(), limit: 20, page: next, ...(type ? { type } : {}) }); setMore((m) => [...m, ...r.results]); setPage(next) } catch (e) { setErr((e as ApiError).full) } finally { setLoading(false) }
  }
  async function sendFb(helpful: boolean) {
    if (!data) return
    try { await post(`/search/${data.session_id}/feedback`, { helpful, reason: why.trim() || undefined, content_request: !helpful && request ? true : undefined }); setFb('sent'); toast.ok('Cảm ơn bạn đã góp ý!') } catch (e) { toast.error(e) }
  }
  const results = [...(data?.results || []), ...more]
  const setType = (t: string) => { const n = new URLSearchParams(sp); if (t) n.set('type', t); else n.delete('type'); setSp(n, { replace: true }) }

  if (!q.trim()) return <div className="rd-card p-10 text-center flex flex-col gap-3 items-center"><SearchX size={40} className="text-brand-400" /><b className="text-[1.2em]">Hãy gõ điều bạn muốn tìm ở ô phía trên</b><span className="text-muted">Gõ có dấu hay không dấu đều được, rồi bấm Tìm hoặc nhấn Enter.</span><SearchChips className="justify-center mt-2" /></div>
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="rd-h2 !text-[1.6em]">Kết quả cho “{q}”</h1>
        {data && <p className="rd-sub !mb-0">{data.total === 0 ? 'Không có bài nào khớp.' : `Tìm thấy ${data.total.toLocaleString('vi-VN')} bài.`}</p>}
      </div>
      {(type || results.length > 3) && <div className="rd-filters">
        <span className="lbl">Lọc theo:</span>
        <button className={`rd-btn sm ${type ? 'secondary' : ''}`} onClick={() => setType('')}>Tất cả</button>
        {TYPES.map((t) => <button key={t} className={`rd-btn sm ${type === t ? '' : 'secondary'}`} onClick={() => setType(t)}>{TYPE_SHORT[t]}</button>)}
      </div>}
      {err && <Problem text={err} />}
      {loading && !data && <Loading text="Đang tìm…" />}
      {data && results.length === 0 && (
        <div className="rd-card p-10 text-center flex flex-col gap-4 items-center">
          <SearchX size={44} className="text-brand-400" /><div className="text-[1.25em] font-black">Chưa tìm thấy bài phù hợp</div>
          <div className="text-muted max-w-[480px]">{aiOn ? 'Thử gõ ngắn hơn, đổi từ khác, hoặc nhờ trợ lý — trợ lý hiểu cả câu hỏi dài.' : 'Thử gõ ngắn hơn, đổi từ khác, hoặc duyệt theo chủ đề bên dưới.'}</div>
          <div className="flex gap-3 flex-wrap justify-center">{aiOn && <button className="rd-btn" onClick={() => { chat.setOpen(true); void chat.ask(q, 'documents') }}><MessageCircleQuestion size={20} />Hỏi trợ lý câu này</button>}
            {LIBRARY_BROWSE && <button className="rd-btn secondary" onClick={() => nav('/browse')}><Compass size={20} />Duyệt theo chủ đề</button>}</div>
        </div>)}
      <div className="flex flex-col gap-3.5">
        {results.map((r) => (
          <div key={r.id} className="flex flex-col gap-2"><ItemRowCard it={r} snippet={r.snippet} q={q} /><div className="pl-3"><AttachStrip itemId={r.id} size={52} max={5} label={false} /></div></div>))}
      </div>
      {data && !type && (inside ? <PassagesBlock q={q} />
        : <button className="rd-btn secondary sm self-start" onClick={() => setInside(true)}><TextSearch size={16} />Tìm thêm trong nội dung và tệp đính kèm</button>)}
      {data && data.page < data.pages && page < data.pages && <div className="text-center"><button className="rd-btn secondary" disabled={loading} onClick={loadMore}>{loading ? <Loader2 size={18} className="animate-spin" /> : null}Xem thêm kết quả</button></div>}

      {data && canFeedback && (
        <div className="rd-card p-6 flex flex-col gap-4">
          {fb === 'sent' ? <div className="flex items-center gap-3 font-bold text-green-700"><Smile size={26} />Cảm ơn bạn! Góp ý của bạn giúp thư viện tốt hơn.</div> : (<>
            <div className="text-[1.1em] font-black">Bạn đã tìm thấy điều cần tìm chưa?</div>
            {fb === null && <div className="flex gap-3 flex-wrap"><button className="rd-btn good" onClick={() => { setFb('yes'); void sendFb(true) }}><ThumbsUp size={20} />Rồi, cảm ơn</button><button className="rd-btn secondary" onClick={() => setFb('no')}><ThumbsDown size={20} />Chưa thấy</button></div>}
            {fb === 'no' && (
              <div className="flex flex-col gap-3 max-w-[640px]">
                <textarea className="w-full border-2 border-line rounded-md p-3 text-[1em] font-[inherit] min-h-[90px] focus:outline-none focus:border-[#2e6b3f]" placeholder="Bạn đang cần tìm gì? (không bắt buộc)" value={why} onChange={(e) => setWhy(e.target.value)} />
                <label className="flex items-center gap-3 cursor-pointer font-semibold"><input type="checkbox" className="w-5 h-5 accent-[#2e6b3f]" checked={request} onChange={(e) => setRequest(e.target.checked)} />Nhờ người phụ trách bổ sung nội dung này vào thư viện</label>
                <div><button className="rd-btn" onClick={() => void sendFb(false)}>Gửi góp ý</button></div>
              </div>)}
          </>)}
        </div>)}
    </div>)
}

// ====================================================================
//  Duyệt theo chủ đề / loại nội dung
// ====================================================================
export function ReaderBrowse() {
  const nav = useNavigate()
  const spaces = useAuth((s) => s.spaces)
  const catalogState = useAuth((s) => s.catalogState)
  const mineIds = useUnitSpaceIds()?.space_ids
  const mine = new Set(mineIds || [])
  const ordered = mine.size ? [...spaces].sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id))) : spaces // lĩnh vực hợp phòng ban lên đầu, vẫn xem được tất cả
  return (
    <div className="flex flex-col gap-10">
      <div><h1 className="rd-h2 !text-[1.8em]"><Compass size={30} className="text-brand-fg" />Duyệt thư viện</h1><p className="rd-sub !mb-0">Chọn chủ đề bạn quan tâm, hoặc xem theo loại nội dung.</p></div>
      <section>
        <h2 className="rd-h2">Theo chủ đề</h2>
        <CatalogRetry what="các chủ đề" className="mt-3" />
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5 mt-3">
          {ordered.map((s, i) => (
            <button key={s.id} className="rd-card click p-5 flex items-center gap-4" onClick={() => nav(`/browse/space/${s.id}`)}>
              <span className="rd-ico lg" style={{ background: TOPIC_COLORS[i % TOPIC_COLORS.length] + '1f', color: TOPIC_COLORS[i % TOPIC_COLORS.length] }}><FolderOpen size={28} /></span>
              <span className="min-w-0 flex-1"><span className="block text-[1.1em] font-black">{s.name}{mine.has(s.id) && <span className="ml-2 text-[0.7em] font-bold text-brand-fg">Cho bạn</span>}</span><span className="block text-muted text-[0.9em] line-clamp-2">{s.description || 'Xem các bài trong chủ đề này'}</span></span>
              <ArrowRight size={20} className="text-brand-fg" /></button>))}
          {spaces.length === 0 && catalogState === 'loading' && <div className="rd-card p-8 text-muted">Đang tải các chủ đề…</div>}
          {spaces.length === 0 && catalogState === 'ok' && <div className="rd-card p-8 text-muted">Chưa có chủ đề nào.</div>}
        </div>
      </section>
      <section>
        <h2 className="rd-h2">Theo loại nội dung</h2>
        <div className="grid sm:grid-cols-2 gap-5 mt-3">
          {TYPES.map((t) => { const Ico = TYPE_ICON[t]; return (
            <button key={t} className="rd-card click p-5 flex items-center gap-4" onClick={() => nav(`/browse/type/${t}`)}>
              <span className="rd-ico lg g"><Ico size={28} /></span>
              <span className="flex-1"><span className="block text-[1.1em] font-black">{TYPE_PLAIN[t]}</span><span className="block text-muted text-[0.9em]">{TYPE_DESC[t]}</span></span><ArrowRight size={20} className="text-brand-fg" /></button>) })}
        </div>
      </section>
    </div>)
}

export function ReaderList() {
  const { id, type, tag } = useParams()
  const nav = useNavigate()
  const spaces = useAuth((s) => s.spaces)
  const allTags = useAuth((s) => s.tags)
  const tagRow = tag ? allTags.find((t) => t.id === Number(tag)) : undefined
  const [relTags, setRelTags] = useState<{ id: number; name: string; kind: string; shared_items: number }[]>([])
  useEffect(() => { setRelTags([]); if (tag) get<{ related: { id: number; name: string; kind: string; shared_items: number }[] }>(`/tags/${tag}/related`, { limit: 8 }).then((r) => setRelTags(r.related || [])).catch(() => undefined) }, [tag])
  const [items, setItems] = useState<ItemRow[]>([])
  const [page, setPage] = useState(1); const [pages, setPages] = useState(1); const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true); const [err, setErr] = useState('')
  const [sort, setSort] = useState<'updated' | 'title' | 'mine'>(id ? 'updated' : 'mine') // trong một lĩnh vực: mới cập nhật; theo loại / thẻ: ưu tiên lĩnh vực hợp phòng ban
  const [onlyOfficial, setOnlyOfficial] = useState(false)
  const [find, setFind] = useState('')
  const space = id ? spaces.find((s) => s.id === Number(id)) : undefined
  const tt = type as ItemType | undefined
  const title = space ? space.name : tt ? TYPE_PLAIN[tt] : tagRow ? tagRow.name : 'Danh sách'

  const load = async (p: number, replace: boolean) => {
    setLoading(true); setErr('')
    try {
      const r = await get<{ items: ItemRow[]; total: number; pages: number }>('/items', { limit: 15, page: p, sort, ...(id ? { space_id: id } : {}), ...(tt ? { type: tt } : {}), ...(tag ? { tag } : {}), ...(onlyOfficial ? { is_official: true } : {}) })
      setItems((x) => (replace ? r.items : [...x, ...r.items])); setPage(p); setPages(r.pages); setTotal(r.total)
    } catch (e) { setErr((e as ApiError).full) } finally { setLoading(false) }
  }
  useEffect(() => { void load(1, true) }, [id, type, tag, sort, onlyOfficial]) // eslint-disable-line

  return (
    <div className="flex flex-col gap-6">
      <div>
        <button className="rd-btn secondary sm mb-4" onClick={() => nav('/browse')}><ArrowLeft size={16} />Toàn bộ thư viện</button>
        <h1 className="rd-h2 !text-[1.8em]">{title}</h1>
        <p className="rd-sub !mb-0">{space?.description || (tt ? TYPE_DESC[tt] : tagRow ? (tagRow.description || (tagRow.kind === 'category' ? 'Nhóm kiến thức' : 'Chủ đề')) : '')}{!loading && ` · ${total} bài`}</p>
      </div>
      {relTags.length > 0 && <div className="flex gap-2 flex-wrap items-center"><span className="font-bold text-muted mr-1">Hay đi cùng:</span>{relTags.map((r) => <button key={r.id} className="rd-btn secondary sm" onClick={() => nav(`/browse/tag/${r.id}`)}>{r.name}</button>)}</div>}
      <div className="rd-listbar">
        <form className="rd-listfind" role="search" onSubmit={(e) => { e.preventDefault(); const s = find.trim(); if (s) nav(`/search?q=${encodeURIComponent(s)}${tt ? `&type=${tt}` : ''}`) }}>
          <Search size={18} /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Tìm trong ${title.toLowerCase()}`} aria-label={`Tìm trong ${title}`} />
          <button type="submit" className="rd-btn sm" disabled={!find.trim()}>Tìm</button>
        </form>
        <label className="rd-listopt">Sắp xếp<select value={sort} onChange={(e) => setSort(e.target.value as 'updated' | 'title' | 'mine')}>{!id && <option value="mine">Hợp với bạn trước</option>}<option value="updated">Mới cập nhật</option><option value="title">Theo tên A → Z</option></select></label>
        <label className="rd-listopt" title="Chỉ hiện các bài người kiểm duyệt đã xác nhận là bản công ty dùng chính thức"><input type="checkbox" checked={onlyOfficial} onChange={(e) => setOnlyOfficial(e.target.checked)} />Chỉ bản chính thức</label>
      </div>
      {err && <Problem text={err} retry={() => void load(1, true)} />}
      {loading && items.length === 0 && <Loading />}
      {!loading && !err && items.length === 0 && <div className="rd-card p-10 text-center text-muted flex flex-col items-center gap-3"><FolderOpen size={40} className="text-brand-300" />Chưa có bài nào ở đây.</div>}
      <div className="flex flex-col gap-3.5">{items.map((it) => <ItemRowCard key={it.id} it={it} hideType={!!tt} />)}</div>
      {page < pages && <div className="text-center"><button className="rd-btn secondary" disabled={loading} onClick={() => void load(page + 1, false)}>{loading && <Loader2 size={18} className="animate-spin" />}Xem thêm</button></div>}
    </div>)
}
