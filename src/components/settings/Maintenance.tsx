// Mục Bảo trì: mỗi tác vụ một thẻ, luôn hỏi lại trước khi chạy. Lần chạy gần nhất đọc từ nhật ký kiểm toán (các tác vụ này đều được ghi).
import { ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, Play } from 'lucide-react'
import { ApiError, post, useGet } from '../../lib/api'
import { dt } from '../../lib/format'
import { confirmDialog, toast } from '../../store/ui'
import { MAINT_TASKS } from './registry'
import { HelpTip } from './HelpTip'

type Details = Record<string, any>
interface AuditRes { logs: { action_time: string; user_id: number; details: string }[] }

const SCOPES: [string, string][] = [['pending', 'Việc dang dở'], ['failed', 'Tệp bị lỗi'], ['embeddings', 'Chỉ tạo lại dữ liệu tìm theo nghĩa'], ['all', 'Toàn bộ (tốn chi phí)']]
const scopeLabel = (s: unknown) => SCOPES.find(([v]) => v === s)?.[1] ?? String(s ?? '')

const SUMMARY: Record<string, (d: Details) => string> = {
  'job.freshness': (d) => `Đã nhắc ${d.reminded ?? 0}, chuyển quá hạn ${d.marked_overdue ?? 0}, báo kiểm duyệt ${d.escalated ?? 0}.`,
  'job.purge_conversations': (d) => `${d.skipped ? 'Hội thoại đang để giữ mãi, không xóa.' : `Đã xóa ${d.deleted ?? 0} hội thoại.`} ${d.memories ? (d.memories.skipped ? 'Ký ức đang để giữ mãi, không xóa.' : `Đã xóa ${d.memories.deleted ?? 0} ký ức.`) : ''}`.trim(),
  'job.verify_files': (d) => `Đã kiểm tra ${d.checked ?? 0} tệp: ${d.healthy ? 'toàn vẹn' : `thiếu ${d.missing ?? 0}, hỏng ${d.corrupt ?? 0}`}.`,
  'job.reindex_knowledge': (d) => `${scopeLabel(d.scope)}: ${d.attachments ?? 0} tệp, ${d.items ?? 0} mục.`,
}

function LastRun({ id, justRan }: { id: string; justRan: number }) {
  // Máy chủ lọc theo tiền tố và bỏ dấu gạch dưới trong từ khóa, nên chỉ gửi phần trước dấu gạch dưới
  const { data, error, loading } = useGet<AuditRes>('/audit-logs', { action: id.split('_')[0], limit: 1, page: 1, _: justRan || undefined })
  let text: ReactNode
  if (loading && !data) text = 'Đang lấy...'
  else if (error) text = 'Chưa lấy được.'
  else if (!data?.logs.length) text = 'Chưa có bản ghi nào.'
  else {
    const l = data.logs[0]
    let d: Details = {}
    try { d = JSON.parse(l.details) } catch { /* chi tiết cũ không phải JSON */ }
    text = <><b>{dt(l.action_time)}</b> {SUMMARY[id]?.(d)}</>
  }
  return <p className="st-card-last">Lần chạy gần nhất: {text}</p>
}

function Card({ id, tone, extra, button, busy, disabled, onRun, justRan, children }: { id: string; tone?: 'danger'; extra?: ReactNode; button: string; busy: boolean; disabled: boolean; onRun: () => void; justRan: number; children?: ReactNode }) {
  const t = MAINT_TASKS.find((x) => x.id === id)!
  return (
    <section id={`st-${id}`} className={clsx('st-card', tone)}>
      <h3>{tone === 'danger' && <AlertTriangle size={16} />}{t.title}<HelpTip label={t.title}><span className="st-pop-t">{t.desc}</span></HelpTip></h3>
      <p className="st-card-desc">{t.short}</p>
      {extra}
      <LastRun id={id} justRan={justRan} />
      <div className="st-card-foot"><button type="button" className={clsx('btn sm', tone === 'danger' && 'danger')} disabled={disabled} onClick={onRun}><Play size={13} />{busy ? 'Đang chạy...' : button}</button></div>
      {children}
    </section>)
}

