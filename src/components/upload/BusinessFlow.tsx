// Luồng Nghiệp vụ: Chọn tệp Excel/CSV → Xem trước bảng (ngày số liệu bắt buộc) → Xong. Không gọi AI.
import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, FileSpreadsheet, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { LocalFile, fromBrowserFile, pickLocalFiles, post } from '../../lib/api'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { DRIVE_CHANGED, friendly } from '../drive/common'
import Dots from './Dots'
import { BIZ_EXT, BizPreview, SpaceRef, previewBusiness, showDate, uploadOne } from './uploadApi'

const TYPE_NAME = { number: 'Số', date: 'Ngày', text: 'Chữ' } as const
interface Props { file?: LocalFile; space?: SpaceRef; folderId?: number | null; onClose: () => void }

export default function BusinessFlow({ file: first, space, folderId, onClose }: Props) {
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
  const [spaceId, setSpaceId] = useState<number | ''>(space?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [dup, setDup] = useState(false)
  const [dupItem, setDupItem] = useState<{ id: number; title: string } | null>(null)
  const [doneId, setDoneId] = useState<number | null>(null)

  async function load(f: LocalFile) {
    setFile(f); setStep(2); setLoading(true); setErr(''); setPv(null); setSheet(0)
    if (!BIZ_EXT.test(f.name)) { setLoading(false); setErr('Chỉ nhận tệp Excel hoặc CSV'); return }
    try {
      const p = await previewBusiness(f)
      setPv(p); setAsOf(p.data_as_of?.date || ''); setName(p.suggested_name)
    } catch (e) { setErr(friendly(e, 'Chưa xem trước được tệp này')) } finally { setLoading(false) }
  }
  useEffect(() => { if (first) void load(first) }, []) // eslint-disable-line

  async function pick() {
    try { const f = await pickLocalFiles(); if (f[0]) void load(f[0]) } catch (e) { toast.error(friendly(e, 'Không mở được hộp chọn tệp.')) }
  }

  async function submit(allowDup = false) {
    if (!file || spaceId === '' || !asOf || name.trim().length < 3) return
    setBusy(true); setErr(''); setDup(false); setDupItem(null)
    try {
      const up = await uploadOne(file, { space_id: spaceId, folder_id: space ? folderId ?? undefined : undefined, data_kind: 'business', data_as_of: asOf }, allowDup)
      if (!up.ok || !up.itemId) { if (up.dup) { setDup(true); setDupItem(up.dupItem ?? null) } setErr(up.dup ? 'Tệp này đã có trong kho' : up.msg || 'Chưa tải lên được'); return }
      const rows = pv?.sheets.reduce((a, s) => a + s.row_count, 0) || 0
      await post(`/drive/files/${up.itemId}/confirm`, { title: name.trim(), summary: `Số liệu đến ${showDate(asOf)}${rows ? ` · ${rows.toLocaleString('vi-VN')} dòng` : ''}`, space_id: Number(spaceId), submit: true })
      window.dispatchEvent(new Event(DRIVE_CHANGED))
      setDoneId(up.itemId); setStep(3)
    } catch (e) { setErr(friendly(e, 'Chưa gửi được. Hãy thử lại.')) } finally { setBusy(false) }
  }
  const cur = pv?.sheets[sheet]
  const ok = !!file && spaceId !== '' && !!asOf && name.trim().length >= 3 && !loading
  const missing = loading || !file ? [] : [!asOf && { id: 'bz-field-asof', label: 'Ngày số liệu' }, name.trim().length < 3 && { id: 'bz-field-name', label: 'Tên' }, spaceId === '' && { id: 'bz-field-space', label: 'Lĩnh vực' }].filter(Boolean) as { id: string; label: string }[]
  const restart = () => { setPv(null); setFile(undefined); setErr(''); setDoneId(null); setStep(1) }

  return (
    <Modal title="Tải nghiệp vụ" size="lg" className="wiz wide" closable={!busy} onClose={onClose}
      footer={step === 2
        ? <><button className="btn outline" onClick={onClose}>Hủy</button>
          <span className="wiz-foot">{missing.length > 0 && !busy && <span className="text-sm text-amber-800 font-bold" role="status">Còn thiếu: {missing.map((m, i) => <Fragment key={m.id}>{i > 0 && <span aria-hidden="true">, </span>}<button type="button" className="sop-chip" onClick={() => { const el = document.getElementById(m.id); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement | null)?.focus({ preventScroll: true }) }}>{m.label}</button></Fragment>)}</span>}{dup && <button className="btn outline" disabled={busy} onClick={() => void submit(true)}>Vẫn tải</button>}
            <button className="btn" disabled={!ok || busy} title={!asOf ? 'Cần nhập ngày số liệu' : undefined} onClick={() => void submit()}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Gửi duyệt</button></span></>
        : step === 3
          ? <span className="wiz-foot"><button className="btn outline" onClick={restart}>Tải thêm</button><button className="btn" onClick={() => { onClose(); nav(doneId ? `/items/${doneId}` : '/kho-tri-thuc?kho=all&xem=ds') }}>Xem</button></span>
          : <button className="btn outline" onClick={onClose}>Hủy</button>}>
      <Dots labels={['Chọn tệp', 'Xem trước', 'Xong']} at={step} />
      {step === 1 && (
        <button type="button" className="wiz-drop" onClick={() => void pick()}
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
          onDrop={async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void load(await fromBrowserFile(f)) }}>
          <FileSpreadsheet aria-hidden />Chọn tệp Excel hoặc CSV
        </button>)}
      {step === 2 && <>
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
          <Field label="Số liệu đến ngày *" hint={pv?.data_as_of?.source === 'filename' ? 'Đoán từ tên tệp, bạn sửa được' : pv?.data_as_of?.source === 'column' ? 'Lấy từ ngày lớn nhất trong bảng, bạn sửa được' : 'Số liệu cập nhật đến ngày nào'}>
            <input id="bz-field-asof" className="input" type="date" required value={asOf} onChange={(e) => setAsOf(e.target.value)} /></Field>
          <Field label="Tên bộ số liệu"><input id="bz-field-name" className="input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></Field>
          {!space && <Field label="Lĩnh vực"><select id="bz-field-space" className="select" value={spaceId} onChange={(e) => setSpaceId(e.target.value ? Number(e.target.value) : '')}><option value="">Chọn</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
        </div>}
      </>}
      {step === 3 && <div className="wiz-done"><CheckCircle2 aria-hidden />Đã gửi bộ số liệu</div>}
    </Modal>)
}
