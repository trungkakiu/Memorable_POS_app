// Kho tri thức chia module: kiểu dữ liệu dùng chung (máy chủ: /knowledge-modules, xem docs/knowledge-modules.md bên máy chủ)
import type { Scope } from './scope'

export type ModuleKind = 'procedure' | 'policy' | 'spec' | 'faq' | 'concept' | 'other'

export const KIND_LABEL: Record<ModuleKind, string> = {
  procedure: 'Quy trình', policy: 'Quy định', spec: 'Thông số', faq: 'Hỏi đáp', concept: 'Khái niệm', other: 'Khác',
}

export interface KMemory { summary: string; glossary: { term: string; meaning: string }[]; faq: { q: string; a: string }[] }
export interface KCollection { id: number; name: string; description: string | null; status: 'active' | 'proposed'; origin: 'ai' | 'manual'; space_id: number | null; modules: number; memory: KMemory | null; memory_at: string | null
  scope: Scope | null; card: { keywords: string[]; samples: string[]; module_count: number } | null }
export interface KCollections { collections: KCollection[]; uncategorized: number; total_modules: number; scopes?: Record<Scope, { collections: number; modules: number }> }

export interface KSource {
  item_id: number | null; title: string; type: string; tier: string | null; tier_label: string | null; attachment_id: number | null
  heading_path: string | null; page_start: number | null; page_end: number | null; outdated: boolean
  filename?: string | null; passages?: { heading_path: string | null; page: number | null; text: string }[]
}

export interface KModule {
  id: number; title: string; summary: string | null; kind: ModuleKind; kind_label: string; collection_id: number | null; space_id?: number | null; scope?: Scope | null; tags: string[]
  status: 'active' | 'hidden' | 'pending'; origin: 'ai' | 'manual' | 'expert'; edited: boolean; confidence: number | null; source: KSource; content?: string
  uses: number; helpful: number; unhelpful: number; trust: number; flag: 'review' | 'contradiction' | 'stale' | null; flag_note: string | null; verified: boolean
  collection?: { id: number; name: string; description: string | null } | null
}

export interface KItemModules {
  item_id: number; eligible: boolean
  run: { status: 'done' | 'partial' | 'failed' | 'skipped'; modules: number; note: string | null; ran_at: string; outdated: boolean } | null
  modules: KModule[]
}
