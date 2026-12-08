// Phiếu sàng lọc của AI cho người duyệt (màn Cần duyệt): 5 mục gọn, AI chỉ gợi ý, người duyệt quyết định cuối cùng.
// Điện thoại là số 1: một cột, mỗi mục một dòng, chạm để mở chi tiết. Tài liệu Hạn chế: chỉ ghi một dòng, không gửi gì cho AI hay Internet.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { ApiError, get, post } from '../../lib/api'
import { toast } from '../../store/ui'

export interface Finding {
  id: string; category: string; severity: 'high' | 'medium' | 'low'; location?: string; problem: string; suggestion?: string; quote?: string
  other?: { item_id: number; title: string; quote?: string } | null; sources?: { url: string; title?: string }[]; status?: string
}
interface Report {
  verdict: string; verdict_label: string; summary: string; confidence_level: 'high' | 'medium' | 'low'; findings: Finding[]; return_reason: string
  mode: { restricted: boolean; ai_used: boolean; web_used: boolean; ai_error: string | null; web_error: string | null; sensitive_blocked: boolean }
}
interface Slip { id: number; status: string; verdict: string | null; verdict_label: string | null; stale: boolean; note: string | null; report?: Report }
interface Resp { current: Slip | null; enabled: boolean }

// 5 mục của phiếu, gom từ các loại phát hiện của máy chủ
const ROWS: { key: string; title: string; cats: string[]; ok: string }[] = [
  { key: 'dup', title: 'Trùng với tài liệu đã có', cats: ['duplicate', 'superseded'], ok: 'Không thấy tài liệu nào trùng' },
  { key: 'conf', title: 'Mâu thuẫn với kho', cats: ['conflict'], ok: 'Không thấy chỗ nào lệch với tài liệu đã duyệt' },
  { key: 'legal', title: 'Đúng hay sai so với nguồn chính thống', cats: ['legal'], ok: 'Không thấy điểm nào sai hoặc hết hiệu lực' },
  { key: 'qual', title: 'Chất lượng nội dung', cats: ['quality', 'missing'], ok: 'Nội dung đủ và rõ' },
  { key: 'sens', title: 'Thông tin nhạy cảm', cats: ['sensitive'], ok: 'Không thấy thông tin cá nhân hay mật khẩu' },
]
const SEV: Record<string, string> = { high: 'Cần sửa', medium: 'Nên sửa', low: 'Lưu ý' }

function host(u: string) { try { return new URL(u).host } catch { return u } }

