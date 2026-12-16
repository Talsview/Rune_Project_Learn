import { useEffect, useState } from 'react'
import {
  Monitor,
  Moon,
  Sun,
  FolderOpen,
  ExternalLink,
  DatabaseBackup,
  BookOpen,
  Bot,
  Scale,
  Cpu,
  Ban,
  Download,
  RefreshCw,
  FileDown
} from 'lucide-react'
import {
  REFRESH_OPTIONS,
  type AppInfo,
  type UpdateInfo,
  type FontSize,
  type RefreshMinutes,
  type ThemeChoice
} from '@shared/types'
import type { GuideStatus } from '@shared/market'
import { timeAgo } from '@renderer/lib/market'
import { Button, Card, Segmented } from '@renderer/components/ui'
import { useSettings } from '@renderer/lib/settings'
import { useToast } from '@renderer/components/Toast'
import { PullBar, sizeText } from '@renderer/components/AssistantParts'
import { useAssistant } from '@renderer/lib/assistant'
import {
  DEFAULT_LOCAL_MODEL,
  LOCAL_MODELS,
  type AiDevice,
  type AiProvider,
  type EvalProgress
} from '@shared/assistant'
import type { CatalogStatus, ItemNameMode } from '@shared/types'

export function Configuracoes() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [guides, setGuides] = useState<GuideStatus | null>(null)
  const [catalog, setCatalog] = useState<CatalogStatus | null>(null)
  const [upd, setUpd] = useState<UpdateInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const checkUpdate = async () => {
    setChecking(true)
    try {
      setUpd(await window.rpl.checkUpdate())
    } catch (e) {
      toast('Não consegui verificar: ' + (e as Error).message, { type: 'err', timeout: 9000 })
    } finally {
      setChecking(false)
    }
  }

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
              Preços e informações da RuneScape Wiki. Projeto não afiliado à Jagex.{' '}
              <a href="#sobre">Quem criou e por quê</a> · <a href="#privacidade">Privacidade e dados</a>.
              {info && ` · Electron ${info.electron}`}
            </p>
          </div>
          <div className="row-actions">
            <Button icon={RefreshCw} variant="ghost" onClick={() => void checkUpdate()} disabled={checking}>
              {checking ? 'Verificando…' : 'Verificar atualizações'}
            </Button>
            <Button
              variant="ghost"
              icon={ExternalLink}
              onClick={() => window.rpl?.openLink('https://github.com/Talsview/Rune_Project_Learn')}
            >
              GitHub
            </Button>
          </div>
        </div>
        {upd && (
          <p className={upd.newer ? 'good-text small' : 'muted small'} role="status" style={{ margin: 0 }}>
            {upd.newer ? (
              <>
                Versão {upd.latest} disponível.{' '}
                <a
                  href="#"
                  onClick={(e) => (e.preventDefault(), upd.url && void window.rpl.openLink(upd.url))}
                >
                  Baixar o instalador
                </a>
              </>
            ) : (
              `Você está na versão mais nova (${upd.current}).`
            )}
          </p>
        )}
      </Card>
    </div>
  )
}

