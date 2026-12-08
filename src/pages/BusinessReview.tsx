// Quản trị viên: lĩnh vực và nghiệp vụ do AI tạo khi tải tài liệu. Đổi tên, gộp, lưu trữ. Gọn trên điện thoại: mỗi mục một thẻ, nút lớn.
import { useCallback, useEffect, useState } from 'react'
import { Briefcase, Check, Layers } from 'lucide-react'
import { ApiError, get, post, put, del } from '../lib/api'
import { NghiepVu, NvSpace, useNghiepVuTree } from '../lib/nghiepVu'
import { ErrorBox, Loading } from '../components/shared'
import { PageHeader } from '../components/ui'
import { confirmDialog, toast } from '../store/ui'

interface AiSpace { id: number; name: string; item_count: number }
interface AiBiz extends NghiepVu { space_name: string }
interface Data { spaces: AiSpace[]; nghiep_vu: AiBiz[] }

const errText = (e: unknown) => (e instanceof ApiError ? e.full : 'Chưa làm được. Thử lại nhé.')

/** Ô đổi tên gọn: bấm Lưu là xong */
function RenameRow({ initial, onSave, onCancel }: { initial: string; onSave: (v: string) => Promise<void>; onCancel: () => void }) {
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  return (
    <div className="nv-edit">
      <input className="input" autoFocus value={v} maxLength={150} aria-label="Tên mới" onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { setBusy(true); void onSave(v).finally(() => setBusy(false)) } if (e.key === 'Escape') onCancel() }} />
      <button type="button" className="btn" disabled={busy || v.trim().length < 2} onClick={() => { setBusy(true); void onSave(v).finally(() => setBusy(false)) }}>Lưu</button>
      <button type="button" className="btn outline" onClick={onCancel}>Hủy</button>
    </div>)
}

