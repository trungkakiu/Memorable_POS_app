import { ReactElement, useEffect } from 'react'
import { lazy, Suspense } from 'react'
import { useAdminOffice, usePersona } from './lib/persona'
import { toast } from './store/ui'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/layout/Layout'
import { ConfirmHost, Toasts } from './components/ui'
import { OfflineBanner } from './components/OfflineBanner'
import { BusyBanner } from './components/BusyBanner'
import DocPreview from './components/chat/DocPreview'
import { LiveNotices } from './components/Notifications'
import { can, Cap } from './lib/permissions'
import { isPathReleased, minStageForPath, useReleaseStage } from './lib/releaseStage'
import { StageLocked } from './components/StageGate'
import { useAuth } from './store/auth'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Dashboard from './pages/Dashboard'
import KnowledgeStore from './pages/KnowledgeStore'
import ItemForm from './pages/ItemForm'
import ItemDetail from './pages/ItemDetail'
import Search from './pages/Search'
import Ai from './pages/Ai'
import { ReviewQueue, Tasks } from './pages/Review'
import { NotificationsPage } from './components/Notifications'
import IncidentCenter from './pages/IncidentCenter'
import RunbookImport from './pages/RunbookImport'
import IncidentHelp from './reader/IncidentHelp'
import { TimeLogs } from './pages/Measure'
import Reports from './pages/Reports'
import { Synonyms, Spaces, Tags, Templates } from './pages/Catalog'
import { AgentChat, AgentForm, AgentList, AgentMemoryPage, SkillsLibrary } from './pages/Agents'
import { AdminSettings, Audit, Connection, Users } from './pages/Admin'
import DataHealth from './pages/DataHealth'
import DataTransfer from './pages/DataTransfer'
import Devices from './pages/Devices'
import Executive from './pages/Executive'
import DirectivesPage from './pages/ceo/Directives'
import DrillPage from './pages/ceo/Drill'
import WeeklyPage from './pages/ceo/Weekly'
import KnowledgeHub from './pages/ceo/KnowledgeHub'
import FlowNotice from './components/FlowNotice'
import MyAssistant from './components/MyAssistant'
// Giao diện Người đọc (thư viện tri thức đơn giản)
import ReaderLayout from './reader/ReaderLayout'
import { ReaderBrowse, ReaderHome, ReaderList, ReaderMe, ReaderSearch } from './reader/Pages'
import ReaderRead from './reader/Read'
import { LocalFileAsk } from './reader/MyFile'
import { PrivateFilePage } from './reader/HomeChat'
import ReaderCompare from './reader/Compare'
import ReaderMemory from './reader/Memory'
import { AdminTranscribePage, ReaderTranscribePage } from './components/Transcribe'
import { CompareDocs } from './pages/KnowledgePages'
import ImportHub from './pages/ImportHub'
import Drive from './pages/Drive'
import KnowledgeModules from './pages/KnowledgeModules'
import AdminHub from './pages/AdminHub'
import WebSources from './pages/WebSources'
import { AdminAutofillPage, ReaderAutofillPage } from './components/Autofill'
import { useUiMode } from './reader/common'
import AudiencePicker from './reader/AudiencePicker'
// Giao diện khối Sản xuất
import FieldLayout from './field/FieldLayout'
import FieldHome from './field/FieldHome'
import FieldAsk from './field/FieldAsk'
import FieldReport from './field/FieldReport'
import FieldGuides from './field/FieldGuides'
import FieldFarm from './field/FieldFarm'
import AskExperts from './pages/AskExperts'
import KnowledgeGaps from './pages/KnowledgeGaps'
import CaptureList from './pages/capture/CaptureList'
import CaptureSession from './pages/capture/CaptureSession'
import MyPath from './pages/onboarding/MyPath'
import OnboardingPaths from './pages/onboarding/Paths'
import ControlledDocs from './pages/ControlledDocs'
import AiActionsPage from './pages/AiActions'
import ResearchPage from './pages/Research'
import AgentsCenter from './pages/AgentsCenter'
import CompanyAssistants from './pages/CompanyAssistants'
import AutomationRules from './pages/AutomationRules'
import FieldExperience from './field/FieldExperience'
import { MyQuestions } from './components/chat/AskExpert'
// Bộ não tri thức 3D: nạp lười để thư viện 3D không làm nặng các trang khác
const KnowledgeBrainPage = lazy(() => import('./pages/KnowledgeBrain'))

