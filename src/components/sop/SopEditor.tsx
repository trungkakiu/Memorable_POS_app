// Biểu mẫu nhập Quy trình theo 5 phần có số thứ tự + trình sửa bước + xem trước sơ đồ trực tiếp.
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ClipboardList, Clock, Gauge, GitBranch, Plus, Search, Trash2, TriangleAlert } from 'lucide-react'
import clsx from 'clsx'
import { get } from '../../lib/api'
import type { ItemRow } from '../../lib/types'
import SopFlow from './SopFlow'
import { SOP_ROLES, shortRole } from './sopModel'
import type { SopBranch, SopDetail, SopStep, SopTarget } from './sopModel'
import { Field } from '../ui'

interface Props { value: SopDetail; onChange: (d: SopDetail) => void; fromFile?: Set<string>; errors?: Set<string>; title?: string; onTitle?: (t: string) => void; extra?: React.ReactNode }

const lines = (s: string) => s.split('\n')
const targetValue = (t: SopTarget | undefined) => (t === undefined || t === null || t === '' ? '' : String(t))
const parseTarget = (v: string): SopTarget | undefined => (v === '' ? undefined : /^\d+$/.test(v) ? Number(v) : v)

/** Sắp xếp lại bước: `order` là số cũ theo thứ tự mới; đích nhảy của điểm kiểm tra và nhánh được đổi theo */
function reorder(d: SopDetail, order: number[]): SopDetail {
  const map = new Map<number, number>(); order.forEach((old, i) => map.set(old, i + 1))
  const fix = (t: SopTarget | undefined): SopTarget | undefined => (typeof t === 'number' ? map.get(t) : t)
  return {
    ...d,
    steps: order.map((old, i) => { const s = d.steps[old - 1]; return { ...s, no: i + 1, check: s.check ? { ...s.check, yes: fix(s.check.yes), no: fix(s.check.no) } : s.check } }),
    branches: d.branches.map((b) => ({ ...b, back_to: b.back_to ? map.get(b.back_to) : b.back_to })),
  }
}

