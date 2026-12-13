import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import App from './App'
import { SettingsProvider } from './lib/settings'
import { ToastProvider } from './components/Toast'
import { RunDialogProvider } from './lib/runs'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <ToastProvider>
        <RunDialogProvider>
          <App />
        </RunDialogProvider>
      </ToastProvider>
    </SettingsProvider>
  </StrictMode>
)
