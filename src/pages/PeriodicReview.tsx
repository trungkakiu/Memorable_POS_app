import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, CheckCheck, ClipboardCheck, RotateCcw, ScanSearch, ShieldCheck, Undo2 } from 'lucide-react'
import { ApiError, post, useGet } from '../lib/api'
import { dt, num } from '../lib/format'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { Empty, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import { HelpTip } from '../components/settings/HelpTip'

// Rà soát định kỳ (Admin; Giám đốc chỉ xem tiến độ): đợt rà soát quyền theo quý và tài liệu không ai xem. Không dùng AI.

type Kind = 'elevated_level' | 'restricted_view' | 'privileged_role' | 'inactive' | 'api_key'
type Decision = 'keep' | 'downgrade' | 'lock' | 'revoke'
interface Review { id: number; label: string; trigger: string; status: 'open' | 'closed'; due_at: string; closed_at: string | null; overdue: boolean; total: number; done: number; pending: number; by_kind: Record<string, { total: number; done: number }> }
interface Row { id: number; kind: Kind; kind_name: string; name: string | null; role_name: string | null; reason: string; allowed: Decision[]; decision: Decision | null; result: string | null }
interface StaleRow { id: number; item_id: number; title: string; owner_name: string | null; status: string; reason: string | null; restricted: boolean; last_used_at: string | null; due_at: string | null; auto?: boolean }
interface StaleData { settings: { days: number; reply_days: number; auto_archive: boolean }; asked: StaleRow[]; suggested: StaleRow[]; archived: StaleRow[] }

const KIND_NAME: Record<string, string> = { elevated_level: 'Cấp kiến thức cao', restricted_view: 'Xem tài liệu Hạn chế', privileged_role: 'Vai đặc quyền', inactive: 'Lâu không đăng nhập', api_key: 'Khóa tích hợp' }
const DEC_LABEL: Record<Decision, string> = { keep: 'Giữ', downgrade: 'Hạ cấp', lock: 'Khóa', revoke: 'Thu hồi' }
const DEC_DONE: Record<Decision, string> = { keep: 'Đã giữ', downgrade: 'Đã hạ cấp', lock: 'Đã khóa', revoke: 'Đã thu hồi' }
const DEC_ASK: Record<Decision, string> = {
  keep: 'Giữ nguyên quyền của các dòng đã chọn?',
  downgrade: 'Đưa cấp kiến thức của những người đã chọn về mặc định của vai?',
  lock: 'Khóa tài khoản của những người đã chọn? Họ sẽ không đăng nhập được nữa.',
  revoke: 'Thu hồi các khóa tích hợp đã chọn? Hệ thống ngoài dùng khóa này sẽ dừng ngay, không hoàn tác được.',
}
const REASON_VN: Record<string, string> = { no_use: 'Lâu không ai xem', restricted: 'Tài liệu Hạn chế, chỉ đề xuất', owner_gone: 'Chủ tài liệu không còn hoạt động', no_reply: 'Chủ chưa trả lời' }
const SKIP_VN: Record<string, string> = { already_decided: 'đã xử lý trước đó', not_allowed: 'không áp dụng được cho dòng này', not_found: 'không còn trong đợt', blocked: 'bị chặn để giữ an toàn', error: 'gặp lỗi' }
const errText = (e: unknown) => (e instanceof ApiError ? e.message : 'Chưa làm được, thử lại sau')

function Progress({ r }: { r: Review }) {
  const pct = r.total ? Math.round((r.done / r.total) * 100) : 100
  return (
    <>
      <div className="adm-stats two">
        <div className="adm-stat"><span className="adm-stat-l">Đã xử lý</span><b>{num(r.done)}/{num(r.total)}</b></div>
        <div className="adm-stat"><span className="adm-stat-l">Hạn xử lý</span><b className={r.overdue ? 'warn' : ''}>{dt(r.due_at).split(' ').slice(-1)[0] || dt(r.due_at)}</b></div>
      </div>
      <div className="h-2 rounded-sm bg-line overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Đã xử lý ${r.done} trên ${r.total} dòng`}><div className="h-full" style={{ width: `${pct}%`, background: 'var(--ac, #1F5130)' }} /></div>
      <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {Object.entries(r.by_kind).filter(([, v]) => v.total > 0).map(([k, v]) => <li key={k}>{KIND_NAME[k] || k}: {v.done}/{v.total}</li>)}
      </ul>
      {r.overdue && <p role="alert" className="m-0 text-sm text-[#b45309]">Đã quá hạn, còn {num(r.pending)} dòng chưa xử lý.</p>}
    </>)
}

function AccessReviews({ admin }: { admin: boolean }) {
  const list = useGet<{ reviews: Review[] }>(admin ? '/governance/access-reviews' : null)
  const prog = useGet<{ review: Review | null }>(admin ? null : '/governance/access-reviews/progress')
  const cur = admin ? (list.data?.reviews.find((r) => r.status === 'open') || list.data?.reviews[0] || null) : prog.data?.review || null
  const [kind, setKind] = useState('')
  const [pendingOnly, setPendingOnly] = useState(true)
  const [sel, setSel] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const detail = useGet<{ review: Review; items: Row[] }>(admin && cur ? `/governance/access-reviews/${cur.id}` : null, { kind: kind || undefined, pending: pendingOnly || undefined })
  const reload = () => { void list.reload(); void detail.reload(); void prog.reload(); setSel([]) }
  const rows = detail.data?.items || []
  const open = cur?.status === 'open'

  async function openNow() {
    if (!(await confirmDialog('Mở đợt rà soát quyền ngay?', 'Hệ thống gom danh sách người và khóa cần xác nhận quyền. Mỗi lúc chỉ có một đợt mở.', { okText: 'Mở đợt' }))) return
    setBusy(true)
    try { const r = await post<{ created: number }>('/governance/access-reviews'); toast.ok(`Đã mở đợt rà soát: ${num(r.created)} dòng cần xác nhận`); reload() } catch (e) { toast.error(errText(e)) } finally { setBusy(false) }
  }
  async function decide(ids: number[], d: Decision) {
    if (!cur || !ids.length) return
    if (!(await confirmDialog(`${DEC_LABEL[d]} ${ids.length} dòng?`, `${DEC_ASK[d]} Việc này được ghi vào nhật ký thao tác.`, { okText: DEC_LABEL[d], danger: d !== 'keep' }))) return
    setBusy(true)
    try {
      const r = await post<{ done: number; skipped: { id: number; reason: string }[]; closed: boolean }>(`/governance/access-reviews/${cur.id}/decide`, { item_ids: ids, decision: d })
      toast.ok(`${DEC_DONE[d]} ${num(r.done)} dòng${r.skipped.length ? `, bỏ qua ${r.skipped.length} dòng (${[...new Set(r.skipped.map((s) => SKIP_VN[s.reason] || s.reason))].join(', ')})` : ''}${r.closed ? '. Đợt đã xong.' : ''}`)
      reload()
    } catch (e) { toast.error(errText(e)) } finally { setBusy(false) }
  }
  const undone = rows.filter((r) => !r.decision)
  const selRows = undone.filter((r) => sel.includes(r.id))
  const common = (['keep', 'downgrade', 'lock', 'revoke'] as Decision[]).filter((d) => selRows.length > 0 && selRows.every((r) => r.allowed.includes(d)))
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const allSel = undone.length > 0 && undone.every((r) => sel.includes(r.id))

  return (
    <section className="adm-sec" aria-label="Đợt rà soát quyền">
      <h2>Đợt rà soát quyền<HelpTip className="adm-only" label="Rà soát quyền">Mỗi quý hệ thống tự mở một đợt. Quản trị xác nhận từng dòng: Giữ, Hạ cấp, Khóa hoặc Thu hồi.</HelpTip></h2>
      <ErrorBox error={list.error || prog.error} onRetry={reload} />
      {(list.loading || prog.loading) && !cur && <Loading />}
      {admin && <div className="adm-toolrow"><span className="text-xs text-muted">{cur ? cur.label : 'Chưa có đợt nào'}</span><button type="button" className="btn sm min-h-[44px] sm:min-h-0" disabled={busy || open} title={open ? 'Đang có một đợt chưa xong' : undefined} onClick={() => void openNow()}><ClipboardCheck size={15} aria-hidden />Mở đợt rà soát ngay</button></div>}
      {!cur && !list.loading && !prog.loading && <Empty text="Chưa có đợt rà soát nào. Đợt đầu sẽ tự mở vào đầu quý." />}
      {cur && <Progress r={cur} />}
      {cur && !admin && <p className="m-0 text-xs text-muted">Giám đốc chỉ xem tiến độ. Quản trị xử lý từng dòng.</p>}
      {admin && cur && <>
        <div className="adm-filters"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select className="select min-h-[44px]" aria-label="Lọc theo loại" value={kind} onChange={(e) => { setKind(e.target.value); setSel([]) }}><option value="">Mọi loại</option>{Object.entries(KIND_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="adm-check min-h-[44px]"><input type="checkbox" checked={pendingOnly} onChange={(e) => { setPendingOnly(e.target.checked); setSel([]) }} />Chỉ hiện dòng chưa xử lý</label>
        </div></div>
        <ErrorBox error={detail.error} onRetry={reload} />
        {detail.loading && !detail.data && <Loading />}
        {detail.data && rows.length === 0 && <Empty text={pendingOnly ? 'Không còn dòng nào cần xử lý' : 'Đợt này không có dòng nào'} />}
        {open && undone.length > 0 && <div className="adm-toolrow">
          <label className="adm-check min-h-[44px]"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? [] : undone.map((r) => r.id))} />Chọn tất cả ({undone.length})</label>
          <div className="flex flex-wrap gap-2 items-center">{sel.length > 0 && <span className="text-xs text-muted">Đã chọn {sel.length}</span>}
            {sel.length > 0 && common.length === 0 && <span className="text-xs text-muted">Các dòng đã chọn không có hành động chung</span>}
            {common.map((d) => <button key={d} type="button" className={`btn sm min-h-[44px] sm:min-h-0 ${d === 'keep' ? 'outline' : ''}`} disabled={busy} onClick={() => void decide(selRows.map((r) => r.id), d)}>{d === 'keep' ? <CheckCheck size={15} aria-hidden /> : null}{DEC_LABEL[d]} ({selRows.length})</button>)}</div>
        </div>}
        {rows.length > 0 && <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id} className="card !p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2 min-w-0 flex-1">
                {open && !r.decision && <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" aria-label={`Chọn ${r.name || r.kind_name}`} checked={sel.includes(r.id)} onChange={() => toggle(r.id)} />}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><b className="break-words">{r.name || r.kind_name}</b><Pill sm tone="gray">{r.kind_name}</Pill>{r.role_name && r.kind !== 'api_key' && <span className="text-xs text-muted">{r.role_name}</span>}</div>
                  <p className="m-0 text-sm text-muted">{r.reason}</p>
                  {r.decision && <p className="m-0 text-xs text-muted">{DEC_DONE[r.decision]}{r.result && r.decision !== 'keep' ? `: ${r.result}` : ''}</p>}
                </div>
              </div>
              {open && !r.decision && <div className="flex flex-wrap gap-2 shrink-0">{r.allowed.map((d) => <button key={d} type="button" className={`btn sm min-h-[44px] sm:min-h-0 ${d === 'keep' ? 'outline' : ''}`} disabled={busy} onClick={() => void decide([r.id], d)}>{DEC_LABEL[d]}</button>)}</div>}
              {r.decision && <Pill sm tone={r.decision === 'keep' ? 'ok' : 'gray'}>{DEC_DONE[r.decision]}</Pill>}
            </li>))}
        </ul>}
        {list.data && list.data.reviews.length > 1 && <details className="text-sm"><summary className="cursor-pointer min-h-[44px] flex items-center">Các đợt trước ({list.data.reviews.length - 1})</summary>
          <ul className="m-0 mt-2 p-0 list-none flex flex-col gap-1">{list.data.reviews.filter((r) => r.id !== cur.id).map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2"><span>{r.label}</span><span className="text-muted">{num(r.done)}/{num(r.total)} dòng · {r.status === 'open' ? 'còn mở' : 'đã đóng'}</span></li>)}</ul></details>}
      </>}
    </section>)
}

