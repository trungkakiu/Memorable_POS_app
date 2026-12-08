import { useEffect, useRef, useState } from 'react'
import BusinessList, { useBusinessSets } from '../components/business/BusinessList'
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { BadgeCheck, Bot, Boxes, EyeOff, Flag, GitMerge, Link2, Lock, Pencil, Plus, RefreshCw } from 'lucide-react'
import { patch, post, useGet } from '../lib/api'
import { can } from '../lib/permissions'
import { Empty, Field, Modal, PageHeader, Pill, SearchBox, Stat } from '../components/ui'
import { ErrorBox, Loading, Pager, useBusy } from '../components/shared'
import { readable } from '../components/overview/HomeBlocks'
import { useAuth } from '../store/auth'
import { useReleaseStage } from '../lib/releaseStage'
import { confirmDialog, toast } from '../store/ui'
import { SCOPES, SCOPE_LABEL, type Scope } from '../components/knowledge/scope'
import { AudienceDialog } from '../components/knowledge/AudiencePicker'
import { ItemAudienceDialog } from '../components/knowledge/AudienceCoverage'
import { ModuleAudiencePanel } from '../components/knowledge/ModuleAudiencePanel'
import type { Space } from '../lib/types'
import { KIND_LABEL, type KCollection, type KCollections, type KModule, type ModuleKind } from '../components/knowledge/modules'

interface RuleSummary { summary: string }
interface ItemRule { own: RuleSummary | null }

// Kho kiến thức: tài liệu đã xuất bản được AI chia thành module nhỏ và xếp vào kho theo chủ đề, để trợ lý và các Agent tìm đúng chỗ.
// Kiểm duyệt viên, quản trị: sửa, chuyển kho, ẩn, gộp module, xác nhận kho AI đề xuất. Quản trị: chạy bù tài liệu cũ. Giám đốc: chỉ xem.

const ALL = -1
const NONE = 0
const KINDS = Object.keys(KIND_LABEL) as ModuleKind[]

// Liên kết giữa các module do máy chủ trả trong trường `links` của chi tiết module (nếu có). Chấp nhận vài tên trường để không vỡ khi máy chủ đổi.
interface ModuleLink { direction?: 'in' | 'out'; kind?: string; id?: number; module_id?: number; to_id?: number; title?: string; relation?: string; relation_label?: string; reason?: string; kind_label?: string; target?: { id: number; title: string; kind_label?: string } }
const cap1 = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
/** Một dòng "Liên quan": nhãn loại (một lần) + lý do ngắn không lặp lại nhãn. Xử lý ở giao diện bất kể máy chủ trả gì. */
export function linkOf(l: ModuleLink) {
  const base = (l.target?.kind_label ?? l.kind_label ?? '').trim()
  // Liên kết "bước kế tiếp" có chiều: vào = bước trước, ra = bước kế tiếp
  const label = l.kind === 'sequence' && l.direction ? (l.direction === 'in' ? 'Bước trước' : 'Bước kế tiếp') : base
  let note = (l.reason || l.relation_label || l.relation || '').trim()
  // Bỏ đoạn đầu trùng với nhãn ("Cùng đối tượng: …", "Bước kế tiếp trong cùng tài liệu")
  for (const lab of [base, label].filter(Boolean)) {
    if (note.toLowerCase().startsWith(lab.toLowerCase())) note = note.slice(lab.length).replace(/^[\s:\-–·]+/, '')
  }
  if (base.toLowerCase().startsWith('cùng ')) note = note.replace(/^cùng\s+/i, '')
  if (note.toLowerCase() === label.toLowerCase()) note = ''
  return { id: l.target?.id ?? l.module_id ?? l.to_id ?? l.id, title: l.target?.title ?? l.title ?? 'Module liên quan', kind: label, note: cap1(note) }
}

interface ModuleList { modules: KModule[]; total: number; page: number; limit: number }

function CollectionButton({ active, name, count, proposed, onClick }: { active: boolean; name: string; count: number; proposed?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={clsx('w-full min-h-[44px] text-left rounded-lg px-3 py-2 flex items-center gap-2 border transition-colors',
      active ? 'border-brand-300 bg-brand-50 text-brand-fg-strong font-bold' : 'border-transparent hover:bg-brand-50')}>
      <span className="flex-1 min-w-0 truncate">{name}</span>
      {proposed && <span className="shrink-0 w-2 h-2 rounded-full bg-amber-500" title="AI đề xuất, chưa ai xác nhận" aria-label="AI đề xuất, chưa xác nhận" />}
      <span className="font-mono text-xs text-muted">{count}</span>
    </button>)
}