function Guard({ cap, children }: { cap: Cap; children: ReactElement }) {
  const user = useAuth((s) => s.user)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const loc = useLocation()
  if (!user) return <Navigate to="/login" replace />
  if (!can(user.role, cap)) return <Navigate to="/" replace />
  if (!isPathReleased(loc.pathname, user.role, stage, adminPreview)) return <StageLocked need={minStageForPath(loc.pathname)} now={user.role === 'admin' && adminPreview ? adminPreview : stage} />
  return children
}

/** Sau khi đăng nhập: áp lựa chọn "Bạn là ai?" vào tài khoản. */
function useApplyPersona() {
  const user = useAuth((s) => s.user)
  useEffect(() => {
    if (!user) return
    const { persona } = usePersona.getState()
    if (user.role === 'reader') {
      // Lưu khối lên máy chủ ở lần đầu, các lần sau và máy khác vào thẳng đúng giao diện
      if (!user.audience && (persona === 'office' || persona === 'field')) void useAuth.getState().setAudience(persona).catch(() => undefined)
      else if (user.audience && persona && persona !== user.audience) {
        toast.info(persona === 'manager' ? 'Tài khoản này là tài khoản người dùng, không phải quản lý.' : `Tài khoản này thuộc khối ${user.audience === 'field' ? 'Sản xuất' : 'Văn phòng'}. Muốn đổi hãy nhờ quản trị viên.`)
        usePersona.getState().setPersona(user.audience)
      }
    } else if (user.role === 'admin') {
      // Admin luôn vào giao diện Quản lý; lựa chọn cũ còn lưu trên máy không còn tác dụng
      useAdminOffice.getState().set(false)
      useUiMode.getState().setSimple(false)
    } else useUiMode.getState().setSimple(user.role !== 'ceo' && persona === 'office')
  }, [user?.id]) // eslint-disable-line
}

/** Đường dẫn cũ /items: chuyển về Kho tri thức ở cách xem Danh sách, giữ nguyên bộ lọc (status, type, space_id…). */
function OldItemsRedirect() {
  const { search } = useLocation()
  const n = new URLSearchParams(search)
  if (!n.get("kho")) n.set("kho", "all")
  n.set("xem", "ds")
  return <Navigate to={`/kho-tri-thuc?${n.toString()}`} replace />
}

