// Hộp tải tệp lên: bên trái xem trước tệp, bên phải khai vài ô đơn giản. Hai cách mở:
// - Từ Kho tệp: đã biết lĩnh vực (space) và thư mục.
// - Từ nút ở trang chủ: đã biết loại dữ liệu (kind), mặc định để AI tự chọn lĩnh vực, tệp lưu ở gốc lĩnh vực.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { CheckCircle2, Lock, Upload, Users, X } from 'lucide-react'
import { LocalFile, checkFile, deskApi, getToken, post } from '../../lib/api'
import { isPreviewable, kindOf, mimeOf } from '../../lib/preview'
import { useAuth } from '../../store/auth'
import { Field, Modal } from '../ui'
import { FileViewer } from '../FileViewer'
import { DRIVE_CHANGED, DataKind, FileIcon, KIND_LABEL, Sens, fmtSize, friendly } from './common'
import ConfirmDialog from './ConfirmDialog'

const guessKind = (name: string): DataKind | '' => (/\.(csv|tsv|xlsx|xls|ods|md)$/i.test(name) ? '' : 'document') // bảng và Markdown có thể là quy trình hoặc số liệu: phải hỏi
const TITLE: Record<DataKind, string> = { document: 'Tải tài liệu lên', process: 'Tải quy trình lên', business: 'Tải số liệu nghiệp vụ lên' }
const KINDS = Object.keys(KIND_LABEL) as DataKind[]
// Máy chủ có thể trả câu tiếng Anh: người dùng chỉ thấy lý do tiếng Việt
const isVietnamese = (m?: string | null) => !!m && /[À-ỹ]/.test(m)
const reason = (m?: string | null) => (isVietnamese(m) ? m! : 'Không tải lên được tệp này. Hãy kiểm tra tệp rồi thử lại.')

type ChosenBy = 'ai' | 'fallback' | 'user'
interface Job { key: string; file: LocalFile; sub?: string[]; kind: DataKind | ''; sens: Sens; state: 'wait' | 'send' | 'ok' | 'dup' | 'bad'; msg?: string; itemId?: number; spaceName?: string; chosenBy?: ChosenBy }
interface SpaceRef { id: number; name: string; default_sensitivity_level?: Sens | null }
interface Uploaded { item_id?: number; space_name?: string; space_chosen_by?: ChosenBy }

function AudioPane({ file, bytes }: { file: LocalFile; bytes: Uint8Array }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeOf(file.name) }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [bytes, file.name])
  return (
    <div className="dv-ul-card">
      <FileIcon name={file.name} size={40} />
      <b title={file.name}>{file.name}</b>
      <span className="text-muted">{fmtSize(file.size)}</span>
      {url && <audio src={url} controls preload="metadata" className="w-full mt-2" />}
    </div>)
}

function PreviewPane({ job }: { job: Job }) {
  const { file } = job
  const bytes = file.bytes
  if (bytes && bytes.length && isPreviewable(file.name)) {
    if (kindOf(file.name) === 'audio') return <AudioPane key={job.key} file={file} bytes={bytes} />
    return <FileViewer key={job.key} src={{ type: 'local', name: file.name, bytes }} height="var(--dv-pv-h)" toolbar={false} />
  }
  const blocked = !bytes || !!checkFile(file) // tệp không gửi được thì không hứa "lưu đầy đủ"
  return (
    <div className="dv-ul-card">
      <FileIcon name={file.name} size={40} />
      <b title={file.name}>{file.name}</b>
      <span className="text-muted">{fmtSize(file.size)}</span>
      {blocked ? <span className="dv-status-err">{reason(job.msg)}</span> : <span>Tệp này chưa xem trước được, nội dung vẫn được lưu đầy đủ</span>}
    </div>)
}

