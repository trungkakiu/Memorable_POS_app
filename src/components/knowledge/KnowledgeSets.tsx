// Bộ tri thức (chỉ Quản trị viên): đặt tên một nhóm kho / lĩnh vực / thư mục / tài liệu lẻ rồi cho trợ lý dùng cả bộ một lần.
// Đúng MỘT bộ đang dùng. Bộ "Toàn bộ kho" là mặc định (trợ lý dùng mọi tài liệu, như trước). Đổi bộ có hiệu lực ngay cho mọi người.
// Máy chủ: /ai-scope/sets (xem routes/aiScope.js).
import { useMemo, useState } from 'react'
import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { ApiError, del, get, post, put, useGet } from '../../lib/api'
import { useAuth } from '../../store/auth'
import { confirmDialog, toast } from '../../store/ui'
import { num } from '../../lib/format'
import { Modal, MoreMenu } from '../ui'
import { KHO_LIST } from './kho'
import Switch from './Switch'
import type { KnowledgeSetRow } from '../../lib/aiScope'

type Member = { kind: 'kho' | 'space' | 'folder' | 'item'; ref: string; label?: string }
const key = (m: Member) => `${m.kind}:${m.ref}`
interface TreeResp { spaces: { id: number; name: string }[]; folders: { id: number; space_id: number; parent_id: number | null; name: string }[] }