export default function BusinessReview() {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState<ApiError | null>(null)
  const { spaces: tree, reload: reloadTree } = useNghiepVuTree()
  const [rename, setRename] = useState<string>('') // "s12" lĩnh vực hoặc "b5" nghiệp vụ đang đổi tên
  const [merge, setMerge] = useState<number | null>(null)
  const [into, setInto] = useState<number | ''>('')

  const load = useCallback(async () => {
    try { setData(await get<Data>('/nghiep-vu/ai-created')); setErr(null) } catch (e) { setErr(e as ApiError) }
  }, [])
  useEffect(() => { void load() }, [load])
  const done = async (msg: string) => { toast.ok(msg); setRename(''); setMerge(null); setInto(''); await Promise.all([load(), reloadTree()]) }

  async function keepSpace(s: AiSpace) { try { await put(`/spaces/${s.id}`, { created_by_ai: false }); await done('Đã giữ lại lĩnh vực') } catch (e) { toast.error(errText(e)) } }
  async function renameSpace(s: AiSpace, name: string) { try { await put(`/spaces/${s.id}`, { name: name.trim(), created_by_ai: false }); await done('Đã đổi tên lĩnh vực') } catch (e) { toast.error(errText(e)) } }
  async function archiveSpace(s: AiSpace) {
    if (!(await confirmDialog('Lưu trữ lĩnh vực?', `“${s.name}” sẽ ẩn khỏi danh sách chọn. Chỉ làm được khi lĩnh vực không còn tài liệu.`, { danger: true, okText: 'Lưu trữ' }))) return
    try { await post(`/nghiep-vu/spaces/${s.id}/archive`, {}); await done('Đã lưu trữ lĩnh vực') } catch (e) { toast.error(errText(e)) }
  }
  async function keepBiz(b: AiBiz) { try { await put(`/nghiep-vu/${b.id}`, { created_by_ai: false }); await done('Đã giữ lại nghiệp vụ') } catch (e) { toast.error(errText(e)) } }
  async function renameBiz(b: AiBiz, name: string) { try { await put(`/nghiep-vu/${b.id}`, { name: name.trim() }); await done('Đã đổi tên nghiệp vụ') } catch (e) { toast.error(errText(e)) } }
  async function mergeBiz(b: AiBiz) {
    if (into === '') return
    const target = tree?.flatMap((s) => s.nghiep_vu).find((x) => x.id === into)
    if (!(await confirmDialog('Gộp nghiệp vụ?', `Mọi tài liệu của “${b.name}” sẽ chuyển sang “${target?.name || ''}”. Nghiệp vụ cũ được lưu trữ.`, { okText: 'Gộp' }))) return
    try { const r = await post<{ moved: number }>(`/nghiep-vu/${b.id}/merge`, { into_id: into }); await done(`Đã gộp, chuyển ${r.moved} tài liệu`) } catch (e) { toast.error(errText(e)) }
  }
  async function archiveBiz(b: AiBiz) {
    if (!(await confirmDialog('Lưu trữ nghiệp vụ?', `“${b.name}” sẽ ẩn khỏi danh sách chọn${b.item_count ? `; ${b.item_count} tài liệu đang gắn sẽ bỏ gắn (không bị xóa)` : ''}.`, { danger: true, okText: 'Lưu trữ' }))) return
    try { await del(`/nghiep-vu/${b.id}`); await done('Đã lưu trữ nghiệp vụ') } catch (e) { toast.error(errText(e)) }
  }

  const sameSpace = (b: AiBiz): NvSpace['nghiep_vu'] => tree?.find((s) => s.id === b.space_id)?.nghiep_vu.filter((x) => x.id !== b.id) || []

  return (
    <div className="nv-rev">
      <PageHeader title="Lĩnh vực và nghiệp vụ mới" />
      {err && <ErrorBox error={err} onRetry={() => void load()} />}
      {!data && !err && <Loading />}
      {data && data.spaces.length === 0 && data.nghiep_vu.length === 0 && <div className="nv-card nv-empty"><Check size={22} aria-hidden /><br />Không có gì chờ xem lại.</div>}
      {data && data.spaces.length > 0 && (
        <section className="nv-card" aria-label="Lĩnh vực do AI tạo">
          <h2><Layers size={16} aria-hidden /> Lĩnh vực ({data.spaces.length})</h2>
          {data.spaces.map((s) => (
            <div key={s.id} className="nv-row">
              <div className="nv-main">
                <div className="nv-t">{s.name} <em className="nv-ai">AI tạo</em></div>
                <div className="nv-s">{s.item_count} tài liệu</div>
                {rename === `s${s.id}` && <RenameRow initial={s.name} onSave={(v) => renameSpace(s, v)} onCancel={() => setRename('')} />}
              </div>
              <div className="nv-acts">
                <button type="button" className="btn" onClick={() => void keepSpace(s)}>Giữ lại</button>
                <button type="button" className="btn outline" onClick={() => setRename(`s${s.id}`)}>Đổi tên</button>
                <button type="button" className="btn outline" disabled={s.item_count > 0} title={s.item_count > 0 ? 'Còn tài liệu, chưa lưu trữ được' : undefined} onClick={() => void archiveSpace(s)}>Lưu trữ</button>
              </div>
            </div>))}
        </section>)}
      {data && data.nghiep_vu.length > 0 && (
        <section className="nv-card" aria-label="Nghiệp vụ do AI tạo">
          <h2><Briefcase size={16} aria-hidden /> Nghiệp vụ ({data.nghiep_vu.length})</h2>
          {data.nghiep_vu.map((b) => (
            <div key={b.id} className="nv-row">
              <div className="nv-main">
                <div className="nv-t">{b.name} <em className="nv-ai">AI tạo</em></div>
                <div className="nv-s">{b.space_name} · {b.item_count} tài liệu</div>
                {rename === `b${b.id}` && <RenameRow initial={b.name} onSave={(v) => renameBiz(b, v)} onCancel={() => setRename('')} />}
                {merge === b.id && (
                  <div className="nv-merge">
                    <select className="select" aria-label="Gộp vào nghiệp vụ" value={into} onChange={(e) => setInto(e.target.value ? Number(e.target.value) : '')}>
                      <option value="">Gộp vào nghiệp vụ nào?</option>{sameSpace(b).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                    <div className="nv-edit"><button type="button" className="btn" disabled={into === ''} onClick={() => void mergeBiz(b)}>Gộp</button><button type="button" className="btn outline" onClick={() => { setMerge(null); setInto('') }}>Hủy</button></div>
                    {sameSpace(b).length === 0 && <div className="nv-s">Lĩnh vực này chưa có nghiệp vụ khác để gộp.</div>}
                  </div>)}
              </div>
              <div className="nv-acts">
                <button type="button" className="btn" onClick={() => void keepBiz(b)}>Giữ lại</button>
                <button type="button" className="btn outline" onClick={() => setRename(`b${b.id}`)}>Đổi tên</button>
                <button type="button" className="btn outline" onClick={() => { setMerge(b.id); setInto('') }}>Gộp</button>
                <button type="button" className="btn outline" onClick={() => void archiveBiz(b)}>Lưu trữ</button>
              </div>
            </div>))}
        </section>)}
    </div>)
}
