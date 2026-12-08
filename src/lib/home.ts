// Trang chủ theo người (việc 6): lời chào, câu hỏi gợi ý, "Dành cho bạn", quy trình của xưởng. Lấy từ /home/* (không AI), nhớ đệm trong phiên.
import { useEffect, useState } from 'react'
import { get, post } from './api'
import { useAuth } from '../store/auth'

export interface HomePrompt { id: string; text: string; kind: 'doc' | 'again'; item_id?: number }
export interface HomeStarters { greeting: { call_name: string; address: string; title?: string }; unit: { department: string | null; position: string | null; matched: boolean }; prompts: HomePrompt[] }
export interface ForYouItem { kind: 'required' | 'draft' | 'new' | 'updated'; id: number; title: string; type: string; space: string | null; note: string; at: string | null }

const cache = new Map<string, { at: number; p: Promise<unknown> }>()
const TTL = 60_000
/** Gọi một lần mỗi phút cho mỗi người (đổi tài khoản thì lấy lại). */
function cached<T>(key: string, uid: number | undefined, run: () => Promise<T>): Promise<T> {
  const k = `${uid ?? 0}:${key}`
  const hit = cache.get(k)
  if (hit && Date.now() - hit.at < TTL) return hit.p as Promise<T>
  const p = run().catch((e) => { cache.delete(k); throw e })
  cache.set(k, { at: Date.now(), p })
  return p
}
export const resetHomeCache = () => cache.clear()

function useHomeData<T>(key: string, path: string, query?: Record<string, unknown>, enabled = true) {
  const uid = useAuth((s) => s.user)?.id
  const [data, setData] = useState<T | null>(null)
  useEffect(() => {
    if (!enabled || !uid) return
    let on = true
    cached(key, uid, () => get<T>(path, query)).then((r) => { if (on) setData(r as T) }).catch(() => undefined)
    return () => { on = false }
  }, [uid, enabled]) // eslint-disable-line
  return data
}

export const useHomeStarters = (enabled = true) => useHomeData<HomeStarters>('starters', '/home/starters', { count: 4 }, enabled)
export const useForYou = (enabled = true) => useHomeData<{ items: ForYouItem[]; total: number }>('foryou', '/home/for-you', { limit: 5 }, enabled)
export const useUnitSpaceIds = (enabled = true) => useHomeData<{ space_ids: number[] }>('unitspaces', '/home/unit-spaces', undefined, enabled)

/** Ghi một lượt bấm (chỉ loại sự kiện và mã tài liệu, không nội dung, không dữ liệu cá nhân) để biết gợi ý có ích không. */
export function trackHome(kind: 'suggest_click' | 'foryou_click', itemId?: number) {
  void post('/usage-events', { event_type: kind, ...(itemId ? { item_id: itemId } : {}) }).catch(() => undefined)
}
