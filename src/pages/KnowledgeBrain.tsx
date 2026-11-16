// Bộ não tri thức (/bo-nao-tri-thuc): mô hình nơ-ron 3D của toàn kho + danh sách kho kiến thức đã chia module.
// Nạp lười (App.tsx) để thư viện 3D không làm nặng các trang khác. Thử vài nghìn nút bằng dữ liệu giả lập (chỉ trong trình duyệt): ?demo=3000
import { useSearchParams } from 'react-router-dom'
import KnowledgeMapView from '../components/knowledgeMap/KnowledgeMapView'

export default function KnowledgeBrainPage() {
  const [sp] = useSearchParams()
  const demo = Math.min(10000, Math.max(0, Number(sp.get('demo')) || 0))
  const sample = sp.get('demo') === 'mau' // ?demo=mau mở thẳng dữ liệu mẫu công ty chè
  const debug = sp.has('debug') // ?debug: hiện dòng kỹ thuật (thời gian tải, dựng, số đường)
  return (
    <div className="kb-full">
      <h1 className="sr-only">Bộ não tri thức</h1>
      <KnowledgeMapView demo={demo} sample={sample} full debug={debug} />
    </div>)
}
