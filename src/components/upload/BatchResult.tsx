// Kết quả một lô tải lên: số đếm theo giai đoạn, từng tệp kèm liên kết mở tài liệu. Không tự biến mất; còn tệp đang đọc thì tự cập nhật.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ClipboardCheck, Loader2, RotateCcw, XCircle } from 'lucide-react'
import clsx from 'clsx'
import { FileIcon, fmtSize } from '../drive/common'
import ConfirmDialog from '../drive/ConfirmDialog'
import { BatchStatus, LocalFail, Phase, fetchBatch } from './batchApi'

const POLL_MS = 3000
const POLL_MAX = 200 // khoảng 10 phút; sau đó dừng tự cập nhật, người dùng bấm "Cập nhật"

interface Props {
  batchId: string
  /** Tệp không gửi được (chỉ có trên máy này). */
  failed?: LocalFail[]
  /** Chỉ có khi còn nội dung tệp trong bộ nhớ (ngay sau khi tải). */
  onRetry?: () => void
  /** Gọi khi người dùng mở một tài liệu (để đóng hộp tải lên). */
  onNavigate?: () => void
  onData?: (s: BatchStatus) => void
}

const ICON: Record<Phase, ReactElement> = {
  reading: <Loader2 size={18} className="animate-spin" aria-hidden />,
  confirm: <ClipboardCheck size={18} aria-hidden />,
  done: <CheckCircle2 size={18} aria-hidden />,
  failed: <XCircle size={18} aria-hidden />,
  removed: <AlertTriangle size={18} aria-hidden />,
}

export default function BatchResult({ batchId, failed = [], onRetry, onNavigate, onData }: Props) {
  const nav = useNavigate()
  const [data, setData] = useState<BatchStatus | null>(null)
  const [err, setErr] = useState('')
  const [confirming, setConfirming] = useState<number | null>(null)
  const ticks = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const alive = useRef(true)
  const hasLocal = failed.length > 0

  const load = useCallback(async () => {
    clearTimeout(timer.current)
    try {
      const d = await fetchBatch(batchId)
      if (!alive.current) return
      setData(d); setErr(''); onData?.(d)
      if (!d.settled && ++ticks.current < POLL_MAX) timer.current = setTimeout(() => void load(), POLL_MS)
    } catch (e) {
      if (!alive.current) return
      if ((e as { status?: number }).status === 404) setErr(hasLocal ? '' : 'Không tìm thấy lô tải lên này. Có thể lô đã cũ hoặc không phải của bạn.')
      else { setErr('Chưa lấy được kết quả.'); if (++ticks.current < POLL_MAX) timer.current = setTimeout(() => void load(), POLL_MS * 2) }
    }
  }, [batchId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { alive.current = true; ticks.current = 0; void load(); return () => { alive.current = false; clearTimeout(timer.current) } }, [load])

  const c = data?.counts
  const total = (c?.total ?? 0) + failed.length
  const finished = total - (c?.reading ?? 0)
  const open = (id: number) => { onNavigate?.(); nav(`/items/${id}`) }

  return (
    <div className="bres" aria-live="polite">
      <div className="bres-sum">
        <div className="bres-prog"><b>Đã xong {finished}/{total}</b>{(c?.reading ?? 0) > 0 && <span className="bres-wait"><Loader2 size={16} className="animate-spin" aria-hidden />Còn {c!.reading} tệp đang đọc, tự cập nhật</span>}</div>
        <div className="bres-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={finished}><span style={{ width: total ? `${Math.round((finished / total) * 100)}%` : '0%' }} /></div>
        <ul className="bres-chips">
          <li className="ok"><CheckCircle2 size={16} aria-hidden />Đã vào kho: <b>{c?.done ?? 0}</b></li>
          <li className="ask"><ClipboardCheck size={16} aria-hidden />Cần xác nhận: <b>{c?.confirm ?? 0}</b></li>
          <li className="bad"><XCircle size={16} aria-hidden />Lỗi: <b>{(c?.failed ?? 0) + failed.length}</b></li>
        </ul>
      </div>
      {err && <p className="bres-err" role="alert">{err} <button type="button" className="btn outline sm" onClick={() => { ticks.current = 0; void load() }}>Cập nhật</button></p>}
      {!data && !err && <p className="bres-wait"><Loader2 size={16} className="animate-spin" aria-hidden />Đang lấy kết quả…</p>}
      <ul className="bres-list">
        {failed.map((f, i) => (
          <li key={`f${i}`} className="bres-row failed">
            <FileIcon name={f.name} size={22} />
            <div className="bres-main"><div className="bres-name">{f.name}</div><div className="bres-note"><XCircle size={18} aria-hidden /><b>{f.dup ? 'Đã có trong kho' : 'Chưa tải lên được'}</b></div><div className="bres-why">{f.msg}</div></div>
          </li>))}
        {data?.files.map((f) => (
          <li key={f.item_id} className={clsx('bres-row', f.phase)}>
            <FileIcon name={f.filename || f.title} size={22} />
            <div className="bres-main">
              <div className="bres-name">{f.title || f.filename}</div>
              <div className="bres-note">{ICON[f.phase]}<b>{f.label}</b>{f.filesize > 0 && <span className="bres-size"> · {fmtSize(f.filesize)}</span>}</div>
              {f.error && <div className="bres-why">{f.error} Bạn vẫn có thể mở tệp để tự viết tóm tắt.</div>}
            </div>
            {f.phase === 'done' && <button type="button" className="btn outline bres-act" onClick={() => open(f.item_id)}>Mở tài liệu</button>}
            {(f.phase === 'confirm' || f.phase === 'failed') && <button type="button" className="btn bres-act" onClick={() => setConfirming(f.item_id)}>{f.phase === 'confirm' ? 'Xác nhận' : 'Mở để xử lý'}</button>}
          </li>))}
      </ul>
      {hasLocal && onRetry && <button type="button" className="btn bres-retry" onClick={onRetry}><RotateCcw size={18} aria-hidden />Thử lại các tệp lỗi ({failed.length})</button>}
      {hasLocal && !onRetry && <p className="bres-hint">Muốn tải lại các tệp lỗi: bấm "Tải tệp lên" rồi chọn lại các tệp đó.</p>}
      {data && <p className="bres-hint">Lô này nằm ở <b>{data.space_name || 'kho tri thức'}</b>. <Link to={`/lo-tai-len/${encodeURIComponent(batchId)}`} onClick={onNavigate}>Mở trang riêng của lô này</Link></p>}
      {confirming !== null && <ConfirmDialog id={confirming} onOpenFull={() => { const id = confirming; setConfirming(null); open(id) }} onClose={() => { setConfirming(null); ticks.current = 0; void load() }} />}
    </div>)
}
