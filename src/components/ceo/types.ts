// Kiểu dữ liệu của Bàn điều hành Giám đốc, đúng theo API /executive/*. Mỗi khối của brief có thể null khi máy chủ không tính được.
export type Band = 'good' | 'fair' | 'poor'
export type Level = 'high' | 'medium' | 'low'

export interface HealthComponent { key: string; label: string; weight: number; score: number | null; good: number; total: number; definition: string }
export interface SpaceHealth { space_id: number | null; name: string; documents: number; score: number | null; fresh: number | null; owned: number | null; used: number | null }
export interface Health {
  score: number | null; band: Band | null; delta_7d: number | null
  components: HealthComponent[]; by_space: SpaceHealth[]; trend: { date: string; score: number }[]
  /** Một dòng giải thích bằng lời: hướng so với 7 ngày trước, lý do chính, thành phần thấp nhất */
  explain?: { dir: 'up' | 'down' | 'flat' | null; text: string }
}
export interface KeyPerson { user_id: number; name: string; active: boolean; documents: number; share_pct: number; views_90d: number; sole_spaces: string[] }
export interface SpaceRisk { space_id: number | null; name: string; documents: number; owner_name: string; share_pct: number }
export interface KeyPeople { live_documents: number; people: KeyPerson[]; concentration_pct: number | null; spaces_at_risk: SpaceRisk[] }
export interface Assumptions { minutes_per_answer: number; hourly_cost_vnd: number; usd_vnd: number; is_default: boolean }
export interface IncidentMedian { count: number; median_minutes: number | null }
export interface Value {
  questions_answered: number | null; hours_saved: number | null; value_vnd: number | null; ai_cost_usd: number | null; ai_cost_vnd: number | null
  assumptions: Assumptions
  incidents: { with_runbook: IncidentMedian; without_runbook: IncidentMedian } | null
  people_active: number | null; people_total: number | null
  prev: { questions_answered: number | null } | null
}
export interface BlindSpots {
  window_days: number
  gaps: { query: string; searches: number; people: number | null }[]
  little_used_spaces: { space_id: number | null; name: string; documents: number; views: number }[]
}
export interface DirectiveStats { open: number; overdue: number; done_30d: number; median_days_to_done: number | null }
/** `post_to`: gửi tới đường dẫn khác thay vì tạo Chỉ đạo trực tiếp, dùng khi nhận đề xuất của Cố vấn. */
export interface DirectivePreset { title?: string; note?: string; source_type?: string | null; source_ref?: string | null; suggested_assignee_id?: number | null; post_to?: string }
export interface Decision { key: string; level: Level; title: string; why: string; to: string; directive: DirectivePreset }
export interface Change { key: string; label: string; from: number | null; to: number | null }
export interface Brief {
  generated_at: string; days: number
  health: Health | null; key_people: KeyPeople | null; value: Value | null; blind_spots: BlindSpots | null
  directives: DirectiveStats | null; decisions: Decision[] | null; changes: Change[] | null
}

export interface Departure {
  user: { id: number; name: string; active: boolean; role: string }
  documents: { live: number; draft: number; pending: number; share_pct: number | null } | null
  views_90d: number | null; people_affected: number | null
  by_space: { space_id: number | null; name: string; documents: number; total: number; share_pct: number; other_owners: number }[] | null
  top_documents: { id: number; title: string; views_90d: number; space: string | null }[] | null
  open_work: { incidents_assigned: number; reviews_pending: number; directives_open: number } | null
  suggestions: { user_id: number; name: string; reason: string }[] | null
}

export type DirectiveStatus = 'open' | 'done' | 'cancelled'
export interface Directive {
  id: number; title: string; note: string | null; source_type: string | null; source_ref: string | null
  assignee_id: number; created_by: number; due_date: string; status: DirectiveStatus; done_note: string | null; done_at: string | null
  created_at: string; updated_at: string
  assignee?: { id: number; name: string; active: boolean }; overdue: boolean; to?: string | null
  /** Lần Giám đốc nhắc người nhận trong 24 giờ qua (ISO), không có thì null */
  reminded_at?: string | null
  /** Chỉ có ở /directives/mine: người giao thật (Giám đốc, hoặc người đóng sự cố với việc theo dõi sau sự cố) */
  creator?: { id: number; name: string; is_ceo: boolean } | null
  /** Tài liệu kết quả khi báo xong (chỉ có khi người xem xem được tài liệu) */
  result_item_id?: number | null; result_item?: { id: number; title: string } | null
}
export interface Assignee { id: number; name: string; role: string; group?: string | null }

