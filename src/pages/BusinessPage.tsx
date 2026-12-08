// Trang một nghiệp vụ: nội dung gom theo 4 nhóm Quy trình · Quy tắc · Kiến thức chuyên môn · Bảng tra cứu (số đếm nhỏ cùng dòng tiêu đề).
import { ArrowLeft, Briefcase, ChevronRight } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useGet } from '../lib/api'
import { STATUS_LABEL } from '../lib/format'
import { ErrorBox, Loading } from '../components/shared'
import { Pill } from '../components/ui'

interface Row { id: number; title: string; summary: string; status: string; type: string; updated_at: string | null }
interface Group { key: string; label: string; hint: string; count: number; items: Row[] }
interface Page { id: number; name: string; description: string; created_by_ai: boolean; space: { id: number; name: string } | null; total: number; groups: Group[] }

export default function BusinessPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data, loading, error, reload } = useGet<Page>(id ? `/nghiep-vu/${id}` : null)
  return (
    <div className="nv-rev nv-page">
      <button type="button" className="rd-back nv-back" onClick={() => nav(-1)}><ArrowLeft size={18} aria-hidden />Quay lại</button>
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={() => void reload()} />}
      {data && (<>
        <header className="nv-head">
          <div className="nv-crumb"><Briefcase size={16} aria-hidden />{data.space?.name}</div>
          <h1>{data.name}{data.created_by_ai && <> <em className="nv-ai">AI tạo</em></>}</h1>
        </header>
        {data.groups.map((g) => (
          <section key={g.key} className="nv-card" aria-label={g.label}>
            <h2 className="nv-gh">{g.label}<span className="nv-n" aria-label={`${g.count} mục`}>{g.count}</span></h2>
            {g.items.length === 0
              ? <div className="nv-s">Chưa có</div>
              : <ul className="nv-list">{g.items.map((it) => (
                <li key={it.id}><button type="button" className="nv-item" onClick={() => nav(`/items/${it.id}`)}>
                  <span className="nv-it"><span className="nv-t">{it.title}</span>{it.status !== 'approved' && <Pill sm tone={it.status === 'draft' ? 'gray' : 'warn'}>{STATUS_LABEL[it.status] || it.status}</Pill>}</span>
                  <ChevronRight size={16} aria-hidden />
                </button></li>))}</ul>}
          </section>))}
      </>)}
    </div>)
}
