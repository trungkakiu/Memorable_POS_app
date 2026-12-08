import { useState } from 'react'
import clsx from 'clsx'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { post, put, useGet } from '../../lib/api'
import { Field, Modal, Pill, SearchBox } from '../ui'
import { ErrorBox, Loading, Pager, useBusy } from '../shared'
import { toast } from '../../store/ui'
import { AudiencePicker, audienceBody, isLimited, type AudienceValue } from './AudiencePicker'

// Ai được xem ở mức TỪNG TÀI LIỆU và báo cáo "tài liệu chưa gắn nhóm / khối / vai" (máy chủ: /audience/*). Mục tiêu: 100% tài liệu đã gắn.
// Tài liệu không đặt riêng thì theo lĩnh vực chứa nó. "Mọi người xem được" cũng là một nhãn: gắn rõ để báo cáo biết đã có người xem xét.

interface Rule { min_level: string | null; audience_departments: string[]; audience_positions: string[]; audience_blocks: string[]; labeled_at: string | null; summary: string | null }
interface ItemAud { item_id: number; title: string; own: Rule; space: ({ id: number; name: string } & Rule) | null }
interface Coverage { total: number; own: number; open_labeled: number; inherited: number; unlabeled: number; labeled: number; percent: number; items?: { id: number; title: string; space_name: string | null }[]; list_total?: number; page?: number; limit?: number }

const EMPTY: AudienceValue = { min_level: null, audience_departments: [], audience_positions: [], audience_blocks: [] }

/** Hộp đặt ai được xem RIÊNG một tài liệu. Không đặt riêng thì theo lĩnh vực. */
export function ItemAudienceDialog({ itemId, onClose, onSaved }: { itemId: number; onClose: () => void; onSaved: () => void }) {
  const { data, loading, error } = useGet<ItemAud>(`/audience/items/${itemId}`)
  const [v, setV] = useState<AudienceValue | null>(null)
  const { busy, run } = useBusy()
  const own = data?.own
  const cur: AudienceValue = v || (own ? { min_level: own.min_level, audience_departments: own.audience_departments, audience_positions: own.audience_positions, audience_blocks: own.audience_blocks } : EMPTY)
  async function save(body: Record<string, unknown>, msg: string) { const r = await run(() => put(`/audience/items/${itemId}`, body), msg); if (r) { onSaved(); onClose() } }
  return (
    <Modal title="Ai được xem tài liệu này" size="md" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button>
        {own && (own.labeled_at || isLimited(cur)) && <button className="btn outline" disabled={busy} onClick={() => void save({ clear: true }, 'Đã gỡ, tài liệu theo lĩnh vực')}>Theo lĩnh vực</button>}
        <button className="btn" disabled={busy || !data} onClick={() => void save(audienceBody(cur), isLimited(cur) ? 'Đã lưu ai được xem' : 'Đã gắn: mọi người xem được')}>Lưu</button></>}>
      {loading && !data ? <Loading /> : !data ? <ErrorBox error={error} /> : (
        <div className="grid gap-4">
          <div className="text-sm"><b>{data.title}</b>
            <div className="text-muted mt-1">{data.space ? `Lĩnh vực ${data.space.name}: ${data.space.summary || 'mọi người xem được'}.` : 'Chưa thuộc lĩnh vực nào.'} {own?.summary || own?.labeled_at ? 'Tài liệu này đang có cách đặt riêng.' : 'Chưa đặt riêng, đang theo lĩnh vực.'}</div></div>
          <AudiencePicker value={cur} onChange={setV} />
          <p className="m-0 text-xs text-muted">Để trống hết rồi bấm Lưu = gắn rõ “mọi người xem được” (tính là đã gắn). Cách đặt riêng thay cho cách đặt của lĩnh vực.</p>
        </div>)}
    </Modal>)
}

