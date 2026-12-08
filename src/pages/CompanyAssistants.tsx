import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { Bot, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { get } from '../lib/api'
import { AssistantInput, automationError, createAssistant, loadAssistants, removeAssistant, updateAssistant } from '../lib/automation'
import { KNOWLEDGE_LABEL, POLICY_LABEL } from '../lib/format'
import type { Agent, SkillCatalog, Space } from '../lib/types'
import { confirmDialog, toast } from '../store/ui'
import { Field, Modal, PageHeader, Pill } from '../components/ui'
import AdmEmpty from '../components/admin/AdmEmpty'
import AdmKpiRow from '../components/admin/AdmKpiRow'
import AdmExamples from '../components/admin/AdmExamples'
import { ErrorBox, Loading } from '../components/shared'

// Trợ lý chuyên trách của công ty: Admin tạo, cả công ty dùng. Trợ lý chỉ đọc các lĩnh vực được chọn, và người dùng vẫn chỉ thấy tài liệu mình có quyền.
const MAX_STARTERS = 5

const emptyForm = (): AssistantInput => ({ name: '', description: '', skill_ids: [], custom_instructions: '', knowledge_mode: 'documents', source_policy: null, space_ids: [], starter_questions: [], is_active: true })

function AssistantForm({ initial, spaces, skills, onClose, onSaved }: { initial: Agent | null; spaces: Space[]; skills: { id: number; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<AssistantInput>(() => initial
    ? {
      name: initial.name, description: initial.description || '', skill_ids: initial.skills.map((s) => s.id), custom_instructions: initial.custom_instructions || '',
      knowledge_mode: initial.knowledge_mode === 'hybrid' ? 'hybrid' : 'documents', source_policy: initial.source_policy ?? null, space_ids: initial.space_ids || [],
      starter_questions: initial.starter_questions || [], is_active: initial.is_active,
    }
    : emptyForm())
  const [starters, setStarters] = useState((initial?.starter_questions || []).join('\n'))
  const [busy, setBusy] = useState(false)
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const lines = starters.split('\n').map((s) => s.trim()).filter(Boolean)
  const missing: string[] = []
  if (f.name.trim().length < 2) missing.push('tên trợ lý (ít nhất 2 ký tự)')
  if (lines.length > MAX_STARTERS) missing.push(`bớt câu hỏi gợi ý xuống còn ${MAX_STARTERS} câu`)
  const valid = missing.length === 0
  async function save() {
    setBusy(true)
    const body: AssistantInput = { ...f, name: f.name.trim(), description: f.description.trim(), custom_instructions: f.custom_instructions.trim(), starter_questions: lines }
    try {
      if (initial) await updateAssistant(initial.id, { ...body, source_policy: body.source_policy })
      else await createAssistant(body)
      toast.ok(initial ? 'Đã lưu trợ lý' : 'Đã tạo trợ lý')
      onSaved()
    } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title={initial ? 'Sửa trợ lý chuyên trách' : 'Thêm trợ lý chuyên trách'} onClose={onClose} size="lg"
      footer={<>{!valid && <span className="text-xs text-amber-800 font-semibold mr-auto self-center" role="status">Còn thiếu: {missing.join('; ')}.</span>}<button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={!valid || busy} onClick={() => void save()}>{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo trợ lý'}</button></>}>
      <div className="ac-form">
        <Field label="Tên trợ lý"><input className="input" value={f.name} maxLength={100} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ví dụ: Trợ lý An toàn thực phẩm" /></Field>
        <Field label="Trợ lý giúp việc gì"><input className="input" value={f.description} maxLength={500} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Một câu để mọi người biết nên hỏi gì" /></Field>
        <fieldset className="ac-fs"><legend>Lĩnh vực trợ lý được đọc</legend>
          <p className="ac-hint">{f.space_ids.length ? 'Trợ lý chỉ đọc các lĩnh vực đã chọn.' : 'Không chọn gì nghĩa là trợ lý đọc mọi lĩnh vực. Mỗi người dùng vẫn chỉ được trả lời từ tài liệu mà chính họ có quyền xem, và tài liệu Hạn chế không bao giờ được dùng.'}</p>
          <div className="ac-spaces">{spaces.map((s) => <label key={s.id} className="ac-check slim"><input type="checkbox" checked={f.space_ids.includes(s.id)} onChange={() => setF({ ...f, space_ids: toggle(f.space_ids, s.id) })} /><span>{s.name}</span></label>)}</div>
        </fieldset>
        <Field label="Câu hỏi gợi ý" hint={`Mỗi dòng một câu, tối đa ${MAX_STARTERS}. Hiện sẵn cho người dùng bấm hỏi.`}>
          <textarea className="input as-area" rows={4} value={starters} onChange={(e) => setStarters(e.target.value)} placeholder={'Rã đông thịt đúng cách như thế nào?\nHạn dùng của thực phẩm đông lạnh?'} />
          {lines.length > MAX_STARTERS && <p className="ac-error">Chỉ giữ tối đa {MAX_STARTERS} câu, hãy bớt đi.</p>}
        </Field>
        <Field label="Lời dặn riêng cho trợ lý" hint="Ví dụ cách xưng hô, độ dài câu trả lời. Chỉ quản trị viên thấy phần này. Không ghi mật khẩu hay thông tin cá nhân.">
          <textarea className="input as-area" rows={3} maxLength={2000} value={f.custom_instructions} onChange={(e) => setF({ ...f, custom_instructions: e.target.value })} />
        </Field>
        <div className="ac-row2">
          <Field label="Trợ lý trả lời từ">
            <select className="select" value={f.knowledge_mode} onChange={(e) => setF({ ...f, knowledge_mode: e.target.value as 'documents' | 'hybrid' })}>
              <option value="documents">{KNOWLEDGE_LABEL.documents}: chỉ tài liệu của công ty</option>
              <option value="hybrid">{KNOWLEDGE_LABEL.hybrid}: tài liệu trước, kiến thức chung ghi riêng</option>
            </select>
          </Field>
          <Field label="Nguồn được tin" hint="Nguồn dưới mức này bị bỏ qua.">
            <select className="select" value={f.source_policy ?? ''} onChange={(e) => setF({ ...f, source_policy: (e.target.value || null) as AssistantInput['source_policy'] })}>
              <option value="">Theo cài đặt chung</option>
              {(['all', 'reviewed', 'official'] as const).map((p) => <option key={p} value={p}>{POLICY_LABEL[p]}</option>)}
            </select>
          </Field>
        </div>
        {skills.length > 0 && (
          <fieldset className="ac-fs"><legend>Kỹ năng (tối đa 6)</legend>
            <div className="ac-spaces">{skills.map((s) => <label key={s.id} className="ac-check slim"><input type="checkbox" checked={f.skill_ids.includes(s.id)} disabled={!f.skill_ids.includes(s.id) && f.skill_ids.length >= 6} onChange={() => setF({ ...f, skill_ids: toggle(f.skill_ids, s.id) })} /><span>{s.name}</span></label>)}</div>
          </fieldset>)}
        <label className="ac-check"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /><span><b>Đang bật</b><small>Tắt thì người dùng không thấy trợ lý này nữa.</small></span></label>
      </div>
    </Modal>)
}

function AssistantCard({ a, onEdit, onChanged }: { a: Agent; onEdit: () => void; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  async function flip() {
    setBusy(true)
    try { await updateAssistant(a.id, { is_active: !a.is_active }); toast.ok(a.is_active ? 'Đã tắt trợ lý' : 'Đã bật trợ lý'); onChanged() } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  async function remove() {
    if (!(await confirmDialog('Xóa trợ lý', `Xóa “${a.name}” cùng lịch sử trò chuyện của mọi người với trợ lý này? Không thể hoàn tác. Các quy tắc tự động đang dùng trợ lý này sẽ không chạy được nữa.`, { danger: true, okText: 'Xóa' }))) return
    setBusy(true)
    try { await removeAssistant(a.id); toast.ok('Đã xóa trợ lý'); onChanged() } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  const names = (a.spaces || []).map((s) => s.name)
  return (
    <li className={clsx('ac-card', !a.is_active && 'off')}>
      <div className="ac-card-top"><h3>{a.name}</h3>{<Pill tone={a.is_active ? 'ok' : 'gray'} sm>{a.is_active ? 'Đang bật' : 'Đã tắt'}</Pill>}</div>
      {a.description && <p className="ac-does">{a.description}</p>}
      <dl className="ac-meta">
        <div><dt>Đọc lĩnh vực</dt><dd>{names.length ? names.join(', ') : 'Tất cả (người dùng chỉ thấy phần mình có quyền)'}</dd></div>
        <div><dt>Trả lời từ</dt><dd>{KNOWLEDGE_LABEL[a.knowledge_mode]}{a.source_policy ? ` · ${POLICY_LABEL[a.source_policy]}` : ''}</dd></div>
        <div><dt>Câu hỏi gợi ý</dt><dd>{(a.starter_questions || []).length ? (a.starter_questions || []).join(' · ') : 'Chưa có'}</dd></div>
        {a.skills.length > 0 && <div><dt>Kỹ năng</dt><dd>{a.skills.map((s) => s.name).join(', ')}</dd></div>}
      </dl>
      <div className="ac-card-foot wrap">
        <button className="btn outline" onClick={onEdit}><Pencil size={15} />Sửa</button>
        <button className="btn outline" disabled={busy} onClick={() => void flip()}>{a.is_active ? 'Tắt' : 'Bật lại'}</button>
        <button className="btn outline ac-danger" disabled={busy} onClick={() => void remove()}><Trash2 size={15} />Xóa</button>
      </div>
    </li>)
}

export default function CompanyAssistants() {
  const [list, setList] = useState<Agent[] | null>(null)
  const [spaces, setSpaces] = useState<Space[]>([])
  const [skills, setSkills] = useState<{ id: number; name: string }[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [form, setForm] = useState<Agent | 'new' | null>(null)
  const load = useCallback(async () => { try { setList(await loadAssistants()); setErr(null) } catch (e) { setErr(automationError(e)) } }, [])
  useEffect(() => {
    void load()
    get<Space[]>('/spaces').then(setSpaces).catch(() => {})
    get<SkillCatalog>('/agents/skills').then((c) => setSkills(c.categories.flatMap((x) => x.skills).map((s) => ({ id: s.id, name: s.name })))).catch(() => {})
  }, [load])
  return (
    <div className="ac-page adm-w-table">
      <PageHeader title="Trợ lý chuyên trách" subtitle="Trợ lý dùng chung cho cả công ty, mỗi trợ lý chỉ đọc một vài lĩnh vực. Mọi người thấy trợ lý ở khung hỏi đáp; chỉ quản trị viên sửa được."
        actions={<><Link className="btn outline" to="/quy-tac-tu-dong"><Bot size={15} />Quy tắc tự động</Link><button className="btn" onClick={() => setForm('new')}><Plus size={15} />Thêm trợ lý</button></>} />
      {list && list.length > 0 && <AdmKpiRow items={[
        { label: 'Trợ lý', value: list.length },
        { label: 'Đang bật', value: list.filter((a) => a.is_active).length, tone: 'good' },
        { label: 'Đã tắt', value: list.filter((a) => !a.is_active).length, tone: list.some((a) => !a.is_active) ? 'warn' : undefined },
        { label: 'Đọc mọi lĩnh vực', value: list.filter((a) => !(a.spaces || []).length).length, tip: 'Trợ lý không giới hạn lĩnh vực; người dùng vẫn chỉ thấy phần mình có quyền' },
      ]} />}
      {err && !list ? <ErrorBox error={err} onRetry={() => void load()} /> : !list ? <Loading /> : !list.length
        ? <>
          <AdmEmpty icon={<Bot />} title="Chưa có trợ lý chuyên trách nào"
            hint="Mỗi trợ lý chỉ đọc một vài lĩnh vực bạn chọn và xuất hiện ở khung hỏi đáp cho cả công ty; người dùng vẫn chỉ thấy tài liệu mình có quyền."
            stats={[{ value: spaces.length, label: 'lĩnh vực có thể gán' }, { value: skills.length, label: 'kỹ năng có sẵn' }]}
            action={{ label: 'Thêm trợ lý đầu tiên', icon: <Plus size={15} />, onClick: () => setForm('new') }} />
          <AdmExamples items={[
            { label: 'Trợ lý Chất lượng', text: 'chỉ đọc lĩnh vực Chất lượng, trả lời từ tài liệu của công ty.' },
            { label: 'Trợ lý Vận hành', text: 'đọc quy trình và hướng dẫn, gợi ý sẵn vài câu hỏi thường gặp.' },
            { label: 'Trợ lý Nhân sự', text: 'đọc nội quy và biểu mẫu để nhân viên mới hỏi nhanh.' },
          ]} />
        </>
        : <ul className="ac-grid">{list.map((a) => <AssistantCard key={a.id} a={a} onEdit={() => setForm(a)} onChanged={() => void load()} />)}</ul>}
      {form && <AssistantForm initial={form === 'new' ? null : form} spaces={spaces} skills={skills} onClose={() => setForm(null)} onSaved={() => { setForm(null); void load() }} />}
    </div>)
}
