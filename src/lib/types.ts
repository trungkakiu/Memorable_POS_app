export type Role = 'reader' | 'contributor' | 'moderator' | 'admin' | 'sponsor' | 'ceo'
export type ItemType = 'document' | 'article' | 'prompt' | 'runbook' | 'sop'
export type ItemStatus = 'draft' | 'pending' | 'approved' | 'overdue' | 'archived'
export type Risk = 'R1' | 'R2' | 'R3'

/** Khối làm việc của người đọc: Văn phòng (hành chính, kinh doanh) hoặc Sản xuất (vườn, xưởng). */
export type Audience = 'office' | 'field'
/** Vai thật của tài khoản (từ 20/11/2026 chỉ còn 3 vai; sponsor là vai cũ giữ nguyên). */
export type AccountRole = 'user' | 'admin' | 'ceo' | 'sponsor'
/** Mức giao diện gán lúc tạo tài khoản: Đơn giản (giao diện xưởng) hoặc Đầy đủ (giao diện người đọc). */
export type UiLevel = 'simple' | 'full'
/** `role` là vai HIỆU LỰC để giao diện hiểu (Người dùng có quyền đăng tài liệu = 'contributor', không có = 'reader'); vai thật nằm ở `account_role`. Xem lib/account.ts. */
/** Hồ sơ công việc từ hệ thống nhân sự (HRBP): phòng ban, chức danh, cấp bậc. Trống nếu tài khoản chưa có hồ sơ. */
export interface WorkProfile { employee_code?: string | null; department?: string | null; position?: string | null; unit?: string | null; level?: string | null; level_label?: string | null; manager_name?: string | null }
export interface UserInfo { id: number; name: string; email: string; role: Role; account_role?: AccountRole; audience?: Audience | null; ui_level?: UiLevel; can_upload?: boolean; can_feedback?: boolean; auth_source?: 'local' | 'hrbp'; profile?: WorkProfile | null }
export interface SpaceAudience { min_level: string | null; min_level_label: string | null; departments: string[]; positions: string[]; blocks?: string[]; summary: string }
export interface Space { id: number; name: string; description?: string | null; owner_id?: number | null; default_sensitivity_level?: 'internal' | 'restricted'; default_knowledge_level?: number
  min_level?: string | null; audience_departments?: string[]; audience_positions?: string[]; audience_blocks?: string[]; audience?: SpaceAudience | null }
export interface Tag { id: number; name: string; description?: string | null; kind?: TagKind; origin?: 'manual' | 'ai'; uses?: number; source?: 'manual' | 'ai'; confidence?: number | null }
export interface VersionRef { id: number; number: number; edited_by: number; edited_at: string; change_note?: string | null }

