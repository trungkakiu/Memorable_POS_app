// Luồng Tài liệu: Chọn tệp → Kiểm tra (đặt tên, chọn lĩnh vực chung) → Xong. Không gọi AI.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2, Upload, X } from 'lucide-react'
import clsx from 'clsx'
import { LocalFile, fromBrowserFile, pickLocalFiles, post } from '../../lib/api'
import { RISK_LABEL, SENS_LABEL } from '../../lib/format'
import { LEVELS, levelName } from '../../lib/knowledgeLevel'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { DRIVE_CHANGED, FileIcon, friendly } from '../drive/common'
import Dots from './Dots'
import { SpaceRef, fileState, uploadOne } from './uploadApi'

interface Job { key: string; file: LocalFile; sub?: string[]; title: string; state: 'up' | 'read' | 'ready' | 'dup' | 'bad'; msg?: string; itemId?: number; dupItem?: { id: number; title: string } }
interface Props { files?: LocalFile[]; subPaths?: string[][]; space?: SpaceRef; folderId?: number | null; onClose: () => void }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function DocumentFlow({ files, subPaths, space, folderId, onClose }: Props) {
  const nav = useNavigate()
  const spaces = useAuth((s) => s.spaces)
  const alive = useRef(true)
  const ensured = useRef(new Map<string, Promise<number>>())
  const [step, setStep] = useState<1 | 2 | 3>(files?.length ? 2 : 1)
  const [jobs, setJobs] = useState<Job[]>([])
  const [spaceId, setSpaceId] = useState<number | ''>(space?.id ?? '')
  const [sens, setSens] = useState<'internal' | 'restricted'>(space?.default_sensitivity_level || 'internal')
  const [risk, setRisk] = useState('')
  const [level, setLevel] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<{ ok: number; failed: number; draft: boolean; firstId?: number }>({ ok: 0, failed: 0, draft: false })
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const set = (key: string, p: Partial<Job>) => alive.current && setJobs((x) => x.map((j) => (j.key === key ? { ...j, ...p } : j)))
  // Chưa chọn lĩnh vực thì tạm để ở "Chưa phân loại"; lĩnh vực chung chọn ở bước kiểm tra sẽ chuyển tệp sang đúng chỗ
  const holding = space?.id ?? spaces.find((s) => s.name === 'Chưa phân loại')?.id ?? spaces[0]?.id