export default function ScreeningSlip({ id, onCopyReason }: { id: number; onCopyReason?: (text: string) => void }) {
  const [d, setD] = useState<Resp | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const tries = useRef(0)

  const load = useCallback(async () => {
    try { setD(await get<Resp>(`/items/${id}/screening`)); setErr(null) } catch (e) { setErr(e instanceof ApiError ? e.full : String(e)) }
  }, [id])
  useEffect(() => { tries.current = 0; setD(null); void load() }, [load])
  // phiếu đang chạy nền: hỏi lại mỗi 4 giây, tối đa 2 phút
  const running = d?.current && ['queued', 'running'].includes(d.current.status)
  useEffect(() => {
    if (!running || tries.current >= 30) return
    const t = setTimeout(() => { tries.current += 1; void load() }, 4000)
    return () => clearTimeout(t)
  }, [running, d, load])

  async function again() {
    setBusy(true)
    try { await post(`/items/${id}/screening/run`, {}); tries.current = 0; await load() } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }

  const head = <div className="flex items-center gap-1.5 text-xs font-bold text-muted"><ShieldCheck size={14} />PHIẾU SÀNG LỌC CỦA AI <span className="font-normal">(chỉ gợi ý, bạn quyết định)</span></div>
  if (err) return <section className="rounded-lg border border-line p-3" aria-label="Phiếu sàng lọc">{head}<div className="text-muted text-xs mt-1" role="status">Chưa lấy được phiếu: {err}</div></section>
  if (!d) return <section className="rounded-lg border border-line p-3" aria-label="Phiếu sàng lọc">{head}<div className="ls-empty-line"><Loader2 size={15} className="animate-spin" />Đang tải phiếu…</div></section>

  const cur = d.current
  const rep = cur?.status === 'done' ? cur.report : undefined
  const again_btn = (label: string) => <button type="button" className="btn outline sm" style={{ minHeight: 40 }} disabled={busy} onClick={() => void again()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{label}</button>

  return (
    <section className="rounded-lg border border-line p-3 flex flex-col gap-2.5" aria-label="Phiếu sàng lọc" data-testid="screening-slip">
      {head}
      {!cur && <div className="text-sm flex flex-col gap-2 items-start">{d.enabled ? 'AI chưa sàng lọc bài này.' : 'AI sàng lọc đang tắt trong cài đặt.'}{d.enabled && again_btn('Nhờ AI kiểm tra')}</div>}
      {cur && running && <div className="ls-empty-line"><Loader2 size={15} className="animate-spin" />AI đang kiểm tra, thường mất dưới một phút…</div>}
      {cur && !running && cur.status !== 'done' && <div className="text-sm flex flex-col gap-2 items-start"><span>{cur.note || 'Chưa có kết quả sàng lọc.'}</span>{again_btn('Kiểm tra lại')}</div>}
      {rep && rep.mode.restricted && <div className="text-sm rounded-md bg-slate-50 border border-line p-2.5" data-testid="screening-restricted">Không sàng lọc tự động do tài liệu Hạn chế. Bạn đọc và quyết định.</div>}
      {rep && !rep.mode.restricted && <>
        {cur!.stale && <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2">Bài đã được sửa sau lần kiểm tra này. Bấm “Kiểm tra lại” để có phiếu mới.</div>}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <b className={rep.verdict === 'approve' ? 'text-emerald-700' : rep.verdict === 'reject' ? 'text-red-700' : 'text-amber-800'} data-testid="screening-verdict">AI thấy: {rep.verdict_label}</b>
          <span className="text-sm text-muted">{rep.summary}</span>
        </div>
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
          {ROWS.map((row) => {
            const list = rep.findings.filter((f) => row.cats.includes(f.category) && f.status !== 'dismissed')
            const bad = list.length > 0
            const webOff = row.key === 'legal' && !bad && Boolean(rep.mode.web_error) && !rep.mode.web_used
            return (
              <li key={row.key} className="rounded-md border border-line" data-testid={`screening-row-${row.key}`}>
                <details open={bad && list.some((f) => f.severity !== 'low')}>
                  <summary className="flex items-center gap-2 p-2.5 cursor-pointer" style={{ minHeight: 44 }}>
                    {bad ? <AlertTriangle size={16} className="shrink-0 text-amber-700" /> : <CheckCircle2 size={16} className="shrink-0 text-emerald-700" />}
                    <span className="flex-1 text-sm"><b>{row.title}</b><span className="block text-xs text-muted">{bad ? `${list.length} điểm cần bạn xem` : webOff ? 'Chưa kiểm được trên mạng lúc này' : row.ok}</span></span>
                  </summary>
                  {bad && <div className="px-2.5 pb-2.5 flex flex-col gap-2 text-sm">
                    {list.map((f) => (
                      <div key={f.id} className="border-t border-line pt-2">
                        <div><span className="text-xs font-bold text-amber-800">{SEV[f.severity]}</span>{f.location && f.location !== 'Toàn tài liệu' ? <span className="text-xs text-muted"> · {f.location}</span> : null}</div>
                        <div>{f.problem}</div>
                        {f.quote && <div className="text-xs text-muted mt-0.5">Trong bài: “{f.quote}”</div>}
                        {f.other && <div className="text-xs text-muted mt-0.5">Tài liệu trong kho: <a href={`#/items/${f.other.item_id}`} target="_blank" rel="noreferrer" className="underline">{f.other.title}</a>{f.other.quote ? ` — “${f.other.quote}”` : ''}</div>}
                        {f.sources && f.sources.length > 0 && <div className="text-xs mt-0.5">Nguồn: {f.sources.map((s, i) => <a key={s.url + i} href={s.url} target="_blank" rel="noreferrer" className="underline mr-2">{s.title || host(s.url)}</a>)}</div>}
                        {f.suggestion && <div className="text-xs mt-0.5"><b>Gợi ý:</b> {f.suggestion}</div>}
                      </div>))}
                  </div>}
                </details>
              </li>)
          })}
        </ul>
        {(rep.mode.ai_error || rep.mode.web_error) && <div className="text-xs text-muted">{[rep.mode.ai_error, rep.mode.web_error].filter(Boolean).join(' ')}</div>}
        <div className="flex flex-wrap gap-2">
          {again_btn('Kiểm tra lại')}
          {onCopyReason && rep.return_reason && <button type="button" className="btn outline sm" style={{ minHeight: 40 }} onClick={() => onCopyReason(rep.return_reason)}>Chép các điểm này vào ô lý do (bạn sửa lại được)</button>}
        </div>
      </>}
      {rep && rep.mode.restricted && <div>{again_btn('Kiểm tra lại')}</div>}
    </section>)
}