export default function App() {
  const user = useAuth((s) => s.user)
  const simpleMode = useUiMode((s) => s.simple)
  const persona = usePersona((s) => s.persona)
  const adminOffice = useAdminOffice((s) => s.on)
  const isReader = user?.role === 'reader'
  // Khối làm việc: tài khoản Người đọc theo khối lưu trên máy chủ (chưa có thì lấy lựa chọn "Bạn là ai?" lúc mở ứng dụng);
  // tài khoản quản lý chọn "Sản xuất" / "Văn phòng" thì vào giao diện tương ứng, chọn "Quản lý" thì vào giao diện quản lý.
  const pick = persona === 'office' || persona === 'field' ? persona : null
  const audience = isReader ? user?.audience || pick : null
  const needAudience = !!user && isReader && !audience
  // Giám đốc luôn dùng giao diện quản lý: các giao diện kia có nút tải lên và báo sự cố mà vai trò này không có
  const isCeo = user?.role === 'ceo'
  // Admin luôn dùng giao diện Quản lý, chỉ xem thử Văn phòng trong phiên (useAdminOffice), không vào Sản xuất theo lựa chọn trên máy
  const isAdmin = user?.role === 'admin'
  const field = !!user && !isCeo && !isAdmin && (isReader ? audience === 'field' : persona === 'field')
  // Người đọc luôn dùng giao diện đơn giản; vai trò khác có thể bật từ menu.
  const simple = !!user && !isCeo && (isReader || (isAdmin ? adminOffice : simpleMode))
  useApplyPersona()
  const g = (cap: Cap, el: ReactElement) => <Guard cap={cap}>{el}</Guard>
  return (
    <>
      <HashRouter>
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
          {needAudience ? (
            <Route index element={<AudiencePicker />} />
          ) : field ? (
            <Route element={<FieldLayout />}>
              <Route index element={<FieldHome />} />
              <Route path="hoi" element={<FieldAsk />} />
              <Route path="bao-hong" element={<FieldReport />} />
              <Route path="huong-dan" element={<FieldGuides />} />
              <Route path="so-lieu" element={<FieldFarm />} />
              <Route path="items/:id" element={<ReaderRead />} />
              <Route path="read/:id" element={<ReaderRead />} />
              <Route path="thong-bao" element={<NotificationsPage reader />} />
              <Route path="lo-trinh" element={<MyPath variant="field" />} />
              <Route path="su-co" element={<Navigate to="/bao-hong" replace />} />
              <Route path="rut-tri-thuc" element={<CaptureList />} />
              <Route path="rut-tri-thuc/:id" element={<CaptureSession />} />
              <Route path="chi-dao" element={<DirectivesPage />} />
              <Route path="ai-de-xuat" element={<AiActionsPage />} />
              <Route path="ghi-kinh-nghiem" element={<FieldExperience />} />
              <Route path="tro-ly" element={<div className="flex flex-col gap-5"><h1 className="fd-title">Trợ lý của tôi</h1><MyAssistant variant="field" /><section className="flex flex-col gap-3"><h2 className="fd-cap">Câu hỏi của tôi</h2><MyQuestions variant="field" /></section></div>} />
              <Route path="connection" element={<Navigate to="/tro-ly" replace />} />
            </Route>
          ) : simple ? (
            <Route element={<ReaderLayout />}>
              <Route index element={<ReaderHome />} />
              <Route path="search" element={<ReaderSearch />} />
              <Route path="me" element={<ReaderMe />} />
              <Route path="browse" element={<ReaderBrowse />} />
              <Route path="browse/space/:id" element={<ReaderList />} />
              <Route path="browse/type/:type" element={<ReaderList />} />
              <Route path="browse/tag/:tag" element={<ReaderList />} />
              <Route path="items/:id" element={<ReaderRead />} />
              <Route path="read/:id" element={<ReaderRead />} />
              <Route path="ai" element={<Navigate to="/" replace />} />
              <Route path="my-file" element={<Navigate to="/" replace />} />
              <Route path="my-file/private" element={<PrivateFilePage><LocalFileAsk /></PrivateFilePage>} />
              <Route path="transcribe" element={<ReaderTranscribePage />} />
              <Route path="autofill" element={<ReaderAutofillPage />} />
              <Route path="compare" element={<ReaderCompare />} />
              <Route path="them-tai-lieu" element={<Navigate to="/" replace />} />
              <Route path="kho-tep" element={g('admin', <Drive />)} />
              <Route path="memory" element={<ReaderMemory />} />
              <Route path="su-co" element={<IncidentHelp />} />
              <Route path="rut-tri-thuc" element={<CaptureList />} />
              <Route path="rut-tri-thuc/:id" element={<CaptureSession />} />
              <Route path="chi-dao" element={<DirectivesPage />} />
              <Route path="ai-de-xuat" element={<AiActionsPage />} />
              <Route path="thong-bao" element={<NotificationsPage reader />} />
              <Route path="lo-trinh" element={<MyPath variant="reader" />} />
              <Route path="connection" element={<Navigate to="/me?tab=ai" replace />} />
            </Route>
          ) : (
            <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
              <Route index element={<Dashboard />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="items" element={<OldItemsRedirect />} />
              <Route path="items/new" element={g('write', <ItemForm />)} />
              <Route path="quan-tri" element={<AdminHub />} />
              <Route path="import-knowledge" element={g('write', <ImportHub />)} />
              <Route path="kho-tep" element={<Navigate to="/kho-tri-thuc?kho=all&xem=cay" replace />} />
              <Route path="kho-tri-thuc" element={g('read', <KnowledgeStore />)} />
              <Route path="kho-kien-thuc" element={g('modules', <KnowledgeModules />)} />
              <Route path="transcribe" element={g('ask', <AdminTranscribePage />)} />
              <Route path="autofill" element={g('ask', <AdminAutofillPage />)} />
              <Route path="web-sources" element={g('moderate', <WebSources />)} />
              <Route path="items/:id" element={<ItemDetail />} />
              <Route path="items/:id/edit" element={g('write', <ItemForm />)} />
              <Route path="search" element={<Search />} />
              <Route path="templates" element={<Templates />} />
              <Route path="ai" element={g('ask', <Ai />)} />
              <Route path="ai/tools" element={<Navigate to="/reports?tab=ai" replace />} />
              <Route path="knowledge" element={<DataHealth />} />
              <Route path="knowledge/search" element={<Navigate to="/knowledge?tab=search" replace />} />
              <Route path="compare" element={g('ask', <CompareDocs />)} />
              <Route path="agents" element={g('ask', <AgentList />)} />
              <Route path="agents/new" element={g('ask', <AgentForm />)} />
              <Route path="agents/skills" element={g('ask', <SkillsLibrary />)} />
              <Route path="agents/memory" element={g('ask', <AgentMemoryPage />)} />
              <Route path="agents/:id/chat" element={g('ask', <AgentChat />)} />
              <Route path="agents/:id/edit" element={g('ask', <AgentForm />)} />
              <Route path="reviews" element={g('moderate', <ReviewQueue />)} />
              <Route path="cau-hoi-chua-co-dap-an" element={g('gaps', <KnowledgeGaps />)} />
              <Route path="hoi-nguoi-biet" element={g('ask', <AskExperts />)} />
              <Route path="rut-tri-thuc" element={g('ask', <CaptureList />)} />
              <Route path="rut-tri-thuc/:id" element={g('ask', <CaptureSession />)} />
              <Route path="tai-lieu-kiem-soat" element={g('audit', <ControlledDocs />)} />
              <Route path="lo-trinh" element={g('learn', <MyPath />)} />
              <Route path="lo-trinh-nhan-vien" element={g('moderate', <OnboardingPaths />)} />
              <Route path="tasks" element={<Tasks />} />
              <Route path="incidents" element={<IncidentCenter />} />
              <Route path="runbooks/import" element={g('write', <RunbookImport />)} />
              <Route path="timelogs" element={g('timelog', <TimeLogs />)} />
              <Route path="costs" element={<Navigate to="/reports?tab=cost" replace />} />
              <Route path="benchmarks" element={<Navigate to="/reports?tab=bench" replace />} />
              <Route path="reports" element={g('report', <Reports />)} />
              <Route path="audit" element={g('audit', <Audit />)} />
              <Route path="dieu-hanh" element={g('executive', <Executive />)} />
              <Route path="ban-tin" element={g('executive', <WeeklyPage />)} />
              <Route path="tri-thuc" element={g('command', <KnowledgeHub />)} />
              <Route path="bo-nao-tri-thuc" element={g('executive', <Suspense fallback={<div className="km-empty" role="status">Đang mở vũ trụ tri thức…</div>}><KnowledgeBrainPage /></Suspense>)} />
              {/* Đường dẫn cũ: chuyển về đúng tab của Tri thức công ty */}
              <Route path="luong-tri-thuc" element={<Navigate to="/tri-thuc?tab=luong" replace />} />
              <Route path="suc-khoe" element={<Navigate to="/tri-thuc?tab=suc-khoe" replace />} />
              <Route path="nguoi-chu-chot" element={<Navigate to="/tri-thuc?tab=nguoi" replace />} />
              <Route path="gia-tri" element={<Navigate to="/tri-thuc?tab=gia-tri" replace />} />
              <Route path="diem-mu" element={<Navigate to="/tri-thuc?tab=diem-mu" replace />} />
              <Route path="dieu-hanh/chi-tiet/:kind" element={g('command', <DrillPage />)} />
              <Route path="dieu-hanh/chi-tiet/:kind/:id" element={g('command', <DrillPage />)} />
              <Route path="chi-dao" element={<DirectivesPage />} />
              <Route path="ai-de-xuat" element={<AiActionsPage />} />
              <Route path="nghien-cuu" element={g('ask', <ResearchPage />)} />
              <Route path="trung-tam-agent" element={g('agents', <AgentsCenter />)} />
              <Route path="tro-ly-chuyen-trach" element={g('admin', <CompanyAssistants />)} />
              <Route path="quy-tac-tu-dong" element={g('admin', <AutomationRules />)} />
              <Route path="tags" element={<Tags />} />
              <Route path="synonyms" element={<Synonyms />} />
              <Route path="spaces" element={<Spaces />} />
              <Route path="data" element={g('moderate', <DataTransfer />)} />
              <Route path="import" element={<Navigate to="/data" replace />} />
              <Route path="export" element={<Navigate to="/data?tab=export" replace />} />
              <Route path="users" element={g('admin', <Users />)} />
              <Route path="devices" element={g('admin', <Devices />)} />
              <Route path="admin-settings" element={g('admin', <AdminSettings />)} />
              <Route path="connection" element={<Connection />} />
            </Route>
          )}
          <Route path="*" element={<NotFound />} />
        </Routes>
        <LiveNotices />
      </HashRouter>
      <OfflineBanner /><BusyBanner /><Toasts />
      <FlowNotice />
      <ConfirmHost />
      <DocPreview />
    </>
  )
}
