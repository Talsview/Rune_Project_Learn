import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun, FolderOpen, ExternalLink, DatabaseBackup } from 'lucide-react'
import type { AppInfo, FontSize, ThemeChoice } from '@shared/types'
import { Button, Card, Segmented } from '@renderer/components/ui'
import { useSettings } from '@renderer/lib/settings'
import { useToast } from '@renderer/components/Toast'

export function Configuracoes() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const [info, setInfo] = useState<AppInfo | null>(null)

  useEffect(() => {
    window.rpl
      ?.info()
      .then(setInfo)
      .catch(() => {})
  }, [])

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
