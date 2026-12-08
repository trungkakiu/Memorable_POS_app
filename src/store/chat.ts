import type { AiActionBrief } from '../lib/aiActions'
import { askLimit } from '../lib/instruction'
import { create } from 'zustand'
import { base64ToBytes } from '../lib/preview'
import { AI_BUDGET_TEXT, AI_DAILY_TEXT, AI_PAUSED_TEXT, ApiError, fetchAttachment, LocalFile, checkFile, del, get, isAiVisionName, post, postFiles, uploadAttachments, AUDIO_MB, UPLOAD_MB, httpFallback } from '../lib/api'
import { friendlyError } from '../lib/friendlyError'
import { can, canCreate } from '../lib/permissions'
import type { Agent, AgentMemoryUse, AgentToolUse, AskFileInfo, ItemRow, KSearchResult } from '../lib/types'
import { askClaudeConsent, itemMarkdown } from '../lib/claudeLocal'
import type { DocSuggestion, LevelBlocked } from '../lib/knowledgeLevel'
import { streamAsk } from '../lib/streamAsk'
import { safeMsg } from '../lib/safeAns'
import { useAuth } from './auth'
import { toast } from './ui'
import { fillFilesByMsg, type FillExtra, type FillSlot, type FillWarn, type FillAskInfo, type FillResult } from '../components/chat/fillTypes'

export interface AnsPassage { chunk_id?: number; kind?: string; attachment_id?: number; filename?: string; page?: string; section?: string; ai_text_unverified?: boolean; tier?: string; score?: number; excerpt?: string }
export interface Src { id: number; title: string; type: string; trust_label: string; freshness: string; past_review?: boolean; next_review_date: string; tier?: string; tier_label?: string; passages?: AnsPassage[] }
export type PolicyChoice = 'auto' | 'all' | 'reviewed' | 'official'
export type AskMode = 'documents' | 'general' | 'hybrid' | 'web'
export const MODE_LABEL: Record<AskMode, string> = { documents: 'Tài liệu công ty', general: 'Kiến thức chung', hybrid: 'Kèm kiến thức chung', web: 'Tìm trên Internet' }
export const MODE_HINT: Record<AskMode, string> = {
  documents: 'Chỉ trả lời từ tài liệu đã duyệt của nhóm, luôn kèm nguồn',
  general: 'Kiến thức chung của AI — KHÔNG gửi tài liệu nội bộ, chỉ gửi câu hỏi',
  hybrid: 'Ưu tiên tài liệu; phần thiếu được bổ sung bằng kiến thức chung (tách riêng, có nhãn)',
  web: 'Tìm trên Internet, ưu tiên trang chính thống; luôn ghi nguồn và xác minh nguồn. Chỉ gửi câu hỏi, không gửi tài liệu nội bộ',
}
export const MODE_FEATURE: Record<AskMode, string> = { documents: 'ask', general: 'ask_general', hybrid: 'ask_hybrid', web: 'web_search' }
export type WebScope = 'official' | 'balanced' | 'open'
export const WEB_SCOPE_LABEL: Record<WebScope, string> = { official: 'Chỉ trang chính thống', balanced: 'Ưu tiên chính thống', open: 'Mọi trang (trừ trang bị chặn)' }
export interface WebCitation { n: number; url: string; title: string; host: string; tier: 'official' | 'trusted' | 'unverified' | 'blocked'; tier_label: string; source_name?: string | null; category?: string | null; rule?: string; link?: 'ok' | 'restricted' | 'broken' | 'unreachable' | 'refused' | 'skipped'; http_status?: number | null }
export interface WebVerification { score: number; level: 'high' | 'medium' | 'low'; official?: number; trusted?: number; unverified?: number; blocked?: number; sites?: number; links_ok?: number; links_bad?: number; coverage?: number; notes: string[] }
export interface LearnedRef { id: number; question: string; topic: string; type_label?: string; level?: string | null; learned_at: string; similarity?: number; score?: number }
export interface WebInfo {
  citations: WebCitation[]; verification: WebVerification; suggestions: string[]; scope?: WebScope; scope_used?: string; fallback_used?: boolean
  consulted_count?: number; queries?: string[]; result_id?: string; similar?: LearnedRef[]; checked_at?: string
  /** Câu trả lời lấy từ bộ đã học (không tìm lại) */
  learned?: { id: number; learned_at: string; topic: string; expires_at?: string }
  feedback?: 'up' | 'down'
}
/** Điền giấy tờ ngay trong chat (POST /fill/quick). need_info = còn ô thiếu, chờ người dùng trả lời; closed = đã trả lời/bỏ qua */
export interface FillChat extends FillExtra {
  status: 'need_info' | 'done' | 'closed' | 'ask'
  templateId: number; templateName: string; kind: string
  filled: { key: string; label: string; group?: string; value: string }[]
  missing: { key: string; label: string; group?: string; type?: string; hint?: string; example?: string }[]
  values: Record<string, string>
  run?: { id: number; filename: string }
  total: number; masked?: number
}
interface FillQuickRes {
  say?: string; ask?: FillAskInfo; slots?: FillSlot[]; warnings?: FillWarn[]; review?: string[]; from_image?: boolean; bundle?: { run_ids: number[]; count: number; filename: string }
  results?: { template: { name: string; kind: string }; run?: { id: number; filename: string }; label?: string; slots?: FillSlot[]; warnings?: FillWarn[] }[]
  status: 'need_info' | 'done' | 'ask'; template: { id: number; name: string; kind: string; fields: unknown[] }
  values: Record<string, string>; filled: FillChat['filled']; missing: FillChat['missing']
  run?: { id: number; filename: string }; masked_personal_data?: number; skipped?: { filename: string; reason: string }[]; row_count?: number
}
export interface ClarifyAsk { id: number; question: string; options: { label: string; description?: string }[]; multi: boolean }
export interface ProcedureCardInfo { id: number; code: string | null; title: string; steps_count: number; roles: string[]; match_step: { no: number; title: string } | null }
export interface Ans {
  web_offer?: boolean // máy chủ báo có nên mời "Tìm trên Internet" (chỉ câu về luật, thông tư, nghị định)
  web_docs?: import('../components/chat/WebDocCards').WebDoc[] // tài liệu tìm được trên mạng (thẻ gọn + Mở nguồn)
  files?: import('../lib/exportFile').FileHit[] // thẻ tệp: tệp xin được, bảng giá thành, kết quả đối chiếu, tệp xuất, tệp Hạn chế bị khóa
  fill?: FillChat // điền giấy tờ trong chat: thẻ tóm tắt ô đã điền, ô còn thiếu, nút Tải về / Xem trước
  document?: import('../lib/composedDoc').ComposedDoc // tài liệu AI soạn ngay trong chat: thẻ "Xem trước / Tải Word / Tải PDF" dưới câu dẫn
  procedures?: ProcedureCardInfo[] // quy trình chuẩn nằm trong nguồn: thẻ "Làm theo" dưới câu trả lời (tất định, máy chủ gắn)
  blocks?: import('../lib/blocks').AnsBlock[] // khối trình bày tùy chọn: checklist, quy trình, bảng, số liệu chính
  clarify?: ClarifyAsk // Agent hỏi lại: thẻ lựa chọn dưới câu dẫn (ẩn sau khi người dùng chọn hoặc bỏ qua)
  follow_ups?: string[] // câu hỏi tiếp theo gợi ý (tất định từ mục lục tài liệu nguồn), bấm là hỏi
  data_tools?: { calls: number; chars_out: number; source_chars: number; saved_chars: number; saved_tokens_est: number; tools: string[] } // Agent: công cụ không dùng AI đã dùng và lượng chữ khỏi phải đọc
  mode?: AskMode; task?: boolean; answer: string; insufficient_info?: boolean; partial?: boolean; grounded?: boolean; verified?: boolean; caveats?: string; warning?: string
  general_knowledge?: string; suggests_documents?: boolean; sources: Src[]; model: string; cost_usd: number
  // Đối chiếu nhiều tài liệu & kiểm soát nguồn
  conflicts?: unknown[]; conflict_titles?: Record<number, string>; cross_document?: boolean; retrieval?: { mode?: string; source_policy?: string; documents_considered?: number; passages_used?: number; reranked?: boolean; excluded_by_policy?: number; route?: import('../components/knowledge/scope').AskRoute | null }
  // Trả lời từ tệp trên máy người dùng (không lưu lên máy chủ)
  localFile?: { name: string }
  // Trả lời của Agent
  agentName?: string; tools_used?: AgentToolUse[]; consulted?: number[]; steps?: number; warnings?: string[]; sourceIds?: number[]
  // Việc trợ lý đã đề xuất trong lượt này (thẻ dưới câu trả lời, xem components/AiActionCard)
  actions?: AiActionBrief[]
  // Trả lời từ việc AI xem ảnh/PDF (POST /ai/analyze)
  analysis?: { filename: string; kind: string; attachment_id: number; item_id: number; note?: string }
  // Hỏi bằng tệp gửi thẳng lên máy chủ (POST /ai/ask-file)
  fileAsk?: AskFileInfo
  // Trí nhớ Agent đã dùng cho lượt trả lời
  memory?: AgentMemoryUse
  // Tìm trên Internet: nguồn, xác minh, gợi ý
  web?: WebInfo
  // Câu hỏi vượt cấp của người hỏi: không có nguồn, chỉ có cấp cần và cấp hiện có
  level_blocked?: LevelBlocked
  // Không đủ thông tin (không vượt cấp): có thể chuyển câu hỏi cho người biết
  expert?: import('../lib/askExpert').ExpertInfo
  // Tài liệu nên đọc tiếp, đã qua kiểm tra quyền
  suggestions?: DocSuggestion[]
  // Đánh giá của người dùng cho câu trả lời này
  fb?: 'up' | 'down'
  // Trò chuyện kèm tệp (AI nhìn ảnh/PDF, đọc tài liệu, chép lời ghi âm)
  fileChat?: FileChatInfo
  // Nút hành động dưới câu trả lời (máy chủ gắn, xem components/chat/AnswerCtas)
  ctas?: import('../components/chat/AnswerCtas').AnswerCta[]
}
export interface FileChatInfo { files: { filename: string; kind: string; filetype: string; method: string; duration_sec?: number; pages?: number }[]; skipped: { filename: string; reason: string }[]; kb: boolean }
export interface ChatFile { name: string; size: number; attId?: number; status: 'saving' | 'saved' | 'error'; error?: string }
export interface Msg {
  id: number; role: 'user' | 'ai' | 'sys'; text: string; ans?: Ans; err?: string; mode?: AskMode; question?: string
  files?: ChatFile[]; itemId?: number; itemTitle?: string; agentName?: string
  /** Dòng báo trong khung chat: 'newthread' = tự mở đoạn chat mới (kèm nút mở Lịch sử) */
  note?: 'newthread'
  /** Câu hỏi đang chờ thì trang bị tải lại: chưa có câu trả lời về, hiện nút "Hỏi lại" (question = câu đã hỏi) */
  lost?: boolean
  /** Tin "chưa có câu trả lời" do máy chủ bận (H11): câu hiện thay cho "trang đã tải lại"; nút Thử lại giữ nguyên câu hỏi */
  lostText?: string
}
export interface AiStatus { ready: boolean; api_key_configured: boolean; enabled: boolean; data_policy_approved: boolean; budget_set: boolean; features: string[]; features_off?: string[]; model?: string }
export type Target = { kind: 'ask' } | { kind: 'new'; spaceId?: number } | { kind: 'item'; itemId?: number }

