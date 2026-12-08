// Ngữ cảnh nhỏ: ô trích dẫn [n] trong chữ có mở được đoạn gốc tại chỗ không (chỉ có trong câu trả lời của trợ lý)
import { createContext, useContext } from 'react'

export type CiteApi = { openCite: (id: number) => void; openSources: () => void }
export const CiteCtx = createContext<CiteApi | null>(null)
export const useCite = () => useContext(CiteCtx)
