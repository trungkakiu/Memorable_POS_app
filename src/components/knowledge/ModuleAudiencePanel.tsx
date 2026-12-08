import { useState } from 'react'
import clsx from 'clsx'
import { Bot, CheckCircle2, Eye, EyeOff, Pencil, RotateCcw, Sparkles, Wand2 } from 'lucide-react'
import { get, post, put, useGet } from '../../lib/api'
import { Field, Modal, Pill } from '../ui'
import { ErrorBox, Loading, useBusy } from '../shared'
import { toast } from '../../store/ui'
import { AudiencePicker, audienceOf, isLimited, type AudienceValue } from './AudiencePicker'

// Quản lý module của MỘT tài liệu: tên có nghĩa, phòng ban / khối và cấp được xem của từng module.
// Hai cách: AI gợi ý ("Để AI gợi ý") và đặt tay (Sửa, hàng loạt). Đặt tay thắng AI và không bị chia lại ghi đè. "Xem theo vai" cho biết vai nào chưa đủ quyền.

interface ModAud { own: { min_level: string | null; min_level_label: string | null; departments: string[]; blocks?: string[]; summary: string } | null; source: 'ai' | 'manual' | null; review: boolean; note: string | null
  ai: { departments: string[]; blocks: string[]; min_level: string | null; needs_review: boolean; reason: string; title: string | null } | null; blocked_levels: { key: string; label: string }[] }
interface Row { id: number; title: string; summary: string | null; name_ok: boolean; name_suggest: string | null; audience: ModAud }
interface Data { item_id: number; title: string; inherited: string | null; modules: Row[] }
interface RoleRow { id: number; title: string; visible: boolean; why: string | null }
interface RoleView { document_visible: boolean; visible: number; hidden: number; modules: RoleRow[] }
interface Options { levels: { key: string; label: string }[]; departments: { name: string }[] }

const asValue = (a: ModAud): AudienceValue => ({ min_level: a.own?.min_level || null, audience_departments: a.own?.departments || [], audience_positions: [], audience_blocks: a.own?.blocks || [] })
const body = (v: AudienceValue) => ({ min_level: v.min_level, audience_departments: v.audience_departments, audience_blocks: v.audience_blocks })

function RoleViewBox({ itemId }: { itemId: number }) {
  const opt = useGet<Options>('/spaces/audience-options')
  const [q, setQ] = useState({ department: '', level: '', block: '' })
  const [res, setRes] = useState<RoleView | null>(null); const [err, setErr] = useState<string | null>(null)
  const { busy, run } = useBusy()
  async function go(next = q) {
    setErr(null)
    const p = new URLSearchParams({ item_id: String(itemId) }); if (next.department) p.set('department', next.department); if (next.level) p.set('level', next.level); if (next.block) p.set('block', next.block)
    const r = await run(() => get<RoleView>(`/audience/role-view?${p}`)); if (r) setRes(r as RoleView); else setErr('Không xem được')
  }
  const set = (k: 'department' | 'level' | 'block', v: string) => { const n = { ...q, [k]: v }; setQ(n); void go(n) }
  return (
    <div className="rounded-lg border border-line p-3 grid gap-3" aria-label="Xem theo vai">
      <div className="font-bold text-sm">Xem theo vai: chọn một vai để biết module nào được xem</div>
      <div className="grid gap-2 sm:grid-cols-3">
        <select className="select" aria-label="Phòng ban" value={q.department} onChange={(e) => set('department', e.target.value)}><option value="">Chưa có phòng ban</option>{opt.data?.departments.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}</select>
        <select className="select" aria-label="Cấp bậc" value={q.level} onChange={(e) => set('level', e.target.value)}><option value="">Chưa có cấp bậc</option>{opt.data?.levels.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select>
        <select className="select" aria-label="Khối" value={q.block} onChange={(e) => set('block', e.target.value)}><option value="">Chưa có khối</option><option value="office">Khối Văn phòng</option><option value="field">Khối Sản xuất</option></select>
      </div>
      {busy && !res && <Loading />}{err && <div className="text-sm text-red-600">{err}</div>}
      {res && <div className="grid gap-1.5">
        <div className="text-sm">{res.document_visible ? <b>{res.visible} module được xem, {res.hidden} bị ẩn</b> : <b className="text-amber-700">Cả tài liệu không dành cho vai này</b>}</div>
        {res.modules.map((m) => (
          <div key={m.id} className={clsx('rounded-lg px-3 py-2 flex items-start gap-2 text-sm', m.visible ? 'bg-emerald-500/10' : 'bg-amber-500/10')}>
            {m.visible ? <Eye size={15} className="mt-0.5 shrink-0 text-emerald-600" /> : <EyeOff size={15} className="mt-0.5 shrink-0 text-amber-700" />}
            <div className="min-w-0"><div className="font-semibold">{m.title}</div>{m.why && <div className="text-xs text-muted">{m.why}</div>}</div>
          </div>))}
      </div>}
    </div>)
}

function EditRow({ row, onClose, onSaved }: { row: Row; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(row.title); const [v, setV] = useState<AudienceValue>(asValue(row.audience)); const { busy, run } = useBusy()
  async function save() {
    const p: Record<string, unknown> = { ...body(v) }; if (title.trim() !== row.title) p.title = title.trim()
    const r = await run(() => put(`/audience/modules/${row.id}`, p), 'Đã lưu module'); if (r) { onSaved(); onClose() }
  }
  return (
    <Modal title="Sửa module" size="md" onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || title.trim().length < 3} onClick={() => void save()}>Lưu</button></>}>
      <div className="grid gap-4">
        <Field label="Tên module" hint="Tên mô tả đúng nội dung, ví dụ “Bước 3 – Sấy lá ở 80 °C”. Không dùng “Phần 1”."><input className="input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <AudiencePicker value={v} onChange={setV} hidePositions />
        <p className="m-0 text-xs text-muted">Đặt tay thắng gợi ý AI và không bị chia lại ghi đè. Để trống hết = theo tài liệu.</p>
      </div>
    </Modal>)
}

