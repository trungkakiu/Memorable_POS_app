import type { AiActionBrief } from '../lib/aiActions'
import { create } from 'zustand'
import { ApiError, LocalFile, checkFile, del, get, isAiVisionName, post, postFiles, uploadAttachments, AUDIO_MB, UPLOAD_MB } from '../lib/api'
import { can, canCreate } from '../lib/permissions'
import type { Agent, AgentMemoryUse, AgentToolUse, AskFileInfo, ItemRow, KSearchResult } from '../lib/types'
import { askClaudeConsent, itemMarkdown } from '../lib/claudeLocal'
import type { DocSuggestion, LevelBlocked } from '../lib/knowledgeLevel'
import { useAuth } from './auth'
import { toast } from './ui'

export interface AnsPassage { chunk_id?: number; kind?: string; attachment_id?: number; filename?: string; page?: string; section?: string; ai_text_unverified?: boolean; tier?: string; score?: number; excerpt?: string }
export interface Src { id: number; title: string; type: string; trust_label: string; freshness: string; next_review_date: string; tier?: string; tier_label?: string; passages?: AnsPassage[] }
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
export interface ClarifyAsk { id: number; question: string; options: { label: string; description?: string }[]; multi: boolean }
export interface ProcedureCardInfo { id: number; code: string | null; title: string; steps_count: number; roles: string[]; match_step: { no: number; title: string } | null }
export interface Ans {
  document?: import('../lib/composedDoc').ComposedDoc // tài liệu AI soạn ngay trong chat: thẻ "Xem trước / Tải Word / Tải PDF" dưới câu dẫn
  procedures?: ProcedureCardInfo[] // quy trình chuẩn nằm trong nguồn: thẻ "Làm theo" dưới câu trả lời (tất định, máy chủ gắn)
  blocks?: import('../lib/blocks').AnsBlock[] // khối trình bày tùy chọn: checklist, quy trình, bảng, số liệu chính
  clarify?: ClarifyAsk // Agent hỏi lại: thẻ lựa chọn dưới câu dẫn (ẩn sau khi người dùng chọn hoặc bỏ qua)
  follow_ups?: string[] // câu hỏi tiếp theo gợi ý (tất định từ mục lục tài liệu nguồn), bấm là hỏi
  data_tools?: { calls: number; chars_out: number; source_chars: number; saved_chars: number; saved_tokens_est: number; tools: string[] } // Agent: công cụ không dùng AI đã dùng và lượng chữ khỏi phải đọc
  mode?: AskMode; answer: string; insufficient_info?: boolean; partial?: boolean; grounded?: boolean; verified?: boolean; caveats?: string; warning?: string
  general_knowledge?: string; suggests_documents?: boolean; sources: Src[]; model: string; cost_usd: number
  // Đối chiếu nhiều tài liệu & kiểm soát nguồn
  conflicts?: unknown[]; cross_document?: boolean; retrieval?: { mode?: string; source_policy?: string; documents_considered?: number; passages_used?: number; reranked?: boolean; excluded_by_policy?: number; route?: import('../components/knowledge/scope').AskRoute | null }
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
}
export interface FileChatInfo { files: { filename: string; kind: string; filetype: string; method: string; duration_sec?: number }[]; skipped: { filename: string; reason: string }[]; kb: boolean }
export interface ChatFile { name: string; size: number; attId?: number; status: 'saving' | 'saved' | 'error'; error?: string }
export interface Msg {
  id: number; role: 'user' | 'ai' | 'sys'; text: string; ans?: Ans; err?: string; mode?: AskMode; question?: string
  files?: ChatFile[]; itemId?: number; itemTitle?: string; agentName?: string
  /** Dòng báo trong khung chat: 'newthread' = tự mở đoạn chat mới (kèm nút mở Lịch sử) */
  note?: 'newthread'
}
export interface AiStatus { ready: boolean; api_key_configured: boolean; enabled: boolean; data_policy_approved: boolean; budget_set: boolean; features: string[]; features_off?: string[]; model?: string }
export type Target = { kind: 'ask' } | { kind: 'new'; spaceId?: number } | { kind: 'item'; itemId?: number }

