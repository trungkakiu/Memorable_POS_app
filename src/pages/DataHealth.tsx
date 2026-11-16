import { useSearchParams } from 'react-router-dom'
import { Database, Lock, ScanSearch } from 'lucide-react'
import { PageTabs } from '../components/PageTabs'
import { PageHeader } from '../components/ui'
import { can } from '../lib/permissions'
import { useAuth } from '../store/auth'
import { KnowledgeSearch, KnowledgeSources } from './KnowledgePages'
import { GapDraftsBar } from '../components/knowledge/GapDraftsBar'
import { FlaggedFiles } from '../components/knowledge/FlaggedFiles'

/** Sức khỏe dữ liệu: tệp nào đã được đọc và ghi nhớ, và công cụ thử xem AI lấy được đoạn nào khi tìm. */
export default function DataHealth() {
  const role = useAuth((s) => s.user?.role)
  const [sp] = useSearchParams()
  const askOk = can(role, 'ask')
  const admin = role === 'admin'
  const tab = sp.get('tab') === 'search' && askOk ? 'search' : sp.get('tab') === 'flagged' && admin ? 'flagged' : 'sources'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Sức khỏe dữ liệu" subtitle="Tệp nào đã được đọc và ghi nhớ, và thử xem AI lấy được đoạn nào khi tìm." />
      <PageTabs tabs={[
        { to: '/knowledge', label: 'Nguồn tri thức đã đọc', icon: <Database size={15} />, on: tab === 'sources' },
        { to: '/knowledge?tab=flagged', label: 'Tệp có thông tin nhạy cảm · tệp hỏng', icon: <Lock size={15} />, hidden: !admin, on: tab === 'flagged' },
        { to: '/knowledge?tab=search', label: 'Thử tìm đoạn nội dung', icon: <ScanSearch size={15} />, hidden: !askOk, on: tab === 'search' },
      ]} />
      {tab === 'sources' && <GapDraftsBar />}
      {tab === 'flagged' ? <FlaggedFiles /> : tab === 'search' ? <KnowledgeSearch /> : <KnowledgeSources />}
    </div>)
}
