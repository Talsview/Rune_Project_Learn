// Topo do Painel: boas-vindas com a cena da marca e os dois caminhos principais do app.
import { Plus } from 'lucide-react'
import { Button } from './ui'
import { HeroScene } from './Brand'
import { PickaxeIcon } from './RuneIcons'
import { useSettings } from '@renderer/lib/settings'
import { useRunActions } from '@renderer/lib/runs'

export function Hero() {
  const { settings } = useSettings()
  const { openNew } = useRunActions()
  const p = settings.profile
  const levels = Object.values(p.levels ?? {})
  const total = levels.reduce((a, b) => a + b, 0)
  return (
    <section className="hero" aria-labelledby="hero-title">
      <HeroScene />
      <div className="hero-text">
        <h2 id="hero-title">{p.name ? `Bem-vindo de volta, ${p.name}` : 'Bem-vindo ao RuneProjectLearn'}</h2>
        <p>
          {total > 0
            ? `Nível total ${total.toLocaleString('pt-BR')} · ${p.members ? 'conta de membro' : 'conta grátis'}`
            : 'Acompanhe sua jornada e descubra o que dá mais lucro no seu nível.'}
        </p>
        <div className="hero-actions">
          <Button variant="primary" icon={Plus} onClick={() => openNew()}>
            Nova atividade
          </Button>
          <Button icon={PickaxeIcon} onClick={() => (location.hash = 'farms')}>
            Descobrir o que vale a pena
          </Button>
        </div>
      </div>
    </section>
  )
}