// Hội thoại được nhớ theo NGƯỜI DÙNG, không theo tab: tải lại trang, mở tab mới, đăng nhập lại sau khi phiên hết hạn vẫn nối tiếp cuộc trò chuyện
// (trước đây lưu sessionStorage nên mất conversation_id và trợ lý "quên" câu trước). Bản lưu hết hạn sau 7 ngày không hỏi và chỉ dùng được cho đúng người đã lưu.
const SKEY = 'memorable.chat.u'
const CHAT_TTL_MS = 7 * 24 * 3600 * 1000
interface Stored { uid: number; at: number; act?: number; msgs: Msg[]; ask: number | null; agent: { agentId: number | null; convId: number | null }; agentConvs: Record<string, number>; exec: { on: boolean | null; convId: number | null } }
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
// Mỗi đoạn chat ngắn: quá THREAD_MAX tin hoặc im lặng quá THREAD_IDLE_MS thì câu hỏi kế tiếp mở đoạn chat mới (đoạn cũ vẫn nằm ở Lịch sử trên máy chủ)
export const THREAD_MAX = 40
export const THREAD_IDLE_MS = 8 * 3600 * 1000
export const NEW_THREAD_NOTE = 'Đã bắt đầu đoạn chat mới · Đoạn cũ ở Lịch sử'
/** Bản lưu cũ có thể là một danh sách rất dài: chỉ giữ phần sau dòng "hội thoại mới" cuối cùng, tối đa THREAD_MAX tin cuối. */
const trimThread = (ms: Msg[]): Msg[] => {
  const i = ms.map((m) => m.role === 'sys' && /hội thoại mới/.test(m.text)).lastIndexOf(true)
  return (i >= 0 ? ms.slice(i + 1) : ms).slice(-THREAD_MAX)
}
const load = (): Msg[] => trimThread(readStored().msgs ?? [])
const loadAct = (): number => { const v = readStored(); return v.act ?? v.at ?? 0 }
const save = (m: Msg[], act?: number) => writeStored({ msgs: m.slice(-THREAD_MAX), ...(act ? { act } : {}) })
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
  unseen: number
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
  ask: (q: string, mode?: AskMode, display?: string, opts?: { item_ids?: number[] }) => Promise<void>
  /** Hỏi bằng tệp: gửi tệp + câu hỏi lên máy chủ, trả lời từ tài liệu của nhóm (tệp không được lưu). */
  askFile: (files: LocalFile[], q: string, opts?: { item_ids?: number[] }) => Promise<void>
  /** Tệp đang nằm trong cuộc trò chuyện: các câu hỏi sau vẫn gửi kèm để AI "thấy" chúng (như ChatGPT) */
  fileCtx: LocalFile[]
  fileConvId: number | null
  removeFileCtx: (i: number) => void
  clearFileCtx: () => void
  send: (text: string) => Promise<void>
  /** Trả lời câu Agent hỏi lại: lấy tin nhắn có cấu trúc từ máy chủ rồi gửi như tin người dùng. 'gone' = câu hỏi đã hết hiệu lực. */
  answerClarify: (msgId: number, selected: number[], text?: string) => Promise<'ok' | 'gone' | 'fail'>
  dismissClarify: (msgId: number) => Promise<void>
  /** Mở lại hội thoại: dựng lại thẻ hỏi lại còn chờ (nếu có) ở tin nhắn Agent cuối. */
  restoreClarify: () => Promise<void>
}