// subPaths: đường dẫn thư mục con của từng tệp (cùng thứ tự với files), dùng khi kéo cả thư mục từ máy tính vào Kho tệp
export default function UploadDialog({ files, subPaths, kind, space, folderId, where, onClose }: { files: LocalFile[]; subPaths?: string[][]; kind?: DataKind; space?: SpaceRef; folderId?: number | null; where?: string; onClose: () => void }) {
  const nav = useNavigate()
  const ensured = useRef(new Map<string, Promise<number>>()) // các tệp cùng thư mục con chỉ gọi máy chủ một lần
  const spaces = useAuth((s) => s.spaces)
  const [pick, setPick] = useState<'auto' | number | null>('auto') // chỉ dùng khi không có space
  const [switched, setSwitched] = useState(false) // đã tự bỏ "AI tự chọn" vì người dùng chọn Hạn chế
  const [batchSens, setBatchSens] = useState<Sens>(space?.default_sensitivity_level || 'internal')
  const [sensTouched, setSensTouched] = useState(false)
  const [jobs, setJobs] = useState<Job[]>(() => files.map((file, i) => {
    const bad = checkFile(file) || (file.bytes ? null : 'Không đọc được nội dung tệp')
    return { key: `${i}-${file.name}`, file, sub: subPaths?.[i], kind: kind ?? guessKind(file.name), sens: batchSens, state: bad ? 'bad' : 'wait', msg: bad || undefined }
  }))
  const [selKey, setSelKey] = useState(jobs[0]?.key)
  const [asOf, setAsOf] = useState('')
  const [running, setRunning] = useState(false)
  const [started, setStarted] = useState(false)
  const [perFile, setPerFile] = useState(false)
  const [kindOpen, setKindOpen] = useState(false)
  const [confirming, setConfirming] = useState<number | null>(null)

  const set = (key: string, p: Partial<Job>) => setJobs((x) => x.map((j) => (j.key === key ? { ...j, ...p } : j)))
  const setAll = (p: Partial<Job>) => setJobs((x) => x.map((j) => (j.state === 'wait' ? { ...j, ...p } : j)))
  const pending = jobs.filter((j) => j.state === 'wait')
  const okJobs = jobs.filter((j) => j.state === 'ok')
  const current = jobs.find((j) => j.key === selKey) || jobs[0]
  const anyRestricted = pending.some((j) => j.sens === 'restricted')
  const autoBlocked = sensTouched && anyRestricted // Hạn chế không được gửi cho AI

  // Loại dùng chung của các tệp còn chờ: '' là còn tệp chưa có loại, null là mỗi tệp một loại
  const uniqueKinds = [...new Set(pending.map((j) => j.kind))]
  const commonKind = pending.some((j) => !j.kind) ? '' : uniqueKinds.length === 1 ? uniqueKinds[0] : null
  const allKinds = [...new Set(jobs.map((j) => j.kind))] // tính trên mọi tệp để tiêu đề không đổi sau khi tải xong
  const titleKind = allKinds.length === 1 && allKinds[0] ? allKinds[0] : kind

  const missing = !pending.length ? '' : !space && pick === null ? 'Hãy chọn lĩnh vực'
    : pending.some((j) => !j.kind) ? 'Hãy chọn loại tệp'
      : pending.some((j) => j.kind === 'business') && !asOf ? 'Hãy nhập ngày của số liệu' : ''
  const canSend = !running && pending.length > 0 && !missing && (space || pick !== 'auto' || !anyRestricted)

  // Đổi lĩnh vực: áp mức mặc định của lĩnh vực mới, nhưng không tự hạ mức Hạn chế người dùng đã tự chọn
  function pickSpace(next: 'auto' | number | null) {
    setPick(next); setSwitched(false)
    const base: Sens = (typeof next === 'number' && spaces.find((s) => s.id === next)?.default_sensitivity_level) || 'internal'
    const apply = (cur: Sens): Sens => (sensTouched && cur === 'restricted' ? 'restricted' : base)
    setBatchSens(apply)
    setJobs((x) => x.map((j) => (j.state === 'wait' ? { ...j, sens: apply(j.sens) } : j)))
  }
  // Hạn chế thì không để AI đọc tệp để chọn lĩnh vực; bỏ Hạn chế thì trả lại lựa chọn AI đã tự bỏ
  function afterSens(restricted: boolean) {
    setSensTouched(true)
    if (space) return
    if (restricted && pick === 'auto') { setPick(null); setSwitched(true) }
    else if (!restricted && switched && pick === null) { setPick('auto'); setSwitched(false) }
  }
  function chooseSens(v: Sens) { setBatchSens(v); setAll({ sens: v }); afterSens(v === 'restricted') }
  function chooseJobSens(j: Job, v: Sens) {
    set(j.key, { sens: v })
    afterSens(v === 'restricted' || pending.some((x) => x.key !== j.key && x.sens === 'restricted'))
  }
  function remove(key: string) {
    const rest = jobs.filter((j) => j.key !== key)
    if (!rest.length) return onClose()
    setJobs(rest)
    if (selKey === key) setSelKey(rest[0].key)
  }

  function ensureSub(spaceId: number, sub: string[]) {
    const key = JSON.stringify(sub)
    let p = ensured.current.get(key)
    if (!p) {
      p = post<{ id: number }>('/drive/folders/ensure', { space_id: spaceId, parent_id: folderId ?? undefined, path: sub }).then((r) => r.id)
      p.catch(() => ensured.current.delete(key))
      ensured.current.set(key, p)
    }
    return p
  }
  async function sendOne(j: Job, allowDuplicate = false) {
    const spaceId = space ? space.id : pick
    if (spaceId === null) return
    set(j.key, { state: 'send', msg: undefined })
    let targetFolder = space ? folderId ?? undefined : undefined
    if (space && j.sub?.length) {
      try { targetFolder = await ensureSub(space.id, j.sub) } catch (e) { return set(j.key, { state: 'bad', msg: friendly(e, `Chưa tạo được thư mục "${j.sub.join(' / ')}" để lưu tệp này.`) }) }
    }
    const r = await deskApi().uploadForm({
      path: '/drive/upload', token: getToken(), files: [{ name: j.file.name, bytes: j.file.bytes! }],
      fields: { space_id: spaceId, folder_id: targetFolder, data_kind: j.kind || undefined, sensitivity_level: j.sens, data_as_of: j.kind === 'business' ? asOf : undefined, allow_duplicate: allowDuplicate ? 'true' : undefined },
    })
    if (!r.ok || !r.data) return set(j.key, { state: 'bad', msg: reason(r.error) })
    if (r.data.ok) {
      const u = (r.data.json?.RD as { uploaded?: Uploaded[] } | null)?.uploaded?.[0]
      set(j.key, { state: 'ok', itemId: u?.item_id, spaceName: u?.space_name, chosenBy: u?.space_chosen_by })
      window.dispatchEvent(new Event(DRIVE_CHANGED))
      return
    }
    const rd = (r.data.json?.RD || null) as { rejected?: { duplicate?: unknown; message?: string }[] } | null
    const rej = rd?.rejected?.[0]
    const msg = rej?.message || r.data.json?.RM
    if (rej?.duplicate) set(j.key, { state: 'dup', msg: isVietnamese(msg) ? msg : 'Tệp này đã có trong kho.' })
    else set(j.key, { state: 'bad', msg: reason(msg) })
  }
  async function run() {
    setRunning(true); setStarted(true)
    for (const j of pending) await sendOne(j) // gửi lần lượt để báo được kết quả từng tệp
    setRunning(false)
  }
  async function retryDuplicate(j: Job) {
    setRunning(true)
    await sendOne(j, true)
    setRunning(false)
  }

  if (confirming !== null) {
    return <ConfirmDialog id={confirming} plain={!space} onOpenFull={() => { const id = confirming; onClose(); nav(`/items/${id}`) }}
      onClose={() => { window.dispatchEvent(new Event(DRIVE_CHANGED)); onClose() }} />
  }

  const showForm = !started && pending.length > 0
  const finished = started && !running && !pending.length
  const confirmId = finished && okJobs.length === 1 ? okJobs[0].itemId : undefined
  return (
    <Modal title={<span className="dv-ul-title">{titleKind ? TITLE[titleKind] : 'Tải tệp lên'}</span>} size="xl" closable={!running} onClose={onClose}
      footer={<>
        {showForm && missing && <span className="text-sm text-muted mr-auto">{missing}</span>}
        {confirmId
          ? <><button className="btn outline" onClick={onClose}>Đóng</button><button className="btn" onClick={() => setConfirming(confirmId)}>Xác nhận ngay</button></>
          : <button className="btn outline" disabled={running} onClick={onClose}>{started || !pending.length ? 'Đóng' : 'Hủy'}</button>}
        {showForm && <button className="btn" disabled={!canSend} onClick={() => void run()}><Upload size={15} />{pending.length > 1 ? `Tải lên ${pending.length} tệp` : 'Tải lên'}</button>}
      </>}>
      <div className="dv-ul">
        <div className="dv-ul-pv">{current && <PreviewPane job={current} />}</div>

        <div className="dv-ul-form">
          {finished && okJobs.length > 0 && (
            <div className="dv-ul-done"><CheckCircle2 size={20} aria-hidden />
              <span>Đã tải lên {okJobs.length === jobs.length && jobs.length === 1 ? 'tệp của bạn' : `${okJobs.length}/${jobs.length} tệp`}.{okJobs.length > 1 && !space ? ' Bạn xác nhận từng tệp ở mục Tệp chờ xác nhận trên trang chủ.' : ''}</span>
            </div>)}

          <ul className="dv-ul-files">
            {jobs.map((j) => {
              const inline = jobs.length > 1 && j.state === 'wait' && (perFile || !j.kind)
              return (
                <li key={j.key} className={clsx('dv-ul-file', j.key === current?.key && 'on')}>
                  <div className="dv-ul-file-row">
                    <button type="button" className="dv-ul-file-main" onClick={() => setSelKey(j.key)} aria-current={j.key === current?.key}>
                      <FileIcon name={j.file.name} size={20} />
                      <span className="min-w-0 flex-1">
                        <span className="dv-ul-file-name" title={j.file.name}>{j.file.name}</span>
                        <span className="dv-ul-file-sub">
                          {j.sub?.length ? `${j.sub.join(' / ')} · ` : ''}{fmtSize(j.file.size)}
                          {j.state === 'wait' && <span> · Sẵn sàng</span>}
                          {j.state === 'send' && <span> · Đang gửi...</span>}
                          {j.state === 'ok' && <span className="dv-state ok"> · Đã lưu</span>}
                        </span>
                      </span>
                    </button>
                    {jobs.length > 1 && !running && j.state !== 'ok' && j.state !== 'send' && <button type="button" className="dv-ul-x" aria-label={`Bỏ tệp ${j.file.name}`} onClick={() => remove(j.key)}><X size={16} /></button>}
                  </div>
                  {j.state === 'ok' && j.chosenBy === 'fallback' && <div className="dv-ul-file-note warn">Chưa xếp được, tạm để ở Chưa phân loại, bạn đổi ở bước xác nhận</div>}
                  {j.state === 'ok' && j.chosenBy === 'ai' && j.spaceName && <div className="dv-ul-file-note">Đã xếp vào: <b>{j.spaceName}</b></div>}
                  {(j.state === 'bad' || j.state === 'dup') && <div className="dv-ul-file-note bad">{j.msg}</div>}
                  {j.state === 'dup' && <button className="btn outline sm dv-ul-file-act" disabled={running} onClick={() => void retryDuplicate(j)}>Vẫn tải lên</button>}
                  {inline && (
                    <div className="dv-ul-file-opts">
                      <select className="select" aria-label={`Loại của ${j.file.name}`} value={j.kind} onChange={(e) => set(j.key, { kind: e.target.value as DataKind })}>
                        <option value="">Chọn loại</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                      </select>
                      {perFile && (
                        <select className="select" aria-label={`Ai được xem ${j.file.name}`} value={j.sens} onChange={(e) => chooseJobSens(j, e.target.value as Sens)}>
                          <option value="internal">Nội bộ</option><option value="restricted">Hạn chế</option>
                        </select>)}
                    </div>)}
                </li>)
            })}
          </ul>
          {showForm && pending.length > 1 && !perFile && <button type="button" className="dv-ul-link self-start" onClick={() => setPerFile(true)}>Khai riêng từng tệp</button>}

          {showForm && <>
            <div className="dv-ul-kind">
              <span className="dv-ul-label">Loại</span>
              {kindOpen || commonKind === ''
                ? <select className="select" aria-label="Loại tệp" value={commonKind || ''} onChange={(e) => { if (e.target.value) { setAll({ kind: e.target.value as DataKind }); setKindOpen(false) } }}>
                  <option value="">Chọn loại</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
                : <><span className="pill soft sm">{commonKind ? KIND_LABEL[commonKind] : 'Tùy từng tệp'}</span><button type="button" className="dv-ul-link" onClick={() => setKindOpen(true)}>Đổi</button></>}
            </div>

            {space
              ? <div className="text-muted">Lưu vào: <b className="text-ink">{where || space.name}</b></div>
              : <Field label="Lĩnh vực">
                <select className="select" value={pick ?? ''} onChange={(e) => pickSpace(e.target.value === 'auto' ? 'auto' : e.target.value ? Number(e.target.value) : null)}>
                  <option value="auto" disabled={autoBlocked}>AI tự chọn</option>
                  <option value="">Chọn lĩnh vực</option>
                  {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {pick === 'auto' && <p className="dv-ul-hint">AI đọc tệp rồi xếp vào lĩnh vực phù hợp, bạn đổi được ở bước xác nhận</p>}
                {switched && pick === null && <p className="dv-ul-hint warn">Tài liệu Hạn chế không được gửi cho AI, nên bạn cần tự chọn lĩnh vực</p>}
                {!spaces.length && pick !== 'auto' && <p className="dv-ul-hint warn">Chưa có lĩnh vực nào. Hãy nhờ quản trị viên tạo lĩnh vực.</p>}
              </Field>}

            <div className="field">
              <label id="dv-ul-sens">Ai được xem</label>
              <div className="dv-ul-sens" role="radiogroup" aria-labelledby="dv-ul-sens">
                {([
                  { v: 'internal', Ico: Users, name: 'Nội bộ', desc: 'Mọi người trong công ty xem được sau khi duyệt' },
                  { v: 'restricted', Ico: Lock, name: 'Hạn chế', desc: 'Tài liệu mật, không gửi cho AI' },
                ] as const).map(({ v, Ico, name, desc }) => (
                  <button key={v} type="button" role="radio" aria-checked={batchSens === v} className={clsx('dv-ul-sens-card', batchSens === v && 'on')} onClick={() => chooseSens(v)}>
                    <Ico size={20} aria-hidden />
                    <span><b>{name}</b><span>{desc}</span></span>
                  </button>))}
              </div>
            </div>

            {pending.some((j) => j.kind === 'business') && (
              <Field label="Số liệu tính đến ngày"><input className="input" type="date" required value={asOf} onChange={(e) => setAsOf(e.target.value)} /></Field>
            )}
          </>}
        </div>
      </div>
    </Modal>
  )
}
