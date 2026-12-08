// Trang gom mọi chức năng không nằm trên thanh bên của vai trò đang đăng nhập, nhóm theo mục đích, lọc theo quyền.
// Có ô tìm; trang hay dùng và mới mở gần đây nổi lên đầu (nhớ trên máy này). Trang có việc đang chờ mang số như huy hiệu trên thanh bên.
import { ReactNode, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Search, Wrench, X } from 'lucide-react'
import { hubFor, type HubLink } from '../lib/nav'
import { useReleaseStage } from '../lib/releaseStage'
import { get } from '../lib/api'
import { assignedOpenQuestions } from '../lib/askExpert'
import { myCaptureInvites } from '../components/capture/api'
import { useAuth } from '../store/auth'
import { PageHeader } from '../components/ui'
import { HelpTip } from '../components/settings/HelpTip'
import { Panel } from '../components/overview/FlowOverview'

// Hàng chờ gồm cả việc chính người xem yêu cầu: chỉ đếm việc họ duyệt được (can_approve), như CeoHome
const countOf = (d: unknown): number => {
  if (Array.isArray(d)) return d.filter((x) => (x as { can_approve?: boolean })?.can_approve !== false).length
  const o = (d ?? {}) as Record<string, unknown>
  for (const k of ['rows', 'items', 'actions', 'data']) if (Array.isArray(o[k])) return (o[k] as unknown[]).length
  return typeof o.total === 'number' ? o.total : 0
}

// Nguồn số của từng trang; lỗi (API chưa có, không có quyền) thì không hiện số
const COUNTERS: Record<string, () => Promise<number>> = {
  '/hoi-nguoi-biet': () => assignedOpenQuestions().then((r) => r.length),
  '/rut-tri-thuc': () => myCaptureInvites().then((r) => r.length),
  '/incidents': () => get<{ open: number }>('/incidents/stats').then((r) => r.open || 0),
  '/ai-de-xuat': () => get<unknown>('/ai-actions', { status: 'pending' }).then(countOf),
}