export function ModuleAudiencePanel({ itemId, onClose, onChanged }: { itemId: number; onClose: () => void; onChanged: () => void }) {
  const { data, loading, error, reload } = useGet<Data>(`/audience/items/${itemId}/modules`)
  const [picked, setPicked] = useState<number[]>([]); const [edit, setEdit] = useState<Row | null>(null); const [role, setRole] = useState(false); const [bulk, setBulk] = useState<AudienceValue>(audienceOf(null))
  const { busy, run } = useBusy()
  const done = () => { void reload(); onChanged() }
  async function suggest() { const r = await run(() => post<{ status: string; modules?: number; applied?: number; review?: number }>(`/audience/items/${itemId}/suggest`, {})) as { status: string; modules?: number; applied?: number; review?: number } | null
    if (!r) return
    if (r.status === 'not_eligible') toast.info('Tài liệu này không được gửi cho AI (Hạn chế hoặc chưa đăng).'); else if (r.status === 'nothing') toast.info('Không còn module nào để AI gợi ý.'); else toast.ok(`AI đã gợi ý ${r.modules} module: ${r.applied} có giới hạn, ${r.review} cần người xem.`)
    done() }
  async function act(url: string, ids: number[], msg: string, extra: Record<string, unknown> = {}) { const r = await run(() => post(url, { ids, ...extra }), msg); if (r) { setPicked([]); done() } }
  const toggle = (id: number) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  return (
    <Modal title="Module của tài liệu: ai được xem" size="lg" onClose={onClose} footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      {loading && !data ? <Loading /> : !data ? <ErrorBox error={error} /> : (
        <div className="grid gap-3">
          <div className="text-sm"><b>{data.title}</b><div className="text-muted mt-0.5">{data.inherited || 'Tài liệu mở cho mọi người (không giới hạn).'} Module chỉ được thu hẹp thêm, không mở rộng hơn tài liệu.</div></div>
          <div className="flex flex-wrap gap-2">
            <button className="btn sm min-h-[44px]" disabled={busy} onClick={() => void suggest()}><Sparkles size={14} />Để AI gợi ý</button>
            <button className={clsx('btn sm min-h-[44px]', role ? '' : 'outline')} onClick={() => setRole(!role)}><Eye size={14} />Xem theo vai</button>
          </div>
          {role && <RoleViewBox itemId={itemId} />}
          {picked.length > 0 && (
            <div className="rounded-lg border border-brand-300 bg-brand-50 p-3 grid gap-3">
              <div className="font-bold text-sm">Đã chọn {picked.length} module</div>
              <AudiencePicker value={bulk} onChange={setBulk} hidePositions />
              <div className="flex flex-wrap gap-2">
                <button className="btn sm min-h-[44px]" disabled={busy} onClick={() => void act('/audience/modules/bulk', picked, isLimited(bulk) ? 'Đã đặt cho các module' : 'Đã đặt: theo tài liệu', body(bulk))}>Đặt cho {picked.length} module</button>
                <button className="btn outline sm min-h-[44px]" disabled={busy} onClick={() => void act('/audience/modules/use-ai', picked, 'Đã dùng gợi ý AI')}><Bot size={14} />Dùng gợi ý AI</button>
                <button className="btn outline sm min-h-[44px]" disabled={busy} onClick={() => void act('/audience/modules/reset', picked, 'Đã đặt lại')}><RotateCcw size={14} />Đặt lại</button>
                <button className="btn ghost sm min-h-[44px]" onClick={() => setPicked([])}>Bỏ chọn</button>
              </div>
            </div>)}
          <div className="grid gap-2">
            {data.modules.map((m) => {
              const a = m.audience
              return (
                <div key={m.id} className="rounded-lg border border-line p-3 flex gap-3">
                  <label className="shrink-0 -m-2 w-11 h-11 flex items-center justify-center cursor-pointer"><input type="checkbox" className="w-5 h-5" aria-label={`Chọn ${m.title}`} checked={picked.includes(m.id)} onChange={() => toggle(m.id)} /></label>
                  <div className="min-w-0 flex-1 grid gap-1.5">
                    <div className="font-bold text-brand-fg-strong">{m.title}</div>
                    {!m.name_ok && <div className="text-xs rounded bg-amber-500/10 text-amber-700 px-2 py-1 inline-flex flex-wrap items-center gap-1">Tên chưa rõ nghĩa{m.name_suggest && <> · gợi ý: <b>{m.name_suggest}</b> <button className="btn outline sm !min-h-[32px]" disabled={busy} onClick={() => void run(() => put(`/audience/modules/${m.id}`, { title: m.name_suggest }), 'Đã đổi tên').then((r) => { if (r) done() })}><Wand2 size={12} />Dùng tên này</button></>}</div>}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {a.own ? <Pill sm tone="warn">{a.own.summary}</Pill> : <Pill sm tone="gray">Theo tài liệu</Pill>}
                      {a.source === 'ai' && <Pill sm tone="soft"><Bot size={11} />AI gợi ý</Pill>}{a.source === 'manual' && <Pill sm tone="ok"><CheckCircle2 size={11} />Đặt tay</Pill>}
                      {a.review && <Pill sm tone="bad">Cần người xem</Pill>}
                    </div>
                    {a.blocked_levels.length > 0 && <div className="text-xs text-muted">Chưa đủ quyền xem: {a.blocked_levels.map((l) => l.label).join(', ')}{a.own && (a.own.departments.length || (a.own.blocks || []).length) ? ', và người ngoài nhóm đã chọn' : ''}</div>}
                    {a.review && a.note && <div className="text-xs text-muted">AI: {a.note}</div>}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button className="btn outline sm min-h-[44px]" onClick={() => setEdit(m)}><Pencil size={13} />Sửa</button>
                      {a.ai && a.source !== 'ai' && <button className="btn ghost sm min-h-[44px]" disabled={busy} onClick={() => void act('/audience/modules/use-ai', [m.id], 'Đã dùng gợi ý AI')}><Bot size={13} />Dùng gợi ý AI</button>}
                      {(a.source || a.own) && <button className="btn ghost sm min-h-[44px]" disabled={busy} onClick={() => void act('/audience/modules/reset', [m.id], 'Đã đặt lại')}><RotateCcw size={13} />Đặt lại</button>}
                    </div>
                  </div>
                </div>)
            })}
            {data.modules.length === 0 && <div className="text-sm text-muted">Tài liệu này chưa được chia thành module.</div>}
          </div>
          {edit && <EditRow row={edit} onClose={() => setEdit(null)} onSaved={done} />}
        </div>)}
    </Modal>)
}
