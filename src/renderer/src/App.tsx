import { useCallback, useEffect, useRef, useState } from 'react'
import { Keyboard, Maximize2, Minimize2, Plus } from 'lucide-react'
import { PAGES, pageById, type PageId } from './routes'
import { BrandMark } from './components/Brand'
import { Button, Dialog } from './components/ui'
import { Assistente } from './pages/Assistente'
import { Mercado } from './pages/Mercado'
import { MarketStatus } from './components/MarketParts'
import { Farms } from './pages/Farms'
import { Painel } from './pages/Painel'
import { useBossAlerts } from './components/Boss'
import { Registros } from './pages/Registros'
import { useRunActions } from './lib/runs'
import { Configuracoes } from './pages/Configuracoes'
import { Conta } from './pages/Conta'
import { useSettings } from './lib/settings'
import { useToast } from './components/Toast'
import { Privacidade } from './pages/Privacidade'
import { Sobre } from './pages/Sobre'

const VIEWS: Record<PageId, () => React.JSX.Element> = {
  painel: Painel,
  mercado: Mercado,
  farms: Farms,
  registros: Registros,
  assistente: Assistente,
  conta: Conta,
  configuracoes: Configuracoes,
  privacidade: Privacidade,
  sobre: Sobre
}

const fromHash = (): PageId => pageById(location.hash.slice(1)).id