  function ensureSub(sid: number, sub: string[]) {
    const k = JSON.stringify(sub)
    let p = ensured.current.get(k)
    if (!p) { p = post<{ id: number }>('/drive/folders/ensure', { space_id: sid, parent_id: folderId ?? undefined, path: sub }).then((r) => r.id); p.catch(() => ensured.current.delete(k)); ensured.current.set(k, p) }
    return p
  }
  async function watch(key: string, id: number) {
    set(key, { state: 'read', itemId: id })
    for (let i = 0; i < 40 && alive.current; i++) {
      try {
        const s = await fileState(id)
        if (s.state !== 'reading') return set(key, { state: 'ready', title: s.suggested_title || s.title })
      } catch { /* thử lại */ }
      await wait(1500)
    }
    set(key, { state: 'ready' }) // đọc lâu: vẫn xác nhận được, tên lấy từ tên tệp
  }
  async function send(j: Job, allowDup = false) {
    if (!holding) return set(j.key, { state: 'bad', msg: 'Chưa có lĩnh vực nào' })
    set(j.key, { state: 'up', msg: undefined })
    let folder = space ? folderId ?? undefined : undefined
    if (space && j.sub?.length) { try { folder = await ensureSub(space.id, j.sub) } catch (e) { return set(j.key, { state: 'bad', msg: friendly(e, 'Chưa tạo được thư mục') }) } }
    const r = await uploadOne(j.file, { space_id: holding, folder_id: folder, data_kind: 'document', sensitivity_level: space?.default_sensitivity_level || 'internal' }, allowDup)
    if (r.ok && r.itemId) { window.dispatchEvent(new Event(DRIVE_CHANGED)); return void watch(j.key, r.itemId) }
    set(j.key, r.dup ? { state: 'dup', msg: r.msg, dupItem: r.dupItem } : { state: 'bad', msg: r.msg })
  }
  async function start(list: LocalFile[], subs?: string[][]) {
    const js: Job[] = list.map((file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, file, sub: subs?.[i], title: file.name.replace(/\.[^.]+$/, ''), state: 'up' }))
    setJobs(js); setStep(2)
    for (const j of js) await send(j) // lần lượt để báo được kết quả từng tệp
  }
  useEffect(() => { if (files?.length) void start(files, subPaths) }, []) // eslint-disable-line

  async function pick() {
    try { const f = await pickLocalFiles(); if (f.length) void start(f) } catch (e) { toast.error(friendly(e, 'Không mở được hộp chọn tệp.')) }
  }
  async function drop(list: File[]) { if (list.length) void start(await Promise.all(list.map(fromBrowserFile))) }

  const ready = jobs.filter((j) => j.state === 'ready')
  const working = jobs.some((j) => j.state === 'up' || j.state === 'read')
  const canSend = !busy && !working && ready.length > 0 && spaceId !== ''
  const why: { chip?: string; text?: string } | null = canSend || busy ? null
    : working ? { text: 'Đang đọc tệp…' }
    : ready.length === 0 ? { text: 'Chưa có tệp đọc được' }
    : spaceId === '' ? { chip: 'Lĩnh vực' } : null

  async function confirm(submit: boolean) {
    setBusy(true)
    try {
      const titles: Record<number, string> = {}
      ready.forEach((j) => { titles[j.itemId!] = j.title })
      const r = await post<{ ok: { id: number }[]; failed: { id: number; reason: string }[] }>('/drive/files/confirm-batch', {
        ids: ready.map((j) => j.itemId), space_id: Number(spaceId), submit, titles,
        sensitivity_level: sens === 'restricted' ? 'restricted' : undefined, risk_level: risk || undefined, knowledge_level: level === '' ? undefined : level,
      })
      window.dispatchEvent(new Event(DRIVE_CHANGED))
      const bad = new Map(r.failed.map((f) => [f.id, f.reason]))
      setJobs((x) => x.map((j) => (j.itemId && bad.has(j.itemId) ? { ...j, state: 'bad', msg: bad.get(j.itemId) } : j)))
      if (r.ok.length) { setSent({ ok: r.ok.length, failed: r.failed.length, draft: !submit, firstId: r.ok[0].id }); setStep(3) }
    } catch (e) { toast.error(friendly(e, 'Chưa gửi được. Hãy thử lại.')) } finally { setBusy(false) }
  }

  const restart = () => { setJobs([]); setStep(1) }
  const view = () => { onClose(); nav(sent.ok === 1 && sent.firstId ? `/items/${sent.firstId}` : '/kho-tri-thuc?kho=all&xem=ds') }

  return (
    <Modal title="Tải tài liệu" size="lg" className="wiz" closable={!busy} onClose={onClose}
      footer={step === 2
        ? <><button className="btn outline" onClick={onClose}>Hủy</button>
          <span className="wiz-foot">
            {why && <span className="text-sm text-amber-800 font-bold" role="status">{why.chip
              ? <>Còn thiếu: <button type="button" className="sop-chip" onClick={() => { const el = document.getElementById('wiz-field-space'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement | null)?.focus({ preventScroll: true }) }}>{why.chip}</button></>
              : why.text}</span>}
            <button className="btn outline" disabled={!canSend} onClick={() => void confirm(false)}>Lưu nháp</button>
            <button className="btn" disabled={!canSend} onClick={() => void confirm(true)}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Gửi duyệt{ready.length > 0 ? ` (${ready.length})` : ''}</button>
          </span></>
        : step === 3
          ? <span className="wiz-foot"><button className="btn outline" onClick={restart}>Tải thêm</button><button className="btn" onClick={view}>Xem</button></span>
          : <button className="btn outline" onClick={onClose}>Hủy</button>}>
      <Dots labels={['Chọn tệp', 'Kiểm tra', 'Xong']} at={step} />
      {step === 1 && (
        <button type="button" className="wiz-drop" onClick={() => void pick()}
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
          onDrop={(e) => { e.preventDefault(); void drop(Array.from(e.dataTransfer.files)) }}>
          <Upload aria-hidden />Chọn hoặc kéo tệp vào đây
        </button>)}
      {step === 2 && <>
        {!space && (
          <div className="wiz-top">
            <Field label="Lĩnh vực" hint="Áp cho mọi tệp ở dưới">
              <select id="wiz-field-space" className="select" value={spaceId} onChange={(e) => { const v = e.target.value ? Number(e.target.value) : ''; setSpaceId(v); const d = spaces.find((s) => s.id === v)?.default_sensitivity_level; if (d === 'restricted') setSens('restricted') }}>
                <option value="">Chọn</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>)}
        <ul className="wiz-rows">
          {jobs.map((j) => (
            <li key={j.key} className={clsx('wiz-row', j.state === 'bad' && 'bad')}>
              <FileIcon name={j.file.name} size={22} />
              <input className="input" value={j.title} aria-label={`Tên của ${j.file.name}`} disabled={j.state !== 'ready'} onChange={(e) => set(j.key, { title: e.target.value })} />
              <span className={clsx('st', j.state === 'ready' ? 'ok' : j.state === 'bad' || j.state === 'dup' ? 'bad' : 'wait')}>
                {j.state === 'up' || j.state === 'read' ? <><Loader2 size={14} className="animate-spin" />Đang đọc</> : j.state === 'ready' ? <><CheckCircle2 size={14} />Đã đọc</> : j.state === 'dup' ? 'Đã có' : 'Lỗi'}
              </span>
              <button type="button" className="wiz-x" aria-label={`Bỏ ${j.file.name}`} onClick={() => setJobs((x) => x.filter((y) => y.key !== j.key))}><X size={18} /></button>
              {(j.state === 'bad' || j.state === 'dup') && <div className="wiz-note">{j.msg}{j.state === 'dup' && j.dupItem && <>: <a href={`#/items/${j.dupItem.id}`} target="_blank" rel="noreferrer" className="underline font-bold">{j.dupItem.title}</a></>}{j.state === 'dup' && <> <button type="button" className="btn outline sm" style={{ minHeight: 44 }} onClick={() => void send(j, true)}>Vẫn tải</button></>}</div>}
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
      {step === 3 && (
        <div className="wiz-done"><CheckCircle2 aria-hidden />{sent.draft ? `Đã lưu ${sent.ok} tệp` : `Đã gửi ${sent.ok} tệp`}{sent.failed > 0 && <span className="wiz-note" style={{ color: '#8c1d18' }}>{sent.failed} tệp chưa gửi được</span>}</div>)}
    </Modal>)
}