let seq = Date.now()
/** Câu báo lỗi AI cho người dùng: dịch theo mã lỗi của máy chủ (RD.code), không lộ mã số HTTP. */
export const errText = (st: number, msg: string, e: unknown) => {
  const code = e instanceof ApiError ? e.code : undefined
  const admin = useAuth.getState().user?.role === 'admin'
  if (code === 'ai_credit_exhausted') return admin ? 'AI tạm ngừng vì hết tín dụng. Quản trị viên cần nạp thêm.' : 'Trợ lý AI tạm ngừng, bạn thử lại sau nhé.'
  if (code === 'ai_credentials_invalid') return admin ? 'AI tạm ngừng vì khóa kết nối nhà cung cấp không hợp lệ. Quản trị viên cần kiểm tra lại.' : 'Trợ lý AI tạm ngừng, bạn thử lại sau nhé.'
  if (code === 'ai_rate_limited') return 'Trợ lý AI đang bận, bạn thử lại sau ít giây nhé.'
  return st === 429 ? 'Bạn đã dùng hết lượt hỏi AI trong thời gian này, hoặc hệ thống đang bận. Bạn thử lại sau ít phút nhé.'
    : st === 503 ? 'Trợ lý AI đang tạm ngừng. Bạn có thể tìm trong tài liệu hoặc thử lại sau. Nếu tình trạng kéo dài, vui lòng báo quản trị viên.'
      : st === 422 ? `Yêu cầu bị từ chối: ${msg} (không nên chứa mật khẩu, khóa hay số điện thoại).`
        : st === 415 ? `Loại tệp AI chưa đọc được: ${msg}` : st === 500 ? `Lỗi máy chủ: ${msg}` : (e instanceof ApiError ? msg : String(e))
}

interface AgentChatRes {
  conversation_id: number; answer: string; mode: AskMode; grounded: boolean; verified?: boolean; sources: Src[]; consulted: number[]
  tools_used: AgentToolUse[]; steps: number; warnings: string[]; model: string; cost_usd: number; memory?: AgentMemoryUse; actions?: AiActionBrief[]
  blocks?: Ans['blocks']; follow_ups?: string[]; data_tools?: Ans['data_tools']; clarify?: ClarifyAsk; procedures?: Ans['procedures']
}
interface AnalyzeRes { attachment_id: number; filename: string; item_id: number; kind: string; answer: string; note?: string; model: string; cost_usd: number }

