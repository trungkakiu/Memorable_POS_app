import { useCallback, useEffect, useRef, useState } from 'react'
import { INCIDENTS_ENABLED } from '../lib/releaseStage'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { get } from '../lib/api'
import { num } from '../lib/format'

const REFRESH_MS = 2 * 60 * 1000
const BUDGET_WARN = 0.8
const NO_DATA = 'Không lấy được số liệu'

export interface Backlog { review_overdue: number; review_pending: number; incidents_unclaimed: number; incidents_open: number; users_pending: number; items_overdue: number; /** Sự cố lặp lại phát hiện trong 90 ngày */ repeat_incidents_90d?: number }
export interface Overview {
  generated_at: string
  server: { db_ok: boolean; uptime_seconds: number; ai_ready: boolean | null; ai_budget_usd: number | null; ai_spent_usd: number | null } | null
  ingest: { pending: number; failed: number; missing_vectors: number } | null
  backlog: Backlog | null
  activity: { ai_calls_24h: number; ai_errors_24h: number; active_users_7d: number; documents_live: number } | null
}

type Level = 'ok' | 'warn' | 'bad'
interface Tile { key: string; name: string; to: string; level: Level; text: string; word?: string }

const LEVEL_WORD: Record<Level, string> = { ok: 'Ổn định', warn: 'Cần xem', bad: 'Có lỗi' }

function serverTile(s: Overview['server']): Pick<Tile, 'level' | 'text'> {
  if (!s) return { level: 'bad', text: NO_DATA }
  if (!s.db_ok) return { level: 'bad', text: 'Không đọc được dữ liệu' }
  if (s.ai_ready == null) return { level: 'warn', text: 'Không lấy được số liệu AI' }
  if (!s.ai_ready) return { level: 'warn', text: s.ai_budget_usd ? 'AI chưa bật' : 'AI chưa đặt ngân sách' }
  const ratio = s.ai_budget_usd ? (s.ai_spent_usd ?? 0) / s.ai_budget_usd : 0
  if (ratio >= BUDGET_WARN) return { level: 'warn', text: `Đã dùng ${Math.floor(ratio * 100)}% ngân sách` }
  return { level: 'ok', text: 'Hoạt động bình thường' }
}

function ingestTile(i: Overview['ingest']): Pick<Tile, 'level' | 'text'> {
  if (!i) return { level: 'warn', text: NO_DATA }
  if (i.failed > 0) return { level: 'bad', text: `${num(i.failed)} tệp đọc lỗi` }
  if (i.pending > 0) return { level: 'warn', text: `${num(i.pending)} tệp đang chờ đọc` }
  if (i.missing_vectors > 0) return { level: 'warn', text: `${num(i.missing_vectors)} đoạn chưa ghi nhớ xong` }
  return { level: 'ok', text: 'Đã đọc xong mọi tệp' }
}

function backlogTile(b: Overview['backlog']): Pick<Tile, 'level' | 'text' | 'to'> {
  if (!b) return { level: 'warn', text: NO_DATA, to: '/incidents' }
  // Thứ tự là mức nặng giảm dần; bài duyệt quá hạn đã nằm trong review_pending nên trừ ra để không đếm hai lần
  const issues: { n: number; level: Level; text: string; to: string }[] = [
    { n: INCIDENTS_ENABLED ? b.incidents_unclaimed : 0, level: 'bad', text: 'sự cố chưa ai nhận', to: '/incidents' },
    { n: b.review_overdue, level: 'bad', text: 'bài duyệt quá hạn', to: '/reviews' },
    { n: b.users_pending, level: 'warn', text: 'tài khoản chờ duyệt', to: '/users' },
    { n: b.items_overdue, level: 'warn', text: 'tài liệu quá hạn kiểm tra lại', to: '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue' },
    { n: Math.max(0, b.review_pending - b.review_overdue), level: 'warn', text: 'bài chờ duyệt', to: '/reviews' },
  ].filter((x) => x.n > 0) as { n: number; level: Level; text: string; to: string }[]
  if (!issues.length) return { level: 'ok', text: 'Không có việc tồn', to: '/reviews' }
  const [top, ...rest] = issues
  const others = rest.reduce((sum, x) => sum + x.n, 0)
  return { level: top.level, to: top.to, text: `${num(top.n)} ${top.text}${others ? ` và ${num(others)} việc khác` : ''}` }
}

