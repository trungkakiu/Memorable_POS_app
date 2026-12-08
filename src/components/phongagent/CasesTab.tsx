import { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import { agentsError } from '../../lib/agentsCenter'
import { PaAgent, PaCase, PaCaseGroup, PaCases, PaMode, PaProactive, loadCases, updateAutonomy, whenText } from '../../lib/phongAgent'
import { toast } from '../../store/ui'
import { Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'

const TONE: Record<PaCase['status'], 'ok' | 'gray' | 'warn' | 'soft'> = { open: 'soft', waiting: 'warn', proposed: 'warn', closed: 'ok' }
const CLOCK = (iso: string) => whenText(iso)

// ---------------------------------------------------------------- Việc đang theo dõi
function CaseCard({ c }: { c: PaCase }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="ac-card pa-case">
      <div className="ac-card-top">
        <h3>{c.subject.name}{c.subject.masked && <small className="pa-case-mask"> (mã tạm, bạn không có quyền xem tên)</small>}</h3>
        <Pill tone={TONE[c.status]} sm>{c.status_label}</Pill>
      </div>
      <p className="ac-does">{c.title}</p>
      {c.status === 'closed'
        ? <p className="pa-case-line"><b>Kết quả:</b> {c.resolution ? `${c.resolution.label}${c.resolution.note ? `. ${c.resolution.note}` : ''}` : 'Đã đóng'}</p>
        : <p className="pa-case-line"><b>Bước tiếp theo:</b> {c.next_step ? `${c.next_step}${c.next_at ? `, ${CLOCK(c.next_at).toLowerCase()}` : ''}` : c.status === 'proposed' ? 'Chờ người duyệt quyết định' : 'Chờ xử lý'}</p>}
      <p className="ac-hint">Mở lúc {CLOCK(c.opened_at).toLowerCase()}{c.closed_at ? `, đóng lúc ${CLOCK(c.closed_at).toLowerCase()}` : ''}</p>
      <div className="ac-card-foot"><button className="btn ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Ẩn lịch sử' : `Xem lịch sử (${c.history.length})`}</button></div>
      {open && (
        <ol className="pa-hist">{c.history.map((h, i) => (
          <li key={i}>
            <span className="pa-hist-time">{CLOCK(h.at)}</span>
            <div><b>{h.step}</b>
              {h.actions.map((a, j) => <p key={j} className="pa-hist-act">{a.label}: {a.result_label}{a.mode_label ? ` (${a.mode_label.toLowerCase()})` : ''}{a.until ? `, gửi lúc ${CLOCK(a.until).toLowerCase()}` : ''}</p>)}
              {h.note && <p className="pa-hist-note">{h.note}</p>}
            </div>
          </li>))}</ol>)}
    </li>)
}

/** Bỏ dấu, hạ chữ thường để tìm theo tên người. */
const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim()

function CaseGroup({ g, cases, view, searching, defaultOpen }: { g: PaCaseGroup; cases: PaCase[]; view: 'active' | 'closed'; searching: boolean; defaultOpen: boolean }) {
  const [openState, setOpen] = useState<boolean | null>(null)
  const open = openState ?? (searching || defaultOpen)
  const summary = view === 'active' ? g.summary : `${g.closed} việc đã xong trong 30 ngày qua`
  return (
    <section className={clsx('pa-group', open && 'open')}>
      <button type="button" className="pa-group-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="pa-group-text">
          <b>{g.label}</b>
          <small>{searching ? `${cases.length} việc khớp tên đang tìm` : summary}</small>
        </span>
        <span className="pa-group-count">{cases.length}</span>
        <span className="pa-group-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (cases.length
        ? <ul className="ac-grid pa-cases">{cases.map((c) => <CaseCard key={c.id} c={c} />)}</ul>
        : <p className="ac-note">Không có việc nào trong mục này.</p>)}
    </section>)
}

