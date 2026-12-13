import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun, FolderOpen, ExternalLink, DatabaseBackup, BookOpen } from 'lucide-react'
import {
  REFRESH_OPTIONS,
  type AppInfo,
  type FontSize,
  type RefreshMinutes,
  type ThemeChoice
} from '@shared/types'
import type { GuideStatus } from '@shared/market'
import { timeAgo } from '@renderer/lib/market'
import { Button, Card, Segmented } from '@renderer/components/ui'
import { useSettings } from '@renderer/lib/settings'
import { useToast } from '@renderer/components/Toast'

export function Configuracoes() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [guides, setGuides] = useState<GuideStatus | null>(null)

  useEffect(() => {
    window.rpl
      ?.info()
      .then(setInfo)
      .catch(() => {})
    if (!window.rpl) return
    const load = () =>
      window.rpl.guides
        .status()
        .then(setGuides)
        .catch(() => {})
    void load()
    return window.rpl.guides.onUpdated(() => void load())
  }, [])

  const syncGuides = async () => {
    const s = await window.rpl.guides.sync()
    setGuides(s)
    if (s.error) toast('Não consegui atualizar os guias: ' + s.error, { type: 'err', timeout: 9000 })
    else toast(`${s.count} guias da wiki atualizados.`, { type: 'ok' })
  }

  const openFolder = () =>
    window.rpl
      ?.openDataFolder()
      .catch((e: Error) => toast('Não consegui abrir a pasta: ' + e.message, { type: 'err' }))

  const backup = async () => {
    try {
      const path = await window.rpl.data.backup()
      if (path) toast('Backup salvo em: ' + path, { type: 'ok', timeout: 7000 })
    } catch (e) {
      toast('Não foi possível salvar o backup: ' + (e as Error).message, { type: 'err' })
    }
  }

  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <Card title="Aparência">
        <div className="settings-row">
          <div>
            <b>Tema</b>
            <p className="muted small" style={{ margin: 0 }}>
              “Sistema” acompanha o modo claro ou escuro do Windows.
            </p>
          </div>
          <Segmented<ThemeChoice>
            label="Tema"
            value={settings.theme}
            onChange={(theme) => update({ theme })}
            options={[
              { value: 'system', label: 'Sistema', icon: Monitor },
              { value: 'dark', label: 'Escuro', icon: Moon },
              { value: 'light', label: 'Claro', icon: Sun }
            ]}
          />
        </div>
        <div className="settings-row">
          <div>
            <b>Tamanho do texto</b>
            <p className="muted small" style={{ margin: 0 }}>
              Texto maior em todas as telas, para ler com mais conforto.
            </p>
          </div>
          <Segmented<FontSize>
            label="Tamanho do texto"
            value={settings.fontSize}
            onChange={(fontSize) => update({ fontSize })}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'large', label: 'Grande' }
            ]}
          />
        </div>
      </Card>

      <Card title="Mercado e RuneScape Wiki">
        <div className="settings-row">
          <div>
            <b>Atualizar preços automaticamente</b>
            <p className="muted small" style={{ margin: 0 }}>
              Busca os preços dos itens acompanhados e dos usados nos farms. A wiki atualiza os preços algumas
              vezes por dia.
            </p>
          </div>
          <Segmented<string>
            label="Intervalo de atualização"
            value={String(settings.priceRefreshMin)}
            onChange={(v) => update({ priceRefreshMin: Number(v) as RefreshMinutes })}
            options={REFRESH_OPTIONS.map((m) => ({
              value: String(m),
              label: m === 0 ? 'Desligado' : `${m} min`
            }))}
          />
        </div>
        <div className="settings-row">
          <div>
            <b>Guias de dinheiro da wiki</b>
            <p className="muted small" style={{ margin: 0 }}>
              {guides?.count
                ? `${guides.count} guias guardados no computador · atualizados ${timeAgo(guides.updatedAt)} (o app atualiza toda semana).`
                : 'Ainda não baixados. Servem para criar farms a partir de guias e, na v0.6, para o assistente.'}
              {guides?.error && <span className="field-error"> Último erro: {guides.error}</span>}
            </p>
          </div>
          <Button icon={BookOpen} onClick={syncGuides} disabled={guides?.running}>
            {guides?.running ? 'Baixando…' : guides?.count ? 'Atualizar guias' : 'Baixar guias'}
          </Button>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          Preços, limites de compra e guias vêm da{' '}
          <a
            href="#"
            onClick={(e) => (e.preventDefault(), void window.rpl.openLink('https://runescape.wiki'))}
          >
            RuneScape Wiki
          </a>
          , cujo conteúdo é publicado sob licença Creative Commons (atribuição). O RuneProjectLearn não é
          afiliado à Jagex nem à wiki.
        </p>
      </Card>

      <Card title="Dados">
        <div className="settings-row">
          <div>
            <b>Backup</b>
            <p className="muted small" style={{ margin: 0 }}>
              Salva uma cópia de todos os seus registros num arquivo .db. Guarde num pendrive ou na nuvem.
            </p>
          </div>
          <Button icon={DatabaseBackup} onClick={backup}>
            Salvar backup
          </Button>
        </div>
        <div className="settings-row">
          <div>
            <b>Pasta de dados</b>
            <p className="muted small num" style={{ margin: 0, overflowWrap: 'anywhere' }}>
              {info?.dataPath ?? '—'}
            </p>
          </div>
          <Button icon={FolderOpen} onClick={openFolder}>
            Abrir pasta
          </Button>
        </div>
      </Card>

      <Card title="Sobre">
        <div className="settings-row">
          <div>
            <b>RuneProjectLearn {info ? 'v' + info.version : ''}</b>
            <p className="muted small" style={{ margin: 0 }}>
              Preços e informações da RuneScape Wiki. Projeto não afiliado à Jagex.
              {info && ` · Electron ${info.electron}`}
            </p>
          </div>
          <Button
            variant="ghost"
            icon={ExternalLink}
            onClick={() => window.rpl?.openLink('https://github.com/Talsview/Rune_Project_Learn')}
          >
            GitHub
          </Button>
        </div>
      </Card>
    </div>
  )
}
