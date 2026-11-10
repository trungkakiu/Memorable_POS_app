// Hồ sơ trợ lý của người đang đăng nhập: cấp, tùy chọn, chủ đề, yêu cầu xin cấp. Dùng chung cho mục Trợ lý của tôi, thẻ vượt cấp và thông báo một lần.
import { create } from 'zustand'
import { ApiError, get, post, put } from '../lib/api'
import type { AccessRequest, AiPrefs, AiProfile, KnowledgeLevel } from '../lib/knowledgeLevel'
import { useAuth } from './auth'

interface State {
  profile: AiProfile | null
  /** Lần tải gần nhất lỗi: giao diện báo lỗi thay vì hiện như chưa có dữ liệu */
  error: ApiError | null
  loading: boolean
  mine: AccessRequest[]
  /** Đã bấm Đã hiểu trong phiên này, kể cả khi lưu lên máy chủ chưa được */
  noticeDone: boolean
  load: () => Promise<void>
  loadMine: () => Promise<void>
  savePrefs: (p: Partial<AiPrefs>) => Promise<void>
  requestLevel: (level: KnowledgeLevel, reason?: string) => Promise<void>
  noticeSeen: () => Promise<void>
}

export const useAiProfile = create<State>((set, getState) => ({
  profile: null, error: null, loading: false, mine: [], noticeDone: false,
  load: async () => {
    set({ loading: true })
    try { set({ profile: await get<AiProfile>('/me/ai-profile'), error: null }) } catch (e) { set({ error: e instanceof ApiError ? e : new ApiError(String(e), 0) }) } finally { set({ loading: false }) }
  },
  // Máy chủ trả { knowledge_level, pending, requests: [...] }
  loadMine: async () => { try { const r = await get<{ requests?: AccessRequest[] }>('/knowledge-access/requests/mine'); set({ mine: r?.requests ?? [] }) } catch { /* không có danh sách thì vẫn xin cấp được */ } },
  savePrefs: async (p) => {
    const cur = getState().profile
    if (!cur) return
    const prefs = { ...cur.prefs, ...p }
    set({ profile: { ...cur, prefs } })
    try { await put('/me/ai-prefs', prefs) } catch (e) { set({ profile: cur }); throw e }
  },
  requestLevel: async (level, reason) => {
    try { await post('/knowledge-access/requests', { requested_level: level, reason: reason?.trim() || undefined }) } finally { await getState().loadMine() }
  },
  noticeSeen: async () => {
    set({ noticeDone: true })
    try { await post('/me/flow-notice-seen') } catch { /* lần đăng nhập sau sẽ hỏi lại */ }
  },
}))

/** Yêu cầu đang chờ của người này, nếu có. */
export const pendingOf = (mine: AccessRequest[]) => mine.find((r) => r.status === 'pending') ?? null

// Đổi tài khoản trên cùng máy: không giữ hồ sơ của người trước
useAuth.subscribe((s, prev) => { if (s.user?.id !== prev.user?.id) useAiProfile.setState({ profile: null, error: null, mine: [], noticeDone: false }) })