export default function KnowledgeSets({ onBack, onChanged }: { onBack: () => void; onChanged?: () => void }) {
  const list = useGet<{ sets: KnowledgeSetRow[] }>('/ai-scope/sets')
  const [edit, setEdit] = useState<{ id: number | null; name: string; description: string; members: Member[] } | null>(null)
  const sets = list.data?.sets ?? []
  const reload = () => { void list.reload(); onChanged?.() }

  const use = async (s: KnowledgeSetRow) => {
    try {
      const d = await post<{ gained: number; lost: number; usable_after: number }>(`/ai-scope/sets/${s.id}/activate`, { dry_run: true })
      const msg = `Trợ lý sẽ chuyển sang bộ "${s.name}": thêm ${num(d.gained)} tài liệu, bớt ${num(d.lost)} tài liệu (sau đó trợ lý dùng ${num(d.usable_after)} tài liệu). Đổi ngay cho mọi người. Nhân viên vẫn xem được mọi tài liệu như thường.`
      if (!(await confirmDialog('Dùng bộ này cho trợ lý?', msg, { okText: 'Dùng bộ này' }))) return
      await post(`/ai-scope/sets/${s.id}/activate`, {})
      toast.ok(`Trợ lý đang dùng bộ "${s.name}".`)
      reload()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) }
  }
  const dup = async (s: KnowledgeSetRow) => { try { await post(`/ai-scope/sets/${s.id}/duplicate`, {}); toast.ok('Đã nhân bản.'); reload() } catch (e) { toast.error(e instanceof ApiError ? e.message : e) } }
  const remove = async (s: KnowledgeSetRow) => {
    if (!(await confirmDialog('Xóa bộ này?', `Xóa bộ "${s.name}". Tài liệu không bị xóa, chỉ mất bộ.`, { okText: 'Xóa bộ', danger: true }))) return
    try { await del(`/ai-scope/sets/${s.id}`); toast.ok('Đã xóa bộ.'); reload() } catch (e) { toast.error(e instanceof ApiError ? e.message : e) }
  }

  return (
    <div className="ksr">
      <div className="ksr-head">
        <div><h2>Bộ tri thức</h2><p>Chọn tài liệu nào trợ lý được dùng. Chỉ một bộ đang dùng; nhân viên vẫn xem được mọi tài liệu.</p></div>
        <div className="ksr-head-act"><button type="button" className="btn outline" onClick={onBack}>Về kho</button><button type="button" className="btn" onClick={() => setEdit({ id: null, name: '', description: '', members: [] })}><Plus size={16} aria-hidden />Tạo bộ</button></div>
      </div>
      <div className="ksr-list" role="list">
        {list.loading && !list.data && <div className="ksr-empty">Đang tải…</div>}
        {sets.map((s) => (
          <div key={s.id} role="listitem" className={`ksr-row${s.is_active ? ' on' : ''}`}>
            <div className="ksr-main">
              <b>{s.name}{s.is_active && <span className="ksr-tag">Đang dùng</span>}</b>
              <small>{s.is_all ? 'Mọi tài liệu (mặc định)' : s.description || (s.members.length ? `${s.members.length} thành phần: ${s.members.slice(0, 3).map((m) => m.label).join(', ')}${s.members.length > 3 ? '…' : ''}` : 'Chưa chọn gì')}</small>
            </div>
            <div className="ksr-n"><b>{num(s.docs)}</b><small>tài liệu</small></div>
            <div className="ksr-act">
              <label className="bk-ai" title={s.is_active ? 'Đang dùng. Muốn đổi, hãy bật công tắc ở một bộ khác.' : 'Bật để trợ lý dùng bộ này thay bộ đang dùng'}>Trợ lý dùng<Switch checked={s.is_active} disabled={s.is_active} label={`Trợ lý dùng bộ ${s.name}`} onChange={() => void use(s)} /></label>
              {!s.is_all && <button type="button" className="btn outline" onClick={() => setEdit({ id: s.id, name: s.name, description: s.description, members: s.members.map((m) => ({ kind: m.kind, ref: m.ref, label: m.label })) })}><Pencil size={15} aria-hidden />Sửa</button>}
              <MoreMenu label="" triggerClass="btn outline icon" items={[
                { label: 'Nhân bản', icon: <Copy size={15} />, onClick: () => void dup(s) },
                { label: 'Xóa bộ', icon: <Trash2 size={15} />, danger: true, hidden: s.is_all || s.is_active, onClick: () => void remove(s) },
              ]} />
            </div>
          </div>))}
      </div>
      {edit && <SetEditor init={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
    </div>)
}

function SetEditor({ init, onClose, onSaved }: { init: { id: number | null; name: string; description: string; members: Member[] }; onClose: () => void; onSaved: () => void }) {
  const { spaces } = useAuth()
  const tree = useGet<TreeResp>('/drive/tree')
  const [name, setName] = useState(init.name)
  const [desc, setDesc] = useState(init.description)
  const [picked, setPicked] = useState<Map<string, Member>>(new Map(init.members.map((m) => [key(m), m])))
  const [fq, setFq] = useState('')
  const [iq, setIq] = useState('')
  const [found, setFound] = useState<{ id: number; title: string }[]>([])
  const [busy, setBusy] = useState(false)
  const toggle = (m: Member) => setPicked((p) => { const n = new Map(p); if (n.has(key(m))) n.delete(key(m)); else n.set(key(m), m); return n })
  const has = (m: Member) => picked.has(key(m))
  const folders = useMemo(() => {
    const t = tree.data
    if (!t) return []
    const sp = new Map(t.spaces.map((s) => [s.id, s.name]))
    const depth = (f: TreeResp['folders'][number]): number => { let d = 0; let p = f.parent_id; while (p) { d += 1; p = t.folders.find((x) => x.id === p)?.parent_id ?? null; if (d > 8) break } return d }
    return t.folders.map((f) => ({ ...f, depth: depth(f), space: sp.get(f.space_id) || '' })).filter((f) => !fq.trim() || `${f.name} ${f.space}`.toLowerCase().includes(fq.trim().toLowerCase()))
  }, [tree.data, fq])
  const search = async (q: string) => {
    setIq(q)
    if (q.trim().length < 2) { setFound([]); return }
    try { const r = await get<{ items: { id: number; title: string }[] }>('/items', { q: q.trim(), limit: 8 }); setFound(r.items) } catch { setFound([]) }
  }
  const itemLabels = useMemo(() => new Map(init.members.filter((m) => m.kind === 'item').map((m) => [m.ref, m.label || `Tài liệu #${m.ref}`])), [init])
  const save = async () => {
    setBusy(true)
    try {
      const body = { name: name.trim(), description: desc.trim(), members: [...picked.values()].map((m) => ({ kind: m.kind, ref: m.ref })) }
      if (init.id) await put(`/ai-scope/sets/${init.id}`, body); else await post('/ai-scope/sets', body)
      toast.ok(init.id ? 'Đã lưu bộ.' : 'Đã tạo bộ. Bấm "Dùng bộ này" khi muốn trợ lý dùng.')
      onSaved()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) } finally { setBusy(false) }
  }
  const items = [...picked.values()].filter((m) => m.kind === 'item')
  return (
    <Modal title={init.id ? 'Sửa bộ tri thức' : 'Tạo bộ tri thức'} size="lg" onClose={onClose}
      footer={<><span className="ksr-count">Đã chọn {picked.size}</span><button type="button" className="btn outline" onClick={onClose}>Hủy</button><button type="button" className="btn" disabled={busy || name.trim().length < 2} onClick={() => void save()}><Check size={16} aria-hidden />Lưu</button></>}>
      <div className="ksr-form">
        <label className="field"><span>Tên bộ</span><input className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Thử quy định 2026" autoFocus /></label>
        <label className="field"><span>Mô tả ngắn</span><input className="input" value={desc} maxLength={300} onChange={(e) => setDesc(e.target.value)} placeholder="Bộ này dùng để làm gì" /></label>
        <fieldset className="ksr-set"><legend>Kho</legend>
          {KHO_LIST.filter((k) => k.key !== 'all').map((k) => <label key={k.key} className={has({ kind: 'kho', ref: k.key }) ? 'on' : ''}><input type="checkbox" checked={has({ kind: 'kho', ref: k.key })} onChange={() => toggle({ kind: 'kho', ref: k.key })} />{k.label}</label>)}
        </fieldset>
        <fieldset className="ksr-set"><legend>Lĩnh vực</legend>
          {spaces.map((s) => <label key={s.id} className={has({ kind: 'space', ref: String(s.id) }) ? 'on' : ''}><input type="checkbox" checked={has({ kind: 'space', ref: String(s.id) })} onChange={() => toggle({ kind: 'space', ref: String(s.id) })} />{s.name}</label>)}
        </fieldset>
        <fieldset className="ksr-set col"><legend>Thư mục</legend>
          <input className="input" value={fq} onChange={(e) => setFq(e.target.value)} placeholder="Tìm thư mục…" aria-label="Tìm thư mục" />
          <div className="ksr-scroll">
            {tree.loading && !tree.data && <small>Đang tải…</small>}
            {folders.map((f) => <label key={f.id} style={{ paddingLeft: 8 + f.depth * 14 }} className={has({ kind: 'folder', ref: String(f.id) }) ? 'on' : ''}><input type="checkbox" checked={has({ kind: 'folder', ref: String(f.id) })} onChange={() => toggle({ kind: 'folder', ref: String(f.id) })} />{f.name}<small>{f.space}</small></label>)}
            {tree.data && !folders.length && <small>Không có thư mục nào.</small>}
          </div>
        </fieldset>
        <fieldset className="ksr-set col"><legend>Tài liệu lẻ</legend>
          <input className="input" value={iq} onChange={(e) => void search(e.target.value)} placeholder="Gõ tên tài liệu để thêm…" aria-label="Tìm tài liệu để thêm" />
          {found.length > 0 && <div className="ksr-scroll">{found.map((f) => <button type="button" key={f.id} className="ksr-add" onClick={() => { toggle({ kind: 'item', ref: String(f.id) }); itemLabels.set(String(f.id), f.title) }}>{has({ kind: 'item', ref: String(f.id) }) ? '✓ ' : '+ '}{f.title}</button>)}</div>}
          {items.length > 0 && <div className="ksr-chips">{items.map((m) => <button type="button" key={m.ref} onClick={() => toggle(m)} title="Bỏ tài liệu này">{itemLabels.get(m.ref) || `Tài liệu #${m.ref}`} ×</button>)}</div>}
        </fieldset>
      </div>
    </Modal>)
}
