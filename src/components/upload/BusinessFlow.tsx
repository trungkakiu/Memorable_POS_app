// Luồng Bảng tra cứu (Nghiệp vụ): Chọn tệp Excel/CSV → Xem trước bảng (ngày áp dụng không bắt buộc) → Xong. Không gọi AI.
import { usePublishUi } from '../../lib/publish'
import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { LocalFile, fromBrowserFile, get, pickLocalFiles, post } from '../../lib/api'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { DRIVE_CHANGED, friendly } from '../drive/common'
import Dots from './Dots'
import { newBatchId } from './batchApi'
import UploadZone from './UploadZone'
import BusinessPicker from '../nghiepvu/BusinessPicker'
import { AUTO_PLACE, Placement, placeFields, placeReady } from '../../lib/nghiepVu'
import TemplateCard from './TemplateCard'
import { DriveLinkPanel, type DriveImported } from './DriveLink'
import { BIZ_EXT, BizPreview, SpaceRef, previewBusiness, showDate, uploadOne } from './uploadApi'

const TYPE_NAME = { number: 'Số', date: 'Ngày', text: 'Chữ' } as const
interface Props { file?: LocalFile; space?: SpaceRef; folderId?: number | null; onClose: () => void }

export default function BusinessFlow({ file: first, space, folderId, onClose }: Props) {
  const pub = usePublishUi()
  const nav = useNavigate()
  const spaces = useAuth((s) => s.spaces)
  const [step, setStep] = useState<1 | 2 | 3>(first ? 2 : 1)
  const [file, setFile] = useState<LocalFile | undefined>(first)
  const [pv, setPv] = useState<BizPreview | null>(null)
  const [loading, setLoading] = useState(!!first)
  const [err, setErr] = useState('')
  const [sheet, setSheet] = useState(0)
  const [asOf, setAsOf] = useState('')
  const [name, setName] = useState('')
  const [place, setPlace] = useState<Placement>(space ? { auto: false, spaceId: space.id, businessId: null } : AUTO_PLACE) // mặc định "Để AI xếp"; đang ở trong một lĩnh vực thì khóa lĩnh vực đó
  const [busy, setBusy] = useState(false)
  const [dup, setDup] = useState(false)
  const [dupItem, setDupItem] = useState<{ id: number; title: string } | null>(null)
  const [doneId, setDoneId] = useState<number | null>(null)
  const [draftDone, setDraftDone] = useState(false)
  const [drive, setDrive] = useState(false) // cách thứ hai ở bước 1: lấy bảng từ link Google Drive
  const [driveItem, setDriveItem] = useState<number | null>(null) // mục đã được máy chủ nạp từ Drive (thay cho bước gửi tệp từ máy)
  const [driveNote, setDriveNote] = useState('')

  async function load(f: LocalFile) {
    setFile(f); setStep(2); setLoading(true); setErr(''); setPv(null); setSheet(0)
    if (!BIZ_EXT.test(f.name)) { setLoading(false); setErr('Chỉ nhận tệp Excel hoặc CSV'); return }
    try {
      const p = await previewBusiness(f)
      setPv(p); setAsOf(p.data_as_of?.date || ''); setName(p.suggested_name)
    } catch (e) { setErr(friendly(e, 'Chưa xem trước được tệp này')) } finally { setLoading(false) }
  }
  useEffect(() => { if (first) void load(first) }, []) // eslint-disable-line

  // Bảng đã được nạp từ Drive (như tải lên): xem trước đúng bảng đó rồi đi tiếp các bước như tệp từ máy
  async function loadDrive(items: DriveImported[]) {
    const it = items[0]
    setDrive(false); setDriveItem(it.item_id); setFile({ name: it.filename, size: 0, bytes: null }); setStep(2); setLoading(true); setErr(''); setPv(null); setSheet(0)
    setDriveNote(items.length > 1 ? `Mỗi lần chỉ dùng một bảng. Đang dùng "${it.title}"; ${items.length - 1} tệp còn lại nằm ở mục Tệp chờ xác nhận.` : '')
    try {
      const p = await get<BizPreview>('/drive/business/preview', { file_id: it.item_id })
      setPv(p); setAsOf(p.data_as_of?.date || ''); setName(p.suggested_name || it.title)
    } catch (e) { setErr(friendly(e, 'Chưa xem trước được tệp này')) } finally { setLoading(false) }
  }

  async function pick() {
    try { const f = await pickLocalFiles(); if (f[0]) void load(f[0]) } catch (e) { toast.error(friendly(e, 'Không mở được hộp chọn tệp.')) }
  }

  async function submit(allowDup = false, draft = false) {
    if (!file || !placeReady(place, pv?.suggested_placement) || name.trim().length < 3) return
    setBusy(true); setErr(''); setDup(false); setDupItem(null)
    try {
      // Tệp tạm nằm ở lĩnh vực đã chọn; chưa chọn (Để AI xếp) thì ở "Chưa phân loại" rồi chuyển đúng chỗ khi xác nhận
      const hold = place.spaceId ?? space?.id ?? spaces.find((x) => x.name === 'Chưa phân loại')?.id ?? spaces[0]?.id
      if (!hold) { setErr('Chưa tải được danh sách lĩnh vực. Hãy thử lại.'); return }
      const up = driveItem ? { ok: true, itemId: driveItem } as { ok: boolean; itemId?: number; dup?: boolean; msg?: string; dupItem?: { id: number; title: string } } : await uploadOne(file, { space_id: hold, folder_id: space ? folderId ?? undefined : undefined, data_kind: 'business', ...(asOf ? { data_as_of: asOf } : {}), batch_id: newBatchId() }, allowDup)
      if (!up.ok || !up.itemId) { if (up.dup) { setDup(true); setDupItem(up.dupItem ?? null) } setErr(up.dup ? 'Tệp này đã có trong kho' : up.msg || 'Chưa tải lên được'); return }
      const rows = pv?.sheets.reduce((a, s) => a + s.row_count, 0) || 0
      await post(`/drive/files/${up.itemId}/confirm`, { title: name.trim(), summary: `${asOf ? `Áp dụng từ ${showDate(asOf)}` : ''}${asOf && rows ? ' · ' : ''}${rows ? `${rows.toLocaleString('vi-VN')} dòng` : ''}`, ...placeFields(place, pv?.suggested_placement), submit: !draft, ...(draft ? {} : pub.extra) })
      window.dispatchEvent(new Event(DRIVE_CHANGED))
      setDoneId(up.itemId); setDraftDone(draft); setStep(3)
    } catch (e) { setErr(friendly(e, 'Chưa gửi được. Hãy thử lại.')) } finally { setBusy(false) }
  }
  const cur = pv?.sheets[sheet]
  const ok = !!file && placeReady(place, pv?.suggested_placement) && name.trim().length >= 3 && !loading
  const missing = loading || !file ? [] : [name.trim().length < 3 && { id: 'bz-field-name', label: 'Tên' }, !placeReady(place, pv?.suggested_placement) && { id: 'bz-field-space', label: 'Nghiệp vụ' }].filter(Boolean) as { id: string; label: string }[]
  const restart = () => { setDriveItem(null); setDriveNote(''); setPv(null); setFile(undefined); setErr(''); setDoneId(null); setStep(1) }

  return (
    <Modal title="Tải bảng tra cứu" size="lg" className="wiz wide" closable={!busy} onClose={onClose}
      footer={step === 2
        ? <><button className="btn outline" onClick={onClose}>Hủy</button>
          <span className="wiz-foot">{missing.length > 0 && !busy && <span className="text-sm text-amber-800 font-bold" role="status">Còn thiếu: {missing.map((m, i) => <Fragment key={m.id}>{i > 0 && <span aria-hidden="true">, </span>}<button type="button" className="sop-chip" onClick={() => { const el = document.getElementById(m.id); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement | null)?.focus({ preventScroll: true }) }}>{m.label}</button></Fragment>)}</span>}{dup && <button className="btn outline" disabled={busy} onClick={() => void submit(true)}>Vẫn tải</button>}
            <button className="btn outline" disabled={!ok || busy} onClick={() => void submit(false, true)}>Lưu nháp</button>
            {pub.tick}
            <button className="btn" disabled={!ok || busy} onClick={() => void submit()}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}{pub.label}</button></span></>
        : step === 3
          ? <span className="wiz-foot"><button className="btn outline" onClick={restart}>Tải thêm</button><button className="btn" onClick={() => { onClose(); nav(doneId ? `/items/${doneId}` : '/kho-tri-thuc?kho=all&xem=ds') }}>Xem</button></span>
          : <button className="btn outline" onClick={onClose}>Hủy</button>}>
      <Dots labels={['Chọn tệp', 'Xem trước', 'Xong']} at={step} />
      {step === 1 && (drive
        ? <DriveLinkPanel mode="import" kind="business" single formats="Excel (.xlsx), CSV, Google Trang tính" onBack={() => setDrive(false)} onImported={(items) => void loadDrive(items)}
          fields={() => Promise.resolve({ space_id: space?.id ?? spaces.find((x) => x.name === 'Chưa phân loại')?.id ?? spaces[0]?.id, folder_id: space ? folderId ?? undefined : undefined })} />
        : <>
          <UploadZone formats="Excel (.xlsx), CSV" onPick={() => void pick()} onDropFiles={async (fs) => { void load(await fromBrowserFile(fs[0])) }} onDrive={() => setDrive(true)} />
          <TemplateCard kind="business" />
        </>)}
      {step === 2 && <>
        {driveNote && <div className="wiz-info" role="status">{driveNote}</div>}
        {err && <div className="wiz-err" role="alert">{err}{dupItem && <>: <a href={`#/items/${dupItem.id}`} target="_blank" rel="noreferrer" className="underline font-bold">{dupItem.title}</a></>}</div>}
        {loading && <div className="wiz-drop" style={{ minHeight: 120, cursor: 'default' }}><Loader2 className="animate-spin" aria-hidden />Đang đọc</div>}
        {pv && !pv.readable && <div className="wiz-err" role="status">{pv.reason}</div>}
        {pv && pv.sheets.length > 0 && cur && <>
          {pv.sheets.length > 1 && <div className="bz-tabs" role="tablist" aria-label="Sheet">{pv.sheets.map((s, i) => <button key={s.index} type="button" role="tab" aria-selected={i === sheet} className={clsx('bz-tab', i === sheet && 'on')} onClick={() => setSheet(i)}>{s.name}</button>)}</div>}
          <div className="bz-grid" tabIndex={0} aria-label={`Bảng ${cur.name}`}>
            <table><thead><tr>{cur.columns.map((c) => <th key={c.name} className={c.type === 'number' ? 'n' : undefined}>{c.name}<small>{TYPE_NAME[c.type]}</small></th>)}</tr></thead>
              <tbody>{cur.sample.map((r, i) => <tr key={i}>{r.map((v, k) => <td key={k} className={cur.columns[k]?.type === 'number' ? 'n' : undefined}>{v}</td>)}</tr>)}</tbody></table>
          </div>
          <div className="text-xs text-muted" style={{ marginTop: 6 }}>{cur.row_count.toLocaleString('vi-VN')} dòng · {cur.col_count} cột</div>
        </>}
        {!loading && <div className="bz-asof">
          <Field label="Áp dụng từ ngày" hint={pv?.data_as_of?.source === 'filename' ? 'Đoán từ tên tệp, bạn sửa được' : pv?.data_as_of?.source === 'column' ? 'Lấy từ ngày lớn nhất trong bảng, bạn sửa được' : 'Không bắt buộc'}>
            <input id="bz-field-asof" className="input" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} /></Field>
          <Field label="Tên bảng tra cứu"><input id="bz-field-name" className="input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Nghiệp vụ" hint="Đầu việc mà bảng tra cứu này thuộc về">
            <BusinessPicker id="bz-field-space" value={place} onChange={setPlace} suggestion={pv?.suggested_placement} lockSpace={space?.id ?? null} invalid={missing.some((m) => m.id === 'bz-field-space')} />
          </Field>
        </div>}
      </>}
      {step === 3 && <div className="wiz-done"><CheckCircle2 aria-hidden />{draftDone ? 'Đã lưu nháp bảng tra cứu' : 'Đã gửi bảng tra cứu'}</div>}
    </Modal>)
}
