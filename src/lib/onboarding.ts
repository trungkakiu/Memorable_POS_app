// Lộ trình nhân viên mới (khớp API /onboarding). Người học không bao giờ nhận đáp án câu hỏi kiểm tra.
import { del, get, patch, post, put } from './api'

/**
 * Thời gian học xong, một quy tắc cho mọi nơi (máy chủ dùng cùng quy tắc trong thông báo):
 * dưới 1 ngày là "trong ngày", còn lại số ngày làm tròn lên. Trung vị cũng hiện theo quy tắc này.
 */
export const daysText = (d: number | null | undefined) => (d == null ? '—' : d < 1 ? 'trong ngày' : `${Math.ceil(d)} ngày`)
/** "Xong trong ngày" / "Xong sau 3 ngày" */
export const finishedText = (d: number | null | undefined, cap = true) => {
  const t = d == null || d < 1 ? 'trong ngày' : `sau ${Math.ceil(d)} ngày`
  return cap ? `Xong ${t}` : t
}

export interface QuizQ { question: string; options: string[]; answer: number }
export interface LearnerQuiz { questions: { question: string; options: string[] }[]; score: number | null; total: number; passed: boolean }
export interface MyStep {
  id: number; position: number; required: boolean; note: string | null; locked: boolean
  item: { id: number; title: string; type: string; space: { id: number; name: string } | null } | null
  understood_at: string | null; quiz: LearnerQuiz | null
}
export interface MyAssignment {
  id: number; path: { id: number; name: string; description: string | null }
  started_at: string; due_date: string | null; completed_at: string | null; done: number; total: number; overdue: boolean; days_to_complete: number | null
  next_step_id: number | null; steps: MyStep[]
}
export interface PathSummary {
  id: number; name: string; description: string | null; roles: string[] | null; audience: 'office' | 'field' | null; due_days: number; auto_assign: boolean; active: boolean
  steps_count: number; required_count: number; quiz_count: number; assigned: number; completed: number
}
export interface ManagerStep {
  id: number; position: number; note: string | null; required: boolean
  item: { id: number; title: string; type: string; status: string; restricted: boolean; published: boolean; space: { id: number; name: string } | null } | null
  quiz: QuizQ[] | null; quiz_source: 'ai' | 'manual' | 'edited' | null; can_generate_quiz: boolean
}
export interface PathDetail extends PathSummary { steps: ManagerStep[] }
export interface ProgressRow {
  id: number; user: { id: number; name: string }; path: { id: number; name: string }
  started_at: string; due_date: string | null; completed_at: string | null; done: number; total: number; auto: boolean; overdue: boolean; days_to_complete: number | null
}
export interface Learner { id: number; name: string; role: string; audience: 'office' | 'field' | null; created_at: string | null }
export interface OnbStats { days: number; learning: number; overdue: number; completed: number; median_days_to_complete: number | null; active_paths: number }
export interface PathBody {
  name?: string; description?: string | null; roles?: string[] | null; audience?: 'office' | 'field' | null; due_days?: number; auto_assign?: boolean; active?: boolean
  steps?: { item_id: number; note?: string; required: boolean }[]
}

export const ONB_CHANGED = 'memorable:onboarding-changed'
export const onbChanged = () => window.dispatchEvent(new Event(ONB_CHANGED))

export const myOnboarding = () => get<MyAssignment[]>('/onboarding/me')
export const markUnderstood = (stepId: number) => post<MyAssignment>(`/onboarding/me/steps/${stepId}/understood`, {})
export const answerQuiz = (stepId: number, answers: number[]) =>
  post<{ score: number; total: number; passed: boolean; results: { correct: boolean }[]; assignment: MyAssignment }>(`/onboarding/me/steps/${stepId}/quiz`, { answers })

export const listPaths = () => get<PathSummary[]>('/onboarding/paths')
export const getPath = (id: number) => get<PathDetail>(`/onboarding/paths/${id}`)
export const createPath = (b: PathBody) => post<PathDetail>('/onboarding/paths', b)
export const updatePath = (id: number, b: PathBody) => patch<PathDetail>(`/onboarding/paths/${id}`, b)
export const assignPath = (id: number, user_ids: number[], due_date?: string) =>
  post<{ created: { id: number; user: { id: number; name: string }; due_date: string }[]; skipped: number[] }>(`/onboarding/paths/${id}/assign`, due_date ? { user_ids, due_date } : { user_ids })
export const listLearners = () => get<Learner[]>('/onboarding/learners')
export const listProgress = (q: { path_id?: number; state?: 'learning' | 'overdue' | 'done' } = {}) => get<ProgressRow[]>('/onboarding/assignments', q)
export const unassign = (id: number) => del(`/onboarding/assignments/${id}`)
export const generateQuiz = (stepId: number) => post<{ quiz: QuizQ[]; cost_usd?: number }>(`/onboarding/steps/${stepId}/quiz/generate`, {})
export const saveQuiz = (stepId: number, questions: QuizQ[]) => put<{ quiz: QuizQ[] | null; quiz_source: string | null }>(`/onboarding/steps/${stepId}/quiz`, { questions })
export const onboardingStats = () => get<OnbStats>('/onboarding/stats')

export const ROLE_TEXT: Record<string, string> = { reader: 'Người đọc', contributor: 'Người đóng góp', moderator: 'Kiểm duyệt viên', admin: 'Quản trị' }
export const AUD_TEXT: Record<string, string> = { office: 'Văn phòng', field: 'Sản xuất' }
/** "Áp dụng cho": vai trò và khối, ngắn gọn */
export const audienceText = (p: Pick<PathSummary, 'roles' | 'audience'>) =>
  [p.roles?.length ? p.roles.map((r) => ROLE_TEXT[r] || r).join(', ') : 'Mọi vai trò', p.audience ? `khối ${AUD_TEXT[p.audience]}` : ''].filter(Boolean).join(' · ')
/** dd/mm */
export const shortDate = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '—')
export const daysLeft = (due: string | null | undefined) => {
  if (!due) return null
  const ms = new Date(`${due.slice(0, 10)}T23:59:59`).getTime() - Date.now()
  return Math.ceil(ms / 86400000)
}