function useCounts(paths: string[]) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const key = paths.join('|')
  useEffect(() => {
    let alive = true
    for (const p of paths) {
      const load = COUNTERS[p]
      if (load) load().then((n) => { if (alive) setCounts((c) => ({ ...c, [p]: n })) }).catch(() => undefined)
    }
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return counts
}

// ---- Hay dùng và gần đây (chỉ lưu trên máy này; không có bộ nhớ thì bỏ qua, trang vẫn dùng bình thường)
const USE_KEY = 'memorable.hub.use'
interface Use { n: number; at: number }
const readUse = (): Record<string, Use> => { try { const v = JSON.parse(localStorage.getItem(USE_KEY) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
const writeUse = (u: Record<string, Use>) => { try { localStorage.setItem(USE_KEY, JSON.stringify(u)) } catch { /* bỏ qua */ } }
const SOON = 14 * 86400000

/** Bỏ dấu tiếng Việt và viết thường để gõ "cai dat" ra "Cài đặt". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()

function Tool({ l, n, onOpen, tag }: { l: HubLink; n: number; onOpen: () => void; tag?: ReactNode }) {
  return (
    <Link to={l.to} onClick={onOpen} aria-label={n > 0 ? `${l.label}, ${n} mục đang chờ` : undefined} className="hub-tool">
      <span className="hub-ico" aria-hidden>{l.icon || <Wrench size={20} />}</span>
      <span className="hub-txt">
        <span className="hub-name">{l.label}</span>
        <span className="hub-hint">{l.hint}</span>
      </span>
      {tag}
      {n > 0 && <span className="sb-bdg">{n > 99 ? '99+' : n}</span>}
    </Link>)
}

/** Công cụ khác của Admin và Giám đốc: ô tìm, rồi các khối theo chặng; mỗi dòng một công cụ (tên bên trái, cụm 3-5 chữ bên phải). */
function FlowHub({ sections }: { sections: ReturnType<typeof hubFor> }) {
  const counts = useCounts(sections.flatMap((s) => s.links.map((l) => l.to)).filter((to) => COUNTERS[to]))
  const [q, setQ] = useState('')
  const words = fold(q.trim()).split(/\s+/).filter(Boolean)
  const shown = sections.map((s) => ({ ...s, links: s.links.filter((l) => !words.length || words.every((w) => ` ${fold(`${l.label} ${l.hint} ${s.title}`)}`.includes(` ${w}`))) })).filter((s) => s.links.length)
  return (
    <div className="bt hub-flow">
      <header className="bt-head"><h1 className="bt-title">Công cụ khác</h1></header>
      <label className="search-box hub-search"><Search size={17} />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm công cụ" aria-label="Tìm công cụ" />
        {q && <button type="button" className="hub-clear" onClick={() => setQ('')} aria-label="Xóa ô tìm"><X size={16} /></button>}
      </label>
      <div className="bt-grid">
        {shown.map((s) => (
          <Panel key={s.title} title={s.title}>
            <ul>
              {s.links.map((l) => {
                const n = counts[l.to] ?? 0
                return (
                  <li key={l.to}>
                    <Link to={l.to} className="bt-r bt-hub-r">
                      <span className="bt-l">{l.label}</span>
                      <span className="bt-hint">{l.hint}</span>
                      {n > 0 && <span className="sb-bdg">{n > 99 ? '99+' : n}</span>}
                    </Link>
                  </li>)
              })}
            </ul>
          </Panel>))}
      </div>
      {!shown.length && <p className="bt-none">Không có công cụ nào khớp “{q}”.</p>}
    </div>)
}

export default function AdminHub() {
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const sections = useMemo(() => hubFor(role), [role, stage, adminPreview])
  if (role === 'admin' || role === 'ceo') return <FlowHub sections={sections} />
  const counts = useCounts(sections.flatMap((s) => s.links.map((l) => l.to)).filter((to) => COUNTERS[to]))
  const [q, setQ] = useState('')
  const [use, setUse] = useState<Record<string, Use>>(readUse)
  const opened = (to: string) => { const u = readUse(); u[to] = { n: (u[to]?.n || 0) + 1, at: Date.now() }; writeUse(u); setUse(u) }

  const words = fold(q.trim()).split(/\s+/).filter(Boolean)
  const match = (l: HubLink, group: string) => !words.length || words.every((w) => ` ${fold(`${l.label} ${l.hint} ${group}`)}`.includes(` ${w}`))
  const shown = useMemo(() => sections.map((s) => ({ ...s, links: s.links.filter((l) => match(l, s.title)) })).filter((s) => s.links.length), [sections, q]) // eslint-disable-line react-hooks/exhaustive-deps

  // Đầu trang: tối đa 4 công cụ dùng nhiều nhất và 2 công cụ vừa mở (trong 14 ngày), chỉ khi chưa gõ tìm
  const flat = useMemo(() => sections.flatMap((s) => s.links), [sections])
  const top = useMemo(() => {
    if (words.length) return []
    const now = Date.now()
    return flat.filter((l) => use[l.to] && now - use[l.to].at < SOON * 3)
      .sort((a, b) => (use[b.to].n - use[a.to].n) || (use[b.to].at - use[a.to].at)).slice(0, 4)
  }, [flat, use, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const recent = useMemo(() => {
    if (words.length) return []
    const now = Date.now()
    return flat.filter((l) => use[l.to] && now - use[l.to].at < SOON && !top.some((t) => t.to === l.to)).sort((a, b) => use[b.to].at - use[a.to].at).slice(0, 2)
  }, [flat, use, top, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = flat.length

  return (
    <div className="flex flex-col gap-5 hub-page">
      <PageHeader title="Công cụ khác" subtitle={`${total} chức năng ít dùng hằng ngày, nhóm theo mục đích. Bấm Ctrl+K để tìm nhanh một trang từ bất kỳ đâu.`} />
      <label className="search-box hub-search"><Search size={17} />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm công cụ, ví dụ: báo cáo, người dùng, ghi âm…" aria-label="Tìm công cụ" />
        {q && <button type="button" className="hub-clear" onClick={() => setQ('')} aria-label="Xóa ô tìm"><X size={16} /></button>}
      </label>

      {(top.length > 0 || recent.length > 0) && (
        <section className="adm-sec" aria-label="Hay dùng">
          <h2 className="hub-h"><Clock size={15} />Hay dùng và vừa mở</h2>
          <div className="hub-grid">
            {[...top, ...recent].map((l) => <Tool key={l.to} l={l} n={counts[l.to] ?? 0} onOpen={() => opened(l.to)} />)}
          </div>
        </section>)}

      {shown.map((s) => (
        <section key={s.title} className="adm-sec" aria-label={s.title}>
          <h2 className="hub-h">{s.title}<span className="hub-about">{s.about}</span><HelpTip className="adm-only" label={s.title}>{s.about}</HelpTip></h2>
          <div className="hub-grid">
            {s.links.map((l) => <Tool key={l.to} l={l} n={counts[l.to] ?? 0} onOpen={() => opened(l.to)} />)}
          </div>
        </section>))}

      {!shown.length && (
        <div className="card text-center py-8 text-muted">
          Không có công cụ nào khớp “{q}”.
          <div className="mt-3"><button className="btn outline sm" onClick={() => setQ('')}>Xóa ô tìm</button></div>
        </div>)}
    </div>)
}