export interface ItemRow {
  id: number; type: ItemType; title: string; summary?: string | null
  space?: { id: number; name: string }; business?: { id: number; name: string } | null; owner?: { id: number; name: string }
  risk_level: Risk; sensitivity_level: 'internal' | 'restricted'; status: ItemStatus
  trust_label?: string; freshness?: 'overdue' | 'due_soon' | 'fresh'
  /** Quá hạn rà soát (nhắc nhẹ, không chặn đọc) và ngày rà soát gần nhất suy từ chu kỳ */
  past_review?: boolean; last_reviewed_at?: string | null
  effective_date?: string; next_review_date?: string; tags?: Tag[]
  current_version?: VersionRef; updated_at?: string
  /** Chủ mục / người duyệt: có bản mới đang chờ duyệt trong khi bản hiện hành vẫn là bản cũ */
  pending_version?: VersionRef
  is_official?: boolean
  /** Bộ số liệu nghiệp vụ hiện nhãn "Nghiệp vụ" thay vì "Tài liệu" */
  data_kind?: 'document' | 'process' | 'business' | null
  /** Trợ lý không dùng tài liệu này (người xem vẫn xem, tìm, tải bình thường) */
  ai_excluded?: boolean
  /** Trợ lý không dùng vì cả nhóm bị tắt (kho / lĩnh vực / thư mục) hoặc ngoài bộ tri thức đang dùng; label đã viết sẵn, ví dụ "theo kho Nghiệp vụ" */
  ai_blocked_by?: { kind: string; label: string } | null
}
export interface Attachment {
  id: number; filename: string; filetype: string; filesize: number; content_hash?: string
  kind?: 'image' | 'document' | 'text' | 'archive'; viewable_inline?: boolean; text_source?: 'parsed' | 'ai' | null
  ai_readable?: boolean; text_extracted?: boolean; has_text?: boolean
  /** Tệp có thông tin đăng nhập: chỉ người tải lên và quản trị viên tải được bản gốc */
  has_secret?: boolean; download_locked?: boolean; locked_message?: string
  ingest_status?: IngestStatus; page_count?: number | null; language?: string | null; doc_type?: string | null; text_review?: TextReview
}
export interface BizStat { column: string; count: number; sum: number; min: number; max: number }
export interface ItemDetail extends ItemRow {
  /** Nghiệp vụ (data_kind = business): ngày số liệu, cũ quá 30 ngày, tóm tắt bảng */
  data_kind?: 'document' | 'process' | 'business' | null; data_as_of?: string | null; data_stale?: boolean
  data_summary?: { sheets: number; rows: number; cols: number } | null
  data_profile?: { sheets: { name: string; rows: number; cols: number; stats?: BizStat[] }[] } | null
  /** null là theo lĩnh vực */
  knowledge_level?: number | null; effective_knowledge_level?: number | null
  version?: VersionRef; content?: string | null; detail?: Record<string, any> | null; attachments?: Attachment[]
  last_rejection?: { reason: string; rejected_at: string; rejected_by: { id: number; name: string } | null; version: number | null } | null
  /** Kiểm soát tài liệu: bắt buộc đọc bản hiện hành (tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý); ack_roles null = mọi người xem được tài liệu */
  require_ack?: boolean; ack_roles?: Role[] | null; ack?: import('./docControl').AckInfo
  /** Quy trình (sop): độ đạt chuẩn tính ở máy chủ và chi tiết của bản đang chờ duyệt */
  compliance?: import('./sopCompliance').Compliance; pending_detail?: Record<string, any> | null
  /** Chỗ tự mâu thuẫn số liệu của quy trình (bằng luật, chỉ cảnh báo): bản hiện hành và bản đang chờ duyệt */
  contradictions?: import('./sopContradictions').Contradiction[]; pending_contradictions?: import('./sopContradictions').Contradiction[]
  /** Bài có gì để đọc: ok | in_files (chữ nằm ở tệp, kèm đoạn xem trước) | file_only | empty (rỗng thật) */
  content_state?: { state: 'ok' | 'in_files' | 'file_only' | 'empty'; text_chars: number; files: { id: number; filename: string; chars: number; file_missing: boolean }[]; preview?: string; preview_from?: string; file_missing?: boolean }
}
export interface PromptVar { name: string; type?: 'string' | 'number' | 'text' | 'boolean'; description?: string; example?: string }
export interface RunbookStep { action: string; expected: string; dangerous?: boolean }

export interface Incident {
  id: number; title: string; system: string; error_group: string; detected_at: string; resolved_at?: string | null
  runbook_id?: number | null; conclusion?: string | null; mttr_minutes?: number | null
}
export interface Notice { id: number; type: string; content: string; status: 'unread' | 'read'; created_at: string }
export interface TimeLog { id: number; log_date: string; work_type: string; hours: string | number; claude_supported: boolean; notes?: string | null }
export interface Cost { id: number; cost_item: string; amount: string | number; period: string; source: string; notes?: string | null }
export interface Benchmark { id: number; batch: string; task_code: string; performer_id: number; minutes: string | number; success: boolean; notes?: string | null; measured_at: string }
export interface AdminUser { id: number; name: string; email: string; role: Role | 'user'; ui_level?: UiLevel; can_feedback?: boolean; status: 'active' | 'locked' | 'pending'; audience?: Audience | null; totp_enabled?: boolean; last_login_at?: string | null; last_activity_at?: string | null; days_idle?: number | null; knowledge_clearance?: number | null; can_upload?: boolean; created_at: string }
export interface Template { id: number; name: string; content?: string | null; created_by?: number; created_at?: string }
export interface Synonym { id: number; word: string; synonym_with: string }

