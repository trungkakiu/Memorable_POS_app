import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/inter/wght.css'
import './styles/tailwind.css'
import './styles/main.scss'
import App from './App'
import { bootstrapAuth } from './store/auth'
import { installWebShim } from './lib/webShim'
import { ErrorBoundary } from './components/ErrorBoundary'

installWebShim()

bootstrapAuth().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode><ErrorBoundary><App /></ErrorBoundary></React.StrictMode>,
  )
})
