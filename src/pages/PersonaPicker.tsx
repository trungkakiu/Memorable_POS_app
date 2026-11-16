// Màn đầu tiên khi mở ứng dụng: chọn nhóm công việc. Chạm một lựa chọn là vào luôn, không cần nút xác nhận.
import { ReactNode } from 'react'
import { Briefcase, ChevronRight, ShieldCheck, Sprout } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { Persona, usePersona } from '../lib/persona'

function Option({ p, tone, icon, title, label }: { p: Persona; tone: string; icon: ReactNode; title: string; label: string }) {
  const setPersona = usePersona((s) => s.setPersona)
  return (
    <button className={`au-opt t-${tone}`} onClick={() => setPersona(p)} aria-label={label}>
      <span className="ico">{icon}</span>
      <span className="txt"><b>{title}</b></span>
      <ChevronRight size={22} className="go" />
    </button>)
}

export default function PersonaPicker() {
  return (
    <AuthShell tone="neutral">
      <div>
        <h1 className="au-h1">Chọn nhóm công việc</h1>
      </div>
      <div className="au-opts">
        <Option p="field" tone="field" icon={<Sprout size={30} />} title="Sản xuất" label="Sản xuất: nông nghiệp, xưởng, kho" />
        <Option p="office" tone="office" icon={<Briefcase size={30} />} title="Văn phòng" label="Văn phòng: hành chính, kinh doanh, kế toán" />
        <Option p="manager" tone="manager" icon={<ShieldCheck size={30} />} title="Quản lý" label="Quản lý: quản lý, kiểm duyệt, quản trị" />
      </div>
    </AuthShell>)
}
