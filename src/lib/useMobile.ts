import { useEffect, useState } from 'react'

const Q = '(max-width: 600px)'
/** Điện thoại (rộng tối đa 600px): các khối quản trị gọn lại; máy tính giữ nguyên. */
export function useMobile(): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(Q).matches)
  useEffect(() => {
    if (!window.matchMedia) return
    const mq = window.matchMedia(Q)
    const h = () => setM(mq.matches)
    h()
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return m
}