function activityTile(a: Overview['activity']): Pick<Tile, 'level' | 'text'> {
  if (!a) return { level: 'warn', text: NO_DATA }
  if (a.ai_errors_24h > 0) return { level: 'warn', text: `${num(a.ai_errors_24h)} lượt AI lỗi hôm nay` }
  return { level: 'ok', text: `${num(a.ai_calls_24h)} lượt AI hôm nay, ${num(a.active_users_7d)} người dùng tuần này` }
}

const NO_API: Pick<Tile, 'level' | 'text'> = { level: 'warn', text: NO_DATA }

// Người chỉ xem (Giám đốc) không vào được trang cấu hình, duyệt bài, người dùng: đưa về trang xem được
const VIEW_ONLY_TARGET: Record<string, string> = { '/admin-settings': '/reports?tab=ai', '/reviews': '/dieu-hanh?open=pending', '/users': '/dieu-hanh' }

function buildTiles(d: Overview | null, viewOnly: boolean): Tile[] {
  const tiles: Tile[] = [
    { key: 'server', name: 'Máy chủ và AI', to: '/admin-settings', ...(d ? serverTile(d.server) : NO_API) },
    { key: 'ingest', name: 'Đọc tệp', to: '/knowledge', ...(d ? ingestTile(d.ingest) : NO_API) },
    // Việc tồn nhiều không phải lỗi của hệ thống nên mức đỏ có chữ riêng
    { key: 'backlog', name: 'Việc tồn', word: 'Cần xử lý gấp', ...(d ? backlogTile(d.backlog) : { ...NO_API, to: '/incidents' }) },
    { key: 'activity', name: 'Hoạt động', to: '/reports', ...(d ? activityTile(d.activity) : NO_API) },
  ]
  return viewOnly ? tiles.map((t) => ({ ...t, to: VIEW_ONLY_TARGET[t.to] || t.to })) : tiles
}

const SKELETON = ['Máy chủ và AI', 'Đọc tệp', 'Việc tồn', 'Hoạt động']

const hhmm = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Tải tổng quan khi vào trang, khi `reloadKey` đổi, và mỗi 2 phút lúc tab đang hiển thị. Lần tải lỗi thì bỏ số cũ để không báo "ổn" sai. */
export function useSystemOverview(enabled: boolean, reloadKey = 0) {
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [failed, setFailed] = useState(false)
  const lastAt = useRef(0)
  const seq = useRef(0)

  const refresh = useCallback(() => {
    const id = ++seq.current
    lastAt.current = Date.now()
    setLoading(true)
    get<Overview>('/admin/overview')
      .then((d) => { if (id === seq.current) { setData(d); setFailed(false) } })
      .catch(() => { if (id === seq.current) { setData(null); setFailed(true) } })
      .finally(() => { if (id === seq.current) setLoading(false) })
  }, [])

  useEffect(() => {
    if (!enabled) return
    refresh()
    const due = () => { if (document.visibilityState === 'visible' && Date.now() - lastAt.current >= REFRESH_MS) refresh() }
    const timer = window.setInterval(due, 15000) // kiểm tra thường xuyên để bấm "Làm mới" giữa chừng không làm giãn nhịp 2 phút
    document.addEventListener('visibilitychange', due)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', due)
      seq.current++ // bỏ qua phản hồi về sau khi đã rời trang
    }
  }, [enabled, reloadKey, refresh])

  return { data, loading, failed, refresh }
}

