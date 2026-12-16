// Tipos compartilhados entre o processo principal, o preload e a interface.
import type { Run, RunFilter, RunInput } from './runs'
import type { Farm } from './farms'
import type { GuideStatus, GuideSummary, MarketState, PricePoint } from './market'
import type { GuideRow } from './mmg'
import type { DiscoveryDTO, ItemHit } from './recipes'
import type { SkillPlan } from './skillplan'
import type { PriceMode } from './market'

export interface CatalogStatus {
  recipes: { count: number; updatedAt: string | null; error: string | null; running: boolean }
  names: {
    count: number
    updatedAt: string | null
    error: string | null
    running: boolean
    /** Andamento da coleta (0–100) enquanto roda. */
    progress?: number | null
  }
}
import { DEFAULT_BOSS, type BossConfig } from './boss'
import {
  DEFAULT_ASSISTANT,
  DEFAULT_PROFILE,
  type AssistantSettings,
  type ChatReply,
  type ChatRequest,
  type AiStatus,
  type EvalProgress,
  type ChatProgress,
  type PlayerProfile,
  type PullProgress,
  type Recommendation
} from './assistant'

export type ThemeChoice = 'system' | 'dark' | 'light'
export type FontSize = 'normal' | 'large'

export const REFRESH_OPTIONS = [0, 5, 10, 30, 60] as const
export type RefreshMinutes = (typeof REFRESH_OPTIONS)[number]

export interface Settings {
  theme: ThemeChoice
  fontSize: FontSize
  /** Intervalo de atualização automática dos preços (0 = desligado). */
  priceRefreshMin: RefreshMinutes
  /** Boss sazonal do evento. */
  boss: BossConfig
  /** Assistente (provedor, modelo, privacidade). */
  assistant: AssistantSettings
  /** Perfil do jogador: membro e níveis (usado nas recomendações e pela IA). */
  profile: PlayerProfile
  /** Idioma dos nomes de itens: português, inglês ou os dois. */
  itemNames: ItemNameMode
  /** Preço usado nas contas: Rápido (compra/venda imediata) ou Paciente. */
  priceMode: PriceMode
}

export const ITEM_NAME_MODES = ['pt', 'en', 'both'] as const
export type ItemNameMode = (typeof ITEM_NAME_MODES)[number]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  fontSize: 'normal',
  priceRefreshMin: 10,
  boss: DEFAULT_BOSS,
  assistant: DEFAULT_ASSISTANT,
  profile: DEFAULT_PROFILE,
  itemNames: 'both',
  priceMode: 'fast'
}

export interface AppInfo {
  version: string
  dataPath: string
  dbPath: string
  electron: string
}

/** Resposta padrão de toda chamada IPC: nunca lança erro do outro lado da ponte. */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** API exposta para a interface em `window.rpl`. */
export interface RplApi {
  info(): Promise<AppInfo>
  /** Confere se há versão nova no GitHub. */
  checkUpdate(): Promise<UpdateInfo>
  /** Liga/desliga a tela cheia (sem argumento: alterna). Devolve o estado novo. */
  toggleFullscreen(on?: boolean): Promise<boolean>
  isFullscreen(): Promise<boolean>
  onFullscreen(cb: (on: boolean) => void): () => void
  /** Aviso automático de versão nova (uma vez por abertura). */
  onUpdate(cb: (u: UpdateInfo) => void): () => void
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  openDataFolder(): Promise<void>
  openLink(url: string): Promise<void>

  runs: {
    list(filter?: RunFilter): Promise<Run[]>
    create(input: RunInput): Promise<Run>
    update(id: string, input: RunInput): Promise<Run>
    /** Exclusão reversível: pode ser desfeita com restore() até o app fechar. */
    remove(id: string): Promise<void>
    restore(id: string): Promise<void>
    titles(): Promise<string[]>
    exportCsv(): Promise<string | null>
  }

  farms: {
    list(): Promise<Farm[]>
    save(farm: Farm): Promise<Farm>
    remove(id: string): Promise<void>
    restore(id: string): Promise<void>
    /** Salva o farm como arquivo .rplfarm. Devolve o caminho ou null se cancelou. */
    exportFile(id: string): Promise<string | null>
    /** Abre um .rplfarm e cria um farm novo com ele. Devolve o farm ou null se cancelou. */
    importFile(): Promise<Farm | null>
  }

