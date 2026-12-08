// "Lô tải gần đây": xem lại kết quả các lần tải nhiều tệp (đang đọc tới đâu, tệp nào xong, tệp nào lỗi, tài liệu nằm ở đâu).
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, FolderOpen, Loader2, UploadCloud } from 'lucide-react'
import { AdmEmpty } from '../components/admin/AdmEmpty'
import BatchResult from '../components/upload/BatchResult'
import { BatchSummary, batchWhen, fetchRecent, localBatch, localBatches } from '../components/upload/batchApi'

export default function UploadBatches() {
  const { id } = useParams()
  const nav = useNavigate()
  const [list, setList] = useState<BatchSummary[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (id) return
    let off = false
    fetchRecent().then((r) => { if (!off) setList(r.batches) }).catch(() => { if (!off) setErr('Chưa lấy được danh sách lô tải lên. Hãy tải lại trang.') })
    return () => { off = true }
  }, [id])

  if (id) {
    return (
      <div className="bpage">
        <Link to="/lo-tai-len" className="bpage-back"><ArrowLeft size={18} aria-hidden />Lô tải gần đây</Link>
        <h1>Kết quả lô tải lên</h1>
        <BatchResult batchId={id} failed={localBatch(id)?.failed} />
        <div className="bpage-act">
          <Link className="btn outline" to="/kho-tri-thuc?kho=all&xem=ds"><FolderOpen size={18} aria-hidden />Xem tất cả trong kho</Link>
        </div>
      </div>)
  }
  // Lô chỉ có trên máy này (mọi tệp đều lỗi nên máy chủ không có lô)
  const known = new Set((list || []).map((b) => b.batch_id))
  const onlyLocal = list ? localBatches().filter((b) => !known.has(b.id) && b.failed.length) : []
  return (
    <div className="bpage">
      <h1>Lô tải gần đây</h1>
      {!list && !err && <p className="bres-wait"><Loader2 size={16} className="animate-spin" aria-hidden />Đang tải…</p>}
      {err && <p className="bres-err" role="alert">{err}</p>}
      {list && !list.length && !onlyLocal.length && (
        <AdmEmpty icon={<UploadCloud />} title="Chưa có lô tải lên nào" hint="Khi bạn tải nhiều tệp cùng lúc, kết quả từng tệp sẽ lưu ở đây để xem lại." action={{ label: 'Về kho tri thức', to: '/kho-tri-thuc?kho=all&xem=ds' }} />)}
      <ul className="bpage-list">
        {onlyLocal.map((b) => (
          <li key={b.id}><button type="button" className="bpage-item" onClick={() => nav(`/lo-tai-len/${encodeURIComponent(b.id)}`)}>
            <b>{batchWhen(b.at)}</b><span>{b.total} tệp, chưa tải lên được tệp nào</span></button></li>))}
        {list?.map((b) => (
          <li key={b.batch_id}><button type="button" className="bpage-item" onClick={() => nav(`/lo-tai-len/${encodeURIComponent(b.batch_id)}`)}>
            <b>{batchWhen(b.started_at)}</b>
            <span>{b.counts.total} tệp: đã vào kho {b.counts.done}, cần xác nhận {b.counts.confirm}, lỗi {b.counts.failed}{!b.settled ? ', đang đọc…' : ''}</span>
          </button></li>))}
      </ul>
    </div>)
}
