// Hộp xác nhận Duyệt dùng chung cho trang chi tiết và hàng đợi "Cần duyệt".
// - ApproveDialog: duyệt MỘT bài, nêu rõ số phiên bản sẽ được duyệt và tóm tắt thay đổi so với bản đang hiệu lực.
//   Gửi kèm version_id; bài vừa bị sửa thì máy chủ trả 409 version_changed và hộp tải lại để người duyệt xem lại.
// - BatchApproveDialog: duyệt nhiều bài (POST /items/approve-batch), cảnh báo quy trình chưa đạt 100%.
import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { ApiError, get, post } from '../lib/api'
import { changeNoteText } from '../lib/docControl'
import { Modal, Pill } from './ui'
import { toast } from '../store/ui'
import type { SopDiffData } from './sop/SopDiff'
import type { Contradiction } from '../lib/sopContradictions'
import { ContradictionList } from './sop/ComplianceBar'
import AiLabels from './review/AiLabels'
import ScreeningSlip from './review/ScreeningSlip'

interface PendingInfo {
  versionId: number; to: number; from: number | null; note: string
  added: number; removed: number; sop?: SopDiffData; compliancePct: number | null; type: string; clashes: Contradiction[]; empty: boolean
}

const show = (v: unknown) => (v === '' || v == null ? '(trống)' : String(v))

/** Tóm tắt ngắn cho quy trình: bước thêm/bớt/sửa, thông số cũ → mới */
export function SopSummary({ diff }: { diff: SopDiffData }) {
  const params = diff.steps.changed.flatMap((s) => s.changes.filter((c) => /^Thông số/.test(c.what)).map((c) => ({ step: s.title, ...c })))
  const other = diff.steps.changed.filter((s) => s.changes.some((c) => !/^Thông số/.test(c.what)))
  if (!diff.changed) return <div className="text-muted text-sm">Quy trình không đổi so với bản đang dùng (có thể chỉ đổi thông tin khác).</div>
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap gap-1.5">
        {diff.steps.added.length > 0 && <Pill sm tone="ok">Thêm {diff.steps.added.length} bước</Pill>}
        {diff.steps.removed.length > 0 && <Pill sm tone="bad">Bớt {diff.steps.removed.length} bước</Pill>}
        {other.length > 0 && <Pill sm tone="warn">Sửa {other.length} bước</Pill>}
        {params.length > 0 && <Pill sm tone="warn">Đổi {params.length} thông số</Pill>}
        {diff.fields.length > 0 && <Pill sm tone="soft">Sửa {diff.fields.map((f) => f.label.toLowerCase()).join(', ')}</Pill>}
      </div>
      {(diff.steps.added.length > 0 || diff.steps.removed.length > 0) && (
        <ul className="m-0 pl-5">
          {diff.steps.added.map((s) => <li key={`a${s.title}`}>Thêm: <b>{s.title || `Bước ${s.no}`}</b></li>)}
          {diff.steps.removed.map((s) => <li key={`r${s.title}`}>Bớt: <b>{s.title || `Bước ${s.no}`}</b></li>)}
        </ul>)}
      {params.length > 0 && (
        <ul className="m-0 pl-5">
          {params.slice(0, 8).map((p, i) => <li key={i}>{p.step}: {p.what.replace('Thông số ', '')} <span className="text-muted">{show(p.from)}</span> → <b>{show(p.to)}</b></li>)}
          {params.length > 8 && <li className="text-muted">…và {params.length - 8} thông số khác</li>}
        </ul>)}
    </div>)
}

