import { useCallback, useEffect, useState } from 'react'
import {
  Monitor,
  Moon,
  Sun,
  FolderOpen,
  ExternalLink,
  DatabaseBackup,
  BookOpen,
  Bot,
  Ban,
  RefreshCw,
  Trash2,
  FileDown
} from 'lucide-react'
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
import { KeySetup, usageText } from '@renderer/components/AssistantParts'
import { useAssistant } from '@renderer/lib/assistant'
import type { AiModel, AiProvider } from '@shared/assistant'
import type { CatalogStatus, ItemNameMode } from '@shared/types'

export function Configuracoes() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [guides, setGuides] = useState<GuideStatus | null>(null)
  const [catalog, setCatalog] = useState<CatalogStatus | null>(null)

  useEffect(() => {
    if (!window.rpl) return
    const load = () =>
      window.rpl.catalog
        .status()
        .then(setCatalog)
        .catch(() => {})
    void load()
    return window.rpl.catalog.onUpdated(() => void load())
  }, [])

  const syncCatalog = async (what: 'recipes' | 'names') => {
    const s =
      what === 'recipes' ? await window.rpl.catalog.syncRecipes() : await window.rpl.catalog.syncNames()
    setCatalog(s)
    const part = s[what]
    if (part.error) toast('Não consegui atualizar: ' + part.error, { type: 'err', timeout: 9000 })
    else
      toast(
        what === 'recipes'
          ? `${part.count} receitas atualizadas.`
          : `${part.count} nomes em português atualizados.`,
        { type: 'ok' }
      )
  }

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
        <div className="settings-row">
          <div>
            <b>Nomes dos itens</b>
            <p className="muted small" style={{ margin: 0 }}>
              A busca sempre aceita os dois idiomas. Item sem tradução aparece em inglês.
            </p>
          </div>
          <Segmented<ItemNameMode>
            label="Idioma dos nomes dos itens"
            value={settings.itemNames}
            onChange={(itemNames) => update({ itemNames })}
            options={[
              { value: 'pt', label: 'Português' },
              { value: 'en', label: 'Inglês' },
              { value: 'both', label: 'Os dois' }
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
        <div className="settings-row">
          <div>
            <b>Receitas de produção</b>
            <p className="muted small" style={{ margin: 0 }}>
              {catalog?.recipes.count
                ? `${catalog.recipes.count.toLocaleString('pt-BR')} receitas · atualizadas ${timeAgo(catalog.recipes.updatedAt)} (toda semana). Usadas no “Descobrir o que vale a pena”.`
                : 'Ainda não baixadas. O app baixa sozinho ao abrir, se houver internet.'}
              {catalog?.recipes.error && (
                <span className="field-error"> Último erro: {catalog.recipes.error}</span>
              )}
            </p>
          </div>
          <Button
            icon={BookOpen}
            onClick={() => void syncCatalog('recipes')}
            disabled={catalog?.recipes.running}
          >
            {catalog?.recipes.running ? 'Baixando…' : catalog?.recipes.count ? 'Atualizar' : 'Baixar'}
          </Button>
        </div>
        <div className="settings-row">
          <div>
            <b>Nomes em português</b>
            <p className="muted small" style={{ margin: 0 }}>
              {catalog?.names.count
                ? `${catalog.names.count.toLocaleString('pt-BR')} nomes · atualizados ${timeAgo(catalog.names.updatedAt)} (todo mês). Vêm da tabela de traduções da RuneScape Wiki: cada item em inglês ligado ao nome do jogo em português, pelo id.`
                : 'Ainda não baixados (leva alguns segundos). Sem eles, os itens aparecem em inglês.'}
              {catalog?.names.running && catalog.names.progress != null && (
                <span> Baixando… {catalog.names.progress}%</span>
              )}
              {catalog?.names.error && (
                <span className="field-error"> Último erro: {catalog.names.error}</span>
              )}
            </p>
          </div>
          <Button icon={BookOpen} onClick={() => void syncCatalog('names')} disabled={catalog?.names.running}>
            {catalog?.names.running
              ? `Baixando… ${catalog.names.progress ?? 0}%`
              : catalog?.names.count
                ? 'Atualizar'
                : 'Baixar'}
          </Button>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          Preços, limites de compra, guias, receitas e nomes em português vêm da{' '}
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

      <AssistantSettingsCard />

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

function AssistantSettingsCard() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const { key, usage, refreshKey } = useAssistant()
  const a = settings.assistant
  const [models, setModels] = useState<AiModel[]>([])
  const [modelsErr, setModelsErr] = useState('')
  const [changing, setChanging] = useState(false)
  const [examples, setExamples] = useState(0)

  const loadModels = useCallback(async (force = false) => {
    try {
      setModels(await window.rpl.assistant.models(force))
      setModelsErr('')
    } catch (e) {
      setModelsErr((e as Error).message)
    }
  }, [])

  useEffect(() => {
    if (a.provider === 'openrouter') void loadModels()
    window.rpl.assistant
      .examplesCount()
      .then(setExamples)
      .catch(() => {})
  }, [a.provider, loadModels])

  const set = (patch: Partial<typeof a>) => void update({ assistant: { ...a, ...patch } })

  const removeKey = async () => {
    await window.rpl.assistant.clearKey()
    await refreshKey()
    toast('Chave apagada deste computador.', { type: 'ok' })
  }

  const exportEx = async () => {
    try {
      const path = await window.rpl.assistant.exportExamples()
      if (path) toast('Exemplos salvos em: ' + path, { type: 'ok', timeout: 7000 })
    } catch (e) {
      toast('Não consegui exportar: ' + (e as Error).message, { type: 'err' })
    }
  }

  const free = models.filter((m) => m.free)
  const current = a.model && !free.some((m) => m.id === a.model) ? [{ id: a.model, name: a.model }] : []

  return (
    <Card title="Assistente">
      <div className="settings-row">
        <div>
          <b>Inteligência artificial</b>
          <p className="muted small" style={{ margin: 0 }}>
            “Nenhuma” deixa só as recomendações calculadas pelo app, sem enviar nada para a internet.
          </p>
        </div>
        <Segmented<AiProvider>
          label="Provedor de IA"
          value={a.provider}
          onChange={(provider) => set({ provider })}
          options={[
            { value: 'openrouter', label: 'OpenRouter (grátis)', icon: Bot },
            { value: 'none', label: 'Nenhuma', icon: Ban }
          ]}
        />
      </div>

      {a.provider === 'openrouter' && (
        <>
          <div className="settings-row">
            <div>
              <b>Chave do OpenRouter</b>
              <p className="muted small" style={{ margin: 0 }}>
                {key?.hasKey
                  ? `${key.masked} · criptografada pelo Windows${usageText(usage) ? ' · ' + usageText(usage) : ''}`
                  : 'Nenhuma chave neste computador.'}
                {key && !key.canEncrypt && (
                  <span className="field-error">
                    {' '}
                    O Windows não liberou a criptografia; a chave não pode ser salva.
                  </span>
                )}
              </p>
            </div>
            {key?.hasKey && !changing && (
              <div className="row-actions">
                <Button onClick={() => setChanging(true)}>Trocar</Button>
                <Button variant="ghost" icon={Trash2} onClick={removeKey}>
                  Apagar
                </Button>
              </div>
            )}
          </div>
          {(!key?.hasKey || changing) && (
            <div style={{ marginBottom: 12 }}>
              <KeySetup compact={!!key?.hasKey} />
              {changing && (
                <Button variant="ghost" size="sm" onClick={() => setChanging(false)}>
                  Cancelar troca
                </Button>
              )}
            </div>
          )}

          <div className="settings-row">
            <div>
              <b>Modelo</b>
              <p className="muted small" style={{ margin: 0 }}>
                Só aparecem modelos gratuitos (a lista muda com o tempo). “Automático” escolhe um bom para
                você.
                {modelsErr && <span className="field-error"> {modelsErr}</span>}
              </p>
            </div>
            <div className="row-actions">
              <select
                aria-label="Modelo de IA"
                value={a.model}
                onChange={(e) => set({ model: e.target.value })}
                style={{ maxWidth: 300 }}
              >
                <option value="">Automático</option>
                {[...current, ...free].map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name.replace(/\s*\(free\)$/i, '')}
                  </option>
                ))}
              </select>
              <Button
                variant="ghost"
                iconOnly
                icon={RefreshCw}
                label="Atualizar lista de modelos"
                onClick={() => void loadModels(true)}
              />
            </div>
          </div>

          <div className="settings-row">
            <div>
              <b>Enviar resumo dos registros</b>
              <p className="muted small" style={{ margin: 0 }}>
                Manda à IA um resumo dos últimos 30 dias (atividades e lucro) para respostas mais certeiras.
              </p>
            </div>
            <label className="check-field" style={{ marginTop: 0 }}>
              <input
                type="checkbox"
                checked={a.includeRuns}
                onChange={(e) => set({ includeRuns: e.target.checked })}
              />
              Enviar
            </label>
          </div>

          <div className="settings-row">
            <div>
              <b>Guardar exemplos aprovados</b>
              <p className="muted small" style={{ margin: 0 }}>
                Quando você cria um farm sugerido pela IA, o pedido e o farm ficam guardados neste computador.
                No futuro, servem para treinar um modelo próprio do app. {examples} exemplo(s) guardado(s).
              </p>
            </div>
            <div className="row-actions">
              <label className="check-field" style={{ marginTop: 0 }}>
                <input
                  type="checkbox"
                  checked={a.saveExamples}
                  onChange={(e) => set({ saveExamples: e.target.checked })}
                />
                Guardar
              </label>
              <Button variant="ghost" icon={FileDown} onClick={exportEx} disabled={!examples}>
                Exportar
              </Button>
            </div>
          </div>
        </>
      )}
    </Card>
  )
}
