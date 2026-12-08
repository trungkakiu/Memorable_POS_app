// Công tắc "Giao diện: Sáng / Tối / Theo máy" dùng trong menu tài khoản và trang cài đặt cá nhân.
import clsx from 'clsx'
import { Monitor, Moon, Palette, Sun } from 'lucide-react'
import { useThemePref, type ThemePref } from '../../lib/theme'

const OPTS: { v: ThemePref; t: string; icon: typeof Sun }[] = [
  { v: 'light', t: 'Sáng', icon: Sun },
  { v: 'dark', t: 'Tối', icon: Moon },
  { v: 'system', t: 'Theo máy', icon: Monitor },
]

export default function ThemeSwitch({ className }: { className?: string }) {
  const [pref, setPref] = useThemePref()
  return (
    <div className={clsx('theme-switch', className)}>
      <div className="ts-cap"><Palette size={14} aria-hidden />Giao diện</div>
      <div className="ts-seg" role="radiogroup" aria-label="Giao diện">
        {OPTS.map((o) => (
          <button key={o.v} type="button" role="radio" aria-checked={pref === o.v} className={clsx(pref === o.v && 'on')} onClick={() => setPref(o.v)}>
            <o.icon size={16} aria-hidden /><span>{o.t}</span>
          </button>))}
      </div>
    </div>)
}
