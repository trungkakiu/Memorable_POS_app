import { create } from 'zustand'

export interface ToastAction { label: string; onClick: () => void }
export interface ToastItem { id: number; kind: 'info' | 'error' | 'success' | 'warn'; text: string; action?: ToastAction }
interface ConfirmState { title: string; message: string; danger?: boolean; okText?: string; resolve: (v: boolean) => void }

export interface PromptOpts { title: string; label?: string; placeholder?: string; defaultValue?: string; okText?: string; minLength?: number; maxLength?: number }
interface PromptState extends PromptOpts { resolve: (v: string | null) => void }

interface UiState {
  prompt: PromptState | null
  askText: (o: PromptOpts) => Promise<string | null>
  closePrompt: (v: string | null) => void
  toasts: ToastItem[]
  confirm: ConfirmState | null
  toast: (text: string, kind?: ToastItem['kind'], opts?: { action?: ToastAction; ms?: number }) => void
  dismiss: (id: number) => void
  ask: (title: string, message: string, opts?: { danger?: boolean; okText?: string }) => Promise<boolean>
  closeConfirm: (v: boolean) => void
}

let seq = 1
export const useUi = create<UiState>((set, get) => ({
  toasts: [],
  confirm: null,
  prompt: null,
  askText: (o) => new Promise((resolve) => set({ prompt: { ...o, resolve } })),
  closePrompt: (v) => { get().prompt?.resolve(v); set({ prompt: null }) },
  toast: (text, kind = 'info', opts) => {
    const id = seq++
    set((s) => ({ toasts: [...s.toasts, { id, kind, text, action: opts?.action }] }))
    setTimeout(() => get().dismiss(id), opts?.ms ?? (kind === 'error' ? 6000 : 3200))
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  ask: (title, message, opts) => new Promise((resolve) => set({ confirm: { title, message, resolve, ...opts } })),
  closeConfirm: (v) => { get().confirm?.resolve(v); set({ confirm: null }) },
}))

export const toast = {
  info: (t: string) => useUi.getState().toast(t, 'info'),
  ok: (t: string) => useUi.getState().toast(t, 'success'),
  /** Thông báo có nút hành động (vd "Hoàn tác"), giữ lâu hơn để kịp bấm. */
  withAction: (t: string, action: ToastAction, ms = 12000) => useUi.getState().toast(t, 'success', { action, ms }),
  warn: (t: string) => useUi.getState().toast(t, 'warn'),
  error: (t: unknown) => useUi.getState().toast(t instanceof Error ? t.message : String(t), 'error'),
}
export const confirmDialog = (title: string, message: string, opts?: { danger?: boolean; okText?: string }) =>
  useUi.getState().ask(title, message, opts)
/** Hộp nhập chữ của ứng dụng (thay window.prompt). Trả về chữ đã nhập (đã cắt khoảng trắng) hoặc null nếu bấm Hủy / Esc. */
export const promptDialog = (o: PromptOpts) => useUi.getState().askText(o)