// Hội thoại được nhớ theo NGƯỜI DÙNG, không theo tab: tải lại trang, mở tab mới, đăng nhập lại sau khi phiên hết hạn vẫn nối tiếp cuộc trò chuyện
// (trước đây lưu sessionStorage nên mất conversation_id và trợ lý "quên" câu trước). Bản lưu hết hạn sau 7 ngày không hỏi và chỉ dùng được cho đúng người đã lưu.
const SKEY = 'memorable.chat.u'
const CHAT_TTL_MS = 7 * 24 * 3600 * 1000
interface Stored { uid: number; at: number; act?: number; pend?: { q: string; at: number; mode: AskMode }; msgs: Msg[]; ask: number | null; agent: { agentId: number | null; convId: number | null }; agentConvs: Record<string, number>; exec: { on: boolean | null; convId: number | null } }
const sessionUid = (): number | null => { try { const v = JSON.parse(localStorage.getItem('memorable.session') || 'null'); return typeof v?.user?.id === 'number' ? v.user.id : null } catch { return null } }
const currentUid = (): number | null => useAuth.getState().user?.id ?? sessionUid()
const readStored = (): Partial<Stored> => {
  try {
    const raw = localStorage.getItem(SKEY); if (!raw) return {}
    const v = JSON.parse(raw) as Stored; const uid = currentUid()
    return uid && v.uid === uid && Date.now() - v.at <= CHAT_TTL_MS ? v : {}
  } catch { return {} }
}
const writeStored = (p: Partial<Stored>) => { try { const uid = currentUid(); if (uid) localStorage.setItem(SKEY, JSON.stringify({ ...readStored(), ...p, uid, at: Date.now() })) } catch { /* bỏ qua */ } }
// Đoạn chat KHÔNG bị cắt theo số lượt (đã chốt: máy chủ nhớ 15 lượt nguyên văn, cũ hơn thì tóm tắt). Chỉ mở đoạn chat mới khi người dùng bấm "Đoạn chat mới"
// hoặc im lặng quá THREAD_IDLE_MS (đoạn cũ vẫn nằm ở Lịch sử trên máy chủ). STORE_KEEP chỉ là trần bộ nhớ lưu trên máy (không ảnh hưởng đoạn chat đang mở trên màn hình).
export const STORE_KEEP = 400
export const THREAD_IDLE_MS = 8 * 3600 * 1000
export const NEW_THREAD_NOTE = 'Đã bắt đầu đoạn chat mới · Đoạn cũ ở Lịch sử'
/** Bản lưu cũ có thể là một danh sách rất dài: chỉ giữ phần sau dòng "hội thoại mới" cuối cùng, tối đa STORE_KEEP tin cuối. */
const trimThread = (ms: Msg[]): Msg[] => {
  const i = ms.map((m) => m.role === 'sys' && /hội thoại mới/.test(m.text)).lastIndexOf(true)
  return (i >= 0 ? ms.slice(i + 1) : ms).slice(-STORE_KEEP)
}
const PEND_TTL_MS = 30 * 60 * 1000
let lostAt = 0
/** Dựng danh sách tin từ bản lưu; nếu trang bị tải lại giữa lúc đang chờ trả lời thì thêm tin "chưa có câu trả lời" kèm nút Hỏi lại. */
const initialMsgs = (st: Partial<Stored>): Msg[] => {
  const ms = trimThread(st.msgs ?? []).map(safeMsg) // tin cũ đã lưu có thể thiếu trường: làm sạch để không sập trang
  const p = st.pend
  if (!p || Date.now() - p.at > PEND_TTL_MS) return ms
  const last = ms[ms.length - 1]
  if (!last || last.role !== 'user') return ms
  lostAt = p.at
  return [...ms, { id: Date.now() + 1, role: 'ai', text: '', lost: true, question: p.q, mode: p.mode }]
}
const load = (): Msg[] => initialMsgs(readStored())
const loadAct = (): number => { const v = readStored(); return v.act ?? v.at ?? 0 }
const save = (m: Msg[], act?: number) => writeStored({ msgs: m.slice(-STORE_KEEP), ...(act ? { act } : {}) })
const loadAgent = (): { agentId: number | null; convId: number | null } => readStored().agent ?? { agentId: null, convId: null }
/** Hội thoại đang mở của từng Agent được giữ riêng: chuyển sang trang khác rồi quay lại Agent vẫn nối tiếp cuộc trò chuyện cũ */
const saveAgent = (agentId: number | null, convId: number | null) => {
  const m = { ...(readStored().agentConvs ?? {}) }
  if (agentId) { if (convId) m[String(agentId)] = convId; else delete m[String(agentId)] }
  writeStored({ agent: { agentId, convId }, agentConvs: m })
}
// Hội thoại của trợ lý hỏi đáp chung (POST /ai/ask): gửi lại conversation_id ở mỗi câu nối tiếp để AI nhớ các câu trước
const loadAskConv = (): number | null => { const v = Number(readStored().ask); return Number.isInteger(v) && v > 0 ? v : null }
const saveAskConv = (id: number | null) => writeStored({ ask: id })

// Trợ lý điều hành của Giám đốc (POST /executive/assistant): bật/tắt và hội thoại đang mở
const loadExec = (): { on: boolean | null; convId: number | null } => readStored().exec ?? { on: null, convId: null }
const saveExec = (on: boolean | null, convId: number | null) => writeStored({ exec: { on, convId } })
export const EXEC_ASSISTANT_NAME = 'Trợ lý điều hành'

/** Nội dung tệp của các tin nhắn trong phiên hiện tại (không lưu vào sessionStorage) để xem trước ngay. */
const chatBytes = new Map<string, Uint8Array>()
export const getChatBytes = (msgId: number, i: number) => chatBytes.get(`${msgId}:${i}`)

interface ChatState {
  open: boolean
  wide: boolean
  mode: AskMode
  msgs: Msg[]
  busy: boolean
  /** Câu trả lời đang chạy ra dần (SSE hoặc hiệu ứng chạy chữ): text đã có + dòng trạng thái; null khi không có */
  live: { text: string; status: string } | null
  /** Người dùng tự dừng việc chờ câu trả lời (không hủy phía máy chủ; câu trả lời đến muộn bị bỏ) */
  stop: () => void
  unseen: number
  /** Số khung chat đang hiện trên màn hình (để biết có cần báo "Trợ lý đã trả lời" khi người dùng ở trang khác) */
  viewing: number
  viewChat: (delta: number, path?: string) => void
  /** Tìm lại câu trả lời trên máy chủ cho câu hỏi bị gián đoạn do tải lại trang */
  recoverPending: () => Promise<void>
  /** Bỏ tin "chưa có câu trả lời" và hỏi lại câu đó */
  retryLost: (msgId: number) => Promise<void>
  status: AiStatus | null
  draft: LocalFile[]
  target: Target
  agentId: number | null
  /** Hội thoại đang mở với Agent */
  convId: number | null
  /** Hội thoại đang mở với trợ lý hỏi đáp chung (/ai/ask) */
  askConvId: number | null
  /** Lúc có hoạt động gần nhất trong đoạn chat hiện tại (để tự mở đoạn mới sau 8 giờ) */
  actAt: number
  /** Mở lại một đoạn chat cũ từ Lịch sử: tải tin nhắn từ máy chủ và nối tiếp đoạn đó */
  openThread: (id: number) => Promise<boolean>
  /** Đoạn chat hiện tại đã dài hoặc để lâu: mở đoạn mới kèm dòng báo (gọi trước khi gửi câu hỏi) */
  rollIfStale: () => void
  /** Xóa đoạn chat hiện tại khỏi Lịch sử rồi bắt đầu đoạn mới */
  discard: () => Promise<void>
  agents: Agent[]
  /** Giám đốc: câu hỏi gửi Trợ lý điều hành (đọc được số liệu điều hành và tài liệu). null = chưa chọn, trang tự bật cho Giám đốc */
  exec: boolean | null
  execConvId: number | null
  setExec: (v: boolean) => void
  vision: boolean
  policy: PolicyChoice
  setPolicy: (p: PolicyChoice) => void
  /** Phạm vi khi tìm trên Internet */
  webScope: WebScope
  setWebScope: (s: WebScope) => void
  /** Mở một câu trả lời Internet đã học (không tốn AI) */
  openLearned: (id: number) => Promise<void>
  /** Đánh giá câu trả lời Internet */
  rateWeb: (msgId: number, helpful: boolean) => Promise<void>
  /** Đánh giá câu trả lời; 'chưa hữu ích' sẽ báo cho kiểm duyệt viên. Trả về 'unsupported' nếu máy chủ chưa có tính năng này. */
  rateAnswer: (msgId: number, helpful: boolean, reason?: string, contentRequest?: boolean) => Promise<'ok' | 'fail' | 'unsupported'>
  /** Tìm sâu: mở rộng qua thẻ liên quan và nhiều tài liệu hơn (chậm hơn) */
  deep: boolean
  setDeep: (v: boolean) => void
  setOpen: (v: boolean) => void
  toggle: () => void
  setWide: (v: boolean) => void
  setMode: (m: AskMode) => void
  setTarget: (t: Target) => void
  setVision: (v: boolean) => void
  addDraft: (files: LocalFile[]) => void
  removeDraft: (i: number) => void
  clear: () => void
  loadStatus: () => Promise<void>
  loadAgents: () => Promise<void>
  selectAgent: (id: number | null) => void
  newConversation: () => void
  ask: (q: string, mode?: AskMode, display?: string, opts?: { item_ids?: number[]; task?: boolean }) => Promise<void>
  /** Hỏi bằng tệp: gửi tệp + câu hỏi lên máy chủ, trả lời từ tài liệu của nhóm (tệp không được lưu). */
  askFile: (files: LocalFile[], q: string, opts?: { item_ids?: number[] }) => Promise<void>
  /** Tệp đang nằm trong cuộc trò chuyện: các câu hỏi sau vẫn gửi kèm để AI "thấy" chúng (như ChatGPT) */
  fileCtx: LocalFile[]
  fileConvId: number | null
  removeFileCtx: (i: number) => void
  clearFileCtx: () => void
  /** Điền giấy tờ ngay trong chat: gửi tệp mẫu + lời nhắn; thiếu thông tin thì hỏi lại, đủ thì trả tệp đã điền */
  fillStart: (template: LocalFile, text: string, extras?: LocalFile[]) => Promise<void>
  /** Gắn thẻ tệp (vd tệp vừa xuất Excel/Word/PDF) dưới một câu trả lời */
  attachFiles: (msgId: number, files: NonNullable<Ans['files']>) => void
  /** Trả lời phần còn thiếu (hoặc điền luôn với finalize) cho lượt điền đang chờ */
  fillContinue: (text: string, finalize?: boolean, extra?: Record<string, string>) => Promise<void>
  fillCancel: (msgId: number) => void
  /** Bấm nút trong thẻ hỏi (chiều điền, chọn người...): làm lại trên CHÍNH thẻ đó */
  fillAnswer: (msgId: number, params: Record<string, string | number | boolean>, text?: string) => Promise<void>
  /** Lượt điền đang chờ trả lời (tin trợ lý cuối có ô còn thiếu) */
  pendingFill: () => Msg | null
  send: (text: string) => Promise<void>
  /** Trả lời câu Agent hỏi lại: lấy tin nhắn có cấu trúc từ máy chủ rồi gửi như tin người dùng. 'gone' = câu hỏi đã hết hiệu lực. */
  answerClarify: (msgId: number, selected: number[], text?: string) => Promise<'ok' | 'gone' | 'fail'>
  dismissClarify: (msgId: number) => Promise<void>
  /** Mở lại hội thoại: dựng lại thẻ hỏi lại còn chờ (nếu có) ở tin nhắn Agent cuối. */
  restoreClarify: () => Promise<void>
}

