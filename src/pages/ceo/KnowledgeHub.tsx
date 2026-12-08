// Tri thức công ty (/tri-thuc): gom năm trang của Giám đốc thành một mục trên thanh bên, mỗi trang là một tab.
// Tab nhớ qua ?tab= để chia sẻ đường dẫn và quay lại đúng chỗ; đường dẫn cũ (/luong-tri-thuc, /suc-khoe...) chuyển về đúng tab.
// Nội dung tab dùng lại nguyên trang cũ, chỉ bỏ tiêu đề trùng (CeoEmbedded).
import { ReactElement } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Coins, EyeOff, HeartPulse, KeyRound, Waypoints } from 'lucide-react'
import PageHead from '../../components/layout/PageHead'
import { PageTabs } from '../../components/PageTabs'
import { CeoEmbedded } from '../../components/ceo/parts'
import KnowledgeFlowPage from './KnowledgeFlow'
import HealthPage from './Health'
import BlindSpotsPage from './BlindSpots'
import KeyPeoplePage from './KeyPeople'
import ValuePage from './ValuePage'

export type KnowledgeTab = 'luong' | 'suc-khoe' | 'diem-mu' | 'nguoi' | 'gia-tri'

const TABS: { key: KnowledgeTab; label: string; icon: ReactElement; page: () => ReactElement }[] = [
  { key: 'luong', label: 'Luồng tri thức', icon: <Waypoints size={15} />, page: () => <KnowledgeFlowPage /> },
  { key: 'suc-khoe', label: 'Sức khỏe', icon: <HeartPulse size={15} />, page: () => <HealthPage /> },
  { key: 'diem-mu', label: 'Điểm mù', icon: <EyeOff size={15} />, page: () => <BlindSpotsPage /> },
  { key: 'nguoi', label: 'Người chủ chốt', icon: <KeyRound size={15} />, page: () => <KeyPeoplePage /> },
  { key: 'gia-tri', label: 'Giá trị đầu tư', icon: <Coins size={15} />, page: () => <ValuePage /> },
]

export const tabLink = (key: KnowledgeTab) => `/tri-thuc?tab=${key}`

export default function KnowledgeHub() {
  const [sp] = useSearchParams()
  const want = sp.get('tab')
  const cur = TABS.find((t) => t.key === want) ?? TABS[0]
  return (
    <div className="flex flex-col gap-4 kn-hub adm-ui adm-ceo">
      <PageHead title="Tri thức công ty" desc="Tri thức của công ty đang được góp và dùng thế nào, có khỏe không, đang nằm ở ai." />
      <PageTabs tabs={TABS.map((t) => ({ to: tabLink(t.key), label: t.label, icon: t.icon, on: t.key === cur.key }))} />
      <CeoEmbedded.Provider value>
        <div role="tabpanel" aria-label={cur.label}>{cur.page()}</div>
      </CeoEmbedded.Provider>
    </div>)
}