export function CasesTab({ agent }: { agent: PaAgent }) {
  const [view, setView] = useState<'active' | 'closed'>('active')
  const [data, setData] = useState<PaCases | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const load = useCallback(async () => { try { setData(await loadCases(agent.id, view)); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [agent.id, view])
  useEffect(() => { setData(null); void load() }, [load])
  const active = data ? data.counts.open + data.counts.waiting + data.counts.proposed : 0
  const needle = fold(q)
  const shown = (data?.cases ?? []).filter((c) => !needle || fold(c.subject.name).includes(needle))
  const groups = (data?.groups ?? []).filter((g) => (view === 'active' ? g.active > 0 : g.closed > 0) || shown.some((c) => c.group === g.key))
  const visibleGroups = groups.map((g) => ({ g, cases: shown.filter((c) => c.group === g.key) })).filter((x) => !needle || x.cases.length)
  return (
    <div className="ac-stack">
      <p className="ac-intro">Những chuyện Agent đang để mắt tới, gom theo loại việc: hỏi ai, đang chờ gì, bước tiếp theo là gì. Agent chỉ hỏi và đề xuất, không kết luận về ai.</p>
      <div className="pa-chips" role="group" aria-label="Lọc việc">
        <button className={clsx('pa-chip', view === 'active' && 'on')} aria-pressed={view === 'active'} onClick={() => setView('active')}>Đang theo dõi{data ? ` (${active})` : ''}</button>
        <button className={clsx('pa-chip', view === 'closed' && 'on')} aria-pressed={view === 'closed'} onClick={() => setView('closed')}>Đã xong{data ? ` (${data.counts.closed})` : ''}</button>
      </div>
      <label className="pa-search">
        <span className="sr-only">Tìm việc theo tên người</span>
        <input className="input" type="search" inputMode="search" placeholder="Tìm theo tên người" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {err && !data ? <ErrorBox error={err} onRetry={() => void load()} /> : !data ? <Loading /> : !visibleGroups.length
        ? <p className="ac-note">{needle ? 'Không có việc nào khớp tên này.' : view === 'active' ? 'Hiện không có việc nào đang theo dõi. Việc sẽ xuất hiện khi Agent phát hiện chuyện cần hỏi, ví dụ người chưa chấm công lúc 8h20.' : 'Chưa có việc nào đã xong trong 30 ngày gần đây.'}</p>
        : <div className="pa-groups">{visibleGroups.map(({ g, cases }) => <CaseGroup key={`${view}-${g.key}`} g={g} cases={cases} view={view} searching={Boolean(needle)} defaultOpen={false} />)}</div>}
    </div>)
}

// ---------------------------------------------------------------- Mức tự chủ
const MODE_HELP: Record<PaMode, string> = { auto: 'Agent tự làm ngay.', approve: 'Agent đề xuất, người duyệt quyết định: trưởng phòng (việc về nhân viên phòng mình), Giám đốc (việc về trưởng phòng hoặc toàn công ty), kiểm duyệt viên (tri thức).', off: 'Agent không làm, chỉ ghi lại.' }

export function AutonomyCard({ agent, onChanged }: { agent: PaAgent; onChanged: () => void }) {
  const p = agent.proactive as PaProactive
  const [busy, setBusy] = useState(false)
  const [max, setMax] = useState(String(p.max_per_day))
  const [from, setFrom] = useState(p.window.from)
  const [to, setTo] = useState(p.window.to)
  const [batches, setBatches] = useState<string[]>(p.manager_batches)
  const can = agent.can_manage
  async function setMode(type: string, mode: PaMode) {
    setBusy(true)
    try { await updateAutonomy(agent.id, { autonomy: { [type]: mode } }); toast.ok('Đã lưu mức tự chủ'); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  async function saveLimits() {
    setBusy(true)
    try { await updateAutonomy(agent.id, { max_per_day: Number(max), window: { from, to } }); toast.ok('Đã lưu giới hạn gửi tin'); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  async function saveBatches() {
    setBusy(true)
    try { await updateAutonomy(agent.id, { manager_batches: batches }); toast.ok('Đã lưu các đợt báo người duyệt'); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  const setBatch = (i: number, v: string) => setBatches((b) => b.map((x, j) => (j === i ? v : x)))
  const batchesOk = batches.length >= 1 && batches.every((x) => /^\d{2}:\d{2}$/.test(x)) && new Set(batches).size === batches.length
  return (
    <section className="ac-card pa-auto">
      <div className="ac-card-top"><h3>Mức tự chủ</h3></div>
      <p className="ac-does">Chọn Agent được tự làm gì và việc nào cần người duyệt quyết định trước. Việc cần duyệt hiện ở mục "Việc AI đề xuất" của người duyệt. Admin cấu hình, Giám đốc chỉ xem.</p>
      <ul className="pa-auto-list">{p.autonomy.map((a) => (
        <li key={a.type}>
          <div className="pa-auto-text"><b>{a.label}</b><small>{a.help}</small><small className="pa-auto-now">{MODE_HELP[a.mode]}</small></div>
          <div className="pa-seg" role="radiogroup" aria-label={a.label}>{p.modes.filter((m) => !a.modes || a.modes.includes(m.mode)).map((m) => (
            <button key={m.mode} role="radio" aria-checked={a.mode === m.mode} disabled={!can || busy} className={clsx(a.mode === m.mode && 'on')} onClick={() => a.mode !== m.mode && void setMode(a.type, m.mode)}>{m.label}</button>))}</div>
        </li>))}</ul>
      <div className="pa-limits">
        <h4>Chống làm phiền</h4>
        <p className="ac-hint">Agent không gửi quá số tin này cho một người trong một ngày và chỉ gửi trong giờ làm việc. Người đã trả lời thì không bị nhắc nữa.</p>
        <div className="pa-limits-row">
          <label>Tối đa<input className="input" inputMode="numeric" disabled={!can} value={max} onChange={(e) => setMax(e.target.value)} aria-label="Số tin tối đa mỗi người mỗi ngày" /><span>tin mỗi người mỗi ngày</span></label>
          <label>Chỉ gửi từ<input className="input" type="time" disabled={!can} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Giờ bắt đầu gửi tin" /></label>
          <label>đến<input className="input" type="time" disabled={!can} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Giờ ngừng gửi tin" /></label>
        </div>
        {can && <div className="ac-card-foot"><button className="btn" disabled={busy || !/^\d+$/.test(max)} onClick={() => void saveLimits()}>Lưu giới hạn</button></div>}
      </div>
      <div className="pa-limits pa-batches">
        <h4>Báo người duyệt theo đợt</h4>
        <p className="ac-hint">Tin "Bạn có N việc Agent đề nghị xem" (kèm liên kết tới "Việc AI đề xuất") và tin gửi trưởng phòng không gửi lẻ và không tính vào số tin mỗi ngày. Agent gom thành một tin cho mỗi người nhận vào các giờ dưới đây, chỉ trong ngày làm việc và giờ gửi tin. Đề xuất được duyệt xong sẽ chờ đợt kế tiếp.</p>
        <div className="pa-limits-row">
          {batches.map((b, i) => (
            <label key={i}>Đợt {i + 1}<span className="pa-batch-in"><input className="input" type="time" disabled={!can} value={b} onChange={(e) => setBatch(i, e.target.value)} aria-label={`Giờ gửi đợt ${i + 1}`} />{can && batches.length > 1 && <button type="button" className="btn ghost" aria-label={`Bỏ đợt ${i + 1}`} onClick={() => setBatches(batches.filter((_, j) => j !== i))}>Bỏ</button>}</span></label>))}
          {can && batches.length < 6 && <button type="button" className="btn ghost" onClick={() => setBatches([...batches, '13:00'])}>Thêm đợt</button>}
        </div>
        {can && <div className="ac-card-foot"><button className="btn" disabled={busy || !batchesOk} onClick={() => void saveBatches()}>Lưu các đợt</button></div>}
      </div>
    </section>)
}