let seq = Date.now()
/** Câu báo lỗi AI cho người dùng: dịch theo mã lỗi của máy chủ (RD.code), không lộ mã số HTTP. */
/** H11: lỗi tạm thời đáng thử lại một lần: máy chủ bận/cổng lỗi (502, 503, 504) hoặc mất kết nối. Không tính lỗi có mã riêng (hết tiền AI, quá lượt...). */
export const isTransient = (e: unknown) => e instanceof ApiError && !e.code && (e.status === 502 || e.status === 503 || e.status === 504 || (e.status === 0 && !(e.errors as { queued?: boolean } | undefined)?.queued))
/** Hết cả lần thử lại mà vẫn bận (không tính 503: đó là AI tạm ngừng, đi đường báo riêng) */
const isBusyFail = (e: unknown) => isTransient(e) && (e as ApiError).status !== 503
/** "điền phiếu giải quyết nghỉ việc cho chị Trần Thị B bộ phận Kho": nhóm 1 = tên mẫu */
export const FILL_FOR = /^\s*(?:hãy\s+|giúp\s+)?(?:điền|dien)\s+(?:giúp\s+|hộ\s+)?((?:phiếu|phieu|mẫu|mau|giấy|giay|biên bản|bien ban|đơn|don|bảng|bang)\s.{2,80}?)\s+cho\s+\S.+/i
export const BUSY_RETRY_TEXT = 'Máy chủ đang bận, anh/chị bấm Thử lại.'
/** Hết giờ chờ (504 hoặc ai_timeout): nói "đang chậm", không nói "đang bận" */
export const SLOW_RETRY_TEXT = 'Máy chủ đang trả lời chậm, anh/chị bấm Thử lại nhé.'
const isSlowFail = (e: unknown) => e instanceof ApiError && (e.status === 504 || e.code === 'ai_timeout')
export const RETRY_AFTER_MS = 2000
const newRequestKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`)
/** Chạy một lượt gửi; lỗi tạm thời thì đợi 2 giây rồi thử lại ĐÚNG MỘT lần (cùng khóa chống trùng, nên không gửi trùng). */
export async function withBusyRetry<T>(fn: () => Promise<T>, wait = RETRY_AFTER_MS): Promise<T> {
  try { return await fn() } catch (e) {
    if (!isTransient(e)) throw e
    await new Promise((r) => setTimeout(r, wait))
    return fn()
  }
}
export const errText = (st: number, msg: string, e: unknown) => {
  const code = e instanceof ApiError ? e.code : undefined
  const admin = useAuth.getState().user?.role === 'admin'
  if (code === 'ai_credit_exhausted') return admin ? 'AI tạm ngừng vì hết tín dụng. Quản trị viên cần nạp thêm.' : AI_PAUSED_TEXT
  if (code === 'ai_credentials_invalid') return admin ? 'AI tạm ngừng vì khóa kết nối nhà cung cấp không hợp lệ. Quản trị viên cần kiểm tra lại.' : AI_PAUSED_TEXT
  if (code === 'ai_daily_limit') return AI_DAILY_TEXT
  if (code === 'ai_budget_reached') return AI_BUDGET_TEXT
  if (code === 'ai_timeout') return 'Trợ lý đang trả lời chậm nên em dừng lại. Anh/chị thử lại sau ít giây, hoặc hỏi ngắn hơn nhé.'
  if (code === 'ai_rate_limited') return 'Trợ lý AI đang bận, anh/chị thử lại sau ít giây nhé.'
  return st === 429 ? 'Anh/chị đã dùng hết lượt hỏi AI trong thời gian này, hoặc hệ thống đang bận. Anh/chị thử lại sau ít phút nhé.'
    : st === 503 ? AI_PAUSED_TEXT
      : st === 422 ? `Yêu cầu bị từ chối: ${msg} (không nên chứa mật khẩu, khóa hay số điện thoại).`
        : st === 415 ? (/[à-ỹ]/i.test(msg) ? msg : 'Tệp này chưa mở được: có thể tệp bị hỏng hoặc sai đuôi. Anh/chị thử gửi tệp khác nhé (Word .docx, Excel .xlsx, PDF hoặc ảnh).') : st >= 500 || st === 408 ? httpFallback(st) : st === 0 ? httpFallback(0) : (e instanceof ApiError ? msg : friendlyError(e))
}

interface AgentChatRes {
  conversation_id: number; answer: string; mode: AskMode; grounded: boolean; verified?: boolean; sources: Src[]; consulted: number[]
  tools_used: AgentToolUse[]; steps: number; warnings: string[]; model: string; cost_usd: number; memory?: AgentMemoryUse; actions?: AiActionBrief[]
  blocks?: Ans['blocks']; follow_ups?: string[]; data_tools?: Ans['data_tools']; clarify?: ClarifyAsk; procedures?: Ans['procedures']
}
interface AnalyzeRes { attachment_id: number; filename: string; item_id: number; kind: string; answer: string; note?: string; model: string; cost_usd: number }

let lastChatPath = ''
const chatPath = () => lastChatPath || '/'
let recoverTried = false

export const useChat = create<ChatState>((set, getState) => {
  const push = (...m: Msg[]) => set((s) => { const n = [...s.msgs, ...m]; const t = Date.now(); save(n, t); return { msgs: n, actAt: t } })
  const patchMsg = (id: number, p: Partial<Msg>) => set((s) => { const n = s.msgs.map((x) => (x.id === id ? { ...x, ...p } : x)); save(n); return { msgs: n } })
  // Dừng chờ: runId tăng mỗi lần hỏi; sau khi bấm Dừng (stoppedRun === runId) câu trả lời đến muộn bị bỏ.
  let runId = 0
  let stoppedRun = -1
  let curAbort: AbortController | null = null
  const finish = (am: Msg | Msg[]) => {
    if (stoppedRun === runId) return
    const arr = (Array.isArray(am) ? am : [am]).map(safeMsg)
    set((s) => { const m = [...s.msgs, ...arr]; const t = Date.now(); save(m, t); writeStored({ pend: undefined }); return { msgs: m, actAt: t, busy: false, live: null, unseen: s.open ? 0 : s.unseen + 1 } })
    // Người dùng đang ở trang khác: báo nhỏ, bấm để quay lại đoạn chat
    const s = getState()
    if (s.viewing <= 0 && !s.open) toast.withAction(arr.some((x) => x.err) ? 'Trợ lý chưa trả lời được' : 'Trợ lý đã trả lời', { label: 'Xem', onClick: () => { window.location.hash = '#' + chatPath() } }, 15000)
  }

  const fillMsg = (r0: FillQuickRes, name: string, id = ++seq): Msg => {
    const r = { ...r0, filled: r0.filled || [], missing: r0.missing || [], values: r0.values || {} }
    const total = r.filled.length + r.missing.length
    const done = r.status === 'done'
    const results: FillResult[] | undefined = r.results && r.results.length > 1 ? r.results.filter((x) => x.run).map((x) => ({ name: x.template.name, kind: x.template.kind, runId: x.run!.id, filename: x.run!.filename, label: x.label, slots: x.slots, warnings: x.warnings })) : undefined
    const text = r.say ? r.say : done
      ? `Em đã điền xong “${r.template.name}”: ${r.filled.length}/${total} ô.${r.missing.length ? ` Còn ${r.missing.length} ô để trống, anh/chị mở tệp để bổ sung nhé.` : ' Anh/chị xem lại trước khi dùng nhé.'}`
      : `Em đã điền ${r.filled.length}/${total} ô trong “${r.template.name}”. Còn ${r.missing.length} ô cần điền.`
    const skipped = (r.skipped || []).length ? `