const errText = (e: unknown) => {
  if (e instanceof ApiError) {
    if (e.status === 0) return 'Không kết nối được máy chủ.'
    if (e.status === 403) return 'Bạn không có quyền chạy tác vụ này.'
    if (e.status === 409) return 'Bộ xử lý nền chưa bật trên máy chủ (INGEST_WORKER) nên chưa chạy được.'
    return `Tác vụ không chạy được (mã ${e.status}).`
  }
  return 'Tác vụ không chạy được.'
}

export function Maintenance({ conversationDays, memoryDays }: { conversationDays: number; memoryDays: number }) {
  const [running, setRunning] = useState<string | null>(null)
  const [ran, setRan] = useState<Record<string, number>>({})
  const [results, setResults] = useState<Record<string, any>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [scope, setScope] = useState('pending')

  async function start(id: string, path: string, ask: { title: string; message: string; okText: string; danger?: boolean }, body?: unknown) {
    if (!(await confirmDialog(ask.title, ask.message, { okText: ask.okText, danger: ask.danger }))) return
    setRunning(id); setErrors((e) => ({ ...e, [id]: '' })); setResults((r) => ({ ...r, [id]: undefined }))
    try {
      const r = await post(path, body)
      setResults((s) => ({ ...s, [id]: r }))
      toast.ok(`Đã chạy: ${MAINT_TASKS.find((t) => t.id === id)?.title}`)
      // Nhật ký ghi sau khi máy chủ trả lời nên đợi một chút rồi mới đọc lại
      window.setTimeout(() => setRan((s) => ({ ...s, [id]: Date.now() })), 600)
    } catch (e) { setErrors((s) => ({ ...s, [id]: errText(e) })) } finally { setRunning(null) }
  }
  const off = running !== null
  const job = results['job.freshness'], purge = results['job.purge_conversations'], vf = results['job.verify_files'], rx = results['job.reindex_knowledge']
  const keepAll = !(conversationDays > 0) && !(memoryDays > 0)
  const purgeWhat = [conversationDays > 0 ? `hội thoại Agent không hoạt động quá ${conversationDays} ngày` : '', memoryDays > 0 ? `ký ức không ghim lâu không dùng quá ${memoryDays} ngày` : ''].filter(Boolean).join(' và ')
  const reindexAsk: Record<string, string> = {
    pending: 'Các tệp đang dang dở sẽ được đọc tiếp ở nền. Việc này có thể gọi AI và tính vào ngân sách tháng.',
    failed: 'Các tệp bị lỗi hoặc thiếu bước sẽ được đọc lại ở nền. Việc này có thể gọi AI và tính vào ngân sách tháng.',
    embeddings: 'Dữ liệu tìm theo nghĩa còn thiếu hoặc khác mô hình sẽ được tạo lại ở nền. Việc này gọi AI và tính vào ngân sách tháng.',
    all: 'Mọi tệp và mục đã xuất bản được xếp hàng xử lý lại ở nền. Việc này gọi AI rất nhiều và tốn chi phí đáng kể, không dừng được giữa chừng từ trang này.',
  }
  return (
    <div className="st-maint">
      <div className="st-cards">
        <Card id="job.freshness" button="Chạy ngay" busy={running === 'job.freshness'} disabled={off} justRan={ran['job.freshness'] || 0}
          onRun={() => start('job.freshness', '/admin/jobs/freshness', { title: 'Chạy kiểm tra lại định kỳ?', message: 'Bài đến hạn sẽ có việc rà soát và chủ bài nhận thông báo. Bài quá hạn chuyển sang trạng thái Quá hạn. Thông báo đã gửi không thu hồi được.', okText: 'Chạy' })}
          extra={<p className="st-card-note">Máy chủ không tự chạy việc này. Nên đặt lịch gọi mỗi ngày.</p>}>
          {job && <div className="st-result ok">Đã nhắc {job.reminded}, chuyển quá hạn {job.marked_overdue}, báo kiểm duyệt {job.escalated}.</div>}
          {errors['job.freshness'] && <div className="st-result bad">{errors['job.freshness']}</div>}
        </Card>

        <Card id="job.purge_conversations" tone="danger" button="Xóa dữ liệu quá hạn" busy={running === 'job.purge_conversations'} disabled={off} justRan={ran['job.purge_conversations'] || 0}
          onRun={() => start('job.purge_conversations', '/admin/jobs/purge-conversations', keepAll
            ? { title: 'Không có gì để xóa', message: 'Hội thoại và ký ức đều đang để giữ mãi nên tác vụ này sẽ không xóa gì.', okText: 'Vẫn chạy' }
            : { title: 'Xóa vĩnh viễn dữ liệu quá hạn?', message: `Sẽ xóa ${purgeWhat}, cho mọi người dùng. Dữ liệu đã xóa không khôi phục được.`, okText: 'Xóa vĩnh viễn', danger: true })}
          extra={<p className="st-card-note">Thời hạn hiện tại: hội thoại {conversationDays > 0 ? `${conversationDays} ngày` : 'giữ mãi'}, ký ức {memoryDays > 0 ? `${memoryDays} ngày` : 'giữ mãi'}. Đổi ở mục Tải lên và lưu trữ.</p>}>
          {purge && <div className="st-result ok">{SUMMARY['job.purge_conversations'](purge)}</div>}
          {errors['job.purge_conversations'] && <div className="st-result bad">{errors['job.purge_conversations']}</div>}
        </Card>

        <Card id="job.verify_files" button="Quét ngay" busy={running === 'job.verify_files'} disabled={off} justRan={ran['job.verify_files'] || 0}
          onRun={() => start('job.verify_files', '/admin/jobs/verify-files', { title: 'Quét toàn bộ kho tệp?', message: 'Tác vụ chỉ đọc, không sửa hay xóa gì. Kho lớn có thể mất vài phút và làm máy chủ bận hơn trong lúc quét.', okText: 'Quét' })}>
          {vf && <div className="flex flex-col gap-2">
            <div className={clsx('st-result', vf.healthy ? 'ok' : 'bad')}>{vf.healthy ? 'Kho tệp toàn vẹn' : 'Phát hiện vấn đề'}: đã kiểm tra {vf.checked}, hợp lệ {vf.ok}{vf.truncated ? ', chưa quét hết' : ''}.</div>
            {!vf.healthy && <div className="text-xs">Thiếu {vf.missing.length}, hỏng {vf.corrupt.length}, lệch dung lượng {vf.size_mismatch.length}, mồ côi {vf.orphan_files}.</div>}
            {!vf.healthy && <pre className="st-pre">{JSON.stringify({ missing: vf.missing, corrupt: vf.corrupt, size_mismatch: vf.size_mismatch }, null, 1)}</pre>}
          </div>}
          {errors['job.verify_files'] && <div className="st-result bad">{errors['job.verify_files']}</div>}
        </Card>

        <Card id="job.reindex_knowledge" tone={scope === 'all' ? 'danger' : undefined} button="Chạy" busy={running === 'job.reindex_knowledge'} disabled={off} justRan={ran['job.reindex_knowledge'] || 0}
          onRun={() => start('job.reindex_knowledge', '/admin/jobs/reindex-knowledge', { title: `Đọc lại: ${scopeLabel(scope)}?`, message: reindexAsk[scope], okText: scope === 'all' ? 'Chạy, tôi chấp nhận chi phí' : 'Chạy', danger: scope === 'all' }, { scope })}
          extra={<label className="st-card-field"><span>Phạm vi</span><select className="select" value={scope} disabled={off} onChange={(e) => setScope(e.target.value)}>{SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}>
          {rx && <div className="st-result ok">Đã xếp hàng {rx.attachments} tệp, {rx.items} mục. Bộ xử lý: {rx.worker?.running ?? 0} đang chạy, {rx.worker?.waiting ?? 0} đang chờ.</div>}
          {errors['job.reindex_knowledge'] && <div className="st-result bad">{errors['job.reindex_knowledge']}</div>}
        </Card>
      </div>
      <p className="st-note">Cần xuất dữ liệu? Xem <Link to="/data?tab=export">Xuất dữ liệu mục</Link>. Bản xuất là JSON gồm mục, phiên bản, thẻ và thông tin tệp, không kèm nội dung tệp, nên chưa phải bản sao lưu đầy đủ: cần sao lưu riêng cơ sở dữ liệu và thư mục tệp trên máy chủ.</p>
    </div>)
}
