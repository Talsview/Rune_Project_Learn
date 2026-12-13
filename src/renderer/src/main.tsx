import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import App from './App'
import { SettingsProvider } from './lib/settings'
import { ToastProvider } from './components/Toast'
import { RunDialogProvider } from './lib/runs'
import { MarketProvider } from './lib/market'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <ToastProvider>
        <MarketProvider>
          <RunDialogProvider>
            <App />
          </RunDialogProvider>
        </MarketProvider>
      </ToastProvider>
    </SettingsProvider>
  </StrictMode>
)
