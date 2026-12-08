// Tấm trượt: nút Back (Android) đóng tấm thay vì rời trang; nếu tấm nằm trong một hộp (Modal) thì chỉ đóng tấm, hộp vẫn còn.
import { useEffect, useRef } from 'react'
import { markSelfBack, sheetClosed, sheetOpened } from '../../lib/useBackClose'

export function useSheetBack(open: boolean, close: () => void) {
  const cl = useRef(close); cl.current = close
  useEffect(() => {
    if (!open) return
    let popped = false
    sheetOpened()
    window.history.pushState({ ...(window.history.state || {}), rbkSheet: true }, '')
    const onPop = () => { popped = true; cl.current() }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      sheetClosed()
      if (!popped && window.history.state?.rbkSheet) { markSelfBack(); window.history.back() }
    }
  }, [open])
}