export default function SopEditor({ value: d, onChange, fromFile, errors, title, onTitle, extra }: Props) {
  const up = (patch: Partial<SopDetail>) => onChange({ ...d, ...patch })
  const setStep = (i: number, patch: Partial<SopStep>) => up({ steps: d.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const err = (f: string) => (errors?.has(f) ? 'sop-err' : '')
  const [open, setOpen] = useState<Record<string, boolean>>({}) // phần phụ của từng bước đã mở: "<bước>-<phần>"
  const flip = (i: number, k: string) => setOpen((o) => ({ ...o, [`${i}-${k}`]: !o[`${i}-${k}`] }))
  const shown = (i: number, k: string, has: boolean) => has || !!open[`${i}-${k}`]

  const toggleRole = (key: string) => {
    const has = d.roles.some((r) => r.key === key)
    const roles = has ? d.roles.filter((r) => r.key !== key) : SOP_ROLES.filter((r) => r.key === key || d.roles.some((x) => x.key === r.key)).map((r) => ({ key: r.key, name: r.name }))
    // Vai đầu tiên được chọn thì gán luôn cho mọi bước chưa có người làm (đỡ phải bấm từng bước)
    up({ roles, steps: has ? d.steps.map((s) => (s.role === key ? { ...s, role: '' } : s)) : roles.length === 1 ? d.steps.map((s) => (s.role ? s : { ...s, role: key })) : d.steps })
  }
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir; if (j < 0 || j >= d.steps.length) return
    const order = d.steps.map((_, k) => k + 1); [order[i], order[j]] = [order[j], order[i]]
    onChange(reorder(d, order))
  }
  const removeStep = (i: number) => onChange(reorder(d, d.steps.map((_, k) => k + 1).filter((n) => n !== i + 1)))
  const newBranch = (i: number, side: 'yes' | 'no') => {
    let n = d.branches.length + 1; while (d.branches.some((b) => b.key === `R${n}`)) n += 1
    const key = `R${n}`
    const b: SopBranch = { key, title: 'Xử lý khi không đạt', how: '', back_to: i + 1 }
    onChange({ ...d, branches: [...d.branches, b], steps: d.steps.map((s, j) => (j === i && s.check ? { ...s, check: { ...s.check, [side]: key } } : s)) })
  }
  const targets = () => (
    <>
      <option value="end">Kết thúc</option>
      <optgroup label="Các bước">{d.steps.map((s, j) => <option key={j} value={j + 1}>Bước {j + 1}{s.title ? ` · ${s.title.slice(0, 28)}` : ''}</option>)}</optgroup>
      {d.branches.length > 0 && <optgroup label="Nhánh">{d.branches.map((b) => <option key={b.key} value={b.key}>{b.key} · {b.title || 'Xử lý'}</option>)}</optgroup>}
    </>)
  const Dot = ({ f }: { f: string }) => (fromFile?.has(f) ? <i className="sop-dot" title="Lấy từ tệp, hãy kiểm tra lại" aria-label="Lấy từ tệp" /> : null)
  const Plus1 = ({ i, k, Icon, label, has }: { i: number; k: string; Icon: typeof Plus; label: string; has: boolean }) => (
    <button type="button" className={clsx('sopg-ic', shown(i, k, has) && 'on')} aria-pressed={shown(i, k, has)} aria-label={label} title={label} onClick={() => flip(i, k)}><Icon size={17} /></button>)

  return (
    <div className="sopg sop-editor">
      <section className="sopg-blk" id="sop-block-general">
        <div className="sopg-h">Chung</div>
        <div className="sopg-b">
          <div className="sopg-row">
            <div className="sop-f"><label htmlFor="sop-field-title">Tên *</label>
              <input id="sop-field-title" className="input" value={title ?? ''} maxLength={255} placeholder="Quy trình sấy lá trà" onChange={(e) => onTitle?.(e.target.value)} /></div>
            <div className={clsx('sop-f', err('code'))}><label htmlFor="sop-field-code">Mã *<Dot f="code" /></label>
              <input id="sop-field-code" className="input" value={d.code} maxLength={50} placeholder="SOP-SX-101" onChange={(e) => up({ code: e.target.value.toUpperCase() })} /></div>
          </div>
          <div className={clsx('sop-f', err('purpose'))}><label htmlFor="sop-field-purpose">Mục đích *<Dot f="purpose" /></label>
            <textarea id="sop-field-purpose" className="textarea" rows={2} value={d.purpose} placeholder="Quy trình này để làm gì?" onChange={(e) => up({ purpose: e.target.value })} /></div>
          <div className={clsx('sop-f', err('scope'))}><label htmlFor="sop-field-scope">Phạm vi *<Dot f="scope" /></label>
            <input id="sop-field-scope" className="input" value={d.scope} placeholder="Khâu hoặc khu vực áp dụng" onChange={(e) => up({ scope: e.target.value })} /></div>
        </div>
      </section>

      <section className="sopg-blk" id="sop-field-roles">
        <div className="sopg-h">Vai trò *<Dot f="roles" /></div>
        <div className={clsx('sopg-b', err('roles'))}>
          <div className="sopg-chips" role="group" aria-label="Vai trò">
            {SOP_ROLES.map((r) => {
              const on = d.roles.some((x) => x.key === r.key)
              return <button key={r.key} type="button" aria-pressed={on} className={clsx('sopg-chip', on && 'on')} style={{ '--c': r.color } as React.CSSProperties} onClick={() => toggleRole(r.key)}><i aria-hidden />{shortRole(r.key, r.name)}</button>
            })}
          </div>
        </div>
      </section>

      <section className="sopg-blk" id="sop-field-steps">
        <div className="sopg-h">Các bước *<Dot f="steps" /></div>
        <div className={clsx('sopg-b', err('steps'))}>
          {d.steps.map((s, i) => (
            <div key={i} className="sopg-step">
              <div className="sopg-sh">
                <span className="sopg-no">{i + 1}</span>
                <input className="input" value={s.title} placeholder="Tên bước" onChange={(e) => setStep(i, { title: e.target.value })} aria-label={`Tên bước ${i + 1}`} />
                <button type="button" className="btn ghost icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Đưa bước lên"><ArrowUp size={16} /></button>
                <button type="button" className="btn ghost icon" disabled={i === d.steps.length - 1} onClick={() => move(i, 1)} aria-label="Đưa bước xuống"><ArrowDown size={16} /></button>
                <button type="button" className="btn ghost icon" disabled={d.steps.length <= 2} onClick={() => removeStep(i)} aria-label="Xóa bước"><Trash2 size={16} /></button>
              </div>
              <div className="sopg-chips" role="group" aria-label={`Người làm bước ${i + 1}`}>
                {d.roles.length === 0 && <span className="text-sm text-muted">Chọn vai trò ở trên</span>}
                {d.roles.map((r) => <button key={r.key} type="button" aria-pressed={s.role === r.key} className={clsx('sopg-chip', s.role === r.key && 'on')} style={{ '--c': SOP_ROLES.find((x) => x.key === r.key)?.color } as React.CSSProperties} onClick={() => setStep(i, { role: s.role === r.key ? '' : r.key })}><i aria-hidden />{shortRole(r.key, r.name)}</button>)}
              </div>
              <textarea className="textarea" rows={2} value={s.how} placeholder="Cách làm" onChange={(e) => setStep(i, { how: e.target.value })} aria-label={`Cách làm bước ${i + 1}`} />
              <div className="sopg-plus" role="group" aria-label="Thêm vào bước">
                <Plus1 i={i} k="params" Icon={Gauge} label="Thông số" has={!!s.params?.length} />
                <Plus1 i={i} k="check" Icon={GitBranch} label="Điểm kiểm tra" has={!!s.check} />
                <Plus1 i={i} k="warn" Icon={TriangleAlert} label="Cảnh báo" has={!!s.warning} />
                <Plus1 i={i} k="form" Icon={ClipboardList} label="Biểu mẫu" has={!!s.form} />
                <Plus1 i={i} k="min" Icon={Clock} label="Thời gian" has={s.minutes != null} />
              </div>
              {shown(i, 'params', !!s.params?.length) && (
                <div className="sopg-ext" id={i === 0 ? 'sop-field-params' : undefined}>
                  {(s.params || []).map((p, k) => (
                    <div key={k} className="sop-prow">
                      <input className="input" placeholder="Thông số" value={p.name} onChange={(e) => setStep(i, { params: s.params!.map((x, y) => (y === k ? { ...x, name: e.target.value } : x)) })} />
                      <input className="input" placeholder="Chuẩn" value={p.target || ''} onChange={(e) => setStep(i, { params: s.params!.map((x, y) => (y === k ? { ...x, target: e.target.value } : x)) })} />
                      <input className="input" placeholder="Đơn vị" value={p.unit || ''} onChange={(e) => setStep(i, { params: s.params!.map((x, y) => (y === k ? { ...x, unit: e.target.value } : x)) })} />
                      <input className="input" placeholder="Dung sai" value={p.tolerance || ''} onChange={(e) => setStep(i, { params: s.params!.map((x, y) => (y === k ? { ...x, tolerance: e.target.value } : x)) })} />
                      <button type="button" className="btn ghost icon" onClick={() => setStep(i, { params: s.params!.filter((_, y) => y !== k) })} aria-label="Xóa thông số"><Trash2 size={15} /></button>
                    </div>))}
                  <button type="button" className="btn outline sm w-fit" style={{ minHeight: 44 }} onClick={() => setStep(i, { params: [...(s.params || []), { name: '', target: '', unit: '', tolerance: '' }] })}><Plus size={13} />Thông số</button>
                </div>)}
              {shown(i, 'warn', !!s.warning) && <input className="input" placeholder="Cảnh báo an toàn" value={s.warning || ''} onChange={(e) => setStep(i, { warning: e.target.value })} />}
              {shown(i, 'form', !!s.form) && <input className="input" placeholder="Biểu mẫu" value={s.form || ''} onChange={(e) => setStep(i, { form: e.target.value })} />}
              {shown(i, 'min', s.minutes != null) && <input className="input" type="number" min={0} value={s.minutes ?? ''} placeholder="Phút" onChange={(e) => setStep(i, { minutes: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Thời gian (phút)" />}
              {shown(i, 'check', !!s.check) && (
                <div className="sopg-ext">
                  <label className="check text-sm"><input type="checkbox" checked={!!s.check} onChange={(e) => setStep(i, { check: e.target.checked ? { question: 'Đạt?', yes: i + 2 <= d.steps.length ? i + 2 : 'end', no: undefined } : null })} />Điểm kiểm tra</label>
                  {s.check && <>
                    <input className="input" value={s.check.question || ''} placeholder="Câu hỏi kiểm tra" onChange={(e) => setStep(i, { check: { ...s.check!, question: e.target.value } })} />
                    <div className="grid md:grid-cols-2 gap-3">
                      <label className="sop-sel ok"><span>Đạt →</span>
                        <select className="select" value={targetValue(s.check.yes)} onChange={(e) => e.target.value === '__new' ? newBranch(i, 'yes') : setStep(i, { check: { ...s.check!, yes: parseTarget(e.target.value) } })}>
                          <option value="">Chọn</option>{targets()}<option value="__new">＋ Nhánh mới</option></select></label>
                      <label className="sop-sel no"><span>Không đạt →</span>
                        <select className="select" value={targetValue(s.check.no)} onChange={(e) => e.target.value === '__new' ? newBranch(i, 'no') : setStep(i, { check: { ...s.check!, no: parseTarget(e.target.value) } })}>
                          <option value="">Chọn</option>{targets()}<option value="__new">＋ Nhánh mới</option></select></label>
                    </div></>}
                </div>)}
            </div>))}
          <button type="button" className="btn outline w-fit" style={{ minHeight: 44 }} onClick={() => up({ steps: [...d.steps, { no: d.steps.length + 1, title: '', role: d.steps[d.steps.length - 1]?.role || '', how: '', params: [] }] })}><Plus size={15} />Bước</button>

          {d.branches.length > 0 && (
            <div className="sop-branches-edit">
              {d.branches.map((b) => (
                <div key={b.key} className="sop-branchedit">
                  <b>{b.key}</b>
                  <input className="input" value={b.title || ''} placeholder="Tên nhánh" onChange={(e) => up({ branches: d.branches.map((x) => (x.key === b.key ? { ...x, title: e.target.value } : x)) })} />
                  <input className="input" value={b.how || ''} placeholder="Cách xử lý" onChange={(e) => up({ branches: d.branches.map((x) => (x.key === b.key ? { ...x, how: e.target.value } : x)) })} />
                  <select className="select" value={b.back_to ?? ''} onChange={(e) => up({ branches: d.branches.map((x) => (x.key === b.key ? { ...x, back_to: e.target.value ? Number(e.target.value) : null } : x)) })} aria-label="Quay về bước">
                    <option value="">Kết thúc</option>{d.steps.map((_, j) => <option key={j} value={j + 1}>Về bước {j + 1}</option>)}</select>
                  <button type="button" className="btn ghost icon" aria-label="Xóa nhánh" onClick={() => up({ branches: d.branches.filter((x) => x.key !== b.key), steps: d.steps.map((s) => (s.check ? { ...s, check: { ...s.check, yes: s.check.yes === b.key ? undefined : s.check.yes, no: s.check.no === b.key ? undefined : s.check.no } } : s)) })}><Trash2 size={15} /></button>
                </div>))}
            </div>)}
        </div>
      </section>

      <section className="sopg-blk">
        <div className="sopg-h">Hoàn thành</div>
        <div className="sopg-b">
          <div className={clsx('sop-f', err('completion'))}><label htmlFor="sop-field-completion">Tiêu chí *<Dot f="completion" /></label>
            <textarea id="sop-field-completion" className="textarea" rows={2} value={d.completion} placeholder="Làm xong thế nào thì đạt?" onChange={(e) => up({ completion: e.target.value })} /></div>
          <div className="sop-f" id="sop-field-records"><label>Hồ sơ lưu<Dot f="records" /></label>
            {d.records.map((r, i) => (
              <div key={i} className="sop-prow two">
                <input className="input" value={r.name} placeholder="Tên hồ sơ" onChange={(e) => up({ records: d.records.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <input className="input" value={r.keep || ''} placeholder="Lưu bao lâu" onChange={(e) => up({ records: d.records.map((x, j) => (j === i ? { ...x, keep: e.target.value } : x)) })} />
                <button type="button" className="btn ghost icon" aria-label="Xóa hồ sơ" onClick={() => up({ records: d.records.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
              </div>))}
            <button type="button" className="btn outline sm w-fit" style={{ minHeight: 44 }} onClick={() => up({ records: [...d.records, { name: '', keep: '' }] })}><Plus size={13} />Hồ sơ</button>
          </div>
        </div>
      </section>

      <details className="sopg-blk" id="sop-field-more">
        <summary>Thêm ▾</summary>
        <div className="sopg-b">
          <div className="grid md:grid-cols-2 gap-3" id="sop-field-io">
            <Field label="Đầu vào"><textarea className="textarea" rows={3} value={d.inputs.join('\n')} placeholder="Mỗi dòng một mục" onChange={(e) => up({ inputs: lines(e.target.value) })} /></Field>
            <Field label="Đầu ra"><textarea className="textarea" rows={3} value={d.outputs.join('\n')} placeholder="Mỗi dòng một mục" onChange={(e) => up({ outputs: lines(e.target.value) })} /></Field>
          </div>
          <div className="sop-f"><label>Thuật ngữ</label>
            {d.definitions.map((x, i) => (
              <div key={i} className="sop-prow two">
                <input className="input" value={x.term} placeholder="Thuật ngữ" onChange={(e) => up({ definitions: d.definitions.map((y, j) => (j === i ? { ...y, term: e.target.value } : y)) })} />
                <input className="input" value={x.meaning} placeholder="Nghĩa" onChange={(e) => up({ definitions: d.definitions.map((y, j) => (j === i ? { ...y, meaning: e.target.value } : y)) })} />
                <button type="button" className="btn ghost icon" aria-label="Xóa thuật ngữ" onClick={() => up({ definitions: d.definitions.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
              </div>))}
            <button type="button" className="btn outline sm w-fit" style={{ minHeight: 44 }} onClick={() => up({ definitions: [...d.definitions, { term: '', meaning: '' }] })}><Plus size={13} />Thuật ngữ</button>
          </div>
          <div className="sop-f"><label>Tài liệu liên quan</label><RefPicker value={d.references} onChange={(references) => up({ references })} /></div>
          <div className="sop-f"><label htmlFor="sop-field-safety">An toàn<Dot f="safety" /></label>
            <textarea id="sop-field-safety" className="textarea" rows={2} value={d.safety} placeholder="Găng tay, khẩu trang…" onChange={(e) => up({ safety: e.target.value })} /></div>
        </div>
      </details>
      {extra}
    </div>)
}

function RefPicker({ value, onChange }: { value: SopDetail['references']; onChange: (v: SopDetail['references']) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ItemRow[]>([])
  const [open, setOpen] = useState(false)
  const tm = useRef<number>(0)
  useEffect(() => {
    window.clearTimeout(tm.current)
    if (q.trim().length < 2) { setHits([]); return }
    tm.current = window.setTimeout(() => { get<{ items: ItemRow[] }>('/items', { q: q.trim(), limit: 6 }).then((r) => setHits(r.items)).catch(() => setHits([])) }, 250)
    return () => window.clearTimeout(tm.current)
  }, [q])
  const add = (r: { item_id?: number; title: string }) => { if (!r.title.trim()) return; if (!value.some((x) => (r.item_id ? x.item_id === r.item_id : x.title === r.title))) onChange([...value, r]); setQ(''); setHits([]) }
  return (
    <div className="flex flex-col gap-2">
      {value.map((r, i) => (
        <div key={i} className="sop-ref"><span>{r.item_id ? '🔗 ' : ''}{r.title}</span><button type="button" className="btn ghost icon" aria-label="Bỏ tài liệu" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={14} /></button></div>))}
      <div className="sop-refsearch"><Search size={16} /><input value={q} placeholder="Tìm tài liệu trong kho hoặc gõ tên rồi bấm Enter" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add({ title: q.trim() }) } }} /></div>
      {open && hits.length > 0 && <ul className="sop-refhits">{hits.map((h) => <li key={h.id}><button type="button" onClick={() => add({ item_id: h.id, title: h.title })}>{h.title}</button></li>)}</ul>}
      {q.trim().length >= 2 && <button type="button" className="btn outline sm w-fit" onClick={() => add({ title: q.trim() })}><Plus size={13} />Thêm “{q.trim()}” (gõ tay)</button>}
    </div>)
}
void ChevronDown; void ChevronUp