// Module 2: Phòng nào chậm, điểm mạnh/yếu, số trang chủ
export interface DeptRow {
  space_id: number; name: string; documents: number; pending: number; oldest_pending_days: number | null; past_review: number
  ack_pct: number | null; ack_audience: number; late_directives: number; slow_points: number; level: 'slow' | 'watch' | 'ok'; reasons: string[]; to: string; reminded_at?: string | null
}
export interface Departments { slow: number; watch: number; ack_pct: number | null; wait_sla_days: number; ack_target_pct: number; rows: DeptRow[] }
export interface SoleRow { space_id: number; name: string; documents: number; held: number; share_pct: number; owner_id: number; owner_name: string; owner_active: boolean; to: string; directive: DirectivePreset }
/** So với ảnh chụp gần mốc 7 ngày; null khi chưa có mốc dùng được (không hiện xu hướng) */
export interface FigureTrend { from: number; delta: number }
export interface HomeFigures {
  live: number; official: number; new_7d: number; unread: { people: number; documents: number; pct: number | null }; sole_owner: { count: number; rows: SoleRow[] }
  directives_open?: number
  /** Độ tin cậy kho: % tài liệu đã xuất bản còn trong hạn rà soát (không tính tài liệu thử); pct null khi kho trống */
  trust?: { total: number; current: number; overdue: number; due_soon: number; pct: number | null }
  trends?: { live: FigureTrend | null; official: FigureTrend | null; unread_people: FigureTrend | null; sole_owner: FigureTrend | null; directives_open: FigureTrend | null; trust_pct?: FigureTrend | null }
}
export interface Weakness { key: string; kind: 'thin' | 'stale' | 'sole' | 'gap'; title: string; detail: string; action: string; to: string; directive: DirectivePreset }
export interface Strength { key: string; title: string; items: { space_id: number; name: string; text: string; to: string }[] }
export interface StrengthsData { strengths: Strength[]; weaknesses: Weakness[]; ai_note: string | null }

// Luồng tri thức: GET /executive/knowledge-flow. Mỗi khối null khi máy chủ không tính được.
export type FlowState = 'shortage' | 'unused' | 'balanced'
export interface FlowTotals { contributors: number | null; learners: number | null; new_documents: number | null; views: number | null; questions: number | null; answered_pct: number | null; stuck_people: number | null; level_blocked: number | null }
export interface FlowSpace { space_id: number; name: string; supply: number; live: number; views: number; questions: number; failed: number; blocked: number; state: FlowState }
export interface FlowCount { name: string; count: number }
export interface FlowContributor { user_id: number; name: string; documents: number; approved_pct: number | null; top_spaces: FlowCount[]; top_tags: FlowCount[]; kinds: { document: number; process: number; business: number }; last_at: string | null }
export interface FlowLearner { user_id: number; name: string; activity: number; views: number; questions: number; top_spaces: FlowCount[]; top_tags: FlowCount[]; last_at: string | null }
export interface FlowStuck {
  user_id: number; name: string; space_id: number | null; space: string; score: number
  signals: { ask_fail: number; bad_feedback: number; search_empty: number; level_blocked: number }
  help: { owner_id: number; owner_name: string; reason: string } | null; last_at: string; has_directive?: boolean
}
export interface FlowQuestions { open: number; answered_30d: number; median_hours_to_answer: number | null; by_space: { space: number | null; name: string; open: number }[] }
export interface KnowledgeFlow {
  generated_at: string; days: number; totals: FlowTotals | null; by_space: FlowSpace[] | null
  contributors: FlowContributor[] | null; learners: FlowLearner[] | null; stuck: FlowStuck[] | null; requests: { pending: number } | null
  /** Hỏi người biết: chỉ số đếm theo lĩnh vực, không nguyên văn câu hỏi */
  questions?: FlowQuestions | null
}

// Cố vấn: đề xuất đã ghép tên khi lưu, GET /executive/proposals
export type ProposalAction = 'write_doc' | 'training' | 'handover' | 'review' | 'grant_access' | 'other'
export type ProposalBenefit = 'business' | 'satisfaction' | 'both'
export interface Proposal {
  id: number; run_id: number | string; title: string; why: string; action: ProposalAction; person_ids: number[]; space_id: number | null
  evidence: { metric: string; value: number | string }[]; benefit: ProposalBenefit; status: 'proposed' | 'accepted' | 'dismissed'
  directive_id: number | null; created_at: string; decided_at: string | null; decided_by: number | null
}

/** Sự kiện để số trên thanh bên cập nhật ngay sau khi tạo, đổi hoặc đóng một chỉ đạo. */
export const DIRECTIVES_CHANGED = 'memorable:directives-changed'
export const directivesChanged = () => window.dispatchEvent(new Event(DIRECTIVES_CHANGED))
