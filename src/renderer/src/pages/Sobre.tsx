// Quem criou e por quê: a história do app, o que ele faz pelo jogador e os créditos.
import { useEffect, useState } from 'react'
import { ExternalLink, MessageSquarePlus } from 'lucide-react'
import { Button, Card } from '@renderer/components/ui'
import { BrandMark } from '@renderer/components/Brand'
import { CoinsIcon, OrbIcon, ScrollIcon, ShieldIcon } from '@renderer/components/RuneIcons'
import type { AppInfo } from '@shared/types'

const REPO = 'https://github.com/Talsview/Rune_Project_Learn'

export function Sobre() {
  const [info, setInfo] = useState<AppInfo | null>(null)
  useEffect(() => {
    window.rpl?.info().then(setInfo)
  }, [])

  return (
    <div className="page info-page">
      <Card>
        <div className="author">
          <span className="author-badge">
            <BrandMark size={40} />
          </span>
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2>Feito por um jogador, para jogadores</h2>
            <p className="muted small" style={{ margin: 0 }}>
              Criado por Davi Alexandre (Talsview) · RuneProjectLearn {info ? 'v' + info.version : ''}
            </p>
          </div>
        </div>
        <div className="info-lead" style={{ marginTop: 14 }}>
          <p>
            Muitos vídeos ensinam a começar no RuneScape com farms simples: cortar lenha, fazer barras, vender
            no Mercado Geral. Funciona. Mas, com o tempo, acompanhar tudo isso só com planilhas foi ficando
            difícil: os preços mudam o tempo todo, os níveis sobem e o que dava lucro ontem deixa de valer a
            pena.
          </p>
          <p style={{ marginBottom: 0 }}>
            O RuneProjectLearn nasceu para resolver isso. A ideia é acompanhar a sua jornada no jogo e
            mostrar, com números de verdade, o quanto você ainda pode melhorar e avançar.
          </p>
        </div>
      </Card>

      <div className="info-points">
        <div className="info-point">
          <CoinsIcon size={22} aria-hidden="true" />
          <b>Mostra o que vale a pena</b>
          <p>Preços reais do Mercado e o que dá mais lucro no seu nível, já com a taxa de venda.</p>
        </div>
        <div className="info-point">
          <ScrollIcon size={22} aria-hidden="true" />
          <b>Guarda a sua jornada</b>
          <p>Cada atividade registrada vira gráfico: lucro, horas jogadas e evolução.</p>
        </div>
        <div className="info-point">
          <OrbIcon size={22} aria-hidden="true" />
          <b>Explica sem complicar</b>
          <p>Um assistente que roda no seu PC e responde com os números do app.</p>
        </div>
        <div className="info-point">
          <ShieldIcon size={22} aria-hidden="true" />
          <b>Gratuito e seu</b>
          <p>Sem anúncios e sem conta. Os dados ficam no seu computador.</p>
        </div>
      </div>

      <Card title="Ajude a melhorar">
        <p style={{ marginTop: 0 }}>
          Achou um erro, tem uma ideia ou quer um método de farm novo? Conte na página do projeto.
        </p>
        <div className="hero-actions">
          <Button
            variant="primary"
            icon={MessageSquarePlus}
            onClick={() => void window.rpl.openLink(REPO + '/issues')}
          >
            Enviar sugestão
          </Button>
          <Button icon={ExternalLink} onClick={() => void window.rpl.openLink(REPO)}>
            Ver no GitHub
          </Button>
        </div>
      </Card>

      <Card title="Créditos">
        <ul className="info-list">
          <li>
            Preços, guias, receitas e nomes em português: <b>RuneScape Wiki</b>, mantida pela comunidade.
          </li>
          <li>
            Modelo de IA: <b>Gemma 4</b>, do Google, rodando com o llama.cpp.
          </li>
          <li>Ícones, marca e ilustrações: desenhados para o RuneProjectLearn.</li>
          <li>RuneScape é marca da Jagex. Este é um projeto de fã, sem ligação com a Jagex.</li>
        </ul>
      </Card>
    </div>
  )
}
