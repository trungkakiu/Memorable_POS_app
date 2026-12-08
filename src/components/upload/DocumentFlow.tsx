// Luồng Tài liệu: Chọn tệp → Kiểm tra (đặt tên, chọn lĩnh vực chung) → Xong. Không gọi AI.
import { usePublishUi } from '../../lib/publish'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Clock, Eye, Lightbulb, Loader2, RotateCcw, UploadCloud, X, XCircle } from 'lucide-react'
import clsx from 'clsx'
import { LocalFile, fromBrowserFile, pickLocalFiles, post } from '../../lib/api'
import { RISK_LABEL, SENS_LABEL } from '../../lib/format'
import { LEVELS, levelName } from '../../lib/knowledgeLevel'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { DRIVE_CHANGED, FileIcon, friendly } from '../drive/common'
import Dots from './Dots'
import UploadZone from './UploadZone'
import TemplateCard from './TemplateCard'
import { SpaceRef, fileState, uploadOne } from './uploadApi'
import BusinessPicker from '../nghiepvu/BusinessPicker'
import { AUTO_PLACE, Placement, SuggestedPlace, placeFields, suggestText } from '../../lib/nghiepVu'
import BatchResult from './BatchResult'
import { DriveLinkPanel, type DriveImported } from './DriveLink'
import ViewNow from './ViewNow'
import { newBatchId, saveLocalBatch } from './batchApi'

interface Job { key: string; file: LocalFile; sub?: string[]; title: string; state: 'queue' | 'up' | 'read' | 'ready' | 'dup' | 'bad'; pct?: number; msg?: string; itemId?: number; dupItem?: { id: number; title: string }; spaceId?: number | ''; hint?: { id: number; reason: string; uncertain?: boolean } | null; place?: SuggestedPlace | null }
interface Props { files?: LocalFile[]; subPaths?: string[][]; space?: SpaceRef; folderId?: number | null; onClose: () => void; /** Mở sẵn cách "Từ link Google Drive" ở bước chọn tệp */ startDrive?: boolean; /** Kiến thức chuyên môn của một nghiệp vụ: ô Nghiệp vụ thay ô lĩnh vực, mỗi tệp tự xếp */ withBusiness?: boolean }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function DocumentFlow({ files, subPaths, space, folderId, onClose, withBusiness = false, startDrive = false }: Props) {
  const nav = useNavigate()
  const pub = usePublishUi()
  const spaces = useAuth((s) => s.spaces)
  const alive = useRef(true)
  const ensured = useRef(new Map<string, Promise<number>>())
  const batch = useRef(newBatchId())
  const [step, setStep] = useState<1 | 2 | 3>(files?.length ? 2 : 1)
  const [jobs, setJobs] = useState<Job[]>([])
  const [spaceId, setSpaceId] = useState<number | ''>(space?.id ?? '')
  const [place, setPlace] = useState<Placement>(AUTO_PLACE) // withBusiness: "Để AI xếp" (mỗi tệp một chỗ) hoặc một nghiệp vụ chung cho cả lô
  const bulk = useRef<number | ''>(space?.id ?? '') // bản mới nhất của "Áp cho tất cả" cho các hàm chạy nền
  const [sens, setSens] = useState<'internal' | 'restricted'>(space?.default_sensitivity_level || 'internal')
  const [risk, setRisk] = useState('')
  const [level, setLevel] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  const [drive, setDrive] = useState(startDrive) // cách thứ hai ở bước 1: lấy tệp từ link Google Drive
  const [viewing, setViewing] = useState<string | null>(null) // khóa tệp đang xem ngay
  const [sent, setSent] = useState<{ ok: number; failed: number; draft: boolean; firstId?: number }>({ ok: 0, failed: 0, draft: false })
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const set = (key: string, p: Partial<Job>) => alive.current && setJobs((x) => x.map((j) => (j.key === key ? { ...j, ...p } : j)))
  // Chưa chọn lĩnh vực thì tạm để ở "Chưa phân loại"; lĩnh vực chung chọn ở bước kiểm tra sẽ chuyển tệp sang đúng chỗ
  const holdingNow = () => { const sp = useAuth.getState().spaces; return space?.id ?? sp.find((s) => s.name === 'Chưa phân loại')?.id ?? sp[0]?.id }
  // Gốc lỗi "lần đầu nào cũng lỗi": danh sách lĩnh vực nạp nền sau khi mở trang; chọn tệp quá sớm thì chưa có lĩnh vực nào. Đợi nạp xong (tối đa 2 lần) rồi mới gửi.
  async function ensureHolding() {
    for (let i = 0; i < 3 && !holdingNow(); i++) { try { await useAuth.getState().loadCatalog() } catch { /* thử lại */ } if (!holdingNow()) await wait(600) }
    return holdingNow()
  }