/** Hàng "Tình trạng hệ thống" trên trang chủ quản trị: bốn ô, mỗi ô một trạng thái, bấm để mở trang chi tiết. */
export default function SystemHealth({ data, loading, failed, onRefresh, viewOnly = false, bare = false }: { data: Overview | null; loading: boolean; failed: boolean; onRefresh: () => void; viewOnly?: boolean; /** Trang đã có thời điểm cập nhật và nút Làm mới chung thì không lặp lại ở đây */ bare?: boolean }) {
  const first = loading && !data && !failed
  return (
    <section className="hm-sec" aria-busy={loading}>
      <div className="hm-sys-head">
        <h2 className="hm-h">Tình trạng hệ thống</h2>
        {!bare && (
          <div className="hm-sys-meta">
            {data && <span>Cập nhật lúc {hhmm(data.generated_at)}</span>}
            <button type="button" className="hm-sys-btn" onClick={onRefresh} disabled={loading}>{failed ? 'Thử lại' : 'Làm mới'}</button>
          </div>)}
      </div>
      <div className="hm-sys-wrap">
        <div className="hm-sys">
          {first
            ? SKELETON.map((name) => (
              <div key={name} className="hm-sys-tile" aria-hidden="true">
                <span className="hm-sys-name">{name}</span>
                <span className="hm-sys-state"><i className="hm-skel" /></span>
                <span className="hm-sys-text"><i className="hm-skel wide" /></span>
              </div>))
            : buildTiles(data, viewOnly).map((t) => (
              <Link key={t.key} to={t.to} className={clsx('hm-sys-tile', t.level)}>
                <span className="hm-sys-name">{t.name}</span>
                <span className="hm-sys-state"><i className="hm-sys-dot" aria-hidden="true" />{t.level === 'bad' && t.word ? t.word : LEVEL_WORD[t.level]}</span>
                <span className="hm-sys-text">{t.text}</span>
              </Link>))}
        </div>
      </div>
    </section>)
}

interface Problem { key: string; level: Level; text: string; to: string }

/** Các vấn đề của riêng hệ thống (máy chủ, AI, đọc tệp đang dở). Việc tồn và tệp đọc lỗi nằm ở "Việc cần xử lý" nên không lặp ở đây. */
export function systemProblems(d: Overview): Problem[] {
  const out: Problem[] = []
  const s = serverTile(d.server)
  if (s.level !== 'ok') out.push({ key: 'server', level: s.level, text: s.text, to: '/admin-settings' })
  const i = d.ingest
  if (!i) out.push({ key: 'ingest', level: 'warn', text: 'Không lấy được tình trạng đọc tệp', to: '/knowledge' })
  else if (!i.failed && i.pending > 0) out.push({ key: 'ingest', level: 'warn', text: `${num(i.pending)} tệp đang chờ đọc`, to: '/knowledge' })
  else if (!i.failed && i.missing_vectors > 0) out.push({ key: 'ingest', level: 'warn', text: `${num(i.missing_vectors)} đoạn chưa ghi nhớ xong`, to: '/knowledge' })
  if (!d.activity) out.push({ key: 'activity', level: 'warn', text: 'Không lấy được số lượt AI', to: '/reports' })
  else if (d.activity.ai_errors_24h > 0) out.push({ key: 'activity', level: 'warn', text: `${num(d.activity.ai_errors_24h)} lượt AI lỗi hôm nay`, to: '/reports?tab=ai' })
  return out
}

/** "Tình trạng hệ thống" gọn một dòng cho Tổng quan Admin. Bình thường chỉ một dòng xanh; có vấn đề thì liệt kê từng vấn đề, bấm để mở trang xử lý. */
export function SystemStatusLine({ data, loading, failed }: { data: Overview | null; loading: boolean; failed: boolean }) {
  if (loading && !data && !failed) {
    return <div className="sys-line" aria-busy="true"><i className="hm-skel wide" aria-label="Đang kiểm tra hệ thống" /></div>
  }
  if (!data) {
    return (
      <div className="sys-line warn" role="status">
        <i className="sys-dot" aria-hidden />
        <b>Tình trạng hệ thống</b><span>Chưa lấy được số liệu. Bấm Làm mới để thử lại.</span>
      </div>)
  }
  const problems = systemProblems(data)
  const level: Level = problems.some((p) => p.level === 'bad') ? 'bad' : problems.length ? 'warn' : 'ok'
  const calls = data.activity ? `${num(data.activity.ai_calls_24h)} lượt AI hôm nay` : null
  return (
    <section className={clsx('sys-line', level)} aria-label="Tình trạng hệ thống">
      <i className="sys-dot" aria-hidden />
      <b>{level === 'ok' ? 'Hệ thống ổn định' : level === 'bad' ? 'Hệ thống có lỗi' : 'Hệ thống cần xem'}</b>
      {level === 'ok'
        ? <span>Máy chủ và AI bình thường{calls ? ` · ${calls}` : ''}</span>
        : (
          <ul className="sys-probs">
            {problems.map((p) => <li key={p.key}><Link to={p.to} className={p.level}>{p.text}</Link></li>)}
          </ul>)}
    </section>)
}
