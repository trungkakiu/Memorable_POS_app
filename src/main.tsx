import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/inter/wght.css'
import './styles/tailwind.css'
import './styles/main.scss'
import App from './App'
import { bootstrapAuth, useAuth } from './store/auth'
import { bindThemeUser, initTheme } from './lib/theme'
import { installWebShim } from './lib/webShim'
import { ErrorBoundary } from './components/ErrorBoundary'

installWebShim()
initTheme()
useAuth.subscribe((s, p) => { if (s.user?.id !== p.user?.id) bindThemeUser(s.user?.id) })

bootstrapAuth().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode><ErrorBoundary><App /></ErrorBoundary></React.StrictMode>,
  )
})