function ModuleDetail({ id, collections, curate, onClose, onChanged, onOpen }: { id: number; collections: KCollection[]; curate: boolean; onClose: () => void; onChanged: () => void; onOpen: (id: number) => void }) {
  const { data, loading, error, reload } = useGet<KModule & { links?: ModuleLink[] }>(`/knowledge-modules/${id}`)
  const [edit, setEdit] = useState<{ title: string; summary: string; content: string; kind: ModuleKind; collection_id: number | null } | null>(null)
  const { busy, run } = useBusy()
  const admin = can(useAuth((s) => s.user)!.role, 'admin')
  const spaces = useGet<Space[]>(admin ? '/spaces?all=1' : '/spaces')
  const [aud, setAud] = useState(false)
  const [itemAud, setItemAud] = useState(false)
  const [modAud, setModAud] = useState(false)
  async function save(body: Record<string, unknown>, msg: string) {
    const r = await run(() => patch(`/knowledge-modules/${id}`, body), msg)
    if (r) { setEdit(null); void reload(); onChanged() }
  }
  const m = data
  const itemRule = useGet<ItemRule>(admin && m?.source.item_id ? `/audience/items/${m.source.item_id}` : null)
  const modRule = (m as (KModule & { audience?: RuleSummary | null }) | undefined)?.audience || null
  const confirm = () => void save({ status: 'active' }, 'Đã xác nhận module')
  return (
    <Modal title={m ? m.title : 'Module kiến thức'} size="lg" onClose={onClose}
      footer={edit
        ? <><button className="btn outline" onClick={() => setEdit(null)}>Hủy</button><button className="btn" disabled={busy || edit.title.trim().length < 3 || edit.content.trim().length < 10} onClick={() => void save({ ...edit, summary: edit.summary || null }, 'Đã lưu module')}>Lưu</button></>
        : <button className="btn outline" onClick={onClose}>Đóng</button>}>
      {loading && !m ? <Loading /> : error ? <ErrorBox error={error} /> : !m ? null : edit ? (
        <div className="grid gap-3">
          <Field label="Tên module"><input className="input" maxLength={200} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Loại kiến thức"><select className="select" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as ModuleKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
            <Field label="Kho kiến thức"><select className="select" value={edit.collection_id ?? ''} onChange={(e) => setEdit({ ...edit, collection_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Chờ xếp kho</option>{collections.filter((c) => !c.scope || !m?.scope || c.scope === m.scope).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          </div>
          <Field label="Tóm tắt một câu"><input className="input" maxLength={600} value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} /></Field>
          <Field label="Nội dung" hint="Viết sao cho đọc riêng vẫn hiểu. Module đã sửa tay không bị AI ghi đè."><textarea className="textarea" rows={9} value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} /></Field>
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Pill sm tone="soft">{KIND_LABEL[m.kind]}</Pill>
            {m.collection ? <Pill sm tone="gray">{m.collection.name}</Pill> : <Pill sm tone="gray">Chờ xếp kho</Pill>}
            {m.status === 'hidden' && <Pill sm tone="warn">Đang ẩn</Pill>}
            {m.status === 'pending' && <Pill sm tone="warn">Chờ xác nhận</Pill>}
            {m.verified && <Pill sm tone="ok"><BadgeCheck size={11} />Đã xác minh</Pill>}
            {m.flag && <Pill sm tone="bad"><Flag size={11} />Cần xem lại</Pill>}
            {m.origin === 'expert' ? <span className="text-xs text-muted">Chuyên gia trả lời</span> : m.edited ? <span className="text-xs text-muted">Đã sửa tay</span> : <span className="inline-flex items-center gap-1 text-xs text-muted"><Bot size={13} />AI chia</span>}
          </div>
          {(() => {
            const sp = m.space_id ? spaces.data?.find((s) => s.id === m.space_id) : null
            if (!sp || (!sp.audience && !admin)) return null
            return (
              <div className="rounded-lg border border-line p-3 flex flex-wrap items-center gap-2" aria-label="Ai được xem">
                <span className="text-xs font-bold text-muted">Ai được xem</span>
                {(() => {
                  const layers = [['Lĩnh vực', sp.audience?.summary], ['Tài liệu', itemRule.data?.own?.summary], ['Module', modRule?.summary]] as const
                  const set = layers.filter(([, v]) => v)
                  return set.length
                    ? <span className="flex flex-wrap gap-1.5">{set.map(([k, v]) => <Pill key={k} sm tone="warn">{k}: {v}</Pill>)}</span>
                    : <Pill sm tone="gray">Mọi người</Pill>
                })()}
                <span className="text-xs text-muted">{sp.name}</span>
                {admin && <span className="ml-auto flex flex-wrap gap-2"><button className="btn outline sm min-h-[44px]" onClick={() => setAud(true)}><Lock size={14} />Đặt cho lĩnh vực</button>{m.source.item_id && <button className="btn outline sm min-h-[44px]" onClick={() => setItemAud(true)}><Lock size={14} />Đặt riêng tài liệu</button>}{m.source.item_id && <button className="btn sm min-h-[44px]" onClick={() => setModAud(true)}><Lock size={14} />Quản lý module của tài liệu</button>}</span>}
              </div>)
          })()}
          {m.summary && <p className="m-0 font-semibold">{m.summary}</p>}
          <div className="whitespace-pre-wrap leading-relaxed rounded-lg border border-line p-3 bg-card">{m.content}</div>
          <div className="rounded-lg bg-brand-50 p-3 flex flex-col gap-1">
            <div className="text-xs font-bold text-muted">Nguồn</div>
            {m.source.item_id ? <Link className="font-bold text-brand-fg-strong hover:underline" to={`/items/${m.source.item_id}`}>{readable(m.source.title)}</Link> : <b className="text-brand-fg-strong">{readable(m.source.title)}</b>}
            <div className="text-xs text-muted">{[m.source.filename && `Tệp ${m.source.filename}`, m.source.heading_path && `Mục ${m.source.heading_path}`, m.source.page_start && `Trang ${m.source.page_start}`, m.source.tier_label].filter(Boolean).join(' · ')}</div>
            {m.source.outdated && <div className="text-xs font-semibold text-amber-700">Tài liệu gốc đã có bản mới hơn khi module được tạo.</div>}
          </div>
          {/* Liên quan: các module được liên kết với module này (trường links của máy chủ). Chưa có trường thì không hiện khu này. */}
          {Array.isArray(m.links) && (
            <div className="flex flex-col gap-1.5" aria-label="Liên quan">
              <div className="text-xs font-bold text-muted inline-flex items-center gap-1"><Link2 size={13} />Liên quan</div>
              {m.links.length === 0 ? <div className="text-xs text-muted">Chưa có module liên quan.</div> : (
                <ul className="m-0 p-0 list-none grid gap-1.5 sm:grid-cols-2">
                  {m.links.map(linkOf).map((l, i) => (
                    <li key={`${l.id}-${i}`}>
                      <button type="button" disabled={!l.id} className="mk-link" onClick={() => l.id && onOpen(l.id)}>
                        <b>{l.title}</b>
                        <span>{[l.kind, l.note].filter(Boolean).join(' · ')}</span>
                      </button>
                    </li>))}
                </ul>)}
            </div>)}
          {(m.uses > 0 || m.helpful + m.unhelpful > 0) && <div className="text-xs text-muted">Được trợ lý dùng {m.uses} lần · {m.helpful} hữu ích, {m.unhelpful} chưa hữu ích · điểm tin cậy {m.trust}/100</div>}
          {m.flag && <div className="rounded-lg bg-amber-50 p-3 text-sm"><b>Cần xem lại:</b> {m.flag_note || 'Agent kiểm định đã gắn cờ module này.'}</div>}
          {curate && <div className="flex flex-wrap gap-2">
            {m.status === 'pending' && <button className="btn sm" disabled={busy} onClick={confirm}><BadgeCheck size={14} />Xác nhận module</button>}
            {m.flag && <button className="btn outline sm" disabled={busy} onClick={() => void save({ clear_flag: true }, 'Đã bỏ cờ')}>Đã xem, bỏ cờ</button>}
            <button className="btn outline sm" onClick={() => setEdit({ title: m.title, summary: m.summary || '', content: m.content || '', kind: m.kind, collection_id: m.collection_id })}><Pencil size={14} />Sửa hoặc chuyển kho</button>
            <button className="btn ghost sm" disabled={busy} onClick={() => void save({ status: m.status === 'hidden' ? 'active' : 'hidden' }, m.status === 'hidden' ? 'Đã hiện lại module' : 'Đã ẩn module')}><EyeOff size={14} />{m.status === 'hidden' ? 'Hiện lại' : 'Ẩn khỏi trợ lý'}</button>
          </div>}
        </div>)}
      {modAud && m?.source.item_id && <ModuleAudiencePanel itemId={m.source.item_id} onClose={() => setModAud(false)} onChanged={() => { void reload(); onChanged() }} />}
      {itemAud && m?.source.item_id && <ItemAudienceDialog itemId={m.source.item_id} onClose={() => setItemAud(false)} onSaved={() => { void spaces.reload(); onChanged() }} />}
      {aud && m?.space_id && <AudienceDialog spaceId={m.space_id} onClose={() => setAud(false)} onSaved={() => { void spaces.reload(); onChanged() }} />}
    </Modal>)
}

function CollectionForm({ c, onClose, onDone }: { c: KCollection | null; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(c?.name || '')
  const [desc, setDesc] = useState(c?.description || '')
  const [scope, setScope] = useState<Scope | ''>(c?.scope || '')
  const { busy, run } = useBusy()
  async function save() {
    const changeScope = Boolean(c && scope && scope !== c.scope)
    if (changeScope && !(await confirmDialog('Đổi kho tổng của kho này?', `Kho và các module trong kho sẽ chuyển sang ${SCOPE_LABEL[scope as Scope]}. Câu hỏi sẽ tìm theo kho tổng mới.`, { okText: 'Đổi kho tổng' }))) return
    const body = { name: name.trim(), description: desc.trim() || null, ...(c?.status === 'proposed' ? { status: 'active' } : {}), ...(changeScope ? { scope } : {}) }
    const r = await run(() => (c ? patch(`/knowledge-modules/collections/${c.id}`, body) : post('/knowledge-modules/collections', body)), c ? 'Đã lưu kho' : 'Đã tạo kho')
    if (r) { onDone(); onClose() }
  }
  return (
    <Modal title={c ? (c.status === 'proposed' ? 'Xác nhận kho AI đề xuất' : 'Sửa kho') : 'Tạo kho kiến thức'} size="sm" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || name.trim().length < 3} onClick={() => void save()}>{c?.status === 'proposed' ? 'Xác nhận kho' : 'Lưu'}</button></>}>
      <div className="grid gap-3">
        <Field label="Tên kho"><input className="input" autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Kho này chứa kiến thức gì" hint="Trợ lý đọc mô tả này để biết nên tìm ở đâu."><textarea className="textarea" rows={3} maxLength={600} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        {c && <Field label="Kho tổng" hint="Quy trình, Nghiệp vụ hoặc Tài liệu văn bản. Đổi sẽ chuyển cả module trong kho."><select className="select" value={scope} onChange={(e) => setScope(e.target.value as Scope | '')}>{!c.scope && <option value="">Chưa phân</option>}{SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}</select></Field>}
      </div>
    </Modal>)
}

interface MergePlan { applied: boolean; before: number; after: number; merges: { from: { id: number; name: string; modules: number }; into: { id: number; name: string }; reason: string }[] }

/** Gộp các kho AI đề xuất bị trùng chủ đề: xem trước danh sách gộp, bấm xác nhận mới ghi. Kho người tạo/đã xác nhận không bị gộp đi. */
function ConsolidateModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [plan, setPlan] = useState<MergePlan | null>(null)
  const [failed, setFailed] = useState(false)
  const { busy, run } = useBusy()
  useEffect(() => {
    let live = true
    void run(() => post<MergePlan>('/knowledge-modules/collections/consolidate', {})).then((r) => { if (!live) return; if (r) setPlan(r); else setFailed(true) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  async function apply() {
    const r = await run(() => post<MergePlan>('/knowledge-modules/collections/consolidate', { apply: true }))
    if (r) { toast.ok(r.applied ? `Đã gộp ${r.merges.length} kho, còn ${r.after} kho` : 'Không có kho nào cần gộp'); onDone(); onClose() }
  }
  return (
    <Modal title="Gộp kho trùng chủ đề" size="md" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Đóng</button>{plan && plan.merges.length > 0 && <button className="btn" disabled={busy} onClick={() => void apply()}><GitMerge size={16} />Gộp {plan.merges.length} kho</button>}</>}>
      {!plan ? (failed ? <p className="text-sm">Chưa lập được danh sách gộp. Hãy thử lại sau.</p> : <Loading />) : !plan.merges.length ? <p className="text-sm">Không có kho nào trùng chủ đề. Hiện có {plan.before} kho.</p> : (
        <div className="grid gap-2 text-sm">
          <p>Hệ thống so tên kho và nội dung các module bên trong. Gộp xong còn <b>{plan.after}</b> kho thay vì {plan.before}. Chỉ gộp kho AI đề xuất chưa ai xác nhận; module được chuyển sang kho đích, không mất module nào.</p>
          <ul className="grid gap-1.5">
            {plan.merges.map((m) => (
              <li key={m.from.id} className="card !p-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{m.from.name} <span className="text-muted">({m.from.modules} module)</span></span>
                <span aria-hidden>→</span><b>{m.into.name}</b>
                <span className="text-muted text-xs w-full">{m.reason}</span>
              </li>))}
          </ul>
        </div>)}
    </Modal>)
}

export default function KnowledgeModules() {
  const role = useAuth((s) => s.user?.role)
  const curate = can(role, 'moderate')
  const admin = can(role, 'admin')
  const [params, setParams] = useSearchParams()
  const itemId = Number(params.get('item')) || null
  const [col, setCol] = useState<number>(ALL)
  const [tabSel, setTabSel] = useState<Scope | null>(null)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<ModuleKind | ''>('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<number | null>(null)
  const [form, setForm] = useState<KCollection | null | 'new'>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [merging, setMerging] = useState(false)
  const { busy, run } = useBusy()
  const cols = useGet<KCollections>('/knowledge-modules/collections')
  // Máy chủ báo chưa mở ở cấp độ này (403 not_released): hạ cấp độ ở máy này để thanh bên bỏ mục và trang hiện thông báo "chưa mở" thay vì trống
  useEffect(() => { if (cols.error?.status === 403 && cols.error.code === 'not_released') useReleaseStage.getState().setStageLocal(2) }, [cols.error])
  const status = useGet<{ remaining: number }>(curate ? '/knowledge-modules/status' : null)
  // 3 tab kho tổng: mặc định tab có nhiều module nhất
  const sc = cols.data?.scopes
  const bizSets = useBusinessSets()
  const tab: Scope | null = tabSel ?? (sc ? [...SCOPES].sort((a, b) => sc[b].modules - sc[a].modules)[0] : null)
  const list = useGet<ModuleList>(tab ? '/knowledge-modules' : null, { scope: tab || undefined, collection_id: col === ALL ? undefined : col, q: q.trim() || undefined, kind: kind || undefined, item_id: itemId || undefined, include_hidden: curate || undefined, page, limit: 20 })
  const allCollections = cols.data?.collections || []
  const collections = allCollections.filter((c) => (c.scope || 'document') === tab)
  const current = collections.find((c) => c.id === col)
  const [cq, setCq] = useState('')
  const [onlyProposed, setOnlyProposed] = useState(false) // bấm ô "Kho kiến thức": chỉ hiện kho AI đề xuất chờ xác nhận
  const listRef = useRef<HTMLDivElement>(null)
  const goList = () => setTimeout(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30)
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
  const proposedCount = collections.filter((c) => c.status === 'proposed').length
  const shownCols = (onlyProposed ? collections.filter((c) => c.status === 'proposed') : collections).filter((c) => !cq.trim() || fold(c.name).includes(fold(cq.trim())))
  const refresh = () => { void cols.reload(); void list.reload(); void status.reload() }
  const choose = (id: number) => { setCol(id); setPage(1); setPicked([]) }
  const chooseTab = (s: Scope) => { setTabSel(s); setCol(ALL); setPage(1); setPicked([]); setCq(''); setKind(''); setQ(''); setOnlyProposed(false) }
  // Bốn ô số ở đầu trang: bấm vào là mở đúng danh sách (hoặc việc) ứng với con số
  const showProposed = () => { setOnlyProposed(true); setCol(ALL); setPage(1); goList() }
  const showAllModules = () => { setOnlyProposed(false); setCol(ALL); setQ(''); setKind(''); setPage(1); goList() }
  const showUncategorized = () => { setOnlyProposed(false); choose(NONE); goList() }
  async function askBackfill() {
    if (!admin) { toast.info('Chỉ quản trị viên chạy được việc chia tài liệu cũ.'); return }
    if (!remaining) { toast.info('Không còn tài liệu cũ nào cần chia.'); return }
    if (await confirmDialog('Chia tài liệu cũ', `Còn ${remaining} tài liệu cũ chưa chia thành module. Chia tiếp 10 tài liệu (chạy nền, có tốn lượt AI)?`, { okText: 'Chia 10 tài liệu' })) void backfill()
  }

  const pickedMods = (list.data?.modules || []).filter((m) => picked.includes(m.id))
  const sameDoc = pickedMods.length >= 2 && new Set(pickedMods.map((m) => m.source.item_id)).size === 1
  async function merge() {
    const [into, ...rest] = pickedMods.map((m) => m.id)
    const r = await run(() => post('/knowledge-modules/merge', { into, ids: rest }), `Đã gộp ${rest.length + 1} module`)
    if (r) { setPicked([]); refresh() }
  }
  async function backfill() {
    const r = await run(() => post<{ scheduled: number; remaining: number }>('/knowledge-modules/backfill', { limit: 10 }))
    if (r) { toast.ok(r.scheduled ? `Đã xếp ${r.scheduled} tài liệu cũ để AI chia, còn ${r.remaining} tài liệu` : 'Không còn tài liệu cũ nào cần chia'); refresh() }
  }

  const remaining = status.data?.remaining
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Module kiến thức"
        subtitle="AI chia tài liệu thành các phần nhỏ, xếp theo chủ đề để trợ lý tìm đúng chỗ."
        actions={curate ? <>
          {collections.length > 1 && <button className="btn outline" onClick={() => setMerging(true)} title="Gộp các kho AI đề xuất bị trùng chủ đề"><GitMerge size={16} />Gộp kho trùng</button>}
          {admin ? <button className="btn" disabled={busy || remaining === 0} onClick={() => void backfill()} title="Mỗi lần 10 tài liệu, chạy nền"><RefreshCw size={16} />Chia tài liệu cũ</button>
            : <button className="btn outline" onClick={() => setForm('new')}><Plus size={16} />Tạo kho</button>}
        </> : undefined} />
      {merging && <ConsolidateModal onClose={() => setMerging(false)} onDone={refresh} />}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Kho kiến thức" value={allCollections.length} icon={<Boxes size={17} />} hint={proposedCount ? `${proposedCount} kho AI đề xuất chờ xác nhận` : undefined}
          onClick={proposedCount ? showProposed : showAllModules} action={proposedCount ? (curate ? 'Xác nhận' : 'Xem') : 'Xem'} />
        <Stat label="Module" value={cols.data?.total_modules ?? '—'} onClick={showAllModules} action="Xem" />
        <Stat label="Chờ xếp kho" value={cols.data?.uncategorized ?? '—'} onClick={showUncategorized} disabled={!cols.data?.uncategorized} action={curate ? 'Xếp kho' : 'Xem'} />
        {curate && <Stat label="Tài liệu cũ chưa chia" value={remaining ?? '—'} onClick={() => void askBackfill()} disabled={busy || remaining === 0} action={admin ? 'Chia tiếp' : 'Xem'} />}
      </div>
      <ErrorBox error={cols.error} onRetry={cols.reload} />
      {/* 3 kho tổng: mỗi tab kèm số kho và số module */}
      <div role="tablist" aria-label="Kho tổng" className="grid grid-cols-3 gap-2">
        {SCOPES.map((s) => (
          <button key={s} role="tab" aria-selected={tab === s} type="button" onClick={() => chooseTab(s)}
            className={clsx('min-h-[56px] rounded-xl border px-2 py-2 text-center flex flex-col items-center justify-center leading-tight transition-colors', tab === s ? 'border-brand-400 bg-brand-50 text-brand-fg-strong' : 'border-line bg-card hover:bg-brand-50')}>
            <b className="text-sm">{SCOPE_LABEL[s]}</b>
            <span className="text-xs text-muted">{!sc ? '…' : s === 'business' ? `${bizSets.rows.length} bộ số liệu` : `${sc[s].collections} kho · ${sc[s].modules} module`}</span>
          </button>))}
      </div>
      {itemId && <div className="card !p-3 flex flex-wrap items-center gap-3 text-sm"><span className="flex-1">Đang xem module của một tài liệu.</span><button className="btn outline sm" onClick={() => { params.delete('item'); setParams(params) }}>Xem tất cả</button></div>}

      {onlyProposed && <div className="card !p-3 flex flex-wrap items-center gap-3 text-sm"><span className="flex-1">Đang xem <b>{proposedCount}</b> kho AI đề xuất chờ xác nhận{curate ? '. Chọn từng kho rồi bấm "Xác nhận kho".' : '.'}</span><button className="btn outline sm" onClick={() => setOnlyProposed(false)}>Xem tất cả kho</button></div>}
      <div ref={listRef} className="grid md:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start scroll-mt-4">
        <div className="card !p-2 hidden md:flex flex-col gap-1">
          {collections.length > 12 && <SearchBox className="mb-1" value={cq} onChange={setCq} placeholder="Tìm kho…" />}
          {collections.some((c) => c.status === 'proposed') && <div className="px-3 text-[11px] text-muted inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden />AI đề xuất, chờ xác nhận</div>}
          <div className="flex flex-col gap-1 max-h-[calc(100vh-330px)] min-h-[220px] overflow-y-auto">
          <CollectionButton active={col === ALL} name={`Tất cả kho ${tab ? SCOPE_LABEL[tab].toLowerCase() : ''}`.trim()} count={tab === 'business' ? bizSets.rows.length : tab && sc ? sc[tab].modules : 0} onClick={() => choose(ALL)} />
          {shownCols.map((c) => <CollectionButton key={c.id} active={col === c.id} name={c.name} count={c.modules} proposed={c.status === 'proposed'} onClick={() => choose(c.id)} />)}
          {cq.trim() && shownCols.length === 0 && <div className="px-3 py-2 text-sm text-muted">Không có kho nào khớp</div>}
          {(cols.data?.uncategorized ?? 0) > 0 && <CollectionButton active={col === NONE} name="Chờ xếp kho" count={cols.data!.uncategorized} onClick={() => choose(NONE)} />}
          </div>
          {admin && <button className="btn ghost sm mt-1 min-h-[44px]" onClick={() => setForm('new')}><Plus size={14} />Tạo kho</button>}
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          <div className="card !p-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px] md:grid-cols-[minmax(0,1fr)_180px] max-sm:[&_select]:!h-11 max-sm:[&_input]:!h-11">
            <select className="select md:hidden sm:col-span-2" aria-label="Kho" value={col} onChange={(e) => choose(Number(e.target.value))}>
              <option value={ALL}>{tab ? `Tất cả kho ${SCOPE_LABEL[tab].toLowerCase()}` : 'Tất cả kho'}</option>{shownCols.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.modules})</option>)}<option value={NONE}>Chờ xếp kho</option>
            </select>
            <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Tìm theo chủ đề, ví dụ: rã đông, nhiệt độ kho" />
            <select className="select" aria-label="Loại kiến thức" value={kind} onChange={(e) => { setKind(e.target.value as ModuleKind | ''); setPage(1) }}>
              <option value="">Mọi loại</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
            <div className="mk-chips sm:col-span-2" role="group" aria-label="Lọc nhanh theo loại">
              {(['', ...KINDS] as (ModuleKind | '')[]).map((k) => (
                <button key={k || 'all'} type="button" className={clsx('mk-chip', kind === k && 'on')} aria-pressed={kind === k} onClick={() => { setKind(k); setPage(1) }}>{k ? KIND_LABEL[k] : 'Tất cả loại'}</button>))}
            </div>
          </div>

          {tab === 'business' && <BusinessList />}
          {col === ALL && !itemId && !q.trim() && collections.some((c) => c.modules > 0) && (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Các kho">
              {[...collections].filter((c) => c.modules > 0).sort((a, b) => b.modules - a.modules).slice(0, 6).map((c) => (
                <button key={c.id} type="button" onClick={() => choose(c.id)} className="card !p-3 text-left flex flex-col gap-1 min-h-[44px] hover:border-brand-300">
                  <span className="flex items-center gap-2"><b className="flex-1 min-w-0 truncate text-brand-fg-strong">{c.name}</b><span className="font-mono text-xs text-muted shrink-0">{c.modules} module</span></span>
                  {c.card?.keywords?.length ? <span className="text-xs text-muted line-clamp-2">{c.card.keywords.slice(0, 6).join(' · ')}</span> : null}
                </button>))}
            </div>)}

          {current && <div className="card !p-3 flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-[200px]"><div className="font-bold">{current.name} {current.status === 'proposed' && <Pill sm tone="warn">AI đề xuất, chờ xác nhận</Pill>}</div>
              <div className="text-sm text-muted">{current.description || 'Chưa có mô tả. Mô tả giúp trợ lý biết nên tìm ở kho này.'}</div>
              {current.card?.keywords?.length ? <div className="mt-1 flex flex-wrap gap-1">{current.card.keywords.slice(0, 10).map((k) => <Pill key={k} sm tone="gray">{k}</Pill>)}</div> : null}</div>
            {curate && <button className={clsx('btn sm', current.status === 'proposed' ? '' : 'outline')} onClick={() => setForm(current)}>{current.status === 'proposed' ? 'Xác nhận kho' : 'Sửa kho'}</button>}
          </div>}

          {current?.memory?.summary && <div className="card !p-3 flex flex-col gap-2 text-sm">
            <div className="text-xs font-bold text-muted">Trợ lý nhớ gì về kho này</div>
            <p className="m-0">{current.memory.summary}</p>
            {current.memory.glossary.length > 0 && <div className="text-muted"><b>Thuật ngữ:</b> {current.memory.glossary.slice(0, 6).map((g) => `${g.term}: ${g.meaning}`).join(' · ')}</div>}
          </div>}

          {curate && picked.length > 0 && <div className="card !p-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="flex-1">Đã chọn {picked.length} module.{!sameDoc && picked.length >= 2 ? ' Chỉ gộp được module của cùng một tài liệu.' : ''}</span>
            <button className="btn ghost sm" onClick={() => setPicked([])}>Bỏ chọn</button>
            <button className="btn sm" disabled={!sameDoc || busy} onClick={() => void merge()}><GitMerge size={14} />Gộp thành một</button>
          </div>}

          <ErrorBox error={list.error} onRetry={list.reload} />
          {list.loading && !list.data ? <Loading /> : list.error && !list.data ? null : !list.data?.modules.length ? (
            <div className="card"><Empty icon={<Boxes size={36} strokeWidth={1.4} />} text={q || kind ? 'Không có module khớp bộ lọc' : 'Chưa có module nào. Tài liệu được xuất bản sẽ được AI chia dần khi AI hoạt động.'} /></div>
          ) : (
            <div className="flex flex-col gap-2">
              {list.data.modules.map((m) => (
                <div key={m.id} className={clsx('card !p-3 flex gap-3 items-start mk-card', m.status === 'hidden' && 'opacity-60', m.flag ? 'is-flag' : m.status === 'pending' ? 'is-pending' : '')}>
                  {curate && <label className="shrink-0 -m-2 w-11 h-11 flex items-center justify-center cursor-pointer"><input type="checkbox" className="w-5 h-5" aria-label={`Chọn ${m.title}`} checked={picked.includes(m.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, m.id] : picked.filter((x) => x !== m.id))} /></label>}
                  <button className="flex-1 min-w-0 text-left min-h-[44px] flex flex-col gap-1" onClick={() => setOpen(m.id)}>
                    <div className="flex flex-wrap items-center gap-2"><b className="text-brand-fg-strong">{readable(m.title, m.summary)}</b><Pill sm tone="soft">{m.kind_label}</Pill>{m.status === 'hidden' && <Pill sm tone="warn">Đang ẩn</Pill>}{m.status === 'pending' && <Pill sm tone="warn">Chờ xác nhận</Pill>}{m.verified && <Pill sm tone="ok"><BadgeCheck size={11} />Đã xác minh</Pill>}{m.flag && <Pill sm tone="bad"><Flag size={11} />Cần xem lại</Pill>}</div>
                    {m.summary && <div className="text-sm text-muted line-clamp-2">{m.summary}</div>}
                    <div className="text-xs text-muted truncate">{m.source.item_id ? 'Từ' : 'Nguồn'}: {readable(m.source.title)}{m.source.outdated ? ' · tài liệu đã có bản mới' : ''}</div>
                  </button>
                </div>))}
            </div>)}
          {list.data && list.data.total > list.data.limit && <Pager page={page} pages={Math.ceil(list.data.total / list.data.limit)} total={list.data.total} onPage={setPage} />}
        </div>
      </div>

      {open !== null && <ModuleDetail key={open} id={open} collections={collections} curate={curate} onClose={() => setOpen(null)} onChanged={refresh} onOpen={setOpen} />}
      {form && <CollectionForm c={form === 'new' ? null : form} onClose={() => setForm(null)} onDone={refresh} />}
    </div>)
}