function AssistantSettingsCard() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const { ai, refreshAi, pull, startPull } = useAssistant()
  const a = settings.assistant
  const [examples, setExamples] = useState(0)
  const [custom, setCustom] = useState('')

  useEffect(() => {
    void refreshAi()
    window.rpl.assistant
      .examplesCount()
      .then(setExamples)
      .catch(() => {})
  }, [a.provider, refreshAi])

  const set = (patch: Partial<typeof a>) => void update({ assistant: { ...a, ...patch } })

  const exportEx = async () => {
    try {
      const path = await window.rpl.assistant.exportExamples()
      if (path) toast('Exemplos salvos em: ' + path, { type: 'ok', timeout: 7000 })
    } catch (e) {
      toast('Não consegui exportar: ' + (e as Error).message, { type: 'err' })
    }
  }

  const installed = ai?.ollama?.models ?? []
  const options = installed.some((m) => m.name === a.model || m.name === a.model + ':latest')
    ? installed
    : [{ name: a.model, sizeBytes: null, params: '', quant: '' }, ...installed]
  const downloading = !!pull && !pull.done

  const [dataset, setDataset] = useState<{ dir: string; train: number; test: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const exportDataset = async () => {
    setExporting(true)
    try {
      const r = await window.rpl.assistant.exportDataset()
      if (r) {
        setDataset(r)
        toast(
          `Dados de treino salvos (${r.train.toLocaleString('pt-BR')} conversas). Veja o LEIA-ME.txt na pasta.`,
          {
            type: 'ok',
            timeout: 8000
          }
        )
      }
    } catch (e) {
      toast('Não consegui gerar os dados: ' + (e as Error).message, { type: 'err' })
    } finally {
      setExporting(false)
    }
  }

  const pickFile = async () => {
    const path = await window.rpl.assistant.pickModelFile()
    if (path) set({ localModel: 'arquivo', localPath: path })
  }

  return (
    <Card title="Assistente">
      <div className="settings-row">
        <div>
          <b>Inteligência artificial</b>
          <p className="muted small" style={{ margin: 0 }}>
            “No app”: o modelo roda dentro do RuneProjectLearn, baixado uma vez. “Ollama”: para quem já usa o
            Ollama. “Nenhuma”: só as recomendações calculadas pelo app. Nada da conversa sai do seu PC.
          </p>
        </div>
        <Segmented<AiProvider>
          label="Onde a IA roda"
          value={a.provider}
          onChange={(provider) => set({ provider })}
          options={[
            { value: 'local', label: 'No app', icon: Cpu },
            { value: 'ollama', label: 'Ollama', icon: Bot },
            { value: 'none', label: 'Nenhuma', icon: Ban }
          ]}
        />
      </div>

      {a.provider === 'local' && (
        <>
          <div className="settings-row">
            <div>
              <b>Modelo</b>
              <p className="muted small" style={{ margin: 0 }}>
                {a.localModel === 'arquivo'
                  ? `Arquivo: ${a.localPath}`
                  : (LOCAL_MODELS.find((m) => m.id === a.localModel)?.note ?? '')}{' '}
                {ai?.provider === 'local' &&
                  (ai.installed
                    ? `· ${a.localModel === 'arquivo' ? 'encontrado' : 'baixado'}${ai.sizeBytes ? ` (${sizeText(ai.sizeBytes)})` : ''}`
                    : a.localModel === 'arquivo'
                      ? '· arquivo não encontrado'
                      : `· ainda não baixado (${ai.downloadGb?.toLocaleString('pt-BR')} GB)`)}
              </p>
              {downloading && <PullBar />}
              {pull?.error && (
                <p className="field-error" role="alert">
                  {pull.error}
                </p>
              )}
            </div>
            <div className="row-actions">
              <select
                aria-label="Modelo do app"
                value={a.localModel}
                onChange={(e) =>
                  e.target.value === 'arquivo' ? void pickFile() : set({ localModel: e.target.value })
                }
                style={{ maxWidth: 260 }}
              >
                {LOCAL_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                <option value="arquivo">
                  {a.localModel === 'arquivo' ? 'Arquivo do computador' : 'Arquivo do computador (.gguf)…'}
                </option>
              </select>
              {a.localModel === 'arquivo' ? (
                <Button variant="ghost" icon={FolderOpen} onClick={() => void pickFile()}>
                  Trocar arquivo
                </Button>
              ) : (
                !ai?.installed &&
                !downloading && (
                  <Button icon={Download} onClick={() => void startPull('')}>
                    Baixar
                  </Button>
                )
              )}
            </div>
          </div>

          <CompareModels />

          <div className="settings-row">
            <div>
              <b>Onde rodar</b>
              <p className="muted small" style={{ margin: 0 }}>
                Placa de vídeo responde mais rápido. “Só processador” é mais lento, mas não disputa a placa
                com o jogo.{ai?.device ? ` Última resposta: ${ai.device}.` : ''}
              </p>
            </div>
            <Segmented<AiDevice>
              label="Onde rodar o modelo"
              value={a.device}
              onChange={(device) => set({ device })}
              options={[
                { value: 'auto', label: 'Placa de vídeo' },
                { value: 'cpu', label: 'Só processador' }
              ]}
            />
          </div>

          <div className="settings-row">
            <div>
              <b>Manter carregado entre perguntas</b>
              <p className="muted small" style={{ margin: 0 }}>
                Desligado (recomendado para quem joga ao mesmo tempo): a memória da placa é liberada logo
                depois de cada resposta, e a pergunta seguinte demora alguns segundos a mais. Ligado: mais
                rápido, libera depois de 5 minutos sem perguntas.
              </p>
            </div>
            <label className="check-field" style={{ marginTop: 0 }}>
              <input
                type="checkbox"
                checked={a.keepLoaded}
                onChange={(e) => set({ keepLoaded: e.target.checked })}
              />
              Manter
            </label>
          </div>
        </>
      )}

      {a.provider === 'ollama' && (
        <>
          <div className="settings-row">
            <div>
              <b>Ollama</b>
              <p className="muted small" style={{ margin: 0 }}>
                {ai?.ollama == null
                  ? 'Conferindo…'
                  : ai.ollama.running
                    ? `Aberto${ai.ollama.version ? ` (versão ${ai.ollama.version})` : ''} · ${installed.length} modelo(s) instalado(s)`
                    : 'Fechado ou não instalado. Abra o app Ollama (ícone perto do relógio) ou instale em ollama.com/download.'}
              </p>
            </div>
            <div className="row-actions">
              {ai?.ollama && !ai.ollama.running && (
                <Button
                  variant="ghost"
                  icon={ExternalLink}
                  onClick={() => void window.rpl.openLink('https://ollama.com/download')}
                >
                  Baixar o Ollama
                </Button>
              )}
              <Button
                variant="ghost"
                iconOnly
                icon={RefreshCw}
                label="Conferir de novo"
                onClick={() => void refreshAi()}
              />
            </div>
          </div>

          <div className="settings-row">
            <div>
              <b>Modelo no Ollama</b>
              <p className="muted small" style={{ margin: 0 }}>
                {DEFAULT_LOCAL_MODEL} é o recomendado para placas de 4 GB.
              </p>
            </div>
            <div className="row-actions">
              <select
                aria-label="Modelo no Ollama"
                value={a.model}
                onChange={(e) => set({ model: e.target.value })}
                style={{ maxWidth: 300 }}
              >
                {options.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                    {m.sizeBytes ? ` · ${sizeText(m.sizeBytes)}` : ' · não instalado'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {ai?.ollama?.running && (
            <div className="settings-row">
              <div>
                <b>Baixar outro modelo no Ollama</b>
                <p className="muted small" style={{ margin: 0 }}>
                  Nome do modelo (ex.: {DEFAULT_LOCAL_MODEL}, qwen3:1.7b). Fica disponível na lista acima.
                </p>
                {downloading && <PullBar />}
                {pull?.error && (
                  <p className="field-error" role="alert">
                    {pull.error}
                  </p>
                )}
              </div>
              <form
                className="row-actions"
                onSubmit={(e) => {
                  e.preventDefault()
                  void startPull(custom.trim() || a.model)
                }}
              >
                <input
                  aria-label="Nome do modelo para baixar"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder={a.model}
                  style={{ maxWidth: 200 }}
                  spellCheck={false}
                />
                <Button type="submit" icon={Download} disabled={downloading}>
                  Baixar
                </Button>
              </form>
            </div>
          )}
        </>
      )}

      {a.provider !== 'none' && (
        <>
          <div className="settings-row">
            <div>
              <b>Enviar resumo dos registros</b>
              <p className="muted small" style={{ margin: 0 }}>
                Dá ao modelo um resumo dos últimos 30 dias (atividades e lucro) para respostas mais certeiras.
                Fica no seu PC.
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

      <div className="settings-row">
        <div>
          <b>Treinar o modelo do app</b>
          <p className="muted small" style={{ margin: 0 }}>
            Gera os dados de treino a partir da RuneScape Wiki em <b>português e inglês</b> (nomes oficiais,
            receitas, guias de dinheiro), dos preços de agora e dos exemplos aprovados, junto com o caderno do
            Google Colab que treina o Gemma 4 E2B. O treino roda grátis no Colab (precisa de uns 8 GB de
            placa).
            {dataset && (
              <span className="good-text">
                {' '}
                {dataset.train.toLocaleString('pt-BR')} conversas de treino e{' '}
                {dataset.test.toLocaleString('pt-BR')} de prova salvas em {dataset.dir}.
              </span>
            )}
          </p>
        </div>
        <Button icon={FileDown} onClick={() => void exportDataset()} disabled={exporting}>
          {exporting ? 'Gerando…' : 'Exportar dados de treino'}
        </Button>
      </div>
    </Card>
  )
}

/** Passa as mesmas perguntas de prova pelos modelos do app baixados e mostra a nota de cada um. */
function CompareModels() {
  const [prog, setProg] = useState<EvalProgress | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => window.rpl.assistant.onCompare(setProg), [])
  const running = !!prog && !prog.finished
  const results = prog?.results ?? []
  const pct = (x: number) => Math.round(x * 100) + '%'
  return (
    <div className="settings-row compare-row">
      <div style={{ flex: 1 }}>
        <b>Comparar modelos</b>
        <p className="muted small" style={{ margin: 0 }}>
          Faz as mesmas 20 perguntas de prova (com os fatos da wiki, como no app) a cada modelo já baixado e
          dá uma nota: quanto dos números e nomes certos apareceu e se ele admite quando não tem os dados.
          Leva alguns minutos e usa a placa de vídeo.
        </p>
        {running && (
          <div className="pull-progress" role="status">
            <progress max={prog.total} value={prog.done} aria-label="Progresso da comparação" />
            <span className="muted small num">
              {prog.model} · pergunta {prog.done + 1} de {prog.total}
            </span>
          </div>
        )}
        {prog?.error && (
          <p className="field-error" role="alert">
            {prog.error}
          </p>
        )}
        {results.length > 0 && (
          <div className="table-wrap" style={{ marginTop: 8 }}>
            <table className="data num">
              <thead>
                <tr>
                  <th scope="col">Modelo</th>
                  <th scope="col">Acertos</th>
                  <th scope="col">Admite quando não sabe</th>
                  <th scope="col">Tempo por resposta</th>
                  <th scope="col">
                    <span className="sr-only">Exemplos</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr
                    key={r.id}
                    className={
                      r === results.reduce((a, b) => (b.score > a.score ? b : a)) && results.length > 1
                        ? 'row-best'
                        : ''
                    }
                  >
                    <td>{r.name}</td>
                    <td>
                      <b>{pct(r.score)}</b>
                    </td>
                    <td>{r.honesty === null ? '—' : pct(r.honesty)}</td>
                    <td>{r.seconds.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s</td>
                    <td>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setOpen(open === r.id ? null : r.id)}
                      >
                        {open === r.id ? 'Esconder exemplos' : 'Ver exemplos'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {results
              .filter((r) => r.id === open)
              .map((r) => (
                <div key={r.id} className="compare-samples">
                  {r.samples.map((x, i) => (
                    <div key={i} className="compare-sample">
                      <p className="small">
                        <b>Pergunta:</b> {x.question} <span className="muted">· nota {pct(x.score)}</span>
                      </p>
                      <p className="small muted">
                        <b>Esperado:</b> {x.expected}
                      </p>
                      <p className="small">
                        <b>Modelo:</b> {x.answer}
                      </p>
                    </div>
                  ))}
                </div>
              ))}
          </div>
        )}
      </div>
      {running ? (
        <Button variant="ghost" onClick={() => void window.rpl.assistant.cancelCompare()}>
          Parar
        </Button>
      ) : (
        <Button icon={Scale} onClick={() => void window.rpl.assistant.compare(20)}>
          Comparar
        </Button>
      )}
    </div>
  )
}
