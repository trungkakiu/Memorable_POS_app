// Điều hành: những điểm cần chú ý của kho tài liệu, sắp theo mức cần chú ý. Hệ thống tự phát hiện từ dữ liệu sẵn có, không dùng AI.
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronDown, ChevronRight, CheckCircle2, History, RefreshCw, Send } from 'lucide-react'
import { useGet } from '../lib/api'
import { dt } from '../lib/format'
import { can } from '../lib/permissions'
import { Finding, INSIGHT_NAME, InsightLevel, Insights, readInsights } from '../lib/insights'
import { PageHeader, Pill } from '../components/ui'
import { AdmEmpty } from '../components/admin/AdmEmpty'
import { AdmKpiRow } from '../components/admin/AdmKpiRow'
import { ErrorBox, Loading } from '../components/shared'
import { useAuth } from '../store/auth'
import { useDirectiveDialog } from '../components/ceo/DirectiveDialog'
import { askAdminItem, useAskAdmin } from '../components/ceo/AskAdmin'
import { CeoMore } from '../components/ceo/CeoMore'

const LEVEL: Record<Exclude<InsightLevel, 'none'>, { label: string; tone: 'bad' | 'warn' | 'soft' | 'gray' }> = {
  high: { label: 'Cần xử lý', tone: 'bad' }, medium: { label: 'Nên xem', tone: 'warn' }, low: { label: 'Để ý', tone: 'soft' }, info: { label: 'Thông tin', tone: 'gray' },
}

function FindingRow({ f, open, onToggle, actions }: { f: Finding; open: boolean; onToggle: () => void; actions?: ReactNode }) {
  const level = LEVEL[f.level as Exclude<InsightLevel, 'none'>]
  const hasMore = f.samples.length > 0 || !!f.detail
  return (
    <li className="ex-row">
      <button type="button" className={clsx('ex-main', hasMore && 'has-more')} aria-expanded={hasMore ? open : undefined} onClick={hasMore ? onToggle : undefined}>
        <span className="ex-lv"><Pill sm tone={level.tone}>{level.label}</Pill></span>
        <span className="ex-t"><b>{f.title}</b><small>{f.advice}</small></span>
        {hasMore && <span className="ex-chev" aria-hidden>{open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</span>}
      </button>
      {actions && <div className="ex-act">{actions}</div>}
      {open && hasMore && (
        <div className="ex-more">
          {f.detail && <div className="ex-detail">{f.detail}</div>}
          {f.samples.map((s) => {
            const body = <><span className="ex-s-t">{s.text}</span>{s.note && <span className="ex-s-n">{s.note}</span>}</>
            return s.to
              ? <Link key={s.key} to={s.to} className="ex-s">{body}</Link>
              : <div key={s.key} className="ex-s">{body}</div>
          })}
        </div>)}
    </li>)
}

export default function Executive() {
  const role = useAuth((s) => s.user)!.role
  const [sp] = useSearchParams()
  const { data, loading, error, reload } = useGet<Insights>('/executive/insights')
  // ?open=pending: mở sẵn đúng dòng khi đi từ thông báo hoặc trang chủ
  const [opened, setOpened] = useState<Record<string, boolean>>(() => { const k = sp.get('open'); return k ? { [k]: true } : {} })
  const read = data ? readInsights(data) : null
  // Giám đốc: mỗi điểm có nút Giao việc (điền sẵn) và Nhờ admin xử lý (chống gửi trùng 24 giờ)
  const isCeo = can(role, 'command')
  const dialog = useDirectiveDialog()
  const ask = useAskAdmin(isCeo && read ? read.findings.map((f) => f.key) : [])
  return (
    <div className="flex flex-col adm-ui adm-ceo ex-page">
      <PageHeader title={can(role, 'command') ? 'Điểm cần chú ý' : 'Điều hành'} subtitle={can(role, 'write') ? 'Hệ thống tự phát hiện từ dữ liệu sẵn có, không dùng AI.' : 'Hệ thống tự phát hiện từ dữ liệu sẵn có, không dùng AI. Bạn xem được mọi tài liệu; việc sửa và duyệt do người phụ trách thực hiện.'}
        actions={<>
          {can(role, 'audit') && <Link to="/audit" className="btn outline"><History size={15} />Nhật ký thao tác</Link>}
          <button className="btn outline" disabled={loading} onClick={() => void reload()}><RefreshCw size={15} />Làm mới</button>
        </>} />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {read && (() => {
        const attn = read.findings.filter((f) => f.level !== 'info')
        const infos = read.findings.filter((f) => f.level === 'info')
        const n = (lv: InsightLevel) => attn.filter((f) => f.level === lv).length
        const rows = (list: Finding[]) => (
          <ul className="ex-list">
            {list.map((f) => <FindingRow key={f.key} f={f} open={!!opened[f.key]} onToggle={() => setOpened((o) => ({ ...o, [f.key]: !o[f.key] }))}
              actions={isCeo ? <>
                <button type="button" className="btn sm outline" onClick={() => dialog.open({ title: `Xử lý: ${f.title}`.slice(0, 255), note: [f.advice, f.detail].filter(Boolean).join(' '), source_type: 'insight', source_ref: f.key })}><Send size={14} />Giao việc</button>
                <CeoMore items={[askAdminItem(ask, { key: f.key, title: f.title, detail: f.advice, to: `/dieu-hanh?open=${f.key}` })]} />
              </> : undefined} />)}
          </ul>)
        return (<>
          <AdmKpiRow items={[
            { label: 'Cần xử lý', value: n('high'), tone: n('high') ? 'bad' : undefined, sub: n('high') ? 'làm trước' : 'không có' },
            { label: 'Nên xem', value: n('medium'), tone: n('medium') ? 'warn' : undefined, sub: n('medium') ? 'xem trong tuần' : 'không có' },
            { label: 'Để ý', value: n('low'), sub: n('low') ? 'chưa gấp' : 'không có' },
            { label: 'Đã kiểm tra, ổn', value: read.clean.length, tone: 'good', sub: `trên ${read.clean.length + read.findings.length} mục kiểm tra` },
          ]} />
          <section className="ov-card ex-card">
            <header className="ov-card-h"><h2>{`Điểm cần chú ý (${attn.length})`}</h2><div className="ov-card-a"><span className="ex-at">Cập nhật lúc {dt(data!.generated_at)}</span></div></header>
            {attn.length ? rows(attn) : <AdmEmpty bare title="Không có điểm nào cần chú ý lúc này" hint="Hệ thống đã kiểm tra các mục bên dưới và không thấy vấn đề." />}
          </section>
          <div className="ex-pair adm-pair-start">
            {infos.length > 0 && <section className="ov-card ex-card"><header className="ov-card-h"><h2>Thông tin</h2></header>{rows(infos)}</section>}
            <section className="ov-card ex-card">
              <header className="ov-card-h"><h2>{`Đã kiểm tra, không có vấn đề (${read.clean.length})`}</h2></header>
              {read.clean.length > 0
                ? <ul className="ex-ok-list">{read.clean.map((k) => <li key={k}><CheckCircle2 size={16} className="ex-ok" aria-hidden />{INSIGHT_NAME[k][0].toUpperCase() + INSIGHT_NAME[k].slice(1)}</li>)}</ul>
                : <p className="ex-none">Mọi mục kiểm tra đều có điểm cần chú ý.</p>}
              {read.failed.length > 0 && <div className="ex-fail">Chưa lấy được số liệu: {read.failed.map((k) => INSIGHT_NAME[k]).join(', ')}.</div>}
            </section>
          </div>
        </>)
      })()}
      {dialog.el}
    </div>)
}