  function ensureSub(sid: number, sub: string[]) {
    const k = JSON.stringify(sub)
    let p = ensured.current.get(k)
    if (!p) { p = post<{ id: number }>('/drive/folders/ensure', { space_id: sid, parent_id: folderId ?? undefined, path: sub }).then((r) => r.id); p.catch(() => ensured.current.delete(k)); ensured.current.set(k, p) }
    return p
  }
  // Tệp đọc xong: điền sẵn lĩnh vực gợi ý (nếu có); người dùng đã chọn "Áp cho tất cả" thì tệp không có gợi ý dùng lĩnh vực đó
  function markReady(key: string, p: { title?: string; hint?: Job['hint']; place?: SuggestedPlace | null }) {
    if (!alive.current) return
    setJobs((x) => x.map((j) => {
      if (j.key !== key) return j
      const sid = space ? space.id : p.hint ? p.hint.id : j.spaceId !== undefined && j.spaceId !== '' ? j.spaceId : bulk.current
      return { ...j, state: 'ready', ...(p.title ? { title: p.title } : {}), hint: p.hint || null, place: p.place || null, spaceId: sid === undefined ? '' : sid }
    }))
  }
  async function watch(key: string, id: number) {
    set(key, { state: 'read', itemId: id })
    for (let i = 0; i < 40 && alive.current; i++) {
      try {
        const s = await fileState(id)
        if (s.state !== 'reading') return markReady(key, { title: s.suggested_title || s.title, hint: s.suggested_space_id ? { id: s.suggested_space_id, reason: s.suggested_space_reason || 'Khớp nội dung tài liệu', uncertain: !!s.suggested_space_uncertain } : null, place: s.suggested_placement || null })
      } catch { /* thử lại */ }
      await wait(1500)
    }
    markReady(key, {}) // đọc lâu: vẫn xác nhận được, tên lấy từ tên tệp
  }
  async function send(j: Job, allowDup = false) {
    const holding = await ensureHolding()
    if (!holding) return set(j.key, { state: 'bad', msg: 'Chưa tải được danh sách lĩnh vực. Hãy bấm Thử lại.' })
    set(j.key, { state: 'up', msg: undefined, pct: 0 })
    let folder = space ? folderId ?? undefined : undefined
    if (space && j.sub?.length) { try { folder = await ensureSub(space.id, j.sub) } catch (e) { return set(j.key, { state: 'bad', msg: friendly(e, 'Chưa tạo được thư mục') }) } }
    const r = await uploadOne(j.file, { space_id: holding, folder_id: folder, data_kind: 'document', sensitivity_level: space?.default_sensitivity_level || 'internal', batch_id: batch.current }, allowDup, (pct) => set(j.key, { pct }))
    if (r.ok && r.itemId) { window.dispatchEvent(new Event(DRIVE_CHANGED)); return void watch(j.key, r.itemId) }
    set(j.key, r.dup ? { state: 'dup', msg: r.msg, dupItem: r.dupItem } : { state: 'bad', msg: r.msg })
  }
  async function start(list: LocalFile[], subs?: string[][]) {
    const js: Job[] = list.map((file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, file, sub: subs?.[i], title: file.name.replace(/\.[^.]+$/, ''), state: 'queue' }))
    batch.current = newBatchId() // mỗi lần chọn tệp là một lô mới
    setJobs(js); setStep(2)
    for (const j of js) await send(j) // lần lượt để báo được kết quả từng tệp
  }
  // Tệp đã được máy chủ nạp từ Drive (đi đường tải lên như tệp từ máy): vào bước Kiểm tra, theo dõi việc đọc nền rồi xác nhận như bình thường
  function fromDrive(items: DriveImported[], batchId: string) {
    batch.current = batchId
    const js: Job[] = items.map((it, i) => ({ key: `gd-${Date.now()}-${i}-${it.item_id}`, file: { name: it.filename, size: 0, bytes: null }, title: it.title, state: 'read', itemId: it.item_id }))
    setDrive(false); setJobs(js); setStep(2)
    js.forEach((j) => void watch(j.key, j.itemId!))
  }
  const auto = useRef(false) // chống chạy hai lần (StrictMode): mỗi tệp chỉ được gửi một lần
  useEffect(() => { if (files?.length && !auto.current) { auto.current = true; void start(files, subPaths) } }, []) // eslint-disable-line

  // Ghi nhớ trên máy các tệp không gửi được để xem lại trong "Lô tải gần đây" (máy chủ không có mục cho tệp bị từ chối)
  const notSent = jobs.filter((j) => (j.state === 'bad' || j.state === 'dup') && !j.itemId)
  useEffect(() => {
    if (!jobs.length) return
    saveLocalBatch({ id: batch.current, at: Date.now(), total: jobs.length, failed: notSent.map((j) => ({ name: j.file.name, msg: j.msg || 'Lỗi', dup: j.state === 'dup' })) })
  }, [jobs]) // eslint-disable-line

  async function retryFailed() {
    const again = jobs.filter((j) => (j.state === 'bad' || j.state === 'dup') && !j.itemId)
    if (!again.length) return
    setStep(2)
    setJobs((x) => x.map((j) => (again.includes(j) ? { ...j, state: 'queue', msg: undefined } : j)))
    for (const j of again) await send(j, j.state === 'dup')
  }

  async function pick() {
    try { const f = await pickLocalFiles(); if (f.length) void start(f) } catch (e) { toast.error(friendly(e, 'Không mở được hộp chọn tệp.')) }
  }
  async function drop(list: File[]) { if (list.length) void start(await Promise.all(list.map(fromBrowserFile))) }

  const ready = jobs.filter((j) => j.state === 'ready')
  const working = jobs.some((j) => j.state === 'queue' || j.state === 'up' || j.state === 'read')
  const finished = jobs.filter((j) => !(j.state === 'queue' || j.state === 'up' || j.state === 'read')).length
  const missing = withBusiness ? (place.auto ? ready.filter((j) => !j.place?.space).length : 0) : space ? 0 : ready.filter((j) => j.spaceId === undefined || j.spaceId === '').length
  const canSend = !busy && !working && ready.length > 0 && missing === 0
  const why: { chip?: string; text?: string } | null = canSend || busy ? null
    : working ? { text: `Đang xử lý ${finished}/${jobs.length} tệp…` }
    : ready.length === 0 ? { text: 'Chưa có tệp đọc được' }
    : missing > 0 ? { chip: withBusiness ? `Còn ${missing} tệp chưa có chỗ xếp` : `Còn ${missing} tệp chưa chọn lĩnh vực` } : null

  async function confirm(submit: boolean) {
    setBusy(true)
    try {
      const titles: Record<number, string> = {}
      ready.forEach((j) => { titles[j.itemId!] = j.title })
      // Có ô Nghiệp vụ: chọn tay -> cả lô vào nghiệp vụ đó; "Để AI xếp" -> mỗi tệp theo gợi ý riêng của nó (tạo mới nếu cần, gắn "AI tạo")
      const where = withBusiness
        ? (place.auto
          ? { placement_by_file: Object.fromEntries(ready.map((j) => [j.itemId, placeFields(AUTO_PLACE, j.place).placement])) }
          : { space_id: place.spaceId!, ...(place.businessId ? { business_by_file: Object.fromEntries(ready.map((j) => [j.itemId, place.businessId])) } : {}), space_by_file: Object.fromEntries(ready.map((j) => [j.itemId, place.spaceId])) })
        : { space_id: Number(space ? space.id : spaceId || ready[0]?.spaceId), space_by_file: Object.fromEntries(ready.map((j) => [j.itemId, Number(space ? space.id : j.spaceId)])) }
      const r = await post<{ ok: { id: number }[]; failed: { id: number; reason: string }[] }>('/drive/files/confirm-batch', {
        ids: ready.map((j) => j.itemId), ...where, submit, titles, ...(submit ? pub.extra : {}),
        sensitivity_level: sens === 'restricted' ? 'restricted' : undefined, risk_level: risk || undefined, knowledge_level: level === '' ? undefined : level,
      })
      window.dispatchEvent(new Event(DRIVE_CHANGED))
      const bad = new Map(r.failed.map((f) => [f.id, f.reason]))
      setJobs((x) => x.map((j) => (j.itemId && bad.has(j.itemId) ? { ...j, state: 'bad', msg: bad.get(j.itemId) } : j)))
      if (r.ok.length) { setSent({ ok: r.ok.length, failed: r.failed.length, draft: !submit, firstId: r.ok[0].id }); setStep(3) }
    } catch (e) { toast.error(friendly(e, 'Chưa gửi được. Hãy thử lại.')) } finally { setBusy(false) }
  }

  const restart = () => { setJobs([]); setStep(1) }
  const view = () => { onClose(); nav(`/lo-tai-len/${encodeURIComponent(batch.current)}`) }

  return (
    <Modal title="Tải tài liệu" size="lg" className="wiz" closable={!busy && !viewing} onClose={onClose}
      footer={step === 2
        ? <><button className="btn outline" onClick={onClose}>{working ? 'Đóng, tải tiếp ở nền' : 'Hủy'}</button>
          <span className="wiz-foot">
            {why && <span className="text-sm text-amber-800 font-bold" role="status">{why.chip
              ? <button type="button" className="sop-chip" onClick={() => { const m = ready.find((j) => j.spaceId === undefined || j.spaceId === ''); const el = document.getElementById(m ? `wiz-sp-${m.key}` : 'wiz-field-space'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement | null)?.focus({ preventScroll: true }) }}>{why.chip}</button>
              : why.text}</span>}
            <button className="btn outline" disabled={!canSend} onClick={() => void confirm(false)}>Lưu nháp</button>
            {pub.tick}
            <button className="btn" disabled={!canSend} onClick={() => void confirm(true)}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}{pub.label}{ready.length > 0 ? ` (${ready.length})` : ''}</button>
          </span></>
        : step === 3
          ? <span className="wiz-foot"><button className="btn outline" onClick={restart}>Tải thêm</button><button className="btn outline" onClick={onClose}>Đóng</button><button className="btn" onClick={view}>Xem tất cả trong kho</button></span>
          : <button className="btn outline" onClick={onClose}>Hủy</button>}>
      <Dots labels={['Chọn tệp', 'Kiểm tra', 'Xong']} at={step} />
      {step === 1 && (drive
        ? <DriveLinkPanel mode="import" kind="document" onBack={() => setDrive(false)} onImported={fromDrive}
          fields={async () => ({ space_id: await ensureHolding(), folder_id: space ? folderId ?? undefined : undefined, sensitivity_level: space?.default_sensitivity_level || 'internal' })} />
        : <>
          <UploadZone formats="Word, Excel, PDF, TXT, MD, ảnh" onPick={() => void pick()} onDropFiles={(fs) => void drop(fs)} onDrive={() => setDrive(true)} />
          <TemplateCard kind="document" />
        </>)}
      {step === 2 && <>
        {withBusiness && (
          <div className="wiz-top" style={{ display: 'block' }}>
            <Field label="Nghiệp vụ" hint="Chọn một nghiệp vụ cho cả lô, hoặc để AI xếp từng tệp vào đúng chỗ">
              <BusinessPicker id="wiz-field-space" value={place} onChange={setPlace} suggestion={ready.length === 1 ? ready[0].place : null} waiting={ready.length === 0} autoLabel="Để AI xếp: mỗi tệp một chỗ" />
            </Field>
          </div>)}
        {!space && !withBusiness && (
          <div className="wiz-top">
            <Field label="Áp cho tất cả" hint="Chọn một lĩnh vực cho mọi tệp, rồi đổi riêng từng tệp ở dưới nếu cần">
              <select id="wiz-field-space" className="select" value={spaceId} onChange={(e) => { const v = e.target.value ? Number(e.target.value) : ''; setSpaceId(v); bulk.current = v; if (v !== '') setJobs((x) => x.map((j) => (j.state === 'ready' ? { ...j, spaceId: v } : j))); const d = spaces.find((s) => s.id === v)?.default_sensitivity_level; if (d === 'restricted') setSens('restricted') }}>
                <option value="">{ready.length > 0 && missing === 0 ? 'Theo từng tệp' : 'Chọn'}</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>)}
        {jobs.length > 0 && (
          <div className="bres-sum" aria-live="polite">
            <div className="bres-prog"><b>Đã xong {finished}/{jobs.length}{notSent.length > 0 && ` (có ${notSent.length} lỗi)`}</b>{working && <span className="bres-wait"><Loader2 size={16} className="animate-spin" aria-hidden />Đang gửi và đọc từng tệp</span>}</div>
            <div className="bres-bar" role="progressbar" aria-valuemin={0} aria-valuemax={jobs.length} aria-valuenow={finished}><span style={{ width: `${Math.round((finished / jobs.length) * 100)}%` }} /></div>
            {!working && notSent.length > 0 && <button type="button" className="btn bres-retry" onClick={() => void retryFailed()}><RotateCcw size={18} aria-hidden />Thử lại các tệp lỗi ({notSent.length})</button>}
          </div>)}
        <ul className="wiz-rows">
          {jobs.map((j) => (
            <li key={j.key} className={clsx('wiz-row', j.state === 'bad' && 'bad')}>
              <div className="wiz-r1">
                <FileIcon name={j.file.name} size={22} />
                <textarea className="input wiz-name" rows={2} value={j.title} aria-label={`Tên của ${j.file.name}`} disabled={j.state !== 'ready'} onChange={(e) => set(j.key, { title: e.target.value })} />
                <button type="button" className="wiz-x" aria-label={`Bỏ ${j.file.name}`} onClick={() => setJobs((x) => x.filter((y) => y.key !== j.key))}><X size={18} /></button>
              </div>
              <div className="wiz-r2">
                <span className={clsx('st', j.state === 'ready' ? 'ok' : j.state === 'bad' || j.state === 'dup' ? 'bad' : 'wait')}>
                  {j.state === 'queue' ? <><Clock size={16} aria-hidden />Chờ tới lượt</>
                    : j.state === 'up' ? <><UploadCloud size={16} aria-hidden />Đang gửi{j.pct ? ` ${j.pct}%` : ''}</>
                      : j.state === 'read' ? <><Loader2 size={16} className="animate-spin" aria-hidden />Đang đọc nội dung</>
                        : j.state === 'ready' ? <><CheckCircle2 size={16} aria-hidden />Đã đọc xong</>
                          : j.state === 'dup' ? <><XCircle size={16} aria-hidden />Đã có trong kho</> : <><XCircle size={16} aria-hidden />Lỗi</>}
                </span>
                {j.state === 'ready' && j.file.bytes && <button type="button" className="btn outline wiz-view" aria-label="Xem tài liệu" title="Xem" onClick={() => setViewing(j.key)}><Eye size={22} aria-hidden /></button>}
              </div>
              {j.state === 'ready' && withBusiness && place.auto && (
                <div className="wiz-sp"><span className="text-sm" style={{ fontWeight: 600 }}>{j.place?.space ? <><span className="text-muted">AI xếp vào: </span>{suggestText(j.place)}</> : <span className="text-amber-800">Chưa có gợi ý, hãy chọn nghiệp vụ ở trên</span>}</span></div>)}
              {j.state === 'ready' && !space && !withBusiness && (
                <div className="wiz-sp">
                  {j.hint && j.spaceId === j.hint.id && <span className="wiz-hint">{j.hint.uncertain ? 'Gợi ý (chưa chắc, kiểm tra lại)' : "Gợi ý theo nội dung tài liệu"}</span>}
                  <select id={`wiz-sp-${j.key}`} className="select" aria-label={`Lĩnh vực của ${j.file.name}`} value={j.spaceId ?? ''} onChange={(e) => set(j.key, { spaceId: e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">Chọn lĩnh vực</option>{spaces.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                  </select>
                </div>)}
              {(j.state === 'bad' || j.state === 'dup') && <div className="wiz-note">{j.state === 'bad' && j.msg}{j.state === 'dup' && j.dupItem && <>Trùng với: <a href={`#/items/${j.dupItem.id}`} target="_blank" rel="noreferrer" className="underline font-bold">{j.dupItem.title}</a></>}{j.state === 'dup' && <> <button type="button" className="btn outline sm" style={{ minHeight: 44 }} onClick={() => void send(j, true)}>Vẫn tải</button></>}{j.state === 'bad' && !j.itemId && <> <button type="button" className="btn outline sm" style={{ minHeight: 44 }} onClick={() => void send(j)}>Thử lại</button></>}</div>}
            </li>))}
        </ul>
        <details className="wiz-opt">
          <summary>Tùy chọn ▾</summary>
          <div className="wiz-opt-body">
            <Field label="Ai xem" hint="Hạn chế = tài liệu mật, không gửi cho AI"><select className="select" value={sens} onChange={(e) => setSens(e.target.value as 'internal' | 'restricted')}>{Object.entries(SENS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Mức duyệt" hint="Quyết định số người duyệt"><select className="select" value={risk} onChange={(e) => setRisk(e.target.value)}><option value="">Mặc định</option>{Object.entries(RISK_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Cấp kiến thức" hint="Người dưới cấp này không xem được"><select className="select" value={level} onChange={(e) => setLevel(e.target.value ? Number(e.target.value) : '')}><option value="">Theo lĩnh vực</option>{LEVELS.map((l) => <option key={l} value={l}>{levelName(l)}</option>)}</select></Field>
          </div>
        </details>
      </>}
      {step === 3 && <>
        <div className="wiz-done"><CheckCircle2 aria-hidden />{sent.draft ? `Đã lưu ${sent.ok} tệp` : (pub.admin ? `Đã đăng ${sent.ok} tệp` : `Đã gửi ${sent.ok} tệp`)}</div>
        <BatchResult batchId={batch.current} failed={notSent.map((j) => ({ name: j.file.name, msg: j.msg || 'Lỗi', dup: j.state === 'dup' }))} onRetry={notSent.length ? () => void retryFailed() : undefined} onNavigate={onClose} />
      </>}
      {(() => { const v = jobs.find((j) => j.key === viewing); return v?.file.bytes ? <ViewNow name={v.file.name} bytes={v.file.bytes} onClose={() => setViewing(null)} /> : null })()}
    </Modal>)
}