  market: {
    state(): Promise<MarketState>
    refresh(): Promise<MarketState>
    addWatch(name: string, label: string): Promise<MarketState>
    removeWatch(name: string): Promise<MarketState>
    history(name: string): Promise<PricePoint[]>
    search(q: string): Promise<string[]>
    /** Avisa quando os preços mudam ou começam/terminam de atualizar. Devolve a função para parar de ouvir. */
    onUpdated(cb: () => void): () => void
  }

  catalog: {
    status(): Promise<CatalogStatus>
    syncRecipes(): Promise<CatalogStatus>
    syncNames(): Promise<CatalogStatus>
    /** Busca itens em português ou inglês. */
    search(q: string): Promise<ItemHit[]>
    /** Pares [inglês, português] conhecidos. */
    names(): Promise<[string, string][]>
    /** Caminhos possíveis a partir de um item, com os preços de agora. */
    discover(
      start: string,
      buy: boolean,
      opts?: { showLocked?: boolean; gatherRate?: number; skill?: string }
    ): Promise<DiscoveryDTO>
    /** Habilidades com receitas (para o Descobrir por habilidade). */
    skills(): Promise<{ skill: string; recipes: number }[]>
    /** Melhores itens base de uma habilidade para o nível do jogador. */
    /** O que farmar com a habilidade: guias da wiki (com preços de agora) e receitas. */
    bySkill(skill: string, buy: boolean): Promise<SkillPlan>
    onUpdated(cb: () => void): () => void
  }

  profile: {
    /** Níveis do personagem pelos Recordes oficiais do RS3 (só o nome; sem senha). */
    importFromGame(name: string): Promise<{
      levels: Record<string, number>
      totalLevel: number | null
      totalXp: number | null
    }>
  }

  guides: {
    status(): Promise<GuideStatus>
    sync(): Promise<GuideStatus>
    list(q?: string): Promise<GuideSummary[]>
    get(key: string): Promise<GuideRow>
    onUpdated(cb: () => void): () => void
  }

  assistant: {
    /** A IA está pronta? Modelo baixado? Ollama aberto? */
    status(): Promise<AiStatus>
    /** Começa a baixar o modelo escolhido (o progresso chega por onPull). */
    pull(model: string): Promise<boolean>
    cancelPull(): Promise<void>
    /** Escolhe um arquivo .gguf do computador (ex.: o modelo treinado). */
    pickModelFile(): Promise<string | null>
    /** Libera a memória do modelo do app. */
    unload(): Promise<void>
    /** Compara os modelos do app baixados nas perguntas de prova (progresso por onCompare). */
    compare(count: number): Promise<boolean>
    cancelCompare(): Promise<void>
    onCompare(cb: (p: EvalProgress) => void): () => void
    onPull(cb: (p: PullProgress) => void): () => void
    /** Etapas e texto parcial enquanto o assistente responde. */
    onChatProgress(cb: (p: ChatProgress) => void): () => void
    chat(req: ChatRequest): Promise<ChatReply>
    cancel(id: string): Promise<void>
    recommend(opts: { query?: string; onlyEligible?: boolean }): Promise<Recommendation[]>
    saveExample(question: string, farmJson: string, model: string): Promise<number>
    examplesCount(): Promise<number>
    /** Exporta os exemplos aprovados como .jsonl. Devolve o caminho ou null se cancelou. */
    exportExamples(): Promise<string | null>
    clearExamples(): Promise<number>
    /** Gera os dados de treino (wiki em português e inglês) e o caderno do Colab numa pasta. */
    exportDataset(): Promise<{
      dir: string
      train: number
      test: number
      summary: Record<string, number>
    } | null>
  }

  data: {
    /** Salva uma cópia do banco onde o usuário escolher. Devolve o caminho ou null se cancelou. */
    backup(): Promise<string | null>
    /** Apaga os dados do app neste computador (e os modelos de IA, se pedir) e reinicia o app. */
    wipe(opts: { models: boolean }): Promise<boolean>
  }
}

/** Versão nova do app no GitHub. */
export interface UpdateInfo {
  current: string
  latest: string | null
  newer: boolean
  url: string | null
  notes: string
  /** Link direto do instalador (.exe), se o Release tiver. */
  installer: string | null
}
