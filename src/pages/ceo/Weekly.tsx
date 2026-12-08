// Bản tin tuần (/ban-tin?tuan=YYYY-Www): một màn trả lời "tuần qua có gì, tuần này cần quyết gì".
// Thứ tự: rủi ro lớn nhất, việc cần quyết (nút Giao việc), con số so với tuần trước, gợi ý của Cố vấn nếu có.
// Giám đốc giao việc được; admin chỉ xem. Không gọi AI. Bản tin lưu mỗi sáng thứ Hai, xem lại được các tuần trước.
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { Copy } from 'lucide-react'
import { useGet } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import PageHead from '../../components/layout/PageHead'
import { ChartSkeleton } from '../../components/overview/charts'
import { CeoFoot } from '../../components/ceo/parts'
import { useDirectiveDialog } from '../../components/ceo/DirectiveDialog'
import { DecisionCards, FigureGrid, OnboardingNote, ProposalNote, RiskList } from '../../components/ceo/weekly/parts'
import type { WeeklyResponse } from '../../components/ceo/weekly/types'
import PageGoal from '../../components/admin/PageGoal'

const WEEK_RE = /^\d{4}-W\d{2}$/
const ddmm = (day: string) => day.split('-').reverse().slice(0, 2).join('/')
const savedAt = (iso: string) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(new Date(iso))

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.ok('Đã chép bản tin ngắn, có thể dán vào Zalo')
  } catch {
    toast.error('Trình duyệt không cho chép tự động')
  }
}

export default function WeeklyPage() {
  const user = useAuth((s) => s.user)!
  const [sp, setSp] = useSearchParams()
  const raw = sp.get('tuan')
  const week = raw && WEEK_RE.test(raw) ? raw : undefined
  const { data, loading, error, reload } = useGet<WeeklyResponse>('/executive/weekly', week ? { week } : undefined)
  const commander = can(user.role, 'command')
  const dialog = useDirectiveDialog(() => void reload())
  const w = error ? null : data ?? null
  const b = w?.brief

  const picker = w && w.weeks.length > 1 && (
    <select className="select wk-week" value={w.week} aria-label="Chọn tuần" onChange={(e) => setSp(e.target.value === w.weeks[0]?.week ? {} : { tuan: e.target.value })}>
      {w.weeks.map((x) => <option key={x.week} value={x.week}>{x.label}</option>)}
    </select>)

  return (
    <div className="hm ov ceo wk adm-ui adm-ceo">
      <PageHead title="Bản tin tuần" desc="Tuần qua có gì, tuần này cần quyết gì." />
      <PageGoal id="ban-tin" />
      {w && b && (
        <div className="ceo-toolbar" role="group" aria-label="Bản tin của tuần">
          <span className="ceo-bar-q">{w.label}{b.period ? `, số liệu từ ${ddmm(b.period.from)} đến ${ddmm(b.period.to)}` : ''}{!w.current && <span className="wk-old">Bản tin cũ</span>}</span>
          <div className="ceo-toolbar-c">{picker}<button type="button" className="btn outline sm" onClick={() => void copyText(w.chat_text)}><Copy size={14} aria-hidden />Chép bản tin ngắn</button></div>
        </div>)}
      {error && (
        <div className="ov-error" role="alert">
          {error.status === 404 ? <>Không có bản tin của tuần này. <Link className="ov-link" to="/ban-tin">Xem tuần hiện tại</Link></>
            : error.status === 403 ? 'Tài khoản này không xem được bản tin.' : 'Chưa tải được bản tin. Tải lại trang để thử lại.'}
        </div>)}
      {!w && loading ? (
        <div className="ov-body" aria-hidden><ChartSkeleton height={160} /><ChartSkeleton height={170} /><ChartSkeleton height={220} /></div>
      ) : w && b && (
        <div className={clsx('ov-body', loading && 'stale')} aria-busy={loading}>
          <RiskList rows={b.risks} commander={commander} past={!w.current} />
          <DecisionCards rows={b.decisions} assigned={w.assigned} onAssign={commander ? dialog.open : null} commander={commander} past={!w.current} />
          <FigureGrid rows={b.figures} commander={commander} />
          <OnboardingNote o={b.onboarding} />
          <ProposalNote rows={w.proposals} link={commander} />
          <CeoFoot>Bản tin lưu lúc {savedAt(w.saved_at)}. Số đếm trực tiếp từ dữ liệu, không dùng AI. Việc đã giao hiện "Đã giao".</CeoFoot>
        </div>)}
      {dialog.el}
    </div>)
}