export default function App() {
  const [page, setPage] = useState<PageId>(fromHash)
  const [help, setHelp] = useState(false)
  const { openNew } = useRunActions()
  const { settings } = useSettings()
  useBossAlerts()
  const mainRef = useRef<HTMLElement>(null)
  const def = pageById(page)
  const View = VIEWS[page]

  const go = useCallback((id: PageId) => {
    location.hash = id
  }, [])

  // tela cheia (F11 ou botão no topo)
  const [full, setFull] = useState(false)
  const fullRef = useRef(false)
  useEffect(() => {
    fullRef.current = full
  }, [full])
  useEffect(() => {
    if (!window.rpl) return
    void window.rpl.isFullscreen().then(setFull)
    return window.rpl.onFullscreen(setFull)
  }, [])

  // versão nova no GitHub: aviso discreto com link para o Release
  const toast = useToast()
  useEffect(
    () =>
      window.rpl?.onUpdate((u) =>
        toast(`Versão ${u.latest} disponível (você está na ${u.current}).`, {
          type: 'ok',
          timeout: 20_000,
          action: 'Baixar',
          onAction: () => u.url && void window.rpl.openLink(u.url)
        })
      ),
    [toast]
  )

  // a navegação usa o hash, então voltar/avançar e atalhos ficam consistentes
  useEffect(() => {
    const onHash = () => setPage(fromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // ao trocar de tela, título da janela e foco no conteúdo (leitores de tela anunciam a mudança)
  useEffect(() => {
    document.title = `${def.label} · RuneProjectLearn`
    mainRef.current?.focus({ preventScroll: true })
    mainRef.current?.scrollTo({ top: 0 })
  }, [def])

  // atalhos globais (IHC: flexibilidade e eficiência)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault()
        setHelp(true)
        return
      }
      if (e.key === 'F11') {
        e.preventDefault()
        void window.rpl?.toggleFullscreen()
        return
      }
      // Esc sai da tela cheia quando não há janela de diálogo aberta
      if (e.key === 'Escape' && fullRef.current && !document.querySelector('dialog[open]')) {
        void window.rpl?.toggleFullscreen(false)
        return
      }
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) openNew()
        return
      }
      if (e.ctrlKey && !e.altKey && !e.shiftKey) {
        const p = PAGES.find((x) => x.shortcut === e.key)
        if (p) {
          e.preventDefault()
          go(p.id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, openNew])

  return (
    <>
      <a className="skip" href="#conteudo" onClick={(e) => (e.preventDefault(), mainRef.current?.focus())}>
        Pular para o conteúdo
      </a>
      <div className="app">
        <aside className="side" aria-label="Navegação principal">
          <div className="brand">
            <BrandMark />
            <div>
              <b>RuneProjectLearn</b>
              <span>{settings.profile.name || 'RuneScape 3'}</span>
            </div>
          </div>
          <nav className="nav">
            {PAGES.filter((p) => !p.footer).map((p) => (
              <div key={p.id}>
                {p.id === 'conta' && <div className="nav-sep" role="separator" />}
                <button
                  className="nav-btn"
                  aria-current={p.id === page ? 'page' : undefined}
                  onClick={() => go(p.id)}
                  title={`${p.label} (Ctrl+${p.shortcut})`}
                  aria-label={p.label}
                >
                  <p.icon size={20} aria-hidden="true" />
                  <span className="nav-label">{p.label}</span>
                  <kbd aria-hidden="true">Ctrl {p.shortcut}</kbd>
                </button>
              </div>
            ))}
          </nav>
          <div className="side-foot">
            <nav className="nav-foot" aria-label="Informações">
              {PAGES.filter((p) => p.footer).map((p) => (
                <button
                  key={p.id}
                  className="nav-btn"
                  aria-current={p.id === page ? 'page' : undefined}
                  onClick={() => go(p.id)}
                  title={`${p.label} (Ctrl+${p.shortcut})`}
                  aria-label={p.label}
                >
                  <p.icon size={18} aria-hidden="true" />
                  <span className="nav-label">{p.label}</span>
                </button>
              ))}
            </nav>
            <Button
              variant="ghost"
              size="sm"
              icon={Keyboard}
              onClick={() => setHelp(true)}
              title="Atalhos (F1)"
              aria-label="Atalhos de teclado (F1)"
            >
              <span className="btn-label">Atalhos (F1)</span>
            </Button>
          </div>
        </aside>

        <div className="body">
          <header className="top">
            <div>
              <h1>{def.label}</h1>
              <p className="sub">{def.subtitle}</p>
            </div>
            <div className="top-actions">
              <MarketStatus />
              <Button
                variant="ghost"
                iconOnly
                icon={full ? Minimize2 : Maximize2}
                label={full ? 'Sair da tela cheia (F11)' : 'Tela cheia (F11)'}
                onClick={() => void window.rpl?.toggleFullscreen()}
              />
              <Button variant="primary" icon={Plus} onClick={() => openNew()} title="Nova atividade (Ctrl+N)">
                Nova atividade
              </Button>
            </div>
          </header>
          <main id="conteudo" ref={mainRef} tabIndex={-1}>
            <View />
          </main>
        </div>
      </div>

      <Dialog
        open={help}
        title="Atalhos de teclado"
        onClose={() => setHelp(false)}
        footer={
          <Button variant="primary" onClick={() => setHelp(false)}>
            Entendi
          </Button>
        }
      >
        <table className="shortcuts">
          <tbody>
            {PAGES.map((p) => (
              <tr key={p.id}>
                <td>Ir para {p.label}</td>
                <td>
                  <kbd>Ctrl</kbd> + <kbd>{p.shortcut}</kbd>
                </td>
              </tr>
            ))}
            <tr>
              <td>Salvar o farm aberto</td>
              <td>
                <kbd>Ctrl</kbd> + <kbd>S</kbd>
              </td>
            </tr>
            <tr>
              <td>Nova atividade</td>
              <td>
                <kbd>Ctrl</kbd> + <kbd>N</kbd>
              </td>
            </tr>
            <tr>
              <td>Tela cheia (liga e desliga)</td>
              <td>
                <kbd>F11</kbd>
              </td>
            </tr>
            <tr>
              <td>Mostrar esta ajuda</td>
              <td>
                <kbd>F1</kbd>
              </td>
            </tr>
            <tr>
              <td>Fechar janelas e diálogos</td>
              <td>
                <kbd>Esc</kbd>
              </td>
            </tr>
          </tbody>
        </table>
      </Dialog>
    </>
  )
}