// ---------- Agent cá nhân hóa ----------
export type KnowledgeMode = 'documents' | 'hybrid' | 'general'
export type SkillCategoryKey = 'role' | 'style' | 'reasoning' | 'format' | 'quality' | 'task'
export interface Skill {
  id: number; slug: string; name: string; category: SkillCategoryKey; category_label?: string; description?: string | null
  instruction?: string; exclusive_group?: string | null; is_system?: boolean; is_active?: boolean
}
export interface SkillCategory { key: SkillCategoryKey; label: string; skills: Skill[] }
export interface SkillCatalog { categories: SkillCategory[]; total: number; limits: { max_skills_per_agent: number; max_custom_instructions_chars: number } }
export interface AgentPreset { key: string; name: string; description: string; knowledge_mode: KnowledgeMode; skills: { id: number; slug: string; name: string }[] }
export interface Agent {
  id: number; name: string; description?: string | null; visibility: 'private' | 'team' | 'company'; knowledge_mode: KnowledgeMode; model_tier: 'default' | 'fast'
  source_policy?: SourcePolicy | null; use_memory?: boolean; memory_scope?: 'user' | 'agent'
  is_active: boolean; is_mine: boolean; owner: { id: number; name: string }; skills: { id: number; slug: string; name: string; category: SkillCategoryKey }[]
  skills_unavailable: number; custom_instructions?: string | null; created_at: string; updated_at: string
  /** Trợ lý chuyên trách của công ty (do Admin tạo): phạm vi lĩnh vực, câu hỏi gợi ý, có sửa được không */
  is_company?: boolean; can_edit?: boolean; space_ids?: number[]; spaces?: { id: number; name: string }[]; starter_questions?: string[]
}
export interface AgentToolUse { tool: string; args?: Record<string, unknown>; ok: boolean }
export interface AgentConversation { id: number; title: string; created_at: string; updated_at: string; messages: number }
export interface AgentMessageRow {
  id: number; role: 'user' | 'assistant'; content: string; created_at: string
  meta: { tools?: AgentToolUse[]; sources?: number[]; consulted?: number[]; mode?: KnowledgeMode; cost_usd?: number; model?: string } | null
}

// ---------- Tri thức: đọc, ghi nhớ, nguồn đáng tin ----------
export type SourceTier = 'official' | 'reviewed' | 'unreviewed' | 'stale'
export type SourcePolicy = 'official' | 'reviewed' | 'all'
export type IngestStatus = 'pending' | 'processing' | 'done' | 'failed' | 'skipped'
export type TextReview = 'not_needed' | 'unreviewed' | 'verified' | 'rejected'
export interface PassageSource { kind: string; attachment_id?: number; filename?: string; filetype?: string; text_source?: string; text_review?: string; page_start?: number | null; page_end?: number | null; heading_path?: string | null }
export interface KPassage {
  chunk_id: number; item_id: number; item_title: string; item_type: string; tier: SourceTier; tier_label: string; trust_label?: string; freshness?: string; flags?: string[]
  source: PassageSource; text: string; score: number; vector_score?: number | null; lexical_score?: number | null; rerank?: number | null
}
export interface KSearchResult {
  query: string; source_policy: SourcePolicy; passages: KPassage[]
  documents: { item_id: number; title: string; type: string; tier: SourceTier; tier_label: string; trust_label?: string; passages: number; best_score: number }[]
  stats: { mode: string; embed_model?: string; candidates: number; reranked: boolean; expanded: boolean; excluded_by_policy: number; excluded_item_ids?: number[] }
  expanded_queries?: string[]
}
export interface KSource {
  attachment_id: number; filename: string; filetype: string; filesize: number
  item: { id: number; title: string; type: string; status: string; risk_level: string; is_official: boolean }
  tier: SourceTier; tier_label: string; tier_flags: string[]; ingest_status: IngestStatus; ingest_method?: string | null; ingest_error?: string | null; ingested_at?: string | null
  pages?: number | null; language?: string | null; doc_type?: string | null; text_source?: string | null; text_review: TextReview; chunks: number
}
export interface KStats {
  embed_model: string; chunks: { total: number; embedded: number; blocked_by_secrets: number; other_embedding_model: number; missing_embedding: number }
  items_indexed: number; official_items: number; attachments_by_ingest_status: Record<string, number>; attachments_by_text_review: Record<string, number>
  vector_index_size: number; worker: { enabled: boolean; running: number; waiting: number }
}
export interface IngestInfo {
  id: number; filename: string; filetype: string; ingest_status: IngestStatus; page_count?: number | null; language?: string | null; doc_type?: string | null
  text_review: TextReview; text_source?: string | null; ingest_method?: string | null; ingest_error?: string | null; ingested_at?: string | null
  chunks: number; embedded_chunks: number; blocked_chunks: number; summary?: string | null; tier: SourceTier; tier_label: string; tier_flags: string[]
  review: { text_review: string; reviewed_by: number | null; reviewed_at: string | null; note: string | null; edited_by: number | null }
  insights?: {
    entities?: { type: string; value: string }[]; key_facts?: string[]; questions?: string[]; suggested_tags?: { id: number; name: string }[]
    effective_date?: string | null; expiry_date?: string | null; quality_notes?: string[]; uncertain?: { page?: number; text: string }[]
    conflicts?: unknown[]; conflicts_checked?: number; conflicts_checked_at?: string | null; read_notes?: string[]
  } | null
}
export interface CompareResult {
  documents: { id: number; title: string; tier: SourceTier; tier_label: string; trust_label?: string; effective_date?: string | null; next_review_date?: string | null }[]
  skipped: { id?: number; item_id?: number; reason?: string; message?: string }[]
  summary: string; common_points: { point: string; item_ids: number[] }[]
  differences: { topic: string; positions: { item_id: number; statement: string }[] }[]
  conflicts: { topic: string; detail: string; item_ids: number[]; resolution?: string }[]
  gaps: string[]; recommendation?: string; note?: string; model?: string; cost_usd?: number
}

