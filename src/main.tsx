import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from '@/shared/auth/AuthProvider'
import { ToastProvider } from '@/shared/chrome/Toast'
import { getToken, warmApi } from '@/shared/api/client'
import { preloadPath } from '@/routes'
import '@/shared/theme/theme'
import { registerServiceWorker } from '@/shared/pwa/pwa'

registerServiceWorker()

// Before React renders anything: fetch this URL's code in parallel rather
// than layout-then-page, and — for someone not signed in, who has made no
// API call yet — wake the API while they read the landing or sign-in page.
// A signed-in visit wakes it with its own first requests a moment later.
preloadPath(window.location.pathname)
if (!getToken()) warmApi()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