function useBeingApproved(id: number, tick: number) {
  const [info, setInfo] = useState<PendingInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let off = false
    setInfo(null); setError(null)
    ;(async () => {
      try {
        const it = await get<any>(`/items/${id}`)
        const pv = it.pending_version || it.version
        if (!pv) throw new Error('Mục chưa có phiên bản nào')
        const from: number | null = it.current_version && it.current_version.number !== pv.number ? it.current_version.number : null
        let added = 0; let removed = 0; let sop: SopDiffData | undefined
        if (from) {
          const d = await get<any>(`/items/${id}/compare`, { from, to: pv.number })
          added = d.added || 0; removed = d.removed || 0; sop = d.sop
        }
        if (!off) setInfo({ versionId: pv.id, to: pv.number, from, note: pv.change_note || '', added, removed, sop, compliancePct: it.pending_compliance?.score ?? it.compliance?.score ?? null, type: it.type, clashes: (it.pending_contradictions ?? it.contradictions ?? []) as Contradiction[], empty: it.content_state?.state === 'empty' && it.type !== 'sop' && it.type !== 'runbook' && it.type !== 'prompt' })
      } catch (e) { if (!off) setError(e instanceof ApiError ? e.full : (e as Error).message) }
    })()
    return () => { off = true }
  }, [id, tick])
  return { info, error }
}

export function ApproveDialog({ id, title, onClose, onDone }: { id: number; title: string; onClose: () => void; onDone: (r: { status: string; approvals: number; needed: number }, official: boolean) => void }) {
  const [tick, setTick] = useState(0)
  const { info, error } = useBeingApproved(id, tick)
  const [official, setOfficial] = useState(false)
  const [busy, setBusy] = useState(false)
  async function go() {
    if (!info) return
    setBusy(true)
    try {
      const res = await post<{ status: string; approvals: number; needed: number }>(`/items/${id}/approve`, { version_id: info.versionId })
      let done = false
      if (official && res.status === 'approved') {
        try { await post(`/items/${id}/official`, { official: true }); done = true } catch { /* chủ sở hữu trùng người duyệt thì bỏ qua */ }
      }
      onDone(res, done)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'version_changed') { toast.warn('Bài vừa được sửa, xem lại trước khi duyệt'); setTick((t) => t + 1) }
      else toast.error(e instanceof ApiError ? e.full : String(e))
    } finally { setBusy(false) }
  }
  const low = info && info.type === 'sop' && info.compliancePct != null && info.compliancePct < 100
  return (
    <Modal title={`Duyệt “${title}”?`} size="md" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !info || info.empty} onClick={() => void go()}>{busy && <Loader2 size={15} className="animate-spin" />}{official ? 'Duyệt & đóng dấu chính thống' : info ? `Duyệt phiên bản v${info.to}` : 'Duyệt'}</button></>}>
      <div className="flex flex-col gap-3 text-sm leading-relaxed">
        {!info && !error && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải thay đổi…</div>}
        {error && <div className="text-red-700">{error}</div>}
        {info && <>
          <p className="m-0">Bạn sắp duyệt <b>phiên bản v{info.to}</b>{info.from ? <>, thay cho bản đang dùng <b>v{info.from}</b></> : ' (bản đầu tiên, chưa có bản nào đang dùng)'}. Duyệt xong là xuất bản, không hoàn tác được.</p>
          <ScreeningSlip id={id} />
          <AiLabels id={id} />
          {info.note && <p className="m-0"><span className="text-muted">Người sửa ghi: </span>{changeNoteText(info.note)}</p>}
          {info.from && (
            <div className="rounded-lg border border-line p-3">
              <div className="text-xs font-bold text-muted mb-1.5">THAY ĐỔI SO VỚI BẢN ĐANG DÙNG (v{info.from})</div>
              {info.sop ? <SopSummary diff={info.sop} />
                : info.added === 0 && info.removed === 0 ? <div className="text-muted">Nội dung không đổi (có thể chỉ đổi tiêu đề, thẻ hoặc thông tin khác).</div>
                  : <div className="flex gap-2 items-center"><Pill sm tone="ok">Thêm {info.added} dòng</Pill><Pill sm tone="bad">Bớt {info.removed} dòng</Pill></div>}
            </div>)}
          {low && <div className="flex gap-2 items-start rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-3"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span>Quy trình này mới đạt <b>{info.compliancePct}%</b> độ đạt chuẩn, chưa đủ 100%. Cân nhắc trả lại để bổ sung trước khi duyệt.</span></div>}
          {info.empty && <div className="flex gap-2 items-start rounded-lg bg-red-50 border border-red-200 text-red-900 p-3"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Bài này chưa có nội dung</b> và không có tệp nào đọc được, nên hệ thống sẽ không cho duyệt. Hãy trả lại để người soạn bổ sung.</span></div>}
          {info.clashes.length > 0 && <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-3 flex flex-col gap-2"><div className="flex gap-2 items-start"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Quy trình ghi lệch số liệu ở {info.clashes.length} chỗ.</b> Vẫn duyệt được, nhưng nên hỏi người soạn con số nào đúng:</span></div><ContradictionList items={info.clashes} /></div>}
          <label className="check"><input type="checkbox" checked={official} onChange={(e) => setOfficial(e.target.checked)} /><span><b>Đóng dấu nguồn chính thống</b><br /><span className="text-muted">AI sẽ ưu tiên bản này. Chỉ chọn khi bạn đã đối chiếu với bản gốc.</span></span></label>
        </>}
      </div>
    </Modal>)
}

