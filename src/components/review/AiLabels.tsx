// Nhãn AI gợi ý ở màn Cần duyệt: kho, lĩnh vực, loại, SKU, vai được xem. Người duyệt xem, chạm để dùng gợi ý, sửa rồi lưu TRƯỚC khi duyệt.
// Điện thoại là số 1: một cột, chip lớn chạm được. Tài liệu Hạn chế không gửi AI (máy chủ chỉ dùng dấu hiệu tại máy).
import { useEffect, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { ApiError, get, put } from '../../lib/api'
import { toast } from '../../store/ui'

interface Level { level: 'auto' | 'suggest' | 'choose' }
interface Labels {
  restricted: boolean; ai_sent: boolean
  current: { space_id: number; space_name: string | null; kho: string; kho_label: string; loai_label: string | null; data_kind: string | null; skus: string[]; audience: string | null }
  suggested: {
    kho: Level & { value: string; label: string; sub_label: string | null; guess: string | null; mismatch: { label: string } | null; by: string }
    space: (Level & { id: number; name: string | null; reason: string }) | null
    skus: { sku: string }[]
    audience: Level & { value: string; label: string }
  }
  options: { spaces: { id: number; name: string }[]; data_kind: { value: string; label: string }[]; audience: { value: string; label: string }[] }
}

const KIND_OF: Record<string, string> = { document: 'document', business: 'business' }
const conf = (l: Level['level']) => (l === 'auto' ? '' : l === 'suggest' ? ' · chưa chắc' : ' · cần chọn')

export default function AiLabels({ id, onChanged }: { id: number; onChanged?: () => void }) {
  const [d, setD] = useState<Labels | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [space, setSpace] = useState<number | ''>('')
  const [kind, setKind] = useState('')
  const [skus, setSkus] = useState('')
  const [aud, setAud] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let off = false
    setD(null); setErr(null)
    get<Labels>(`/items/${id}/ai-labels`).then((r) => {
      if (off) return
      setD(r); setSpace(r.current.space_id); setKind(r.current.data_kind || KIND_OF[r.current.kho] || ''); setSkus(r.current.skus.join(', ')); setAud(r.current.audience || '')
    }).catch((e) => { if (!off) setErr(e instanceof ApiError ? e.full : String(e)) })
    return () => { off = true }
  }, [id])

  if (err) return <div className="text-muted text-xs" role="status">Chưa lấy được nhãn gợi ý: {err}</div>
  if (!d) return <div className="ls-empty-line"><Loader2 size={15} className="animate-spin" />AI đang gợi ý nhãn…</div>

  const s = d.suggested
  const dirty = space !== d.current.space_id || kind !== (d.current.data_kind || '') || skus.trim() !== d.current.skus.join(', ') || aud !== (d.current.audience || '')
  const sugSku = s.skus.map((x) => x.sku)
  const sugKind = s.kho.value === 'document' ? 'document' : s.kho.value === 'business' ? (s.kho.sub_label === 'Quy trình' ? 'process' : s.kho.sub_label === 'Bảng tra cứu' ? 'business' : '') : ''
  const kindName = (v: string) => d.options.data_kind.find((o) => o.value === v)?.label || 'Chưa chọn'

  async function save() {
    if (!d) return
    setBusy(true)
    try {
      const body: Record<string, unknown> = {}
      if (space !== d.current.space_id && space !== '') body.space_id = space
      if (kind && kind !== d.current.data_kind) body.data_kind = kind
      if (skus.trim() !== d.current.skus.join(', ')) body.skus = skus.split(',').map((x) => x.trim()).filter(Boolean)
      if (aud !== (d.current.audience || '') && aud) body.audience = aud
      await put(`/items/${id}/ai-labels`, body)
      toast.ok('Đã lưu nhãn')
      const r = await get<Labels>(`/items/${id}/ai-labels`)
      setD(r); onChanged?.()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }

  const chip = (on: boolean, label: string, click: () => void, key?: string) => (
    <button key={key || label} type="button" className={`btn sm ${on ? '' : 'outline'}`} style={{ minHeight: 40 }} aria-pressed={on} onClick={click}>{label}</button>)

  return (
    <section className="rounded-lg border border-line p-3 flex flex-col gap-3" aria-label="Nhãn AI gợi ý">
      <div className="flex items-center gap-1.5 text-xs font-bold text-muted"><Sparkles size={14} />NHÃN AI GỢI Ý {d.restricted ? '(tài liệu Hạn chế: không gửi AI)' : ''}</div>

      <div>
        <div className="text-xs font-bold text-muted mb-1">Kho</div>
        <div className="text-sm">{d.current.kho_label}{d.current.loai_label ? ` · ${d.current.loai_label}` : ''}
          <span className="text-muted"> — AI nghĩ: {s.kho.level === 'choose' ? (s.kho.guess ? `có thể là ${s.kho.guess}, cần bạn chọn` : 'chưa chắc') : `${s.kho.label}${s.kho.sub_label ? ` · ${s.kho.sub_label}` : ''}`}{conf(s.kho.level)}</span></div>
        {s.kho.mismatch && <div className="text-xs text-amber-800 mt-1">Luồng tải lên chọn loại này, nhưng nội dung giống “{s.kho.mismatch.label}”. Hãy xem lại.</div>}
      </div>

      <div>
        <label className="text-xs font-bold text-muted mb-1 block" htmlFor={`al-space-${id}`}>Lĩnh vực</label>
        <select id={`al-space-${id}`} className="input" value={space} onChange={(e) => setSpace(e.target.value ? Number(e.target.value) : '')}>
          {d.options.spaces.concat(d.options.spaces.some((o) => o.id === d.current.space_id) ? [] : [{ id: d.current.space_id, name: d.current.space_name || 'Hiện tại' }]).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        {s.space && s.space.id !== space && s.space.name && <div className="mt-1">{chip(false, `AI gợi ý: ${s.space.name}${conf(s.space.level)}`, () => setSpace(s.space!.id), 'sp')}</div>}
        {!s.space && <div className="text-xs text-muted mt-1">AI chưa đủ chắc để gợi ý lĩnh vực, bạn chọn giúp.</div>}
      </div>

      <div>
        <div className="text-xs font-bold text-muted mb-1">Loại</div>
        <div className="flex flex-wrap gap-1.5">
          {d.options.data_kind.map((o) => chip(kind === o.value, o.label, () => setKind(o.value)))}
        </div>
        {sugKind && sugKind !== kind && <div className="mt-1">{chip(false, `AI gợi ý: ${kindName(sugKind)}${conf(s.kho.level)}`, () => setKind(sugKind), 'kd')}</div>}
      </div>

      <div>
        <label className="text-xs font-bold text-muted mb-1 block" htmlFor={`al-sku-${id}`}>Sản phẩm (SKU)</label>
        <input id={`al-sku-${id}`} className="input" value={skus} onChange={(e) => setSkus(e.target.value)} placeholder="Ví dụ: TG-001, TX-001 (để trống nếu không về sản phẩm nào)" />
        {sugSku.length > 0 && sugSku.join(', ') !== skus.trim() && <div className="mt-1">{chip(false, `AI gợi ý: ${sugSku.join(', ')}`, () => setSkus(sugSku.join(', ')), 'sk')}</div>}
      </div>

      <div>
        <div className="text-xs font-bold text-muted mb-1">Ai nên xem (nhãn)</div>
        <div className="flex flex-wrap gap-1.5">
          {d.options.audience.map((o) => chip(aud === o.value, o.label + (s.audience.value === o.value && aud !== o.value ? ' (AI gợi ý)' : ''), () => setAud(o.value)))}
        </div>
        <div className="text-xs text-muted mt-1">Chỉ là nhãn. Ai được mở lĩnh vực vẫn theo cấp và phòng ban của lĩnh vực.</div>
      </div>

      <div className="flex justify-end"><button type="button" className="btn sm" disabled={!dirty || busy} onClick={() => void save()}>{busy && <Loader2 size={14} className="animate-spin" />}Lưu nhãn</button></div>
    </section>
  )
}