/** Thẻ độ phủ + hộp gắn hàng loạt các tài liệu chưa gắn. */
export function CoverageCard() {
  const { data, loading, error, reload } = useGet<Coverage>('/audience/coverage?limit=1')
  const [open, setOpen] = useState(false)
  if (loading && !data) return null
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />
  const done = data.unlabeled === 0
  return (
    <div className="card !p-4 flex flex-wrap items-center gap-3" aria-label="Tài liệu đã gắn ai được xem">
      <div className="flex-1 min-w-[220px]">
        <div className="font-black text-brand-fg-strong inline-flex items-center gap-2">{done ? <CheckCircle2 size={18} className="text-emerald-600" /> : <ShieldCheck size={18} />}Tài liệu đã gắn ai được xem: {data.percent}%</div>
        <div className="mt-2 h-2 rounded-full bg-brand-50 overflow-hidden" role="progressbar" aria-valuenow={data.percent} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-brand-500" style={{ width: `${data.percent}%` }} /></div>
        <div className="text-sm text-muted mt-2">{data.labeled} / {data.total} tài liệu đã gắn · {data.own} đặt riêng · {data.inherited} theo lĩnh vực · {data.open_labeled} mọi người xem · <b className={data.unlabeled ? 'text-amber-700' : ''}>{data.unlabeled} chưa gắn</b></div>
      </div>
      {data.unlabeled > 0 && <button className="btn sm min-h-[44px]" onClick={() => setOpen(true)}>Xem và gắn {data.unlabeled} tài liệu</button>}
      {open && <CoverageDialog onClose={() => setOpen(false)} onChanged={reload} />}
    </div>)
}

function CoverageDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [page, setPage] = useState(1); const [q, setQ] = useState('')
  const { data, loading, error, reload } = useGet<Coverage>(`/audience/coverage?page=${page}&limit=20&q=${encodeURIComponent(q)}`)
  const [picked, setPicked] = useState<number[]>([]); const [v, setV] = useState<AudienceValue>(EMPTY)
  const { busy, run } = useBusy()
  const rows = data?.items || []
  async function apply() {
    if (!picked.length) { toast.info('Chọn ít nhất một tài liệu.'); return }
    const r = await run(() => post('/audience/items/bulk', { ids: picked, ...audienceBody(v) }), isLimited(v) ? 'Đã gắn ai được xem' : 'Đã gắn: mọi người xem được')
    if (r) { setPicked([]); void reload(); onChanged() }
  }
  const allOn = rows.length > 0 && rows.every((r) => picked.includes(r.id))
  return (
    <Modal title="Tài liệu chưa gắn ai được xem" size="lg" onClose={onClose} footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      <div className="grid gap-3">
        <SearchBox value={q} onChange={(x) => { setQ(x); setPage(1) }} placeholder="Tìm theo tên tài liệu…" />
        <ErrorBox error={error} onRetry={reload} />{loading && !data && <Loading />}
        {data && (rows.length === 0 ? <div className="text-sm text-muted">Không còn tài liệu nào chưa gắn.</div> : (
          <div className="flex flex-col gap-1">
            <label className="min-h-[44px] flex items-center gap-2 text-sm font-bold cursor-pointer"><input type="checkbox" className="w-5 h-5" checked={allOn} onChange={(e) => setPicked(e.target.checked ? [...new Set([...picked, ...rows.map((r) => r.id)])] : picked.filter((id) => !rows.some((r) => r.id === id)))} />Chọn cả trang ({rows.length})</label>
            {rows.map((r) => (
              <label key={r.id} className={clsx('min-h-[44px] rounded-lg border px-3 py-2 flex items-center gap-3 cursor-pointer', picked.includes(r.id) ? 'border-brand-300 bg-brand-50' : 'border-line')}>
                <input type="checkbox" className="w-5 h-5 shrink-0" checked={picked.includes(r.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.id] : picked.filter((x) => x !== r.id))} />
                <span className="flex-1 min-w-0 truncate">{r.title}</span>{r.space_name && <Pill sm tone="gray">{r.space_name}</Pill>}
              </label>))}
            {(data.list_total || 0) > (data.limit || 20) && <Pager page={page} pages={Math.ceil((data.list_total || 0) / (data.limit || 20))} total={data.list_total || 0} onPage={setPage} />}
          </div>))}
        <div className="border-t border-line pt-3 grid gap-3">
          <Field label={`Gắn cho ${picked.length} tài liệu đã chọn`} hint="Để trống hết = “mọi người xem được”."><span /></Field>
          <AudiencePicker value={v} onChange={setV} />
          <button className="btn min-h-[44px]" disabled={busy || picked.length === 0} onClick={() => void apply()}>{isLimited(v) ? 'Gắn quy tắc này' : 'Gắn: mọi người xem được'}</button>
        </div>
      </div>
    </Modal>)
}
