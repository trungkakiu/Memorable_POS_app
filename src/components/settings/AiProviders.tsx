import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, CheckCircle2, KeyRound, Loader2, TriangleAlert } from 'lucide-react'
import { ApiError, del, get, post, put, useGet } from '../../lib/api'
import { Modal, Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'
import { toast } from '../../store/ui'
import { HelpTip } from './HelpTip'

// Cài đặt → Trợ lý AI (chỉ quản trị): ba nhà cung cấp, dán khóa, kiểm tra, chọn nhà cung cấp theo việc, dự phòng.
// Khóa chỉ đi vào máy chủ; giao diện chỉ nhận lại dạng che (4 ký tự đầu + 1 ký tự cuối) và không giữ khóa sau khi lưu.
type PId = 'gemini' | 'anthropic' | 'openai' | 'local'
type Role = 'main' | 'fast' | 'vision' | 'embed' | 'transcribe'
type Status = 'none' | 'saved' | 'ok' | 'invalid_key' | 'quota' | 'rate_limited' | 'unreachable' | 'error'

interface Prov { id: PId; label: string; roles: Role[]; models: string[]; defaults: Partial<Record<Role, string>>; has_key: boolean; key_hint: string | null; key_source: 'db' | 'env' | 'local' | null; status: Status; checked_at: string | null; latency_ms: number | null }
interface Route { role: Role; label: string; provider: PId; model: string; chosen: boolean }
interface Overview {
  providers: Prov[]; routes: Record<Role, Route>; fallback: boolean; order: PId[]
  embed: { model: string; dims: number; vectors: { total: number; embedded: number; other_embedding_model: number; missing_embedding: number; blocked_by_secrets: number } | null }
}
interface Estimate { chunks: number; tokens: number; usd: number; model: string }

const ROLES: { id: Role; title: string; help: string }[] = [
  { id: 'main', title: 'Hỏi đáp và Agent', help: 'Trả lời câu hỏi và Agent làm việc' },
  { id: 'fast', title: 'Việc nhanh', help: 'Gắn thẻ, xếp hạng, tóm tắt ngắn' },
  { id: 'vision', title: 'Đọc ảnh và PDF', help: 'Đọc tệp quét, ảnh chụp' },
  { id: 'embed', title: 'Tìm theo nghĩa', help: 'Tạo vector cho tài liệu' },
  { id: 'transcribe', title: 'Chép lời', help: 'Ghi âm thành chữ' },
]

const STATUS: Record<Status, { text: string; tone: '' | 'ok' | 'warn' | 'bad' | 'gray' }> = {
  none: { text: 'Chưa có khóa', tone: 'gray' },
  saved: { text: 'Đã lưu khóa', tone: 'soft' as '' },
  ok: { text: 'Đã kết nối', tone: 'ok' },
  invalid_key: { text: 'Khóa sai', tone: 'bad' },
  quota: { text: 'Hết hạn mức', tone: 'bad' },
  rate_limited: { text: 'Bị giới hạn', tone: 'warn' },
  unreachable: { text: 'Không kết nối được', tone: 'bad' },
  error: { text: 'Lỗi', tone: 'bad' },
}

const SHORT: Record<PId, string> = { gemini: 'Gemini', anthropic: 'Claude', openai: 'OpenAI', local: 'Máy chủ' }
const GETKEY: Record<PId, string> = { gemini: 'aistudio.google.com/apikey', anthropic: 'console.anthropic.com', openai: 'platform.openai.com/api-keys', local: '' }

const modelsFor = (p: Prov, role: Role) => p.models.filter((m) => {
  const emb = /embed/i.test(m); const stt = /transcribe|whisper/i.test(m)
  // Gemini chép lời bằng model chat thường (gửi âm thanh vào chat), OpenAI bằng model chép lời riêng
  if (role === 'transcribe') return p.id === 'gemini' ? !emb : stt
  return role === 'embed' ? emb : !emb && !stt
})

const errText = (e: unknown) => {
  if (e instanceof ApiError) {
    if (e.status === 422) return 'Khóa không đúng dạng (không có khoảng trắng, dài 12 ký tự trở lên).'
    if (e.status === 403) return 'Chỉ quản trị viên được đổi mục này.'
    if (e.status === 0) return 'Không kết nối được máy chủ.'
    return `Máy chủ báo lỗi (mã ${e.status}).`
  }
  return 'Có lỗi, chưa lưu.'
}

const usd = (n: number) => `${n.toFixed(n > 0 && n < 1 ? 3 : 2)} USD`

function ProviderCard({ p, onChanged }: { p: Prov; onChanged: () => void }) {
  const [editing, setEditing] = useState(false)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState<'' | 'save' | 'test' | 'del'>('')
  const [err, setErr] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const st = STATUS[p.status]
  const showInput = !p.has_key || editing

  async function save() {
    setBusy('save'); setErr('')
    try {
      await put(`/admin/ai-providers/${p.id}/key`, { key: key.trim() })
      setKey(''); setEditing(false)
      toast.ok(`Đã lưu khóa ${SHORT[p.id]}`)
      onChanged()
    } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  async function test() {
    setBusy('test'); setErr('')
    try {
      const r = await post<{ ok: boolean; status: Status }>(`/admin/ai-providers/${p.id}/test`)
      if (r.ok) toast.ok(`${SHORT[p.id]} kết nối tốt`); else toast.warn(`${SHORT[p.id]}: ${STATUS[r.status]?.text ?? 'Lỗi'}`)
      onChanged()
    } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  async function remove() {
    setBusy('del'); setErr('')
    try { await del(`/admin/ai-providers/${p.id}/key`); toast.ok('Đã xóa khóa'); setConfirmDel(false); onChanged() } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }

  return (
    <article className="aip-card" aria-label={p.label}>
      <header className="aip-card-head">
        <h4>{p.label}</h4>
        <Pill tone={st.tone}>{p.status === 'ok' && <CheckCircle2 size={12} />}{st.text}</Pill>
      </header>
      {p.has_key && !editing && (
        <p className="aip-hint">
          <KeyRound size={13} aria-hidden /> <code>{p.key_hint}</code>{p.key_source === 'env' && <span className="aip-muted"> · từ cấu hình máy chủ</span>}
          {p.status === 'ok' && p.latency_ms != null && <span className="aip-muted"> · {p.latency_ms} ms</span>}
        </p>)}
      {showInput && (
        <div className="aip-key">
          <input type="password" className="input" name={`ai-key-${p.id}`} autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" spellCheck={false} placeholder="Dán khóa vào đây" aria-label={`Khóa ${SHORT[p.id]}`} value={key} disabled={busy !== ''} onChange={(e) => { setKey(e.target.value); setErr('') }} />
          <p className="aip-muted aip-get">Lấy khóa tại {GETKEY[p.id]}</p>
        </div>)}
      {err && <p className="st-row-err" role="alert">{err}</p>}
      <div className="aip-actions">
        {showInput ? (
          <>
            <button type="button" className="btn sm" disabled={busy !== '' || key.trim().length < 12} onClick={() => void save()}>{busy === 'save' ? 'Đang lưu...' : 'Lưu khóa'}</button>
            {editing && <button type="button" className="btn outline sm" disabled={busy !== ''} onClick={() => { setEditing(false); setKey(''); setErr('') }}>Hủy</button>}
          </>
        ) : (
          <>
            <button type="button" className="btn outline sm" disabled={busy !== ''} onClick={() => void test()}>{busy === 'test' ? <><Loader2 size={13} className="spin" /> Đang thử</> : 'Kiểm tra'}</button>
            <button type="button" className="btn outline sm" disabled={busy !== ''} onClick={() => setEditing(true)}>Đổi khóa</button>
            {p.key_source === 'db' && <button type="button" className="btn outline sm st-btn-danger" disabled={busy !== ''} onClick={() => setConfirmDel(true)}>Xóa</button>}
          </>)}
      </div>
      {confirmDel && (
        <Modal title={`Xóa khóa ${SHORT[p.id]}?`} size="sm" onClose={() => setConfirmDel(false)}
          footer={<><button className="btn outline" onClick={() => setConfirmDel(false)}>Giữ lại</button><button className="btn st-btn-danger" disabled={busy === 'del'} onClick={() => void remove()}>Xóa khóa</button></>}>
          <p className="m-0 text-[14px] leading-relaxed">Việc đang dùng {SHORT[p.id]} sẽ dừng cho tới khi có khóa mới{p.key_source === 'db' ? ' (hoặc khóa trong cấu hình máy chủ, nếu có)' : ''}.</p>
        </Modal>)}
    </article>)
}

export function AiProviders() {
  const { data, loading, error, reload } = useGet<Overview>('/admin/ai-providers')
  const [draft, setDraft] = useState<Record<Role, { provider: PId; model: string }> | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmEmbed, setConfirmEmbed] = useState(false)
  const [est, setEst] = useState<Estimate | null>(null)
  const [rebuilding, setRebuilding] = useState(false)
  const [msg, setMsg] = useState('')

  const base = useMemo(() => (data ? Object.fromEntries(ROLES.map((r) => [r.id, { provider: data.routes[r.id].provider, model: data.routes[r.id].chosen ? data.routes[r.id].model : '' }])) as Record<Role, { provider: PId; model: string }> : null), [data])
  useEffect(() => { if (base) setDraft(base) }, [base])

  const vec = data?.embed.vectors
  const pending = vec ? vec.other_embedding_model + vec.missing_embedding : 0
  useEffect(() => {
    if (!pending) { setEst(null); return }
    let alive = true
    void (async () => { try { const r = await get<Estimate>('/admin/ai-providers/reembed'); if (alive) setEst(r) } catch { /* ước tính là phụ */ } })()
    return () => { alive = false }
  }, [pending, data?.embed.model])

  if (loading && !data) return <Loading />
  if (error || !data || !draft || !base) return <ErrorBox error={error} onRetry={reload} />

  const prov = (id: PId) => data.providers.find((p) => p.id === id)!
  const dirty = ROLES.some((r) => draft[r.id].provider !== base[r.id].provider || draft[r.id].model !== base[r.id].model)
  const embedDirty = draft.embed.provider !== base.embed.provider || draft.embed.model !== base.embed.model
  const withKey = data.providers.filter((p) => p.has_key && p.id !== 'local').length

  function setRole(role: Role, patch: Partial<{ provider: PId; model: string }>) {
    setMsg('')
    setDraft((d) => (d ? { ...d, [role]: { ...d[role], ...patch, ...(patch.provider ? { model: '' } : {}) } } : d))
  }

  async function saveRoutes(confirm = false) {
    if (!draft || !base) return
    if (embedDirty && !confirm) { setConfirmEmbed(true); return }
    setSaving(true); setMsg('')
    const routes: Record<string, { provider: PId; model: string } | null> = {}
    for (const r of ROLES) if (draft[r.id].provider !== base[r.id].provider || draft[r.id].model !== base[r.id].model) routes[r.id] = draft[r.id]
    try {
      await put('/admin/ai-providers/routes', { routes, confirm_embed: confirm })
      setConfirmEmbed(false)
      toast.ok('Đã lưu. Có hiệu lực ngay.')
      reload()
    } catch (e) { setMsg(errText(e)) } finally { setSaving(false) }
  }

  async function setFallback(next: Partial<{ fallback: boolean; order: PId[] }>) {
    try { await put('/admin/ai-providers/routes', next); reload() } catch (e) { toast.warn(errText(e)) }
  }
  const move = (i: number, d: -1 | 1) => {
    const o = [...data.order]; const j = i + d
    if (j < 0 || j >= o.length) return
    ;[o[i], o[j]] = [o[j], o[i]]
    void setFallback({ order: o })
  }

  async function rebuild() {
    setRebuilding(true)
    try { await post('/admin/ai-providers/reembed'); toast.ok('Đang tạo lại vector ở nền'); reload() } catch (e) { toast.warn(e instanceof ApiError && e.status === 409 ? 'Máy chủ chưa chạy việc nền.' : errText(e)) } finally { setRebuilding(false) }
  }

  return (
    <div className="aip-wrap">
      <section className="st-group">
        <h3>Nhà cung cấp</h3>
        <div className="aip-cards">{data.providers.filter((p) => p.id !== 'local').map((p) => <ProviderCard key={p.id} p={p} onChanged={reload} />)}</div>
        <p className="st-group-sub">Khóa được mã hóa trên máy chủ và không hiện lại. Chỉ thấy 4 ký tự đầu và 1 ký tự cuối.</p>
      </section>

      <section className="st-group">
        <h3>Dùng cho việc gì</h3>
        <div className="st-rows">
          {ROLES.map((r) => {
            const d = draft[r.id]
            const p = prov(d.provider)
            const capable = data.providers.filter((x) => x.roles.includes(r.id))
            const list = modelsFor(p, r.id)
            const def = p.defaults[r.id]
            return (
              <div key={r.id} className={clsx('st-row aip-route', (d.provider !== base[r.id].provider || d.model !== base[r.id].model) && 'dirty')}>
                <div className="st-row-text">
                  <div className="st-row-title"><span>{r.title}</span>{!p.has_key && <Pill tone="warn" sm>Chưa có khóa {SHORT[p.id]}</Pill>}</div>
                  <p className="st-row-help">{r.help}</p>
                  {(r.id === 'embed' || r.id === 'transcribe') && data.providers.some((x) => x.id !== 'local' && !x.roles.includes(r.id)) && (
                    <p className="aip-muted">{data.providers.filter((x) => x.id !== 'local' && !x.roles.includes(r.id)).map((x) => SHORT[x.id]).join(', ')} chưa có dịch vụ này, vẫn dùng {SHORT[d.provider]}.</p>)}
                  {r.id === 'embed' && embedDirty && <p className="aip-warn"><TriangleAlert size={13} aria-hidden /> Đổi mục này thì vector cũ dùng không được, phải tạo lại.</p>}
                </div>
                <div className="aip-route-ctl">
                  <select className="select st-select" aria-label={`Nhà cung cấp cho ${r.title}`} value={d.provider} disabled={saving || capable.length < 2} onChange={(e) => setRole(r.id, { provider: e.target.value as PId })}>
                    {capable.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                  <select className="select st-select" aria-label={`Model cho ${r.title}`} value={d.model} disabled={saving} onChange={(e) => setRole(r.id, { model: e.target.value })}>
                    <option value="">{def ? `Mặc định (${def})` : 'Mặc định'}</option>
                    {d.model && !list.includes(d.model) && <option value={d.model}>{d.model}</option>}
                    {list.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>)
          })}
        </div>
        {msg && <p className="st-row-err" role="alert">{msg}</p>}
        <div className="aip-save">
          <button type="button" className="btn sm" disabled={!dirty || saving} onClick={() => void saveRoutes()}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
          {dirty && <button type="button" className="btn outline sm" disabled={saving} onClick={() => setDraft(base)}>Hủy</button>}
        </div>
      </section>

      {pending > 0 && (
        <section className="aip-rebuild" role="status">
          <TriangleAlert size={18} aria-hidden />
          <div className="min-w-0">
            <strong>{pending} đoạn tài liệu chưa có vector của {data.embed.model}</strong>
            <p className="aip-muted">Tìm theo nghĩa chỉ thấy phần đã có vector.{est ? ` Tạo lại khoảng ${usd(est.usd)}.` : ''}</p>
          </div>
          <button type="button" className="btn sm" disabled={rebuilding} onClick={() => void rebuild()}>{rebuilding ? 'Đang xếp việc...' : 'Tạo lại vector'}</button>
        </section>)}

      <section className="st-group">
        <h3>Dự phòng</h3>
        <div className="st-rows">
          <div className="st-row">
            <div className="st-row-text">
              <div className="st-row-title"><span>Tự chuyển khi lỗi</span><HelpTip label="Tự chuyển khi lỗi"><span className="st-pop-t">Nhà cung cấp chính hết tiền hoặc lỗi thì dùng nhà cung cấp kế tiếp đã có khóa. Nội dung sẽ được gửi cho nhà cung cấp đó. Vector và chép lời không chuyển.</span></HelpTip></div>
              <p className="st-row-help">Hết tiền hoặc lỗi thì dùng nhà cung cấp kế tiếp.</p>
              {data.fallback && withKey < 2 && <p className="aip-warn"><TriangleAlert size={13} aria-hidden /> Mới có {withKey} khóa. Cần thêm một khóa nữa để dự phòng có tác dụng.</p>}
            </div>
            <div className="st-row-ctl">
              <span className="st-toggle"><button type="button" role="switch" aria-checked={data.fallback} aria-label="Tự chuyển nhà cung cấp khi lỗi" className={clsx('st-switch', data.fallback && 'on')} onClick={() => void setFallback({ fallback: !data.fallback })}><span /></button></span>
              <span className="st-reset-gap" aria-hidden />
            </div>
          </div>
          {data.fallback && (
            <div className="st-row aip-order">
              <div className="st-row-text">
                <div className="st-row-title"><span>Thứ tự thử</span></div>
                <p className="st-row-help">Sau nhà cung cấp chính, thử lần lượt từ trên xuống.</p>
              </div>
              <ol className="aip-order-list">
                {data.order.filter((id) => id !== 'local').map((id, i) => (
                  <li key={id}>
                    <span>{i + 1}. {SHORT[id]}{!prov(id).has_key && <span className="aip-muted"> (chưa có khóa)</span>}</span>
                    <span>
                      <button type="button" className="icon-btn" aria-label={`Đưa ${SHORT[id]} lên`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></button>
                      <button type="button" className="icon-btn" aria-label={`Đưa ${SHORT[id]} xuống`} disabled={i === data.order.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></button>
                    </span>
                  </li>))}
              </ol>
            </div>)}
        </div>
      </section>

      {confirmEmbed && (
        <Modal title="Đổi cách tìm theo nghĩa?" size="sm" onClose={() => setConfirmEmbed(false)}
          footer={<><button className="btn outline" onClick={() => setConfirmEmbed(false)}>Giữ nguyên</button><button className="btn" disabled={saving} onClick={() => void saveRoutes(true)}>Vẫn đổi</button></>}>
          <p className="m-0 text-[14px] leading-relaxed">Vector đã tạo bằng {data.embed.model} không dùng chung được với nhà cung cấp mới. Sau khi đổi, tìm theo nghĩa chỉ thấy phần đã tạo lại. Bấm “Tạo lại vector” để làm ở nền, có hiện chi phí ước tính.</p>
        </Modal>)}
    </div>)
}
