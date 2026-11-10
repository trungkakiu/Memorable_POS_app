// Trang gom mọi chức năng không nằm trên thanh bên, lọc theo quyền của người dùng.
import { Link } from 'react-router-dom'
import { hubFor } from '../lib/nav'
import { useAuth } from '../store/auth'
import { PageHeader } from '../components/ui'

export default function AdminHub() {
  const role = useAuth((s) => s.user?.role)
  const sections = hubFor(role)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Công cụ khác" subtitle="Các chức năng ít dùng hằng ngày." />
      {sections.map((s) => (
        <section key={s.title}>
          <h2 className="text-[15px] font-extrabold text-ink m-0 mb-2.5">{s.title}</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {s.links.map((l) => (
              <Link key={l.to} to={l.to} className="block rounded-lg border border-line bg-white p-3.5 no-underline hover:border-brand-300 hover:bg-brand-50">
                <div className="font-bold text-ink">{l.label}</div>
                <div className="text-[13px] text-muted mt-0.5">{l.hint}</div>
              </Link>))}
          </div>
        </section>))}
    </div>)
}
