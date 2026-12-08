// Dải "Mục tiêu · Cần gì · Ra gì" đặt ở đầu các trang quản trị chính: trang này để làm gì, cần gì, ra được gì.
// Chữ viết cho người không rành kỹ thuật. Thu gọn được, nhớ lựa chọn trên máy này (localStorage, bọc try/catch).
import { useState } from 'react'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'
import { useMobile } from '../../lib/useMobile'

export type GoalId = 'kho' | 'duyet' | 'chua-co-dap-an' | 'hoi-dap' | 'nguoi-dung' | 'cai-dat' | 'agent' | 'bao-cao' | 'chi-dao' | 'ban-tin'

interface Goal { goal: string; need: string; out: string }

export const PAGE_GOALS: Record<GoalId, Goal> = {
  'kho': { goal: 'Giữ mọi tài liệu của công ty ở một chỗ, dễ tìm.', need: 'Tệp tải lên và bài nhân viên viết.', out: 'Tài liệu đã đọc xong, sẵn sàng đem đi duyệt.' },
  'duyet': { goal: 'Chỉ tài liệu đúng mới được trợ lý dùng để trả lời.', need: 'Bài nhân viên gửi lên, người duyệt đúng lĩnh vực.', out: 'Tài liệu chính thống, có hạn kiểm tra lại; bài bị trả kèm lý do.' },
  'chua-co-dap-an': { goal: 'Biết nhân viên đang hỏi gì mà kho chưa trả lời được.', need: 'Những câu nhân viên đã hỏi trợ lý.', out: 'Việc giao người viết tài liệu còn thiếu.' },
  'hoi-dap': { goal: 'Hỏi là có câu trả lời đúng, nhanh, có nguồn.', need: 'Câu hỏi của bạn và các tài liệu đã duyệt.', out: 'Câu trả lời kèm nguồn; câu chưa trả lời được thì được ghi lại.' },
  'nguoi-dung': { goal: 'Đúng người, đúng quyền.', need: 'Người mới đăng ký chờ duyệt, yêu cầu đổi quyền.', out: 'Danh sách tài khoản và quyền luôn đúng.' },
  'cai-dat': { goal: 'Chỉnh cách hệ thống chạy cho cả công ty.', need: 'Quyết định của quản trị viên.', out: 'Thay đổi có hiệu lực ngay cho mọi người.' },
  'agent': { goal: 'Theo dõi các trợ lý tự động đang làm việc giúp công ty.', need: 'Agent đã bật và quyền của từng Agent.', out: 'Kết quả Agent làm và nhật ký chạy.' },
  'bao-cao': { goal: 'Cho thấy hệ thống mang lại gì.', need: 'Lượt hỏi, lượt dùng và chi phí AI.', out: 'Số liệu theo thời gian để bàn và quyết định.' },
  'chi-dao': { goal: 'Biến chỗ còn thiếu thành việc có người chịu trách nhiệm.', need: 'Việc được giao, người nhận và hạn.', out: 'Việc đã xong, việc còn quá hạn.' },
  'ban-tin': { goal: 'Cho lãnh đạo thấy tuần qua có gì, tuần này cần quyết gì.', need: 'Số liệu của cả bốn chặng trong tuần.', out: 'Bản tin lưu mỗi sáng thứ Hai.' },
}

// Trạng thái người dùng đã chọn: { [id]: 'open' | 'shut' }. Chưa chọn: máy tính mở, điện thoại thu gọn.
const KEY = 'memorable.pagegoal.v2'
const readAll = (): Record<string, string> => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
const writeOne = (id: string, v: 'open' | 'shut') => { try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [id]: v })) } catch { /* bỏ qua */ } }

export default function PageGoal({ id, className }: { id: GoalId; className?: string }) {
  const g = PAGE_GOALS[id]
  const mobile = useMobile()
  const [choice, setChoice] = useState<string | undefined>(() => readAll()[id])
  const shut = choice ? choice === 'shut' : mobile
  const flip = () => { const v = shut ? 'open' : 'shut'; setChoice(v); writeOne(id, v) }
  return (
    <section className={clsx('pg', shut && 'is-shut', className)} aria-label="Trang này để làm gì">
      <button type="button" className="pg-t" aria-expanded={!shut} aria-controls={`pg-${id}`} onClick={flip}>
        <span>{mobile ? 'Trang này để làm gì?' : 'Mục tiêu · Cần gì · Ra gì'}</span>
        <ChevronDown size={16} className={clsx('pg-c', !shut && 'on')} aria-hidden />
      </button>
      {!shut && (
        <div className="pg-b" id={`pg-${id}`}>
          <div><small>Mục tiêu</small><p>{g.goal}</p></div>
          <div><small>Cần gì</small><p>{g.need}</p></div>
          <div><small>Ra gì</small><p>{g.out}</p></div>
        </div>)}
    </section>)
}
