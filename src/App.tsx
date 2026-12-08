import { ReactElement, useEffect } from 'react'
import { lazy, Suspense } from 'react'
import AdmWrap from './components/AdmWrap'
import { isAdmRole } from './lib/admSkin'
import { useAdminOffice, usePersona } from './lib/persona'
import { LIBRARY_BROWSE } from './lib/account'
import { toast } from './store/ui'
import { HashRouter, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { get } from './lib/api'
import { Loading } from './components/shared'
import Layout from './components/layout/Layout'
import { ConfirmHost, PromptHost, Toasts } from './components/ui'
import { OfflineBanner } from './components/OfflineBanner'
import { BusyBanner } from './components/BusyBanner'
import DocPreview from './components/chat/DocPreview'
import { LiveNotices } from './components/Notifications'
import { can, Cap } from './lib/permissions'
import { isPathReleased, minStageForPath, useReleaseStage } from './lib/releaseStage'
import { StageLocked } from './components/StageGate'
import { useAuth } from './store/auth'
import Login from './pages/Login'
import FirstPassword from './pages/FirstPassword'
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
import RunbookEditor from './pages/RunbookEditor'
import PromptEditor from './pages/PromptEditor'
import RunbookBooks from './pages/RunbookBooks'
import BusinessReview from './pages/BusinessReview'
import BusinessPage from './pages/BusinessPage'
import IncidentHelp from './reader/IncidentHelp'
import { TimeLogs } from './pages/Measure'
import Reports from './pages/Reports'
import { Synonyms, Spaces, Tags, Templates } from './pages/Catalog'
import { AgentChat, AgentForm, AgentList, AgentMemoryPage, SkillsLibrary } from './pages/Agents'
import { AdminSettings, Audit, Connection, Users } from './pages/Admin'
import DataHealth from './pages/DataHealth'
import SystemSafety from './pages/SystemSafety'
import PeriodicReview from './pages/PeriodicReview'
import KeepOrArchive from './pages/KeepOrArchive'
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
import ReaderUploadPage from './reader/UploadPage'
import { ReaderBrowse, ReaderHome, ReaderList, ReaderMe, ReaderSearch } from './reader/Pages'
import ReaderRead from './reader/Read'
import { LocalFileAsk } from './reader/MyFile'
import { PrivateFilePage } from './reader/HomeChat'
import ReaderCompare from './reader/Compare'
import ReaderMemory from './reader/Memory'
import { AdminTranscribePage, ReaderTranscribePage } from './components/Transcribe'
import ReadAloud from './components/ReadAloud'
import { CompareDocs } from './pages/KnowledgePages'
import ImportHub from './pages/ImportHub'
import Drive from './pages/Drive'
import KnowledgeModules from './pages/KnowledgeModules'
import AdminHub from './pages/AdminHub'
import WebSources from './pages/WebSources'
import { AdminAutofillPage, ReaderAutofillPage } from './components/Autofill'
import { useUiMode } from './reader/common'
// Giao diện khối Sản xuất
import FieldLayout from './field/FieldLayout'
import FieldHome from './field/FieldHome'
import FieldAsk from './field/FieldAsk'
import FieldReport from './field/FieldReport'
import FieldGuides from './field/FieldGuides'
import FieldFarm from './field/FieldFarm'
import AskExperts from './pages/AskExperts'
import KnowledgeGaps from './pages/KnowledgeGaps'
import GapAnswerPage from './pages/GapAnswerPage'
import CaptureList from './pages/capture/CaptureList'
import CaptureSession from './pages/capture/CaptureSession'
import MyPath from './pages/onboarding/MyPath'
import OnboardingPaths from './pages/onboarding/Paths'
import ControlledDocs from './pages/ControlledDocs'
import AiActionsPage from './pages/AiActions'
import MonthReviews from './pages/MonthReviews'
import ResearchPage from './pages/Research'
import AgentsCenter from './pages/AgentsCenter'
import AgentProfile from './pages/AgentProfile'
import TestDataCleanup from './pages/TestDataCleanup'
import CompanyAssistants from './pages/CompanyAssistants'
import AutomationRules from './pages/AutomationRules'
import UploadBatches from './pages/UploadBatches'
import FieldExperience from './field/FieldExperience'
import { MyQuestions } from './components/chat/AskExpert'
// Bộ não tri thức 3D: nạp lười để thư viện 3D không làm nặng các trang khác
const KnowledgeBrainPage = lazy(() => import('./pages/KnowledgeBrain'))

/** Mục dành riêng cho Quản trị viên: người dùng thường vào link này thì về trang chủ kèm một thông báo nhẹ (không im lặng). */
let lastDeny = 0
function AdminOnlyRedirect() {
  useEffect(() => { if (Date.now() - lastDeny > 1500) { lastDeny = Date.now(); toast.info('Mục này dành cho Quản trị viên') } }, [])
  return <Navigate to="/" replace />
}

function Guard({ cap, children }: { cap: Cap; children: ReactElement }) {
  const user = useAuth((s) => s.user)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const loc = useLocation()
  if (!user) return <Navigate to="/login" replace />
  if (!can(user.role, cap)) return <AdminOnlyRedirect />
  if (!isPathReleased(loc.pathname, user.role, stage, adminPreview)) return <StageLocked need={minStageForPath(loc.pathname)} now={user.role === 'admin' && adminPreview ? adminPreview : stage} admin={user.role === 'admin'} adm={isAdmRole(user.role)} />
  return children
}

/** Sau khi đăng nhập: đặt giao diện theo tài khoản (vai + mức giao diện gán lúc tạo tài khoản), không còn hỏi nhóm công việc. */
function useApplyPersona() {
  const user = useAuth((s) => s.user)
  useEffect(() => {
    if (!user) return
    if (user.account_role === 'admin' || user.account_role === 'ceo') {
      usePersona.getState().setPersona('manager')
      useAdminOffice.getState().set(false)
      useUiMode.getState().setSimple(false)
    } else {
      usePersona.getState().setPersona(user.ui_level === 'simple' ? 'field' : 'office')
      useUiMode.getState().setSimple(true)
    }
  }, [user?.id, user?.ui_level]) // eslint-disable-line
}

/** Trang soạn: hướng dẫn xử lý lỗi và mẫu câu hỏi dùng trang đơn giản riêng; các loại khác dùng biểu mẫu chung. */
function ItemFormSwitch() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const [type, setType] = useState<string | null>(id ? null : sp.get('type'))
  useEffect(() => { if (id) get<{ type: string }>(`/items/${id}`).then((d) => setType(d.type)).catch(() => setType('other')) }, [id])
  if (type === null) return <Loading />
  return type === 'runbook' ? <RunbookEditor /> : type === 'prompt' ? <PromptEditor /> : <ItemForm />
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
  const mustChange = useAuth((s) => s.mustChange)
  const simpleMode = useUiMode((s) => s.simple)
  const adminOffice = useAdminOffice((s) => s.on)
  // Người dùng (và người bảo trợ cũ): giao diện theo mức gán lúc tạo tài khoản. Đơn giản = giao diện xưởng, Đầy đủ = giao diện người đọc.
  const isMember = !!user && (user.account_role === 'user' || user.account_role === 'sponsor')
  // Giám đốc luôn dùng giao diện quản lý: các giao diện kia có nút tải lên và báo sự cố mà vai trò này không có
  const isCeo = user?.role === 'ceo'
  // Admin luôn dùng giao diện Quản lý, chỉ xem thử Văn phòng trong phiên (useAdminOffice)
  const isAdmin = user?.role === 'admin'
  const field = isMember && user?.ui_level === 'simple'
  const simple = !!user && !isCeo && (isMember || (isAdmin ? adminOffice : simpleMode))
  useApplyPersona()
  const g = (cap: Cap, el: ReactElement) => <Guard cap={cap}>{el}</Guard>
  // Đang dùng mật khẩu tạm: chỉ cho đặt mật khẩu mới, chưa vào ứng dụng
  if (user && mustChange) return <FirstPassword />
  return (
    <>
      <HashRouter>
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
          {field ? (
            <Route element={<FieldLayout />}>
              <Route index element={<FieldHome />} />
              <Route path="hoi" element={<FieldAsk />} />
              <Route path="bao-hong" element={<FieldReport />} />
              <Route path="huong-dan" element={<FieldGuides />} />
              <Route path="so-lieu" element={<FieldFarm />} />
              <Route path="items/:id" element={<ReaderRead />} />
              <Route path="nghiep-vu/:id" element={<BusinessPage />} />
              <Route path="read/:id" element={<ReaderRead />} />
              <Route path="thong-bao" element={<NotificationsPage reader />} />
              <Route path="lo-trinh" element={<MyPath variant="field" />} />
              <Route path="con-can-tai-lieu" element={<KeepOrArchive />} />
              <Route path="su-co" element={<Navigate to="/bao-hong" replace />} />
              <Route path="transcribe" element={<ReaderTranscribePage />} />
              <Route path="compare" element={<ReaderCompare />} />
              <Route path="doc-thanh-tieng" element={<ReadAloud />} />
              <Route path="rut-tri-thuc" element={<CaptureList />} />
              <Route path="cau-tra-loi/:id" element={<GapAnswerPage />} />
              <Route path="rut-tri-thuc/:id" element={<CaptureSession />} />
              <Route path="chi-dao" element={<DirectivesPage />} />
              <Route path="ai-de-xuat" element={<AiActionsPage />} />
              <Route path="phieu-thang" element={<MonthReviews />} />
              <Route path="ghi-kinh-nghiem" element={<FieldExperience />} />
              <Route path="tro-ly" element={<div className="flex flex-col gap-5"><h1 className="fd-title">Trợ lý của tôi</h1><MyAssistant variant="field" /><section className="flex flex-col gap-3"><h2 className="fd-cap">Câu hỏi của tôi</h2><MyQuestions variant="field" /></section></div>} />
              <Route path="connection" element={<Navigate to="/tro-ly" replace />} />
            </Route>
          ) : simple ? (
            <Route element={<ReaderLayout />}>
              <Route index element={<ReaderHome />} />
              <Route path="search" element={<ReaderSearch />} />
              <Route path="me" element={<ReaderMe />} />
              <Route path="dang-tai-lieu" element={<ReaderUploadPage />} />
              {LIBRARY_BROWSE ? (<>
                <Route path="browse" element={<ReaderBrowse />} />
                <Route path="browse/space/:id" element={<ReaderList />} />
                <Route path="browse/type/:type" element={<ReaderList />} />
                <Route path="browse/tag/:tag" element={<ReaderList />} />
              </>) : <Route path="browse/*" element={<Navigate to="/" replace />} />}
              <Route path="items/:id" element={<ReaderRead />} />
              <Route path="nghiep-vu/:id" element={<BusinessPage />} />
              <Route path="read/:id" element={<ReaderRead />} />
              <Route path="ai" element={<Navigate to="/" replace />} />
              <Route path="my-file" element={<Navigate to="/" replace />} />
              <Route path="my-file/private" element={<PrivateFilePage><LocalFileAsk /></PrivateFilePage>} />
              <Route path="transcribe" element={<ReaderTranscribePage />} />
              <Route path="doc-thanh-tieng" element={<ReadAloud />} />
              <Route path="autofill" element={<ReaderAutofillPage />} />
              <Route path="compare" element={<ReaderCompare />} />
              <Route path="them-tai-lieu" element={<Navigate to="/" replace />} />
              {/* Bốn nút đầu vào ở trang chủ (Quy trình, Bài viết, Hướng dẫn xử lý lỗi, Mẫu câu hỏi) cần biểu mẫu soạn và nhập hướng dẫn ngay trong giao diện này */}
              <Route path="items/new" element={g('write', <ItemFormSwitch />)} />
              <Route path="lo-tai-len" element={g('read', <UploadBatches />)} />
              <Route path="lo-tai-len/:id" element={g('read', <UploadBatches />)} />
              <Route path="kho-tri-thuc" element={<AdminOnlyRedirect />} />
              <Route path="items/:id/edit" element={g('write', <ItemFormSwitch />)} />
              <Route path="runbooks/import" element={g('write', <RunbookImport />)} />
              <Route path="so-tay" element={<RunbookBooks />} />
              <Route path="kho-tep" element={g('admin', <Drive />)} />
              <Route path="memory" element={<ReaderMemory />} />
              <Route path="su-co" element={<IncidentHelp />} />
              <Route path="rut-tri-thuc" element={<CaptureList />} />
              <Route path="cau-tra-loi/:id" element={<GapAnswerPage />} />
              <Route path="rut-tri-thuc/:id" element={<CaptureSession />} />
              <Route path="chi-dao" element={<DirectivesPage />} />
              <Route path="ai-de-xuat" element={<AiActionsPage />} />
              <Route path="phieu-thang" element={<MonthReviews />} />
              <Route path="thong-bao" element={<NotificationsPage reader />} />
              <Route path="lo-trinh" element={<MyPath variant="reader" />} />
              <Route path="con-can-tai-lieu" element={<KeepOrArchive />} />
              <Route path="connection" element={<Navigate to="/me?tab=ai" replace />} />
            </Route>
          ) : (
            <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
              <Route index element={<Dashboard />} />
              <Route path="notifications" element={<AdmWrap modOnly><NotificationsPage /></AdmWrap>} />
              <Route path="items" element={<OldItemsRedirect />} />
              <Route path="items/new" element={g('write', <ItemFormSwitch />)} />
              <Route path="quan-tri" element={<AdmWrap><AdminHub /></AdmWrap>} />
              <Route path="import-knowledge" element={g('write', <ImportHub />)} />
              <Route path="kho-tep" element={<Navigate to="/kho-tri-thuc?kho=all&xem=cay" replace />} />
              <Route path="kho-tri-thuc" element={g('read', <AdmWrap><KnowledgeStore /></AdmWrap>)} />
              <Route path="lo-tai-len" element={g('read', <AdmWrap><UploadBatches /></AdmWrap>)} />
              <Route path="lo-tai-len/:id" element={g('read', <AdmWrap><UploadBatches /></AdmWrap>)} />
              <Route path="kho-kien-thuc" element={g('modules', <AdmWrap modOnly><KnowledgeModules /></AdmWrap>)} />
              <Route path="transcribe" element={g('ask', <AdminTranscribePage />)} />
              <Route path="doc-thanh-tieng" element={<ReadAloud variant="admin" />} />
              <Route path="autofill" element={g('ask', <AdminAutofillPage />)} />
              <Route path="web-sources" element={g('moderate', <AdmWrap modOnly><WebSources /></AdmWrap>)} />
              <Route path="items/:id" element={<AdmWrap modOnly><ItemDetail /></AdmWrap>} />
              <Route path="nghiep-vu/:id" element={<AdmWrap modOnly><BusinessPage /></AdmWrap>} />
              <Route path="items/:id/edit" element={g('write', <ItemFormSwitch />)} />
              <Route path="search" element={<AdmWrap><Search /></AdmWrap>} />
              <Route path="templates" element={<AdmWrap><Templates /></AdmWrap>} />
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
              <Route path="reviews" element={g('moderate', <AdmWrap><ReviewQueue /></AdmWrap>)} />
              <Route path="cau-hoi-chua-co-dap-an" element={g('gaps', <AdmWrap modOnly><KnowledgeGaps /></AdmWrap>)} />
              <Route path="cau-tra-loi/:id" element={<GapAnswerPage />} />
              <Route path="hoi-nguoi-biet" element={g('ask', <AdmWrap modOnly><AskExperts /></AdmWrap>)} />
              <Route path="rut-tri-thuc" element={g('ask', <AdmWrap><CaptureList /></AdmWrap>)} />
              <Route path="rut-tri-thuc/:id" element={g('ask', <CaptureSession />)} />
              <Route path="tai-lieu-kiem-soat" element={g('audit', <AdmWrap modOnly><ControlledDocs /></AdmWrap>)} />
              <Route path="lo-trinh" element={g('learn', <MyPath />)} />
              <Route path="lo-trinh-nhan-vien" element={g('moderate', <AdmWrap><OnboardingPaths /></AdmWrap>)} />
              <Route path="tasks" element={<AdmWrap><Tasks /></AdmWrap>} />
              <Route path="incidents" element={<AdmWrap><IncidentCenter /></AdmWrap>} />
              <Route path="so-tay" element={<AdmWrap><RunbookBooks /></AdmWrap>} />
              <Route path="runbooks/import" element={g('write', <RunbookImport />)} />
              <Route path="timelogs" element={g('timelog', <TimeLogs />)} />
              <Route path="costs" element={<Navigate to="/reports?tab=cost" replace />} />
              <Route path="benchmarks" element={<Navigate to="/reports?tab=bench" replace />} />
              <Route path="reports" element={g('report', <AdmWrap modOnly><Reports /></AdmWrap>)} />
              <Route path="audit" element={g('audit', <AdmWrap><Audit /></AdmWrap>)} />
              <Route path="an-toan-he-thong" element={g('admin', <AdmWrap><SystemSafety /></AdmWrap>)} />
              <Route path="ra-soat-dinh-ky" element={g('executive', <AdmWrap><PeriodicReview /></AdmWrap>)} />
              <Route path="con-can-tai-lieu" element={<AdmWrap><KeepOrArchive /></AdmWrap>} />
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
              <Route path="chi-dao" element={<AdmWrap modOnly><DirectivesPage /></AdmWrap>} />
              <Route path="ai-de-xuat" element={<AdmWrap><AiActionsPage /></AdmWrap>} />
              <Route path="nghien-cuu" element={g('ask', <ResearchPage />)} />
              <Route path="trung-tam-agent" element={g('agents', <AdmWrap><AgentsCenter /></AdmWrap>)} />
              <Route path="phieu-thang" element={g('read', <AdmWrap><MonthReviews /></AdmWrap>)} />
              <Route path="phong-agent/:id" element={g('read', <AdmWrap><AgentProfile /></AdmWrap>)} />
              <Route path="tro-ly-chuyen-trach" element={g('admin', <AdmWrap><CompanyAssistants /></AdmWrap>)} />
              <Route path="quy-tac-tu-dong" element={g('admin', <AdmWrap><AutomationRules /></AdmWrap>)} />
              <Route path="tags" element={<AdmWrap><Tags /></AdmWrap>} />
              <Route path="synonyms" element={<AdmWrap><Synonyms /></AdmWrap>} />
              <Route path="spaces" element={<AdmWrap modOnly><Spaces /></AdmWrap>} />
              <Route path="nghiep-vu-ai" element={g('moderate', <AdmWrap modOnly><BusinessReview /></AdmWrap>)} />
              <Route path="data" element={g('moderate', <DataTransfer />)} />
              <Route path="import" element={<Navigate to="/data" replace />} />
              <Route path="export" element={<Navigate to="/data?tab=export" replace />} />
              <Route path="users" element={g('admin', <AdmWrap><Users /></AdmWrap>)} />
              <Route path="devices" element={g('admin', <Devices />)} />
              <Route path="don-du-lieu-thu" element={g('admin', <AdmWrap><TestDataCleanup /></AdmWrap>)} />
              <Route path="admin-settings" element={g('admin', <AdmWrap><AdminSettings /></AdmWrap>)} />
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
      <PromptHost />
      <DocPreview />
    </>
  )
}
