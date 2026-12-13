import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import App from './App'
import { SettingsProvider } from './lib/settings'
import { ToastProvider } from './components/Toast'
import { RunDialogProvider } from './lib/runs'
import { MarketProvider } from './lib/market'
import { AssistantProvider } from './lib/assistant'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <ToastProvider>
        <MarketProvider>
          <RunDialogProvider>
            <AssistantProvider>
              <App />
            </AssistantProvider>
          </RunDialogProvider>
        </MarketProvider>
      </ToastProvider>
    </SettingsProvider>
  </StrictMode>
)