export interface BatchRow { id: number; title: string; version: number; type: string; compliancePct: number | null }

export function BatchApproveDialog({ rows, official, onClose, onDone }: { rows: BatchRow[]; official: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ ok: number[]; failed: { id: number; reason: string }[]; official_failed: { id: number; reason: string }[] } | null>(null)
  const low = rows.filter((r) => r.type === 'sop' && r.compliancePct != null && r.compliancePct < 100)
  const name = (id: number) => rows.find((r) => r.id === id)?.title || `Bài #${id}`
  async function go() {
    setBusy(true)
    try {
      const r = await post<{ ok: number[]; failed: { id: number; reason: string }[]; official_failed: { id: number; reason: string }[] }>('/items/approve-batch', { ids: rows.map((x) => x.id), official: official || undefined })
      if (!r.failed.length && !r.official_failed.length) { toast.ok(`Đã duyệt ${r.ok.length} bài${official ? ' và đóng dấu chính thống' : ''}`); onDone(); return }
      setRes(r)
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  if (res) {
    return (
      <Modal title="Kết quả duyệt hàng loạt" size="md" onClose={onDone} footer={<button className="btn" onClick={onDone}>Đóng</button>}>
        <div className="flex flex-col gap-3 text-sm">
          <p className="m-0">Đã duyệt <b>{res.ok.length}</b> bài, <b>{res.failed.length}</b> bài chưa duyệt được.</p>
          {res.failed.length > 0 && <ul className="m-0 pl-5">{res.failed.map((f) => <li key={f.id}><b>{name(f.id)}</b>: {f.reason}</li>)}</ul>}
          {res.official_failed.length > 0 && <><p className="m-0">Đã duyệt nhưng chưa đóng dấu chính thống được:</p><ul className="m-0 pl-5">{res.official_failed.map((f) => <li key={f.id}><b>{name(f.id)}</b>: {f.reason}</li>)}</ul></>}
        </div>
      </Modal>)
  }
  return (
    <Modal title={official ? `Duyệt & đóng dấu chính thống ${rows.length} bài?` : `Duyệt ${rows.length} bài?`} size="md" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy} onClick={() => void go()}>{busy && <Loader2 size={15} className="animate-spin" />}{official ? `Duyệt & đóng dấu (${rows.length})` : `Duyệt (${rows.length})`}</button></>}>
      <div className="flex flex-col gap-3 text-sm leading-relaxed">
        <p className="m-0">Mỗi bài vẫn được kiểm quyền và trạng thái riêng; bài nào không duyệt được sẽ nằm trong danh sách báo lại. Duyệt xong là xuất bản, không hoàn tác được.</p>
        {low.length > 0 && <div className="flex gap-2 items-start rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-3"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>{low.length} quy trình chưa đạt 100%</b> độ đạt chuẩn: {low.map((r) => `${r.title} (${r.compliancePct}%)`).join('; ')}.</span></div>}
        <ul className="m-0 pl-5 max-h-[260px] overflow-auto">{rows.map((r) => <li key={r.id}>{r.title} <span className="text-muted">v{r.version}</span></li>)}</ul>
      </div>
    </Modal>)
}