export const useChat = create<ChatState>((set, getState) => {
  const push = (...m: Msg[]) => set((s) => { const n = [...s.msgs, ...m]; const t = Date.now(); save(n, t); return { msgs: n, actAt: t } })
  const patchMsg = (id: number, p: Partial<Msg>) => set((s) => { const n = s.msgs.map((x) => (x.id === id ? { ...x, ...p } : x)); save(n); return { msgs: n } })
  const finish = (am: Msg | Msg[]) => set((s) => { const arr = Array.isArray(am) ? am : [am]; const m = [...s.msgs, ...arr]; const t = Date.now(); save(m, t); return { msgs: m, actAt: t, busy: false, unseen: s.open ? 0 : s.unseen + 1 } })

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

  /** Gửi câu hỏi (hỏi đáp thường hoặc Agent) và thêm câu trả lời; không thêm tin nhắn người dùng. */  async function runAsk(question: string, mode: AskMode, opts?: { item_ids?: number[] }) {
    set({ busy: true })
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
    const askOnce = (conv: number | null) => post<Omit<Ans, 'agentName'> & { conversation_id?: number }>('/ai/ask', {
      // câu mở đầu tối đa 500 ký tự; câu nối tiếp được dài hơn (máy chủ nhận tới 2000)
      question: question.slice(0, conv ? 2000 : 500), mode, ...(conv ? { conversation_id: conv } : {}),
      ...(pol !== 'auto' ? { source_policy: pol } : {}), ...(getState().deep && mode !== 'general' ? { depth: 'deep' } : {}), ...(opts?.item_ids?.length ? { item_ids: opts.item_ids } : {}),
    })
    try {
      const conv = getState().askConvId
      let r
      try { r = await askOnce(conv) } catch (e) {
        // Hội thoại cũ không còn (đã xóa) hoặc đã đầy: bắt đầu hội thoại mới rồi hỏi lại một lần
        const st = e instanceof ApiError ? e.status : 0
        if (!conv || !(st === 404 || st === 409)) throw e
        set({ askConvId: null }); saveAskConv(null)
        push({ id: ++seq, role: 'sys', text: st === 409 ? 'Hội thoại cũ đã đầy — đã tự bắt đầu hội thoại mới.' : 'Hội thoại cũ không còn — đã tự bắt đầu hội thoại mới.' })
        if (question.length < 5) throw e
        r = await askOnce(null)
      }
      if (r.conversation_id) { set({ askConvId: r.conversation_id }); saveAskConv(r.conversation_id) }
      finish({ id: ++seq, role: 'ai', text: r.answer, ans: { ...r, mode: r.mode ?? mode }, mode, question })
    } catch (e) {
      const er = e as ApiError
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
    open: false, wide: false, mode: 'documents', msgs: load(), actAt: loadAct(), busy: false, unseen: 0, status: null, draft: [], target: { kind: 'ask' }, /* tệp trong chat chỉ để hỏi; lưu vào kho đi qua Kho tệp */
    agentId: a0.agentId, convId: a0.convId, askConvId: loadAskConv(), agents: [], vision: true,
    exec: e0.on, execConvId: e0.convId,
    setExec: (v) => { if (getState().exec === v) return; set({ exec: v, execConvId: null }); saveExec(v, null) },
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
          question: m.question || '', answer: m.text.slice(0, 1500), mode: m.ans.mode, helpful,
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
      if (!canCreate(role) && !can(role, 'ask')) { toast.warn('Vai trò của bạn không được gửi tệp'); return }
      if (!canCreate(role)) set({ target: { kind: 'ask' } })
      const ok: LocalFile[] = []
      for (const f of files) { const bad = checkFile(f); if (bad) toast.warn(`${f.name}: ${bad}`); else ok.push(f) }
      if (ok.length) set((s) => ({ draft: [...s.draft, ...ok].slice(0, 10) }))
    },
    removeDraft: (i) => set((s) => ({ draft: s.draft.filter((_, j) => j !== i) })),
    clear: () => { save([]); chatBytes.clear(); set({ msgs: [], unseen: 0, convId: null, askConvId: null, execConvId: null, fileCtx: [], fileConvId: null }); saveAgent(getState().agentId, null); saveAskConv(null); saveExec(getState().exec, null); writeStored({ agentConvs: {} }) },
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
      if (real < THREAD_MAX && !(s.actAt > 0 && Date.now() - s.actAt > THREAD_IDLE_MS)) return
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
          const meta = (m.meta || {}) as { mode?: AskMode; sources?: number[]; source_titles?: string[]; blocks?: Ans['blocks']; document?: Ans['document']; model?: string; hidden_by_level?: boolean; insufficient_info?: boolean; partial?: boolean; verified?: boolean; source_tiers?: string[] }
          if (m.role === 'user') { lastQ = m.content; out.push({ id: ++seq, role: 'user', text: m.content, mode: meta.mode }) }
          else if (m.role === 'assistant') {
            const ids = Array.isArray(meta.sources) ? meta.sources.filter((x) => Number.isInteger(x)) : []
            const sources: Src[] = ids.map((sid, i) => ({ id: sid, title: meta.source_titles?.[i] || `Tài liệu #${sid}`, type: 'document', trust_label: '', ...(meta.source_tiers?.[i] ? { tier: meta.source_tiers[i] } : {}), freshness: '', next_review_date: '' }))
            out.push({ id: ++seq, role: 'ai', text: m.content, mode: meta.mode, question: lastQ || undefined, ans: { mode: meta.mode, answer: m.content, sources, blocks: meta.blocks, document: meta.document, grounded: sources.length > 0 && meta.insufficient_info !== true, ...(meta.insufficient_info ? { insufficient_info: true } : {}), ...(meta.partial ? { partial: true } : {}), verified: typeof meta.verified === 'boolean' ? meta.verified : !!meta.source_tiers?.length /* lịch sử không lưu mức tin cậy nguồn: không dám gắn "Đã xác minh" */, model: meta.model || '', cost_usd: 0 } })
          }
        }
        const shown = out.slice(-80)
        chatBytes.clear()
        if (getState().agentId) { set({ agentId: null, convId: null }); saveAgent(null, null) }
        if (getState().exec) { set({ exec: false, execConvId: null }); saveExec(false, null) }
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
      const call = (conv: number | null) => postFiles<{ conversation_id: number; answer: string; files: FileChatInfo['files']; skipped: FileChatInfo['skipped']; kb: boolean; sources: Src[]; model: string; cost_usd: number }>(
        '/ai/file-chat', ctx, { message: question || undefined, conversation_id: conv || undefined, kb, ...(kb && pol !== 'auto' ? { source_policy: pol } : {}) }, 5)
      try {
        let r
        try { r = await call(s.fileConvId) } catch (e) {
          if (!(e instanceof ApiError && s.fileConvId && (e.status === 404 || e.status === 409))) throw e
          r = await call(null) // hội thoại cũ đã bị xóa hoặc đầy: bắt đầu hội thoại mới với cùng các tệp
        }
        set({ fileConvId: r.conversation_id })
        finish({ id: ++seq, role: 'ai', text: r.answer, mode, question: question || ctx.map((f) => f.name).join(', '), ans: { mode, answer: r.answer, sources: r.sources || [], model: r.model, cost_usd: r.cost_usd, fileChat: { files: r.files, skipped: r.skipped || [], kb: r.kb } } })
      } catch (e) {
        const er = e as ApiError; const st = e instanceof ApiError ? er.status : 0
        if (st === 503 && (await askClaudeConsent())) {
          const cm = await viaClaude('general', question || 'Hãy xem tệp và cho biết nội dung chính.', ctx, { anyMode: true })
          if (cm && !cm.err) { finish({ ...cm, mode }); return }
        }
        const msg = st === 413 ? `Quá 5 tệp, có tệp quá lớn (${UPLOAD_MB} MB, ghi âm ${AUDIO_MB} MB), hoặc tổng vượt 60 MB. Hãy gửi chia nhỏ.` : st === 422 ? `Không dùng được tệp hoặc câu hỏi: ${er.full}` : errText(st, e instanceof ApiError ? er.full : String(e), e)
        patchMsg(um.id, { files: um.files!.map((f) => ({ ...f, status: 'error' as const, error: msg })) })
        set({ fileCtx: s.fileCtx })
        finish({ id: ++seq, role: 'ai', text: '', mode, err: msg })
      }
    },
    ask: async (q, modeArg, display, opts) => {
      const question = q.trim()
      const minLen = getState().agentId || getState().askConvId ? 1 : 5
      if (question.length < minLen || getState().busy) return
      const mode = modeArg ?? getState().mode
      getState().rollIfStale()
      // Đang trò chuyện về tệp: câu hỏi sau vẫn gửi kèm các tệp đó (trừ khi chuyển sang tìm trên Internet hoặc dùng Agent)
      if (getState().fileCtx.length && !getState().agentId && mode !== 'web') { await getState().askFile([], question); return }
      push({ id: ++seq, role: 'user', text: display ?? question, mode })
      await runAsk(question, mode, opts)
    },

    /** Gửi một lượt từ ô nhập: có thể kèm tệp (lưu vào kho tri thức, AI xem ảnh/PDF) và/hoặc câu hỏi. */
    answerClarify: async (msgId, selected, text) => {
      const m = getState().msgs.find((x) => x.id === msgId)
      const c = m?.ans?.clarify
      if (!m || !c) return 'fail'
      try {
        const r = await post<{ message: string; answer: { labels: string[]; text: string } }>(`/agents/clarify/${c.id}/answer`, { selected, ...(text ? { text } : {}) })
        patchMsg(msgId, { ans: { ...m.ans!, clarify: undefined } })
        const shown = [...r.answer.labels, r.answer.text].filter(Boolean).join('; ')
        await getState().ask(r.message, undefined, shown || undefined)
        return 'ok'
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) { patchMsg(msgId, { ans: { ...m.ans!, clarify: undefined } }); return 'gone' }
        toast.error(e)
        return 'fail'
      }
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
  useChat.setState({ msgs: trimThread(st.msgs ?? []), actAt: st.act ?? st.at ?? 0, unseen: 0, askConvId: st.ask ?? null, agentId: st.agent?.agentId ?? null, convId: st.agent?.convId ?? null, exec: st.exec?.on ?? null, execConvId: st.exec?.convId ?? null })
})
