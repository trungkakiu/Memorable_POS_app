// Soạn hoặc sửa lộ trình: tên, áp dụng cho ai, hạn, tự giao; các bước = tài liệu đã xuất bản (không Hạn chế), sắp thứ tự, bắt buộc, ghi chú.
// Câu hỏi kiểm tra soạn cho từng bước SAU khi lưu (cần mã bước).
import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { Field, Modal } from '../ui'
import { ApiError, get } from '../../lib/api'
import type { ItemRow } from '../../lib/types'
import { AUD_TEXT, createPath, ManagerStep, PathDetail, QuizQ, ROLE_TEXT, updatePath } from '../../lib/onboarding'
import { toast } from '../../store/ui'
import QuizEditor from './QuizEditor'

interface Draft { item_id: number; title: string; space?: string | null; note: string; required: boolean; step?: ManagerStep }

const toDrafts = (p?: PathDetail | null): Draft[] => (p?.steps || []).filter((s) => s.item).map((s) => ({ item_id: s.item!.id, title: s.item!.title, space: s.item!.space?.name, note: s.note || '', required: s.required, step: s }))

export default function PathEditor({ path, onClose, onSaved }: { path: PathDetail | null; onClose: () => void; onSaved: (p: PathDetail) => void }) {
  const [name, setName] = useState(path?.name || '')
  const [desc, setDesc] = useState(path?.description || '')
  const [roles, setRoles] = useState<string[]>(path?.roles || [])
  const [aud, setAud] = useState<'' | 'office' | 'field'>(path?.audience || '')
  const [dueDays, setDueDays] = useState(path?.due_days || 30)
  const [auto, setAuto] = useState(path ? path.auto_assign : false) // mặc định TẮT: chỉ tự giao khi người soạn chủ động bật
  const [active, setActive] = useState(path ? path.active : true)
  const [steps, setSteps] = useState<Draft[]>(toDrafts(path))
  const [saved, setSaved] = useState<PathDetail | null>(path)
  const [busy, setBusy] = useState(false)
  const [quizFor, setQuizFor] = useState<ManagerStep | null>(null)
  // Tìm tài liệu đã xuất bản để thêm bước
  const [q, setQ] = useState('')
  const [found, setFound] = useState<ItemRow[]>([])
  const [searching, setSearching] = useState(false)
  useEffect(() => {
    const k = q.trim()
    let alive = true
    setSearching(true)
    const t = setTimeout(() => {
      get<{ items: ItemRow[] }>('/items', { status: 'approved', limit: 12, ...(k ? { q: k } : { sort: 'updated' }) })
        .then((r) => alive && setFound(r.items || [])).catch(() => alive && setFound([])).finally(() => alive && setSearching(false))
    }, k ? 300 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [q])
  const chosen = useMemo(() => new Set(steps.map((s) => s.item_id)), [steps])
  const options = found.filter((it) => it.sensitivity_level !== 'restricted' && !chosen.has(it.id))

  const add = (it: ItemRow) => setSteps((l) => [...l, { item_id: it.id, title: it.title, space: it.space?.name, note: '', required: true }])
  const move = (i: number, d: -1 | 1) => setSteps((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n })
  const patchStep = (i: number, v: Partial<Draft>) => setSteps((l) => l.map((s, j) => (j === i ? { ...s, ...v } : s)))
  const toggleRole = (r: string) => setRoles((l) => (l.includes(r) ? l.filter((x) => x !== r) : [...l, r]))

  async function save(closeAfter: boolean) {
    if (name.trim().length < 3) { toast.warn('Đặt tên lộ trình (ít nhất 3 ký tự)'); return }
    if (!steps.length) { toast.warn('Thêm ít nhất một tài liệu'); return }
    setBusy(true)
    const body = {
      name: name.trim(), description: desc.trim() || null, roles: roles.length ? roles : null, audience: aud || null, due_days: dueDays, auto_assign: auto, active,
      steps: steps.map((s) => ({ item_id: s.item_id, required: s.required, ...(s.note.trim() ? { note: s.note.trim() } : {}) })),
    }
    try {
      const r = saved ? await updatePath(saved.id, body) : await createPath(body)
      setSaved(r); setSteps(toDrafts(r)); onSaved(r)
      toast.ok(saved ? 'Đã lưu lộ trình' : 'Đã tạo lộ trình. Có thể soạn câu hỏi kiểm tra cho từng bước.')
      if (closeAfter) onClose()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  const onQuizSaved = (stepId: number, quiz: QuizQ[] | null, source: string | null) => {
    setSteps((l) => l.map((s) => (s.step?.id === stepId ? { ...s, step: { ...s.step, quiz, quiz_source: source as ManagerStep['quiz_source'] } } : s)))
    if (saved) onSaved({ ...saved, steps: saved.steps.map((s) => (s.id === stepId ? { ...s, quiz, quiz_source: source as ManagerStep['quiz_source'] } : s)) })
  }

  return (
    <Modal size="lg" title={saved ? 'Sửa lộ trình' : 'Tạo lộ trình nhân viên mới'} onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Đóng</button><button className="btn" disabled={busy} onClick={() => void save(!!saved)}>{busy && <Loader2 size={16} className="animate-spin" />}{saved ? 'Lưu' : 'Tạo lộ trình'}</button></>}>
      <div className="ob-ed">
        <div className="ob-ed-grid">
          <Field label="Tên lộ trình" className="ob-span2"><input className="input" value={name} maxLength={150} placeholder="VD: Nhân viên kho mới" onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Mô tả ngắn" className="ob-span2"><input className="input" value={desc} maxLength={300} placeholder="Người mới cần đọc gì trong tháng đầu" onChange={(e) => setDesc(e.target.value)} /></Field>
          <Field label="Áp dụng cho vai trò" hint="Không chọn = mọi vai trò">
            <div className="ob-chips">{Object.entries(ROLE_TEXT).map(([k, v]) => <label key={k} className={clsx('ob-chip', roles.includes(k) && 'on')}><input type="checkbox" checked={roles.includes(k)} onChange={() => toggleRole(k)} />{v}</label>)}</div>
          </Field>
          <Field label="Khối làm việc">
            <select className="select" value={aud} onChange={(e) => setAud(e.target.value as '' | 'office' | 'field')}>
              <option value="">Mọi khối</option>{Object.entries(AUD_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Số ngày để học xong"><input className="input" type="number" min={1} max={365} value={dueDays} onChange={(e) => setDueDays(Math.max(1, Math.min(365, Number(e.target.value) || 30)))} /></Field>
          <div className="ob-ed-checks">
            <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Tự giao khi tạo tài khoản có vai trò, khối khớp</label>
            {saved && <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />Đang dùng</label>}
          </div>
        </div>

        <h4 className="ob-ed-h">Tài liệu cần đọc ({steps.length})</h4>
        {!steps.length && <p className="ob-line">Chưa có tài liệu. Tìm và thêm ở ô bên dưới, theo thứ tự nên đọc.</p>}
        <ol className="ob-ed-steps">
          {steps.map((s, i) => (
            <li key={s.item_id} className="ob-ed-step">
              <span className="ob-num">{i + 1}</span>
              <div className="ob-ed-main">
                <b className="truncate">{s.title}</b>
                <input className="input sm" value={s.note} maxLength={500} placeholder="Ghi chú cho người học (không bắt buộc)" onChange={(e) => patchStep(i, { note: e.target.value })} />
                <div className="ob-ed-meta">
                  <label className="check text-sm"><input type="checkbox" checked={s.required} onChange={(e) => patchStep(i, { required: e.target.checked })} />Bắt buộc</label>
                  {s.step ? <button className="btn ghost sm" onClick={() => setQuizFor(s.step!)}>{s.step.quiz ? `${s.step.quiz.length} câu hỏi kiểm tra` : 'Thêm câu hỏi kiểm tra'}</button>
                    : <small className="text-muted">Lưu lộ trình để thêm câu hỏi kiểm tra</small>}
                </div>
              </div>
              <div className="ob-ed-tools">
                <button className="icon-btn" aria-label="Lên" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                <button className="icon-btn" aria-label="Xuống" disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                <button className="icon-btn" aria-label="Bỏ tài liệu" onClick={() => setSteps((l) => l.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
              </div>
            </li>))}
        </ol>

        <div className="ob-ed-add">
          <label className="search-box"><Search size={16} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tài liệu đã duyệt để thêm…" aria-label="Tìm tài liệu" /></label>
          <ul className="ob-ed-found">
            {searching && !options.length && <li className="ob-line"><Loader2 size={15} className="animate-spin" />Đang tìm…</li>}
            {!searching && !options.length && <li className="ob-line">Không có tài liệu phù hợp. Tài liệu Hạn chế không đưa vào lộ trình.</li>}
            {options.slice(0, 8).map((it) => (
              <li key={it.id}><button type="button" onClick={() => add(it)}><Plus size={15} /><span className="truncate">{it.title}</span><small>{it.space?.name}</small></button></li>))}
          </ul>
        </div>
      </div>
      {quizFor && <QuizEditor step={quizFor} onClose={() => setQuizFor(null)} onSaved={(quiz, source) => onQuizSaved(quizFor.id, quiz, source)} />}
    </Modal>)
}