function StaleBlock() {
  const { data, loading, error, reload } = useGet<StaleData>('/governance/stale-docs')
  const [busy, setBusy] = useState<number | 'scan' | null>(null)
  async function act(row: StaleRow, what: 'keep' | 'archive' | 'restore') {
    const t = { keep: 'Giữ tài liệu này?', archive: 'Lưu trữ tài liệu này?', restore: 'Khôi phục tài liệu này?' }[what]
    const m = { keep: `“${row.title}” được giữ thêm một chu kỳ.`, archive: `“${row.title}” sẽ không còn hiện cho người đọc. Khôi phục lại được.`, restore: `“${row.title}” trở lại như trước khi lưu trữ.` }[what]
    if (!(await confirmDialog(t, m, { okText: { keep: 'Giữ', archive: 'Lưu trữ', restore: 'Khôi phục' }[what], danger: what === 'archive' }))) return
    setBusy(row.item_id)
    try { await post(`/governance/stale-docs/${row.item_id}/${what}`); toast.ok({ keep: 'Đã giữ tài liệu', archive: 'Đã lưu trữ tài liệu', restore: 'Đã khôi phục tài liệu' }[what]); void reload() } catch (e) { toast.error(errText(e)) } finally { setBusy(null) }
  }
  async function scan() {
    setBusy('scan')
    try { const r = await post<{ asked: number; suggested: number; expired_suggested: number; auto_archived: number }>('/governance/stale-docs/scan'); toast.ok(`Đã quét: hỏi ${r.asked} chủ tài liệu, đề xuất ${r.suggested + r.expired_suggested}, tự lưu trữ ${r.auto_archived}`); void reload() } catch (e) { toast.error(errText(e)) } finally { setBusy(null) }
  }
  const Row = ({ r, kind }: { r: StaleRow; kind: 'asked' | 'suggested' | 'archived' }) => (
    <li className="card !p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Link to={`/items/${r.item_id}`} className="font-semibold break-words">{r.title}</Link>
        <p className="m-0 text-xs text-muted">Chủ: {r.owner_name || 'không còn'} · {r.last_used_at ? `lần dùng cuối ${dt(r.last_used_at)}` : 'chưa ai dùng'}{kind === 'asked' && r.due_at ? ` · hạn trả lời ${dt(r.due_at)}` : ''}</p>
        {kind === 'suggested' && r.reason && <p className="m-0 text-xs text-muted">{REASON_VN[r.reason] || r.reason}{r.restricted ? ' (không bao giờ tự lưu trữ)' : ''}</p>}
        {kind === 'archived' && <p className="m-0 text-xs text-muted">{r.auto ? 'Hệ thống tự lưu trữ' : 'Lưu trữ theo lựa chọn'} · {r.due_at || r.last_used_at ? '' : ''}</p>}
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        {kind !== 'archived' && <><button type="button" className="btn outline sm min-h-[44px] sm:min-h-0" disabled={busy === r.item_id} onClick={() => void act(r, 'keep')}><Undo2 size={15} aria-hidden />Giữ</button>
          <button type="button" className="btn sm min-h-[44px] sm:min-h-0" disabled={busy === r.item_id} onClick={() => void act(r, 'archive')}><Archive size={15} aria-hidden />Lưu trữ</button></>}
        {kind === 'archived' && <button type="button" className="btn outline sm min-h-[44px] sm:min-h-0" disabled={busy === r.item_id} onClick={() => void act(r, 'restore')}><RotateCcw size={15} aria-hidden />Khôi phục</button>}
      </div>
    </li>)
  const part = (title: string, hint: string, rows: StaleRow[], kind: 'asked' | 'suggested' | 'archived') => (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-semibold">{title} <span className="text-muted font-normal">({rows.length})</span></h3>
      {rows.length === 0 ? <p className="m-0 text-xs text-muted">{hint}</p> : <ul className="m-0 p-0 list-none flex flex-col gap-2">{rows.map((r) => <Row key={r.id} r={r} kind={kind} />)}</ul>}
    </div>)
  const s = data?.settings
  return (
    <section className="adm-sec" aria-label="Tài liệu không ai xem">
      <h2>Tài liệu không ai xem<HelpTip className="adm-only" label="Tài liệu không ai xem">Tài liệu chính thức không ai xem, đọc hay hỏi tới trong thời gian dài. Không áp cho tài liệu bắt buộc đọc.</HelpTip></h2>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && s && <>
        <div className="adm-toolrow"><span className="text-xs text-muted">Không ai xem quá {s.days} ngày thì hỏi chủ. Chủ có {s.reply_days} ngày trả lời. {s.auto_archive ? 'Tự lưu trữ: đang bật.' : 'Tự lưu trữ: đang tắt, chỉ đề xuất.'}</span>
          <button type="button" className="btn outline sm min-h-[44px] sm:min-h-0" disabled={busy === 'scan'} onClick={() => void scan()}><ScanSearch size={15} aria-hidden />{busy === 'scan' ? 'Đang quét...' : 'Quét ngay'}</button></div>
        {part('Đang chờ chủ trả lời', 'Chưa có tài liệu nào đang chờ.', data.asked, 'asked')}
        {part('Đề xuất lưu trữ', 'Chưa có đề xuất nào.', data.suggested, 'suggested')}
        {part('Đã lưu trữ', 'Chưa có tài liệu nào được lưu trữ theo đợt này.', data.archived, 'archived')}
      </>}
    </section>)
}

export default function PeriodicReview() {
  const role = useAuth((s) => s.user?.role)
  const admin = role === 'admin'
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Rà soát định kỳ" subtitle="Xác nhận quyền theo quý và dọn tài liệu không ai xem" actions={admin ? <Link to="/an-toan-he-thong" className="btn outline sm no-underline"><ShieldCheck size={15} aria-hidden />An toàn hệ thống</Link> : undefined} />
      <AccessReviews admin={admin} />
      {admin && <StaleBlock />}
    </div>)
}
