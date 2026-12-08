// Mục "Trợ lý của tôi": cá nhân hóa, cấp hiện có, chủ đề hệ thống suy ra và những gì được thống kê. Dùng ở cả 3 giao diện.
import { ReactNode, useEffect, useState } from 'react'
import clsx from 'clsx'
import { BarChart3, Clock, Lock, Palette, Sparkles } from 'lucide-react'
import ThemeSwitch from './ui/ThemeSwitch'
import { ApiError } from '../lib/api'
import { num } from '../lib/format'
import { AiPrefs, KnowledgeLevel, LEVELS, levelName } from '../lib/knowledgeLevel'
import { pendingOf, useAiProfile } from '../store/aiProfile'
import { toast } from '../store/ui'
import { LevelRequestDialog, UiVariant } from './chat/LevelBlocked'
import MyChannels from './MyChannels'

const DETAIL: { v: AiPrefs['detail']; l: string }[] = [{ v: 'brief', l: 'Ngắn gọn' }, { v: 'normal', l: 'Vừa đủ' }, { v: 'deep', l: 'Chi tiết' }]
const FORMAT: { v: AiPrefs['format']; l: string }[] = [{ v: 'auto', l: 'Tự chọn' }, { v: 'steps', l: 'Từng bước' }, { v: 'explain', l: 'Giải thích' }]

function Choice<T extends string>({ label, value, options, disabled, onChange }: { label: string; value: T; options: { v: T; l: string }[]; disabled?: boolean; onChange: (v: T) => void }) {
  return (
    <div className="ma-choice">
      <span className="ma-l">{label}</span>
      <div className="ma-seg" role="radiogroup" aria-label={label}>
        {options.map((o) => <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={disabled} className={clsx(value === o.v && 'on')} onClick={() => onChange(o.v)}>{o.l}</button>)}
      </div>
    </div>)
}

/** Ý chính của một dòng thống kê: bỏ phần giải thích trong ngoặc và các câu phụ sau dấu chấm */
const shortLine = (t: string) => t.split(/\s\(|\.\s/)[0].replace(/[.,;:]\s*$/, '').trim() || t

const Block = ({ icon, title, children, className }: { icon: ReactNode; title: string; children: ReactNode; className?: string }) => (
  <section className={clsx('ma-block', className)}>
    <h3><span className="ma-ic" aria-hidden>{icon}</span>{title}</h3>
    {children}
  </section>)

export default function MyAssistant({ variant = 'admin' }: { variant?: UiVariant }) {
  const { profile, error, loading, mine, load, loadMine, savePrefs } = useAiProfile()
  const [asking, setAsking] = useState<KnowledgeLevel | null>(null)
  const [allTracked, setAllTracked] = useState(false)
  useEffect(() => { void load(); void loadMine() }, []) // eslint-disable-line
  const change = (p: Partial<AiPrefs>) => { savePrefs(p).catch((e) => toast.error(e)) }

  if (!profile) {
    if (loading || !error) return <div className={clsx('ma', variant)} aria-hidden><div className="ov-chart-skel" style={{ height: 200 }} /></div>
    return (
      <div className={clsx('ma', variant)}>
        <div className="ov-error" role="alert">
          {(error as ApiError).status === 404 ? 'Máy chủ chưa hỗ trợ mục này.' : 'Chưa tải được thông tin trợ lý.'}
          {' '}<button type="button" className="ov-link" onClick={() => void load()}>Thử lại</button>
        </div>
      </div>)
  }

  const pending = pendingOf(mine)
  const next = profile.level < 3 ? ((profile.level + 1) as KnowledgeLevel) : null
  const on = profile.prefs.personalize
  const maxTopic = Math.max(1, ...profile.topics.map((t) => t.count))
  return (
    <div className={clsx('ma', variant)}>
      <Block icon={<Palette size={15} />} title="Giao diện"><ThemeSwitch /></Block>
      <Block icon={<Lock size={15} />} title="Cấp kiến thức">
        <div className="ma-level">
          <div className="ma-steps" role="img" aria-label={`Cấp hiện có: ${levelName(profile.level)}`}>
            {LEVELS.map((l) => <span key={l} className={clsx(l <= profile.level && 'on', l === profile.level && 'cur')}><i />{levelName(l)}</span>)}
          </div>
          <p className="ma-note">Bạn xem được tài liệu đến cấp {levelName(profile.level)}.</p>
          {pending ? <span className="lv-wait"><Clock size={14} aria-hidden />Đang chờ duyệt cấp {levelName(pending.requested_level)}</span>
            : next ? <button type="button" className={variant === 'admin' ? 'btn outline sm' : variant === 'reader' ? 'rd-btn secondary sm' : 'fd-btn soft'} onClick={() => setAsking(next)}>Xin cấp {levelName(next)}</button>
            : null}
        </div>
      </Block>

      <Block icon={<Sparkles size={15} />} title="Cách trợ lý trả lời">
        <label className="ma-toggle">
          <input type="checkbox" checked={on} onChange={(e) => change({ personalize: e.target.checked })} />
          <span className="ma-sw" aria-hidden />
          <span>Điều chỉnh theo công việc của tôi</span>
        </label>
        <Choice label="Độ chi tiết" value={profile.prefs.detail} options={DETAIL} onChange={(detail) => change({ detail })} />
        <Choice label="Cách trình bày" value={profile.prefs.format} options={FORMAT} onChange={(format) => change({ format })} />
      </Block>

      <Block icon={<BarChart3 size={15} />} title="Chủ đề hệ thống suy ra">
        {!on ? <p className="ma-note">Đang tắt điều chỉnh, trợ lý chỉ biết vai trò và khối làm việc của bạn.</p>
          : !profile.topics.length ? <p className="ma-note">Chưa đủ dữ liệu</p>
          : (
            <ul className="ma-topics">
              {profile.topics.map((t) => (
                <li key={t.name}>
                  <span title={t.name}>{t.name}</span>
                  <i aria-hidden><b style={{ width: `${Math.max(8, (t.count / maxTopic) * 100)}%` }} /></i>
                  <em>{num(t.count)}</em>
                </li>))}
            </ul>)}
      </Block>

      <Block icon={<BarChart3 size={15} />} title="Hệ thống thống kê gì về bạn" className="ma-tracked">
        {/* Danh sách ngắn: mỗi dòng chỉ ý chính (phần trước dấu ngoặc / dấu chấm), 3 dòng đầu; "Xem thêm" mở đủ nguyên văn.
            Câu "Lãnh đạo xem được…" đã nằm trong danh sách từ máy chủ nên không ghi lặp lại. */}
        {profile.tracked.length > 0 ? <>
          <ul>{(allTracked ? profile.tracked : profile.tracked.slice(0, 3)).map((t) => <li key={t}>{allTracked ? t : shortLine(t)}</li>)}</ul>
          {profile.tracked.length > 3 || profile.tracked.some((t) => shortLine(t) !== t)
            ? <button type="button" className="ov-link ma-more" aria-expanded={allTracked} onClick={() => setAllTracked(!allTracked)}>{allTracked ? 'Thu gọn' : 'Xem thêm'}</button> : null}
        </> : <p className="ma-note">Chưa đủ dữ liệu</p>}
      </Block>
      <MyChannels />
      {asking && <LevelRequestDialog level={asking} onClose={() => setAsking(null)} />}
    </div>)
}