// ---------- Hỏi bằng tệp (POST /ai/ask-file): tệp chỉ là tình huống cần giải, câu trả lời lấy từ kho ----------
export interface AskFileUploaded {
  filename: string; kind: string; filetype: string; size: number; method?: string; pages?: number | null; chars?: number
  uncertain?: number; summary?: string; doc_type?: string | null; language?: string | null; preview?: string
}
export interface Discrepancy { topic: string; uploaded_says: string; source_says: string; item_id?: number | null }
export interface RelatedRef { id: number; title: string; type?: string; tier?: SourceTier; tier_label?: string; trust_label?: string; freshness?: string }
export interface AskFileInfo {
  uploaded: AskFileUploaded[]; skipped: { filename?: string; reason?: string; message?: string }[]
  need?: string; key_facts?: string[]; search_queries?: string[]; discrepancies: Discrepancy[]; related: RelatedRef[]; searched?: number[]; note?: string
}

// ---------- Trí nhớ của trợ lý (Agent memory) ----------
export type MemoryKind = 'fact' | 'preference' | 'decision' | 'task' | 'entity' | 'conversation'
export interface AiMemory {
  id: number; kind: MemoryKind; kind_label: string; text: string; importance: number; pinned: boolean; topics: string[]
  conversation_id: number | null; conversation_title?: string | null; agent_id: number | null; hits: number; last_used_at: string | null
  has_embedding: boolean; created_at: string; updated_at: string
}
export interface MemoryList { memories: AiMemory[]; by_kind: Record<string, number>; total: number; page: number; pages: number; note?: string }
export interface ConvHit {
  id: number; agent_id: number; title: string; topics: string[]; summary: string | null; updated_at: string; score: number
  matched_messages: { message_id: number; role: string; date: string; excerpt: string }[]
}
export interface AgentMemoryUse {
  enabled: boolean; history_messages: number; summary_used: boolean
  recalled: { id: number; kind: MemoryKind; text: string; conversation_id: number | null; score: number }[]
  earlier_conversations: { conversation_id: number; title: string; score: number }[]
}

// ---------- Thẻ thông minh ----------
export type TagKind = 'category' | 'topic'
export interface TagFull { id: number; name: string; description?: string | null; kind?: TagKind; origin?: 'manual' | 'ai'; uses?: number; source?: 'manual' | 'ai'; confidence?: number | null }
export interface RelatedItem {
  id: number; title: string; type: ItemType; tier: SourceTier; tier_label: string; trust_label?: string; score: number
  shared_tags: { id: number; name: string; kind: TagKind }[]; semantic_score: number | null; reasons: string[]
}
export interface TagGraph { nodes: { id: number; name: string; kind: TagKind; origin: string; items: number }[]; edges: { from: number; to: number; shared_items: number }[]; categories: number; topics: number }

// ---------- Nhập tri thức thông minh (POST /ai/draft-item, /ai/draft-item/text) ----------
export interface DraftConfidence { score: number; evidence: string }
export interface SmartDraft {
  index: number; source_files: number[]; type: ItemType; type_reason: string; title: string; summary: string; content: string
  space_id: number | null; tags: { id: number; name: string; kind: TagKind }[]; new_tags: { name: string; kind: TagKind }[]
  risk_level: Risk; risk_reason: string; sensitivity_level: 'internal' | 'restricted'; sensitivity_reason: string
  effective_date: string | null; next_review_date: string | null
  runbook?: { symptom: string; affected_system: string; severity_level: 'low' | 'medium' | 'high' | 'critical' | null; prerequisites: string; steps: RunbookStep[]; verification: string; rollback: string; contact_info: string }
  prompt?: { purpose: string; model_used: string; variables: PromptVar[]; usage_guide: string; example_input: string; example_output: string; limitations: string }
  confidence: Record<string, DraftConfidence>; uncertain: string[]; missing: string[]; missing_required: string[]; secret_warning: boolean
  similar: { id: number; title: string; status?: string | null; tier?: SourceTier; tier_label?: string; reason: 'title' | 'content'; score: number; excerpt?: string }[]
}
export interface SmartImportResult {
  drafts: SmartDraft[]; split_reason: string; language: string
  files: { filename: string; kind: string; filetype: string; size: number; method: string; pages?: number | null; chars: number; uncertain: number; preview: string }[]
  skipped: { filename?: string; reason?: string }[]; rejected?: { filename: string; status: number; message: string }[]
  spaces_available: number; note: string; model: string; cost_usd: number
}
