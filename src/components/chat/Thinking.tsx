// Khung chờ khi trợ lý đang trả lời: các bước hiện dần theo thời gian (hiểu câu hỏi → tìm → đọc → soạn),
// đồng hồ đếm giây và vài dòng chữ mờ lướt sáng. Người dùng thấy máy đang làm gì thay vì một vòng xoay đứng yên.
// Chỉ là hoạt ảnh phía giao diện (không gọi thêm máy chủ). Câu hỏi về hệ thống trả lời gần như tức thì nên thường không kịp thấy.
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Bot, Check } from 'lucide-react'

export type ThinkKind = 'docs' | 'web' | 'file'
const STEPS: Record<ThinkKind, { at: number; t: string }[]> = {
  docs: [{ at: 0, t: 'Hiểu câu hỏi' }, { at: 1.2, t: 'Tìm trong kho tri thức' }, { at: 3, t: 'Đọc các tài liệu liên quan' }, { at: 6, t: 'Soạn câu trả lời có nguồn' }],
  web: [{ at: 0, t: 'Hiểu câu hỏi' }, { at: 1.5, t: 'Tìm trên Internet' }, { at: 6, t: 'Kiểm tra độ tin cậy của nguồn' }, { at: 14, t: 'Soạn câu trả lời' }],
  file: [{ at: 0, t: 'Mở tệp của bạn' }, { at: 2, t: 'Đọc nội dung tệp' }, { at: 6, t: 'Soạn câu trả lời' }],
}

export default function Thinking({ kind = 'docs', className }: { kind?: ThinkKind; className?: string }) {
  const [sec, setSec] = useState(0)
  useEffect(() => {
    const t0 = Date.now()
    const id = setInterval(() => setSec((Date.now() - t0) / 1000), 250)
    return () => clearInterval(id)
  }, [])
  const steps = STEPS[kind]
  const cur = steps.reduce((i, s, k) => (sec >= s.at ? k : i), 0)
  const slow = sec > (kind === 'web' ? 30 : 15)
  return (
    <div className={clsx('think', className)} role="status" aria-live="polite" aria-label={`Trợ lý đang trả lời: ${steps[cur].t}`}>
      <div className="think-who"><span className="think-av" aria-hidden><Bot size={15} /></span><b>Trợ lý</b><span className="think-sec">{Math.floor(sec)} giây</span></div>
      <ol className="think-steps">
        {steps.map((s, k) => k <= cur && (
          <li key={s.t} className={clsx(k < cur ? 'done' : 'now')}>
            <span className="think-ic" aria-hidden>{k < cur ? <Check size={12} strokeWidth={3} /> : <i className="think-dot" />}</span>
            {s.t}{k === cur && <span className="think-ell" aria-hidden><i /><i /><i /></span>}
          </li>))}
      </ol>
      {slow && <div className="think-note">Câu này cần đọc nhiều tài liệu, sắp xong rồi…</div>}
      <div className="think-sk" aria-hidden><i /><i /><i /></div>
    </div>)
}