Không đọc được: ${r.skipped!.map((x) => x.filename).join(', ')}.` : ''
    return {
      id, role: 'ai', text: text + skipped, mode: getState().mode,
      ans: { mode: getState().mode, answer: text, sources: [], model: '', cost_usd: 0, fill: { status: r.status, templateId: r.template?.id, templateName: r.template?.name || name, kind: r.template?.kind, filled: r.filled, missing: r.missing, values: r.values, run: r.run, total, masked: r.masked_personal_data, ask: r.ask, slots: r.slots, warnings: r.warnings, review: r.review, fromImage: r.from_image, results, bundle: r.bundle ? { runIds: r.bundle.run_ids, count: r.bundle.count, filename: r.bundle.filename } : undefined } },
    }
  }
  const fillErr = (e: unknown): Msg => {
    const st = e instanceof ApiError ? e.status : 0
    const er = e as ApiError
    const msg = st === 422 ? `Không điền được: ${er.full}` : errText(st, e instanceof ApiError ? er.full : String(e), e)
    return { id: ++seq, role: 'ai', text: '', mode: getState().mode, err: msg }
  }

  /** Trả lời bằng Claude ngay trong Electron (chế độ Ngoài tài liệu / Internet). Trả null để dùng máy chủ Memorable. */
  async function viaClaude(mode: 'general' | 'web', question: string, files: LocalFile[] = [], opts?: { anyMode?: boolean }): Promise<Msg | null> {
    const d = window.desk
    if (!d?.aiChat || files.some((f) => !f.bytes)) return null
    const ms = getState().msgs
    const prev = ms.length && ms[ms.length - 1].role === 'user' ? ms.slice(0, -1) : ms // bỏ câu hỏi hiện tại (đã đẩy vào danh sách)
    // Lịch sử chỉ gồm các lượt cùng chế độ, để không lẫn nội dung tài liệu nội bộ
    // Dự phòng (anyMode): giữ các câu hỏi của người dùng và các câu Claude đã trả lời trước đó, không lấy câu trả lời từ tài liệu công ty
    const keep = (m: Msg) => !m.err && !!m.text && (opts?.anyMode ? (m.role === 'user' || (m.role === 'ai' && !!m.ans?.model?.startsWith('claude'))) : m.mode === mode && (m.role === 'user' || m.role === 'ai'))
    const history = prev.filter(keep).slice(-8)
      .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('assistant' as const), content: m.text }))
    const r = await d.aiChat({ mode, messages: [...history, { role: 'user', content: question }], files: files.map((f) => ({ name: f.name, bytes: f.bytes })), webScope: getState().webScope })
    if (!r.ok) return { id: ++seq, role: 'ai', text: '', mode, err: r.error || 'Claude chưa trả lời được' }
    const x = r.data
    if (!x || x.fallback || !x.answer) return null
    if (mode === 'general') return { id: ++seq, role: 'ai', text: x.answer, mode, question, ans: { mode, answer: x.answer, sources: [], model: x.model || '', cost_usd: 0 } }
    const citations: WebCitation[] = (x.citations || []).map((c) => {
      const official = /(^|\.)(gov|edu)(\.vn)?$/i.test(c.host)
      return { ...c, tier: official ? 'official' : 'unverified', tier_label: official ? 'Cơ quan nhà nước / giáo dục' : 'Chưa xác minh', link: 'skipped' as const }
    })
    const off = citations.filter((c) => c.tier === 'official').length
    const verification: WebVerification = {
      score: citations.length ? Math.round((off / citations.length) * 100) : 0, level: off >= 2 ? 'high' : off === 1 ? 'medium' : 'low',
      official: off, unverified: citations.length - off, sites: citations.length,
      notes: [citations.length ? 'Nguồn do Claude tìm trực tiếp trên web; hệ thống chỉ nhận ra trang .gov / .edu là chính thống, các trang khác chưa được xác minh.' : 'Claude không trích dẫn nguồn nào cho câu trả lời này, hãy kiểm tra lại thông tin.'],
    }
    const web: WebInfo = { citations, verification, suggestions: [], scope: getState().webScope, consulted_count: x.searches ?? citations.length, checked_at: new Date().toISOString() }
    return { id: ++seq, role: 'ai', text: x.answer, mode, question, ans: { mode, answer: x.answer, sources: [], model: x.model || '', cost_usd: 0, web } }
  }

  /** Trả lời theo tài liệu công ty bằng Claude: lấy đoạn liên quan từ máy chủ (theo quyền người dùng), Claude trả lời trong Electron. Trả null để dùng kiến thức chung. */
  /** Bỏ ảnh nhúng dạng Markdown (trỏ tới tệp đính kèm, khung chat không tải được): thay bằng chú thích ngắn. */
  const noImg = (s: string) => s.replace(/!\[([^\]]*)\]\([^)]*\)/g, (_m, alt: string) => (alt.trim() ? `[Hình: ${alt.trim()}]` : ''))
  interface DocPass { id: number; title: string; type: string; tier?: string; tier_label: string; trust_label?: string; freshness?: string; text: string; ap?: AnsPassage }
  async function viaDocs(question: string, mode: 'documents' | 'hybrid', itemIds?: number[]): Promise<Msg | null> {
    const d = window.desk
    if (!d?.aiDocs) return null
    const pol = getState().policy
    let ps: DocPass[] = []; let searched = false
    // Hỏi về một bài cụ thể (nút "Hỏi về bài này", "Trợ lý tóm tắt bài này"): chỉ đọc đúng các bài đó, không tìm trong cả kho
    if (itemIds?.length) {
      for (const id of itemIds.slice(0, 5)) {
        try {
          const it = await get<ItemRow>(`/items/${id}`)
          if (it.sensitivity_level === 'restricted') continue
          const md = noImg(await itemMarkdown(id))
          if (md.trim()) ps.push({ id, title: it.title, type: it.type, tier_label: it.trust_label || '', trust_label: it.trust_label, freshness: it.freshness, text: md.slice(0, 40000) })
        } catch { /* bỏ qua bài không đọc được */ }
      }
      searched = true
    } else try {
      const r = await get<KSearchResult>('/knowledge/search', { q: question.slice(0, 300), limit: 8, expand: false, ...(pol !== 'auto' ? { source_policy: pol } : {}) })
      searched = true
      ps = (r.passages || []).filter((p) => !(p.flags || []).some((f) => /restrict|secret/i.test(f))).map((p) => ({
        id: p.item_id, title: p.item_title, type: p.item_type, tier: p.tier, tier_label: p.tier_label, trust_label: p.trust_label, freshness: p.freshness, text: noImg(p.text),
        ap: { chunk_id: p.chunk_id, kind: p.source?.kind, attachment_id: p.source?.attachment_id, filename: p.source?.filename, page: p.source?.page_start ? String(p.source.page_start) : undefined, section: p.source?.heading_path || undefined, tier: p.tier, score: p.score, excerpt: p.text.slice(0, 300) },
      }))
    } catch { /* tìm theo ý nghĩa cần AI của máy chủ: thử tìm theo từ khóa bên dưới */ }
    if (!ps.length && !itemIds?.length) {
      try {
        const rs = await get<{ results: ItemRow[] }>('/search', { q: question.slice(0, 200), limit: 4 })
        searched = true
        for (const it of (rs.results || []).filter((x) => x.sensitivity_level !== 'restricted').slice(0, 3)) {
          try {
            const md = await itemMarkdown(it.id)
            if (md.trim()) ps.push({ id: it.id, title: it.title, type: it.type, tier_label: it.trust_label || '', trust_label: it.trust_label, freshness: it.freshness, text: noImg(md).slice(0, 12000) })
          } catch { /* bỏ qua mục không đọc được */ }
        }
      } catch { /* không tìm được */ }
    }
    if (!ps.length) {
      if (!searched || mode === 'hybrid') return null
      const none = 'Chưa tìm thấy thông tin này trong tài liệu công ty.'
      return { id: ++seq, role: 'ai', text: none, mode, question, ans: { mode, answer: none, insufficient_info: true, grounded: false, sources: [], model: '', cost_usd: 0 } }
    }
    const ms = getState().msgs
    const prev = ms.length && ms[ms.length - 1].role === 'user' ? ms.slice(0, -1) : ms
    const history = prev.filter((m) => !m.err && !!m.text && (m.role === 'user' || (m.role === 'ai' && !!m.ans?.model?.startsWith('claude')))).slice(-8)
      .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('assistant' as const), content: m.text }))
    const r = await d.aiDocs({ mode, messages: [...history, { role: 'user', content: question }], passages: ps.map((p) => ({ id: p.id, title: p.title, tier_label: p.tier_label, text: p.text })) })
    if (!r.ok) return { id: ++seq, role: 'ai', text: '', mode, err: r.error || 'Claude chưa trả lời được' }
    if (!r.data || r.data.fallback || !r.data.answer) return null
    const valid = new Set(ps.map((p) => p.id)); const cited = new Set<number>()
    const answer = noImg(r.data.answer).replace(/\[(?:doc:)?(\d+)\]/g, (_m, n: string) => { const id = Number(n); if (!valid.has(id)) return ''; cited.add(id); return `[doc:${id}]` })
    const sources: Src[] = Array.from(cited).map((id) => {
      const mine = ps.filter((p) => p.id === id); const f = mine[0]
      return { id, title: f.title, type: f.type, trust_label: f.trust_label || f.tier_label || '', freshness: f.freshness || '', next_review_date: '', tier: f.tier, tier_label: f.tier_label, passages: mine.map((p) => p.ap).filter((x): x is AnsPassage => !!x) }
    })
    return { id: ++seq, role: 'ai', text: answer, mode, question, ans: { mode, answer, grounded: cited.size > 0, insufficient_info: cited.size === 0 && mode === 'documents', sources, model: r.data.model || '', cost_usd: 0 } }
  }

  /** Gửi câu hỏi (hỏi đáp thường hoặc Agent) và thêm câu trả lời; không thêm tin nhắn người dùng. */  async function runAsk(question: string, mode: AskMode, opts?: { item_ids?: number[]; task?: boolean }) {
    runId += 1
    set({ busy: true })
    writeStored({ pend: { q: question, at: Date.now(), mode } }) // sống qua F5: tải lại giữa chừng vẫn biết câu nào đang chờ
    const { agentId, convId, agents } = getState()
    if (agentId) {
      const ag = agents.find((a) => a.id === agentId)
      try {
        const r = await post<AgentChatRes>(`/agents/${agentId}/chat`, { message: question.slice(0, 2000), ...(convId ? { conversation_id: convId } : {}) })
        set({ convId: r.conversation_id }); saveAgent(agentId, r.conversation_id)
        finish({
          id: ++seq, role: 'ai', text: r.answer, mode: r.mode, agentName: ag?.name, question,
          ans: { mode: r.mode, answer: r.answer, grounded: r.grounded, verified: r.verified, sources: r.sources || [], consulted: r.consulted, tools_used: r.tools_used, steps: r.steps, warnings: r.warnings, model: r.model, cost_usd: r.cost_usd, agentName: ag?.name, memory: r.memory, actions: r.actions, blocks: r.blocks, follow_ups: r.follow_ups, data_tools: r.data_tools, clarify: r.clarify, procedures: r.procedures },
        })
      } catch (e) {
        const er = e as ApiError; const st = e instanceof ApiError ? er.status : 0
        // Máy chủ chưa bật AI (503) và câu lệnh nhắc tới bài [doc:ID] (các nút trợ lý trên bài đang mở): Claude đọc đúng các bài đó
        const docIds = Array.from(question.matchAll(/\[doc:(\d+)\]/g)).map((x) => Number(x[1]))
        if (st === 503 && docIds.length && window.desk?.aiDocs && (await askClaudeConsent())) {
          const dm = await viaDocs(question, 'documents', docIds)
          if (dm) { finish({ ...dm, mode, agentName: ag?.name }); return }
        }
        const full = st === 409 && /đầy|full/i.test(er.message) ? 'Hội thoại đã đầy (200 tin) — hãy bắt đầu hội thoại mới.' : st === 409 ? 'Trợ lý đang tắt hoặc hội thoại không dùng được.' : st === 404 ? 'Không tìm thấy trợ lý hoặc hội thoại này (có thể đã bị xóa).' : errText(st, er.full ?? String(e), e)
        if (st === 404 || (st === 409 && /đầy|full/i.test(er.message))) { set({ convId: null }); saveAgent(agentId, null) }
        finish({ id: ++seq, role: 'ai', text: '', mode, agentName: ag?.name, err: full })
      }
      return
    }
    if (getState().exec) {
      const conv = getState().execConvId
      try {
        const r = await post<AgentChatRes>('/executive/assistant', { message: question.slice(0, 2000), ...(conv ? { conversation_id: conv } : {}) })
        set({ execConvId: r.conversation_id }); saveExec(true, r.conversation_id)
        finish({
          id: ++seq, role: 'ai', text: r.answer, mode: r.mode, agentName: EXEC_ASSISTANT_NAME, question,
          ans: { mode: r.mode, answer: r.answer, grounded: r.grounded, verified: r.verified, sources: r.sources || [], consulted: r.consulted, tools_used: r.tools_used, steps: r.steps, warnings: r.warnings, model: r.model, cost_usd: r.cost_usd, agentName: EXEC_ASSISTANT_NAME, memory: r.memory, actions: r.actions, procedures: r.procedures },
        })
      } catch (e) {
        const er = e as ApiError; const st = e instanceof ApiError ? er.status : 0
        if (st === 404 || st === 409) { set({ execConvId: null }); saveExec(true, null) }
        const full = st === 409 ? 'Hội thoại đã đầy, hãy bắt đầu hội thoại mới.' : st === 404 ? 'Hội thoại cũ không còn, hãy hỏi lại.' : errText(st, er.full ?? String(e), e)
        finish({ id: ++seq, role: 'ai', text: '', mode, agentName: EXEC_ASSISTANT_NAME, err: full })
      }
      return
    }
    if (mode === 'web' || mode === 'general') {
      const cm = await viaClaude(mode, question)
      if (cm) { finish(cm); return }
    }
    if (mode === 'web') {
      try {
        // vài lượt Internet ngay trước để hiểu câu hỏi nối tiếp (chỉ lượt Internet, không có tài liệu nội bộ)
        const ms = getState().msgs; const context: { question: string; answer: string }[] = []
        for (let i = ms.length - 1; i >= 0 && context.length < 2; i--) { const m = ms[i]; if (m.role === 'ai' && m.ans?.web && m.question && m.text) context.unshift({ question: m.question.slice(0, 1000), answer: m.text.slice(0, 1500) }) }
        const r = await post<{ answer: string; mode: 'web'; insufficient_info?: boolean; model: string; cost_usd: number } & WebInfo>('/ai/web/ask', { question: question.slice(0, 1000), scope: getState().webScope, ...(context.length ? { context } : {}) })
        const { answer, insufficient_info: insufficient, model, cost_usd: cost, ...web } = r
        finish({ id: ++seq, role: 'ai', text: answer, mode: 'web', question, ans: { mode: 'web', answer, insufficient_info: insufficient, sources: [], model, cost_usd: cost, web } })
      } catch (e) {
        const er = e as ApiError
        finish({ id: ++seq, role: 'ai', text: '', mode, err: errText(e instanceof ApiError ? er.status : 0, e instanceof ApiError ? er.full : String(e), e) })
      }
      return
    }
    const pol = getState().policy
    const reqKey = newRequestKey()
    // H11: khóa chống trùng của lượt này; lần tự thử lại gửi CÙNG khóa để máy chủ không chạy hai lần
    const askBody = (conv: number | null, key: string = reqKey) => ({
      request_key: key,
      // câu mở đầu tối đa 500 ký tự; câu nối tiếp tới 2000; lời dặn (từ Mẫu câu hỏi) tới 6000 và gửi kèm cờ task
      question: question.slice(0, askLimit(question, !!opts?.task, !!conv)), mode, ...(conv ? { conversation_id: conv } : {}), ...(opts?.task ? { task: true } : {}),
      ...(pol !== 'auto' ? { source_policy: pol } : {}), ...(getState().deep && mode !== 'general' ? { depth: 'deep' } : {}), ...(opts?.item_ids?.length ? { item_ids: opts.item_ids } : {}),
    })
    type AskRes = Omit<Ans, 'agentName'> & { conversation_id?: number }
    const askOnce = (conv: number | null, key: string = reqKey) => post<AskRes>('/ai/ask', askBody(conv, key))
    // Chữ chạy ra dần: đọc SSE (/ai/ask/stream); chưa có đường đó hoặc luồng đứt thì gọi /ai/ask cũ (cùng khóa chống trùng) rồi chạy chữ phía máy
    const ctrl = new AbortController(); curAbort = ctrl
    // Hàng đợi chữ: mẩu từ máy chủ có thể đến dồn cục, giao diện nhả đều theo từ (khoảng 4–60 ký tự mỗi khung hình tùy độ dài còn lại)
    let acc = ''; let pending = ''; let fast = false; let raf = 0; let waiters: (() => void)[] = []
    const showLive = () => set((s) => ({ live: { text: acc, status: s.live?.status || '' } }))
    const take = (n: number) => { let cut = Math.min(pending.length, n); const sp = pending.indexOf(' ', cut); if (sp >= 0 && sp - cut < 12) cut = sp + 1; acc += pending.slice(0, cut); pending = pending.slice(cut) }
    const pump = () => {
      raf = 0
      if (ctrl.signal.aborted || stoppedRun === runId) { pending = ''; waiters.forEach((w) => w()); waiters = []; return }
      if (pending) { take(fast ? Math.max(160, Math.ceil(pending.length / 6)) : Math.min(60, Math.max(4, Math.ceil(pending.length / 50)))); showLive() }
      if (pending) raf = typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(pump) : (setTimeout(pump, 16) as unknown as number)
      else { waiters.forEach((w) => w()); waiters = [] }
    }
    const feed = (d: string) => { pending += d; if (document.hidden) { acc += pending; pending = ''; showLive(); return } if (!raf) raf = requestAnimationFrame(pump) }
    /** Khi final tới: nhả nốt hàng đợi thật nhanh rồi mới đổi sang bản final */
    const drain = () => new Promise<void>((res) => { fast = true; if (!pending) return res(); waiters.push(res); if (!raf) raf = requestAnimationFrame(pump) })
    const STAGE_TEXT: Record<string, string> = { hieu_y: 'Đang hiểu câu hỏi', tim_tai_lieu: 'Đang tìm trong tài liệu', dang_viet: 'Đang viết', dang_tinh: 'Đang tính', tao_tep: 'Đang tạo tệp', tim_tren_mang: 'Đang tìm trên Internet' }
    const typeOut = (full: string) => new Promise<void>((res) => {
      if (!full || typeof requestAnimationFrame === 'undefined' || document.hidden) return res()
      const t0 = performance.now(); const dur = Math.min(900, Math.max(400, full.length * 6))
      const step = (now: number) => {
        if (ctrl.signal.aborted || stoppedRun === runId) return res()
        const p = Math.min(1, (now - t0) / dur)
        set({ live: { text: full.slice(0, Math.round(full.length * p)), status: '' } })
        if (p < 1) requestAnimationFrame(step); else res()
      }
      requestAnimationFrame(step)
    })
    const deadline = Date.now() + 120_000 // tổng thời gian tối đa cho cả đường stream lẫn đường cũ
    const askAny = async (conv: number | null, key: string = reqKey): Promise<AskRes> => {
      acc = ''; pending = ''; fast = false; set({ live: { text: '', status: '' } })
      const s = await streamAsk<AskRes>(askBody(conv, key), {
        onStatus: (text, stage) => set((x) => ({ live: { text: x.live?.text || '', status: (text || STAGE_TEXT[stage || ''] || '').replace(/[….]+$/, '') } })),
        onDelta: feed,
        onReset: () => { acc = ''; pending = ''; set((x) => ({ live: { text: '', status: x.live?.status || '' } })) }, // mô hình viết lại: xóa chữ đang hiện
      }, ctrl.signal, { deadline })
      if (s) { if (s.streamed) await drain(); else await typeOut(s.result.answer); return s.result }
      if (pending) { acc += pending; pending = ''; showLive() } // luồng đứt giữa chừng: giữ chữ đã có, lấy kết quả cuối bằng đường cũ
      let tm: ReturnType<typeof setTimeout> | undefined
      try {
        const r = await Promise.race([askOnce(conv, key), new Promise<never>((_, rej) => { tm = setTimeout(() => rej(new ApiError('Trợ lý trả lời quá chậm', 504, undefined, 'ai_timeout')), Math.max(1000, deadline - Date.now())) })])
        if (!acc) await typeOut(r.answer) // đã có chữ dở từ luồng thì giữ nguyên, không chạy lại từ đầu
        return r
      } finally { if (tm) clearTimeout(tm) }
    }
    try {
      const conv = getState().askConvId
      let r
      try { r = await withBusyRetry(() => askAny(conv)) } catch (e) {
        // Hội thoại cũ không còn (đã xóa) hoặc đã đầy: bắt đầu hội thoại mới rồi hỏi lại một lần
        const st = e instanceof ApiError ? e.status : 0
        if (!conv || !(st === 404 || st === 409)) throw e
        set({ askConvId: null }); saveAskConv(null)
        push({ id: ++seq, role: 'sys', text: st === 409 ? 'Hội thoại cũ đã đầy — đã tự bắt đầu hội thoại mới.' : 'Hội thoại cũ không còn — đã tự bắt đầu hội thoại mới.' })
        if (question.length < 1) throw e
        r = await withBusyRetry(() => askAny(null, newRequestKey()))
      }
      if (r.conversation_id) { set({ askConvId: r.conversation_id }); saveAskConv(r.conversation_id) }
      finish({ id: ++seq, role: 'ai', text: r.answer, ans: { ...r, mode: r.mode ?? mode }, mode, question })
    } catch (e) {
      if (ctrl.signal.aborted) return // người dùng đã bấm Dừng
      const er = e as ApiError
      // H11: máy chủ bận (502/504/mất kết nối) dù đã tự thử lại 1 lần: báo bằng tiếng Việt thường + nút Thử lại giữ nguyên câu hỏi
      if (isBusyFail(e) || isSlowFail(e)) { finish({ id: ++seq, role: 'ai', text: '', mode, question, lost: true, lostText: isSlowFail(e) ? SLOW_RETRY_TEXT : BUSY_RETRY_TEXT }); return }
      // Máy chủ chưa bật AI (503): hỏi người dùng rồi để Claude trả lời ngay trong app.
      // Ưu tiên theo tài liệu công ty (tìm đoạn qua API máy chủ); không tìm được thì trả lời bằng kiến thức chung (giao diện tự hiện cảnh báo).
      if (e instanceof ApiError && e.status === 503 && window.desk?.aiChat && (await askClaudeConsent())) {
        const dm = mode === 'documents' || mode === 'hybrid' ? await viaDocs(question, mode, opts?.item_ids) : null
        if (dm) { finish({ ...dm, mode }); return }
        const cm = await viaClaude('general', question, [], { anyMode: true })
        if (cm && !cm.err) { finish({ ...cm, mode }); return }
      }
      finish({ id: ++seq, role: 'ai', text: '', mode, err: errText(e instanceof ApiError ? er.status : 0, e instanceof ApiError ? er.full : String(e), e) })
    }
  }

  /** AI nhìn ảnh / PDF vừa tải lên và trả lời (POST /ai/analyze). */
  async function analyzeFile(attId: number, name: string, question: string): Promise<Msg> {
    try {
      const r = await post<AnalyzeRes>('/ai/analyze', { attachment_id: attId, ...(question ? { question: question.slice(0, 500) } : {}) })
      return { id: ++seq, role: 'ai', text: r.answer, mode: 'documents', ans: { answer: r.answer, sources: [], model: r.model, cost_usd: r.cost_usd, analysis: { filename: r.filename || name, kind: r.kind, attachment_id: r.attachment_id, item_id: r.item_id, note: r.note } } }
    } catch (e) {
      const er = e as ApiError
      return { id: ++seq, role: 'ai', text: '', err: `AI chưa đọc được “${name}”: ${errText(e instanceof ApiError ? er.status : 0, e instanceof ApiError ? er.full : String(e), e)}` }
    }
  }

  const a0 = loadAgent()
  const e0 = loadExec()
  return {
    open: false, wide: false, mode: 'documents', msgs: load(), actAt: loadAct(), busy: false, live: null, unseen: 0, viewing: 0, status: null, draft: [], target: { kind: 'ask' }, /* tệp trong chat chỉ để hỏi; lưu vào kho đi qua Kho tệp */
    agentId: a0.agentId, convId: a0.convId, askConvId: loadAskConv(), agents: [], vision: true,
    exec: e0.on, execConvId: e0.convId,
    stop: () => {
      if (!getState().busy) return
      stoppedRun = runId; curAbort?.abort(); writeStored({ pend: undefined })
      // Đang chạy chữ dở: giữ phần chữ đã có làm một câu trả lời và ghi "Đã dừng"
      const part = getState().live?.text || ''; const md = getState().mode
      const keep: Msg[] = part ? [{ id: ++seq, role: 'ai', text: part, mode: md, ans: { mode: md, answer: part, sources: [], model: '', cost_usd: 0 } as Ans }] : []
      const n = [...getState().msgs, ...keep, { id: ++seq, role: 'sys' as const, text: part ? 'Đã dừng.' : 'Đã dừng chờ câu trả lời. Anh/chị có thể hỏi lại hoặc đổi cách hỏi.' } as Msg]
      save(n, Date.now()); set({ msgs: n, busy: false, live: null })
    },
    viewChat: (delta, path) => { if (path) lastChatPath = path; set((s) => ({ viewing: Math.max(0, s.viewing + delta) })) },
    retryLost: async (msgId) => {
      const ms = getState().msgs; const i = ms.findIndex((x) => x.id === msgId); const lost = ms[i]
      if (!lost?.lost || getState().busy) return
      const q = lost.question || ''; const mode = lost.mode ?? 'documents'
      const j = i > 0 && ms[i - 1].role === 'user' ? i - 1 : i
      const n = [...ms.slice(0, j), ...ms.slice(i + 1)]
      set({ msgs: n }); save(n)
      await getState().ask(q, mode)
    },
    recoverPending: async () => {
      if (recoverTried) return
      recoverTried = true
      const find = async (): Promise<boolean> => {
        const lost = getState().msgs.find((m) => m.lost)
        if (!lost) return true
        try {
          const rows = await get<{ id: number; updated_at?: string; created_at?: string }[]>('/ai/conversations')
          const cand = (Array.isArray(rows) ? rows : []).map((r) => ({ id: r.id, t: Date.parse(r.updated_at || r.created_at || '') })).filter((r) => r.t >= lostAt - 5000).sort((a, b) => b.t - a.t)[0]
          if (!cand) return false
          const r = await get<{ messages: { role: string; content: string }[] }>(`/agents/conversations/${cand.id}`)
          const arr = r.messages || []
          const head = (lost.question || '').trim().slice(0, 80)
          const asked = arr.some((x) => x.role === 'user' && !!head && x.content.trim().startsWith(head))
          if (asked && arr[arr.length - 1]?.role === 'assistant') return await getState().openThread(cand.id)
        } catch { /* chưa tìm thấy: giữ nút Hỏi lại */ }
        return false
      }
      if (await find()) return
      await new Promise((r) => setTimeout(r, 7000)) // máy chủ có thể còn đang soạn câu trả lời
      await find()
    },
    setExec: (v) => {
      const s = getState()
      if (s.exec === v) return
      // Giữ nguyên đoạn chat hiện tại khi chuyển chế độ của Giám đốc để không bị đứt ngữ cảnh giữa hai lượt
      const keepId = v ? (s.execConvId || s.askConvId || null) : null
      set({ exec: v, execConvId: keepId })
      saveExec(v, keepId)
    },
    policy: ((() => { try { const v = localStorage.getItem('memorable.chat.policy'); return v === 'all' || v === 'reviewed' || v === 'official' ? v : 'auto' } catch { return 'auto' } })()) as PolicyChoice,
    deep: false,
    webScope: ((() => { try { const v = localStorage.getItem('memorable.chat.webScope'); return v === 'official' || v === 'open' ? v : 'balanced' } catch { return 'balanced' } })()) as WebScope,
    setWebScope: (s) => { try { localStorage.setItem('memorable.chat.webScope', s) } catch { /* bỏ qua */ } set({ webScope: s }) },
    openLearned: async (id) => {
      if (getState().busy) return
      set({ busy: true })
      try {
        const r = await get<{ id: number; question: string; topic: string; answer: string; sources: WebCitation[]; verification: WebVerification; learned_at: string; expires_at: string }>(`/ai/web/learned/${id}`)
        push({ id: ++seq, role: 'user', text: r.question, mode: 'web' })
        finish({ id: ++seq, role: 'ai', text: r.answer, mode: 'web', question: r.question, ans: { mode: 'web', answer: r.answer, sources: [], model: '', cost_usd: 0, web: { citations: r.sources || [], verification: r.verification, suggestions: [], learned: { id: r.id, learned_at: r.learned_at, topic: r.topic, expires_at: r.expires_at } } } })
      } catch (e) { set({ busy: false }); toast.error(e instanceof ApiError ? e.full : String(e)) }
    },
    rateWeb: async (msgId, helpful) => {
      const m = getState().msgs.find((x) => x.id === msgId); const w = m?.ans?.web
      if (!m || !w || w.feedback) return
      patchMsg(msgId, { ans: { ...m.ans!, web: { ...w, feedback: helpful ? 'up' : 'down' } } })
      try { await post('/ai/web/feedback', w.learned ? { learned_id: w.learned.id, helpful } : { result_id: w.result_id, helpful }) } catch { /* đánh giá không quan trọng bằng việc đọc tiếp */ }
    },
    rateAnswer: async (msgId, helpful, reason, contentRequest) => {
      const m = getState().msgs.find((x) => x.id === msgId)
      if (!m?.ans || m.ans.fb) return 'fail'
      try {
        await post('/ai/answers/feedback', {
          question: m.question || '', answer: (m.text || "").slice(0, 1500), mode: m.ans.mode, helpful,
          reason: reason || undefined, content_request: contentRequest || undefined,
          source_ids: [...(m.ans.sources || []).map((s) => s.id), ...(m.ans.sourceIds || [])].slice(0, 20),
        })
        patchMsg(msgId, { ans: { ...m.ans, fb: helpful ? 'up' : 'down' } })
        return 'ok'
      } catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.status === 501 || /route not found|chưa hỗ trợ/i.test(e.message))) return 'unsupported'
        toast.error(e instanceof ApiError ? e.full : String(e)); return 'fail'
      }
    },
    setDeep: (v) => set({ deep: v }),
    setPolicy: (p) => { try { localStorage.setItem('memorable.chat.policy', p) } catch { /* bỏ qua */ } set({ policy: p }) },
    setOpen: (v) => set({ open: v, unseen: v ? 0 : getState().unseen }),
    toggle: () => set((s) => ({ open: !s.open, unseen: s.open ? s.unseen : 0 })),
    setWide: (v) => set({ wide: v }),
    setMode: (m) => set({ mode: m }),
    setTarget: (t) => set({ target: t }),
    setVision: (v) => set({ vision: v }),
    addDraft: (files) => {
      const role = useAuth.getState().user?.role
      if (!canCreate(role) && !can(role, 'ask')) { toast.warn('Vai trò của anh/chị không được gửi tệp'); return }
      if (!canCreate(role)) set({ target: { kind: 'ask' } })
      const ok: LocalFile[] = []
      for (const f of files) { const bad = checkFile(f); if (bad) toast.warn(`${f.name}: ${bad}`); else ok.push(f) }
      if (ok.length) set((s) => ({ draft: [...s.draft, ...ok].slice(0, 10) }))
    },
    removeDraft: (i) => set((s) => ({ draft: s.draft.filter((_, j) => j !== i) })),
    clear: () => { save([]); chatBytes.clear(); set({ msgs: [], unseen: 0, convId: null, askConvId: null, execConvId: null, fileCtx: [], fileConvId: null }); saveAgent(getState().agentId, null); saveAskConv(null); saveExec(getState().exec, null); writeStored({ agentConvs: {} }) },
    pendingFill: () => {
      const last = [...getState().msgs].reverse().find((m) => m.role !== 'sys')
      return last && last.role === 'ai' && last.ans?.fill?.status === 'need_info' ? last : null
    },
    fillCancel: (msgId) => {
      const m = getState().msgs.find((x) => x.id === msgId)
      if (m?.ans?.fill) patchMsg(msgId, { ans: { ...m.ans, fill: { ...m.ans.fill, status: 'closed' } } })
    },
    fillStart: async (template, text, extras = []) => {
      if (getState().busy) return
      getState().rollIfStale()
      const q = text.trim()
      const files = [template, ...extras].filter((f) => f.bytes && !checkFile(f)).slice(0, 5)
      if (!files.length) { toast.warn('Không đọc được tệp mẫu'); return }
      push({ id: ++seq, role: 'user', text: q || 'Điền giúp tôi', files: files.map((f) => ({ name: f.name, size: f.size, status: 'saved' as const })) })
      set({ busy: true })
      try {
        const r = await postFiles<FillQuickRes>('/fill/quick', files, { text: q || undefined }, 5)
        const m = fillMsg(r, template.name)
        if (r.status === 'ask' || r.status === 'done') fillFilesByMsg.set(m.id, { files, text: q }) // để bấm nút / đổi ý làm lại trên cùng thẻ
        finish(m)
      } catch (e) { finish(fillErr(e)) }
    },
    fillAnswer: async (msgId, params, text) => {
      const keep = fillFilesByMsg.get(msgId); const m = getState().msgs.find((x) => x.id === msgId)
      if (!keep || !m?.ans?.fill || getState().busy) return
      set({ busy: true })
      try {
        const t = (text ?? keep.text).trim()
        const r = await postFiles<FillQuickRes>('/fill/quick', keep.files, { text: t || undefined, ...params }, 5)
        const nm = fillMsg(r, m.ans.fill.templateName, msgId)
        fillFilesByMsg.set(msgId, { files: keep.files, text: t })
        patchMsg(msgId, { text: nm.text, ans: nm.ans, err: undefined }); set({ busy: false })
      } catch (e) { set({ busy: false }); toast.error(e instanceof ApiError ? e.full : String(e)) }
    },
    fillContinue: async (text, finalize = false, extra) => {
      const prev = getState().pendingFill()
      if (!prev?.ans?.fill || getState().busy) return
      const f = prev.ans.fill
      const q = text.trim()
      patchMsg(prev.id, { ans: { ...prev.ans, fill: { ...f, status: 'closed' } } })
      if (q) push({ id: ++seq, role: 'user', text: q })
      else if (extra && Object.keys(extra).length) push({ id: ++seq, role: 'user', text: `Điền ${Object.keys(extra).length} ô trong biểu mẫu` })
      else if (finalize) push({ id: ++seq, role: 'user', text: 'Điền luôn, để trống ô còn thiếu' })
      set({ busy: true })
      try {
        const r = await post<FillQuickRes>('/fill/quick', { template_id: f.templateId, text: q, values: { ...f.values, ...(extra || {}) }, finalize })
        finish(fillMsg(r, f.templateName))
      } catch (e) {
        patchMsg(prev.id, { ans: { ...prev.ans, fill: f } }) // cho phép thử lại
        finish(fillErr(e))
      }
    },
    fileCtx: [], fileConvId: null,
    removeFileCtx: (i) => set((s) => { const f = s.fileCtx.filter((_, j) => j !== i); return { fileCtx: f, ...(f.length ? {} : { fileConvId: null }) } }),
    clearFileCtx: () => set({ fileCtx: [], fileConvId: null }),
    loadStatus: async () => { try { set({ status: await get<AiStatus>('/ai/status') }) } catch { /* bỏ qua */ } },
    loadAgents: async () => {
      try {
        const list = await get<Agent[]>('/agents', { scope: 'all' })
        const act = (list || []).filter((a) => a.is_active)
        set((s) => ({ agents: act, agentId: s.agentId && !act.some((a) => a.id === s.agentId) ? null : s.agentId }))
      } catch { /* vai trò không dùng được Agent hoặc máy chủ cũ */ }
    },
    selectAgent: (id) => { const conv = id ? readStored().agentConvs?.[String(id)] ?? null : null; set({ agentId: id, convId: conv }); saveAgent(id, conv) }, // chọn lại Agent: nối tiếp hội thoại cũ của Agent đó
    newConversation: () => {
      const s = getState()
      if (s.busy) { toast.info('Trợ lý đang trả lời. Anh/chị chờ xong hoặc bấm Dừng nhé.'); return }
      chatBytes.clear()
      if (s.agentId) { set({ convId: null }); saveAgent(s.agentId, null) }
      else if (s.exec) { set({ execConvId: null }); saveExec(true, null) }
      else { set({ askConvId: null, fileCtx: [], fileConvId: null }); saveAskConv(null) }
      set({ msgs: [], unseen: 0, actAt: 0 }); save([])
    },
    rollIfStale: () => {
      const s = getState()
      const real = s.msgs.filter((m) => m.role !== 'sys').length
      if (!real) return
      if (!(s.actAt > 0 && Date.now() - s.actAt > THREAD_IDLE_MS)) return // chỉ theo thời gian im lặng, không theo số lượt
      s.newConversation()
      const note: Msg = { id: ++seq, role: 'sys', note: 'newthread', text: NEW_THREAD_NOTE }
      set({ msgs: [note] }); save([note])
    },
    discard: async () => {
      const s = getState()
      const id = s.agentId ? s.convId : s.exec ? s.execConvId : s.askConvId
      if (id) { try { await del(`/agents/conversations/${id}`, { keep_memory: true }) } catch { /* đoạn đã không còn */ } }
      getState().newConversation()
    },
    openThread: async (id) => {
      if (getState().busy) return false
      try {
        const r = await get<{ id: number; agent_id: number | null; messages: { id: number; role: string; content: string; meta: Record<string, unknown> | null }[] }>(`/agents/conversations/${id}`)
        const out: Msg[] = []; let lastQ = ''
        for (const m of r.messages || []) {
          const meta = (m.meta || {}) as { web_docs?: Ans['web_docs']; files?: Ans['files']; mode?: AskMode; sources?: number[]; source_titles?: string[]; blocks?: Ans['blocks']; document?: Ans['document']; model?: string; hidden_by_level?: boolean; insufficient_info?: boolean; partial?: boolean; verified?: boolean; source_tiers?: string[] }
          if (m.role === 'user') { lastQ = m.content; out.push({ id: ++seq, role: 'user', text: m.content, mode: meta.mode }) }
          else if (m.role === 'assistant') {
            const ids = Array.isArray(meta.sources) ? meta.sources.filter((x) => Number.isInteger(x)) : []
            const sources: Src[] = ids.map((sid, i) => ({ id: sid, title: meta.source_titles?.[i] || `Tài liệu #${sid}`, type: 'document', trust_label: '', ...(meta.source_tiers?.[i] ? { tier: meta.source_tiers[i] } : {}), freshness: '', next_review_date: '' }))
            out.push({ id: ++seq, role: 'ai', text: m.content, mode: meta.mode, question: lastQ || undefined, ans: { mode: meta.mode, answer: m.content, sources, blocks: meta.blocks, document: meta.document, files: Array.isArray(meta.files) ? meta.files : undefined, web_docs: Array.isArray(meta.web_docs) ? meta.web_docs : undefined, grounded: sources.length > 0 && meta.insufficient_info !== true, ...(meta.insufficient_info ? { insufficient_info: true } : {}), ...(meta.partial ? { partial: true } : {}), verified: typeof meta.verified === 'boolean' ? meta.verified : !!meta.source_tiers?.length /* lịch sử không lưu mức tin cậy nguồn: không dám gắn "Đã xác minh" */, model: meta.model || '', cost_usd: 0 } })
          }
        }
        const shown = out.slice(-80)
        chatBytes.clear()
        if (getState().agentId) { set({ agentId: null, convId: null }); saveAgent(null, null) }
        const wasExec = getState().exec === true
        if (wasExec) { set({ exec: true, execConvId: id }); saveExec(true, id) }
        const t = Date.now()
        set({ msgs: shown, askConvId: id, fileCtx: [], fileConvId: null, unseen: 0, actAt: t }); saveAskConv(id); save(shown, t)
        return true
      } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); return false }
    },
    // Hỏi kèm tệp kiểu ChatGPT (POST /ai/file-chat): tệp mới được thêm vào các tệp đang có trong cuộc trò chuyện (tối đa 5),
    // mỗi lượt gửi lại toàn bộ để AI vẫn nhìn thấy; chế độ tài liệu thì đối chiếu thêm với tài liệu của công ty.
    askFile: async (files, q) => {
      if (getState().busy) return
      getState().rollIfStale()
      const s = getState()
      const key = (f: LocalFile) => `${f.name}|${f.size}`
      const fresh = files.filter((f) => f.bytes && !checkFile(f))
      const ctx = [...s.fileCtx.filter((f) => !fresh.some((n) => key(n) === key(f))), ...fresh].slice(-5)
      if (!ctx.length) return
      const question = q.trim()
      const mode: AskMode = s.mode === 'web' || s.mode === 'general' ? s.mode : s.mode === 'hybrid' ? 'hybrid' : 'documents'
      const kb = mode === 'documents' || mode === 'hybrid'
      const um: Msg = { id: ++seq, role: 'user', text: question, mode, files: fresh.map((f) => ({ name: f.name, size: f.size, status: 'saved' as const })) }
      fresh.forEach((f, i) => f.bytes && chatBytes.set(`${um.id}:${i}`, f.bytes))
      push(um); set({ busy: true, fileCtx: ctx })
      if (mode === 'general') {
        const cm = await viaClaude('general', question || 'Hãy xem tệp và cho biết nội dung chính.', ctx)
        if (cm) { finish(cm); return }
      }
      const pol = s.policy
      const reqKey = newRequestKey() // H11: lần tự thử lại gửi CÙNG khóa, máy chủ không chạy hai lần
      const call = (conv: number | null, key: string = reqKey) => postFiles<{ conversation_id: number; answer: string; blocks?: Ans['blocks']; out_files?: Ans['files']; document?: Ans['document']; follow_ups?: string[]; files: FileChatInfo['files']; skipped: FileChatInfo['skipped']; kb: boolean; sources: Src[]; model: string; cost_usd: number }>(
        '/ai/file-chat', ctx, { message: question || undefined, conversation_id: conv || undefined, kb, request_key: key, ...(kb && pol !== 'auto' ? { source_policy: pol } : {}) }, 5)
      try {
        let r
        try { r = await withBusyRetry(() => call(s.fileConvId)) } catch (e) {
          if (!(e instanceof ApiError && s.fileConvId && (e.status === 404 || e.status === 409))) throw e
          r = await withBusyRetry(() => call(null, newRequestKey())) // hội thoại cũ đã bị xóa hoặc đầy: bắt đầu hội thoại mới với cùng các tệp
        }
        set({ fileConvId: r.conversation_id })
        finish({ id: ++seq, role: 'ai', text: r.answer, mode, question: question || ctx.map((f) => f.name).join(', '), ans: { mode, answer: r.answer, sources: r.sources || [], model: r.model, cost_usd: r.cost_usd, ...(r.out_files?.length ? { files: r.out_files, blocks: r.blocks } : {}), ...(r.document ? { document: r.document } : {}), ...(r.follow_ups?.length ? { follow_ups: r.follow_ups } : {}), fileChat: { files: r.files, skipped: r.skipped || [], kb: r.kb } } })
      } catch (e) {
        const er = e as ApiError; const st = e instanceof ApiError ? er.status : 0
        // Máy chủ bận/chậm dù đã tự thử lại 1 lần: tệp vẫn tốt, KHÔNG đổi thẻ tệp thành "Chưa đọc được"; câu báo + nút Thử lại giữ nguyên câu hỏi
        if (isBusyFail(e) || isSlowFail(e)) { set({ fileCtx: ctx }); finish({ id: ++seq, role: 'ai', text: '', mode, question: question || 'Hãy xem tệp và cho biết nội dung chính.', lost: true, lostText: isSlowFail(e) ? SLOW_RETRY_TEXT : BUSY_RETRY_TEXT }); return }
        if (st === 503 && (await askClaudeConsent())) {
          const cm = await viaClaude('general', question || 'Hãy xem tệp và cho biết nội dung chính.', ctx, { anyMode: true })
          if (cm && !cm.err) { finish({ ...cm, mode }); return }
        }
        const msg = st === 413 ? `Quá 5 tệp, có tệp quá lớn (${UPLOAD_MB} MB, ghi âm ${AUDIO_MB} MB), hoặc tổng vượt 60 MB. Hãy gửi chia nhỏ.` : st === 422 ? (/[à-ỹ]/i.test(er.full) ? er.full : 'Em chưa đọc được tệp này. Anh/chị thử gửi tệp khác nhé: Word .docx, Excel .xlsx, PDF hoặc ảnh.') : errText(st, e instanceof ApiError ? er.full : String(e), e)
        // Lỗi phía AI (hết lượt, tạm ngừng, hết ngân sách): tệp vẫn tốt, không đổi thẻ tệp thành "Chưa đọc được"
        const aiSide = st === 429 || st === 503 || (er.code || '').startsWith('ai_')
        if (!aiSide) patchMsg(um.id, { files: um.files!.map((f) => ({ ...f, status: 'error' as const, error: 'Chưa đọc được' })) }) // lý do đầy đủ chỉ nói MỘT lần ở câu trả lời
        set({ fileCtx: aiSide ? ctx : s.fileCtx })
        finish({ id: ++seq, role: 'ai', text: '', mode, err: msg })
      }
    },
    ask: async (q, modeArg, display, opts) => {
      const question = q.trim()
      const minLen = 1
      if (question.length < minLen || getState().busy) return
      const mode = modeArg ?? getState().mode
      getState().rollIfStale()
      if (getState().pendingFill() && mode !== 'web' && !getState().agentId) { await getState().fillContinue(question); return }
      // Thẻ điền đang hỏi (chiều, chọn người): gõ câu mới là đổi ý, làm lại trên chính thẻ đó
      const askCard = [...getState().msgs].reverse().find((x) => x.role !== 'sys')
      if (askCard?.ans?.fill?.status === 'ask' && fillFilesByMsg.has(askCard.id) && mode !== 'web' && !getState().agentId) { push({ id: ++seq, role: 'user', text: question }); await getState().fillAnswer(askCard.id, askCard.ans.fill.ask?.base || {}, question); return }
      // Đang trò chuyện về tệp: câu hỏi sau vẫn gửi kèm các tệp đó (trừ khi chuyển sang tìm trên Internet hoặc dùng Agent)
      if (getState().fileCtx.length && !getState().agentId && mode !== 'web') { await getState().askFile([], question); return }
      // TT-15: "điền <tên mẫu> cho <người>, <thông tin>" (không đính kèm tệp): tìm mẫu công ty theo tên rồi điền ngay trên biểu mẫu
      // (ô có thông tin thì điền, ô thiếu để trống rõ ràng; thẻ Xem trên biểu mẫu / Tải), thay vì trả một bảng chữ.
      const fillFor = FILL_FOR.exec(question)
      if (fillFor && !getState().agentId && mode !== 'web' && !opts && (getState().status?.features || []).includes('fill_template')) {
        try {
          const found = await get<{ forms: { attachment_id: number; name: string; title: string; score: number }[] }>('/fill/forms', { q: fillFor[1] })
          const top = found.forms?.[0]
          if (top && top.score >= 0.8) {
            const bytes = base64ToBytes((await fetchAttachment(top.attachment_id)).base64)
            await getState().fillStart({ name: top.name, size: bytes.length, bytes }, question)
            return
          }
        } catch { /* không tìm được mẫu: hỏi đáp như thường */ }
      }
      push({ id: ++seq, role: 'user', text: display ?? question, mode })
      await runAsk(question, mode, opts)
    },

    /** Gửi một lượt từ ô nhập: có thể kèm tệp (lưu vào kho tri thức, AI xem ảnh/PDF) và/hoặc câu hỏi. */
    answerClarify: async (msgId, selected, text) => {
      const m = getState().msgs.find((x) => x.id === msgId)
      const c = m?.ans?.clarify
      if (!m || !c) return 'fail'
      try {
        const r = await post<{ message: string; standalone?: string; answer: { labels: string[]; text: string } }>(`/agents/clarify/${c.id}/answer`, { selected, ...(text ? { text } : {}) })
        patchMsg(msgId, { ans: { ...m.ans!, clarify: undefined } })
        const shown = [...r.answer.labels, r.answer.text].filter(Boolean).join('; ')
        await getState().ask(r.standalone || r.message, undefined, shown || undefined) // câu đứng riêng (câu gốc + đáp án): dùng cho Tìm Internet, Hỏi người biết, Thử lại
        return 'ok'
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) { patchMsg(msgId, { ans: { ...m.ans!, clarify: undefined } }); return 'gone' }
        toast.error(e)
        return 'fail'
      }
    },
    attachFiles: (msgId, files) => {
      const m = getState().msgs.find((x) => x.id === msgId)
      if (!m?.ans) return
      const keep = (m.ans.files || []).filter((o) => !files.some((n) => n.gen_id && n.gen_id === o.gen_id))
      patchMsg(msgId, { ans: { ...m.ans, files: [...keep, ...files] } })
    },
    dismissClarify: async (msgId) => {
      const m = getState().msgs.find((x) => x.id === msgId)
      const c = m?.ans?.clarify
      if (!m || !c) return
      patchMsg(msgId, { ans: { ...m.ans!, clarify: undefined } })
      try { await post(`/agents/clarify/${c.id}/dismiss`, {}) } catch { /* đã ẩn thẻ; máy chủ tự đóng câu hỏi khi có tin mới */ }
    },
    restoreClarify: async () => {
      const { convId, agentId, msgs } = getState()
      if (!agentId || !convId) return
      const last = [...msgs].reverse().find((x) => x.role === 'ai')
      if (!last || !last.ans || last.ans.clarify || last.err) return
      try {
        const r = await get<{ clarify: ClarifyAsk | null } | ClarifyAsk | null>('/agents/clarify/pending', { conversation_id: convId })
        const c = r && 'clarify' in (r as object) ? (r as { clarify: ClarifyAsk | null }).clarify : (r as ClarifyAsk | null)
        if (c && c.id && c.options) patchMsg(last.id, { ans: { ...last.ans, clarify: c } })
      } catch { /* không có thẻ chờ thì thôi */ }
    },
    send: async (text) => {
      const s = getState(); const q = text.trim(); const files = s.draft
      if (s.busy) return
      if (!files.length) { await s.ask(q); return }
      getState().rollIfStale()
      // Chỉ hỏi (không lưu): gửi tệp lên /ai/ask-file — mặc định của người đọc
      if (s.target.kind === 'ask' || !canCreate(useAuth.getState().user?.role)) { set({ draft: [] }); await s.askFile(files.slice(0, 5), q); return }
      const mode = s.mode; const target = s.target
      const um: Msg = { id: ++seq, role: 'user', text: q, mode, files: files.map((f) => ({ name: f.name, size: f.size, status: 'saving' as const })) }
      files.forEach((f, i) => f.bytes && chatBytes.set(`${um.id}:${i}`, f.bytes))
      push(um); set({ draft: [], busy: true })

      let itemId: number | undefined; let itemTitle = ''; let created = false
      try {
        if (target.kind === 'item') {
          if (!target.itemId) throw new ApiError('Hãy nhập mã mục cần đính kèm', 0)
          itemId = target.itemId
          try { const it = await get<{ title: string }>(`/items/${itemId}`); itemTitle = it.title } catch (e) { throw new ApiError(`Không mở được tài liệu #${itemId}: ${(e as Error).message}`, (e as ApiError).status ?? 0) }
        } else {
          const spaceId = target.spaceId ?? useAuth.getState().spaces[0]?.id
          if (!spaceId) throw new ApiError('Chưa có lĩnh vực nào để lưu tệp', 0)
          itemTitle = (q.length >= 3 ? q : files[0].name).slice(0, 120)
          const r = await post<{ id: number }>('/items', {
            title: itemTitle, type: 'document', space_id: spaceId, summary: `Tệp tải lên từ khung chat: ${files.map((f) => f.name).join(', ')}`.slice(0, 1900),
            content: q.length >= 3 ? q : undefined, risk_level: 'R2', sensitivity_level: 'internal', allow_duplicate: true,
          })
          itemId = r.id; created = true
        }
      } catch (e) {
        const msg = e instanceof ApiError ? e.full : String(e)
        patchMsg(um.id, { files: um.files!.map((f) => ({ ...f, status: 'error' as const, error: msg })) })
        push({ id: ++seq, role: 'sys', text: `Không lưu được tệp: ${msg}` })
        set({ busy: false }); return
      }

      // Tải cả lô lên bằng multipart; API báo riêng từng tệp được nhận / bị từ chối
      const outs = await uploadAttachments(itemId!, files)
      const done: ChatFile[] = files.map((f) => {
        const o = outs.find((x) => x.file === f)
        return o?.ok ? { name: f.name, size: f.size, attId: o.att!.id, status: 'saved' as const } : { name: f.name, size: f.size, status: 'error' as const, error: o?.message || 'Tải lên thất bại' }
      })
      patchMsg(um.id, { files: done })
      const okN = done.filter((f) => f.status === 'saved').length
      push({
        id: ++seq, role: 'sys', itemId, itemTitle,
        text: `Đã lưu ${okN}/${done.length} tệp vào ${created ? 'mục nháp mới' : 'mục'} “${itemTitle}” (#${itemId}).${created ? ' Gửi duyệt để mọi người tìm thấy.' : ''}${done.some((f) => f.status === 'error') ? ' Tệp lỗi: ' + done.filter((f) => f.status === 'error').map((f) => `${f.name} (${f.error})`).join('; ') + '.' : ''}`,
      })

      // AI xem ảnh/PDF ngay trong chat (tối đa 2 tệp): hỏi bằng nội dung người dùng gõ, bỏ trống thì mô tả & tóm tắt
      const feats = getState().status?.features
      const canVision = getState().vision && can(useAuth.getState().user?.role, 'ask') && (!feats || feats.includes('vision'))
      const visual = done.filter((f) => f.status === 'saved' && f.attId && isAiVisionName(f.name)).slice(0, 2)
      if (canVision && visual.length) {
        const replies: Msg[] = []
        for (const f of visual) replies.push(await analyzeFile(f.attId!, f.name, q))
        finish(replies)
        return
      }
      set({ busy: false })
      if (q.length >= (getState().agentId ? 1 : 5)) await runAsk(q, mode)
    },
  }
})

// Đổi tài khoản / đăng xuất / hết phiên: không để người sau thấy hội thoại của người trước.
// Bản lưu theo người dùng được giữ khi hết phiên (đăng nhập lại cùng tài khoản thì nối tiếp); đăng xuất chủ động đã xóa bản lưu (store/auth.ts).
useAuth.subscribe((s, prev) => {
  if (s.user?.id === prev.user?.id) return
  if (!s.user) {
    chatBytes.clear()
    useChat.setState({ msgs: [], actAt: 0, unseen: 0, convId: null, askConvId: null, execConvId: null, fileCtx: [], fileConvId: null, agentId: null, exec: null })
    return
  }
  const st = readStored() // chỉ trả bản lưu của đúng người vừa đăng nhập
  useChat.setState({ msgs: initialMsgs(st), actAt: st.act ?? st.at ?? 0, unseen: 0, askConvId: st.ask ?? null, agentId: st.agent?.agentId ?? null, convId: st.agent?.convId ?? null, exec: st.exec?.on ?? null, execConvId: st.exec?.convId ?? null })
})
