// Tab Nghiệp vụ: mỗi bảng tra cứu một dòng — tên, ngày áp dụng, số dòng, huy hiệu cũ/mới.
import { Link } from 'react-router-dom'
import { useGet } from '../../lib/api'
import type { ItemDetail } from '../../lib/types'
import { showDate } from '../upload/uploadApi'

/** Bỏ dòng trùng: cùng tên, cùng ngày số liệu, cùng số dòng thì chỉ giữ bản mới nhất (danh sách đã xếp mới trước) */
export function dedupeBusiness(items: ItemDetail[]): ItemDetail[] {
  const seen = new Set<string>()
  return items.filter((r) => {
    const k = [r.title.trim().toLowerCase(), r.data_as_of ?? '', r.data_summary?.rows ?? ''].join('|')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export function useBusinessSets(spaceId?: number | null) {
  const r = useGet<{ items: ItemDetail[] }>('/items', { data_kind: 'business', space_id: spaceId || undefined, limit: 50, sort: 'updated' })
  return { ...r, rows: dedupeBusiness(r.data?.items || []) }
}

export default function BusinessList({ spaceId }: { spaceId?: number | null }) {
  const { data, loading, rows } = useBusinessSets(spaceId)
  if (loading && !data) return null
  if (!rows.length) return <div className="text-muted text-sm px-3 py-2">Chưa có bảng tra cứu nào.</div>
  return (
    <ul className="bv-list px-3 py-2" aria-label="Bảng tra cứu nghiệp vụ">
      {rows.map((r) => (
        <li key={r.id}>
          <Link to={`/items/${r.id}`}>
            <b>{r.title}</b>
            <span className={r.data_stale ? 'bv-badge old' : 'bv-badge fresh'}>{r.data_stale ? 'Cần cập nhật' : 'Mới'}</span>
            <small>{r.data_as_of ? `Áp dụng từ ${showDate(String(r.data_as_of))}` : 'Chưa có ngày'}</small>
            <small style={{ textAlign: 'right' }}>{r.data_summary ? `${r.data_summary.rows.toLocaleString('vi-VN')} dòng` : ''}</small>
          </Link>
        </li>))}
    </ul>)
}
