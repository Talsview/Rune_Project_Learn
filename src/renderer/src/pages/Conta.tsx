// Minha conta: nome do personagem, tipo de conta e níveis.
// Os níveis podem vir dos Recordes oficiais do RS3 (só pelo nome, sem senha) ou ser digitados.
import { useEffect, useRef, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { RS3_SKILLS, RSN_RE, type PlayerProfile } from '@shared/assistant'
import { combatLevel } from '@shared/skillplan'
import { Button, Card, Segmented } from '@renderer/components/ui'
import { useToast } from '@renderer/components/Toast'
import { useSettings } from '@renderer/lib/settings'
import { timeAgo } from '@renderer/lib/market'

const STALE_MS = 6 * 3_600_000

export function Conta() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const profile = settings.profile
  const [nick, setNick] = useState(profile.name)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const autoTried = useRef(false)

  // os campos acompanham o perfil salvo (ex.: depois de importar)
  useEffect(() => {
    setDraft(Object.fromEntries(Object.entries(profile.levels).map(([k, v]) => [k, String(v)])))
  }, [profile.levels])
  useEffect(() => setNick(profile.name), [profile.name])

  const save = (patch: Partial<PlayerProfile>) => void update({ profile: { ...profile, ...patch } })

  const importNow = async (name: string, silent = false) => {
    const n = name.trim()
    if (!RSN_RE.test(n)) {
      setErr('Digite o nome do personagem como no jogo (até 12 letras, números, espaço, - ou _).')
      return
    }
    setErr('')
    setBusy(true)
    try {
      const r = await window.rpl.profile.importFromGame(n)
      const count = Object.keys(r.levels).length
      save({ name: n, levels: { ...profile.levels, ...r.levels }, importedAt: new Date().toISOString() })
      if (!silent)
        toast(
          `${count} habilidades importadas de ${n}${r.totalLevel ? ` (nível total ${r.totalLevel})` : ''}.`,
          {
            type: 'ok'
          }
        )
    } catch (e) {
      const m = (e as Error).message
      if (!silent) setErr(m)
    } finally {
      setBusy(false)
    }
  }

  // ao abrir, atualiza sozinho se a última importação tem mais de 6 horas
  useEffect(() => {
    if (autoTried.current || !profile.name) return
    autoTried.current = true
    const at = profile.importedAt ? Date.parse(profile.importedAt) : 0
    if (Date.now() - at > STALE_MS) void importNow(profile.name, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.name])

  const commitLevels = (next: Record<string, string>) => {
    const levels: PlayerProfile['levels'] = {}
    for (const s of RS3_SKILLS) {
      const v = Math.floor(Number(next[s.id]))
      if (next[s.id] && Number.isFinite(v) && v >= 1) levels[s.id] = Math.min(v, s.max)
    }
    save({ levels })
  }

  const total = RS3_SKILLS.reduce((sum, s) => sum + (profile.levels[s.id] ?? 0), 0)
  const combat = combatLevel(profile.levels)

  return (
    <div className="page conta-page">
      <Card title="Personagem">
        <form
          className="conta-import"
          onSubmit={(e) => {
            e.preventDefault()
            void importNow(nick)
          }}
          noValidate
        >
          <label className="field grow">
            <span className="field-label">Nome no jogo</span>
            <input
              value={nick}
              onChange={(e) => setNick(e.target.value)}
              placeholder="Ex.: Talsview"
              maxLength={12}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!err || undefined}
              aria-describedby="conta-hint"
            />
          </label>
          <Button variant="primary" type="submit" icon={profile.name ? RefreshCw : Download} disabled={busy}>
            {busy
              ? 'Importando…'
              : profile.name && profile.name === nick.trim()
                ? 'Atualizar do jogo'
                : 'Importar do jogo'}
          </Button>
        </form>
        {err && (
          <p className="field-error" role="alert">
            {err}
          </p>
        )}
        <p id="conta-hint" className="muted small" style={{ marginBottom: 0 }}>
          Os níveis vêm dos <b>Recordes oficiais do RuneScape 3</b>, só pelo nome: sem senha e sem login. O
          app atualiza sozinho quando você abre esta tela (no máximo a cada 6 horas). Habilidades sem posição
          nos Recordes ficam como você digitou.
          {profile.importedAt && <> Última importação: {timeAgo(profile.importedAt)}.</>}
        </p>
      </Card>

      <Card title="Tipo de conta">
        <div className="settings-row">
          <p className="muted small" style={{ margin: 0 }}>
            Os Recordes não dizem se a conta é de membro. Conta grátis só recebe métodos e receitas para não
            membros.
          </p>
          <Segmented<'m' | 'f'>
            label="Tipo de conta"
            value={profile.members ? 'm' : 'f'}
            onChange={(v) => save({ members: v === 'm' })}
            options={[
              { value: 'm', label: 'Membro' },
              { value: 'f', label: 'Grátis' }
            ]}
          />
        </div>
      </Card>

      <Card
        title="Níveis"
        actions={
          <span className="muted small num">
            Nível total {total}
            {combat !== null && ` · combate ${combat}`}
          </span>
        }
      >
        <p className="muted small" style={{ marginTop: 0 }}>
          Na mesma ordem do painel de habilidades do jogo. Dá para corrigir à mão; deixe em branco o que não
          quiser informar. Ficam só no seu computador e servem para o Descobrir, as recomendações e a IA.
        </p>
        <div className="skills-grid">
          {RS3_SKILLS.map((s) => (
            <label
              key={s.id}
              className={'skill-field' + (s.members && !profile.members ? ' members-only' : '')}
              title={s.members && !profile.members ? 'Habilidade só para membros' : undefined}
            >
              <span>
                {s.pt}
                {s.members && !profile.members && <span className="muted small"> · membros</span>}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={s.max}
                value={draft[s.id] ?? ''}
                placeholder="—"
                onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                onBlur={() => commitLevels(draft)}
              />
            </label>
          ))}
        </div>
      </Card>
    </div>
  )
}
