import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/space-grotesk/wght.css'
import './styles/tokens.css'
import './styles/base.css'
import App from './App'
import { SettingsProvider } from './lib/settings'
import { ToastProvider } from './components/Toast'
import { RunDialogProvider } from './lib/runs'
import { MarketProvider } from './lib/market'
import { AssistantProvider } from './lib/assistant'
import { ItemNamesProvider } from './lib/items'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <ToastProvider>
        <MarketProvider>
          <RunDialogProvider>
            <AssistantProvider>
              <ItemNamesProvider>
                <App />
              </ItemNamesProvider>
            </AssistantProvider>
          </RunDialogProvider>
        </MarketProvider>
      </ToastProvider>
    </SettingsProvider>
  </StrictMode>
)
