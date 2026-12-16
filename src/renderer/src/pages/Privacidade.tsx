// Privacidade e dados (LGPD): o que o app guarda, o que sai do computador e como exercer os direitos do titular.
import { useState } from 'react'
import { DatabaseBackup, ExternalLink, FolderOpen, HardDrive, Trash2, UserX, WifiOff } from 'lucide-react'
import { Button, Card, Dialog } from '@renderer/components/ui'
import { OrbIcon, ShieldIcon } from '@renderer/components/RuneIcons'
import { useToast } from '@renderer/components/Toast'

export const PRIVACY_UPDATED = '16/12/2026'
const ISSUES = 'https://github.com/Talsview/Rune_Project_Learn/issues'

/** Para onde o app se conecta, quando e o que vai junto (mantenha igual ao código: src/main). */
const CONNECTIONS: { who: string; when: string; what: string }[] = [
  {
    who: 'RuneScape Wiki (preços, guias, receitas e nomes)',
    when: 'Ao abrir o app e de hora em hora, ou quando você atualiza',
    what: 'Só o pedido dos dados públicos do jogo. Nada seu vai junto.'
  },
  {
    who: 'Recordes oficiais do RuneScape (Jagex)',
    when: 'Só quando você clica em “Importar do jogo”, em Minha conta',
    what: 'O nome do personagem, para buscar os níveis públicos dele.'
  },
  {
    who: 'Hugging Face (modelos de IA)',
    when: 'Só quando você baixa um modelo de IA',
    what: 'O pedido do arquivo do modelo. Depois de baixado, a IA funciona sem internet.'
  },
  {
    who: 'GitHub (aviso de versão nova)',
    when: 'Ao abrir o app e quando você clica em “Verificar atualizações”',
    what: 'Só a pergunta “qual é a versão mais nova?”.'
  }
]

export function Privacidade() {
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const [models, setModels] = useState(false)
  const [wiping, setWiping] = useState(false)

  const backup = async () => {
    try {
      const path = await window.rpl.data.backup()
      if (path) toast('Cópia salva. Guarde esse arquivo onde quiser.', { type: 'ok' })
    } catch {
      toast('Não consegui salvar a cópia. Tente outra pasta.', { type: 'err' })
    }
  }
  const wipe = async () => {
    setWiping(true)
    try {
      await window.rpl.data.wipe({ models })
    } catch {
      setWiping(false)
      toast('Não consegui apagar agora. Feche o app e tente de novo.', { type: 'err' })
    }
  }

  return (
    <div className="page info-page">
      <Card>
        <div className="author">
          <span className="author-badge">
            <ShieldIcon size={32} aria-hidden="true" />
          </span>
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2>Seus dados ficam com você</h2>
            <p className="muted small" style={{ margin: 0 }}>
              Explicação de acordo com a LGPD (Lei 13.709/2018) · atualizada em {PRIVACY_UPDATED}
            </p>
          </div>
        </div>
        <p className="info-lead" style={{ marginTop: 14 }}>
          O RuneProjectLearn não tem conta, login, anúncios nem rastreamento. Tudo o que você registra fica
          guardado só neste computador. Ninguém, nem quem criou o app, tem acesso a esses dados.
        </p>
      </Card>

      <div className="info-points">
        <div className="info-point">
          <HardDrive size={22} aria-hidden="true" />
          <b>Guardado no seu PC</b>
          <p>Registros, farms, perfil e preferências ficam num arquivo na pasta do app.</p>
        </div>
        <div className="info-point">
          <OrbIcon size={22} aria-hidden="true" />
          <b>IA sem nuvem</b>
          <p>O assistente roda no seu computador. Suas perguntas não são enviadas a ninguém.</p>
        </div>
        <div className="info-point">
          <UserX size={22} aria-hidden="true" />
          <b>Sem senha do jogo</b>
          <p>O app nunca pede login do RuneScape e não lê o jogo nem a sua tela.</p>
        </div>
        <div className="info-point">
          <WifiOff size={22} aria-hidden="true" />
          <b>Funciona offline</b>
          <p>Sem internet, o app usa os últimos preços salvos e avisa de quando eles são.</p>
        </div>
      </div>

      <Card title="O que o app guarda neste computador">
        <ul className="info-list">
          <li>
            <b>Suas atividades e farms</b>: o que você registrou (itens, quantidades, tempo, lucro).
          </li>
          <li>
            <b>Minha conta</b>: o nome do personagem, se a conta é de membro e os níveis.
          </li>
          <li>
            <b>Preferências</b>: tema, tamanho do texto e configurações do assistente.
          </li>
          <li>
            <b>Cópia dos dados públicos</b>: preços, guias e receitas da RuneScape Wiki, para funcionar sem
            internet.
          </li>
          <li>
            <b>Exemplos aprovados</b> (só se você deixar ligado): perguntas e farms aceitos no assistente,
            para treinar o modelo do app.
          </li>
          <li>
            <b>Modelos de IA</b> (só se você baixar): arquivos grandes na pasta “modelos”.
          </li>
        </ul>
      </Card>

      <Card title="O que sai do seu computador">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Para onde</th>
                <th scope="col">Quando</th>
                <th scope="col">O que vai junto</th>
              </tr>
            </thead>
            <tbody>
              {CONNECTIONS.map((c) => (
                <tr key={c.who}>
                  <td>
                    <b>{c.who}</b>
                  </td>
                  <td>{c.when}</td>
                  <td>{c.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          Como acontece com qualquer site, esses serviços veem o endereço de internet (IP) do seu computador.
          O app não envia seus registros, farms nem conversas com a IA para lugar nenhum.
        </p>
      </Card>

      <Card title="Seus direitos">
        <div className="rights">
          <div className="right-row">
            <div>
              <b>Ver os seus dados</b>
              <p className="muted small">Abra a pasta onde o app guarda tudo.</p>
            </div>
            <Button icon={FolderOpen} onClick={() => void window.rpl.openDataFolder()}>
              Abrir pasta
            </Button>
          </div>
          <div className="right-row">
            <div>
              <b>Levar os seus dados</b>
              <p className="muted small">
                Salve uma cópia completa para guardar ou passar para outro computador.
              </p>
            </div>
            <Button icon={DatabaseBackup} onClick={() => void backup()}>
              Salvar cópia
            </Button>
          </div>
          <div className="right-row">
            <div>
              <b>Corrigir</b>
              <p className="muted small">
                Edite ou exclua qualquer registro, farm ou nível nas telas Registros, Farms e Minha conta.
              </p>
            </div>
          </div>
          <div className="right-row">
            <div>
              <b>Apagar tudo</b>
              <p className="muted small">
                Remove registros, farms, perfil e preferências deste computador e reinicia o app do zero.
              </p>
            </div>
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>
              Apagar meus dados
            </Button>
          </div>
          <div className="right-row">
            <div>
              <b>Dúvidas</b>
              <p className="muted small">Escreva para quem criou o app pela página do projeto no GitHub.</p>
            </div>
            <Button variant="ghost" icon={ExternalLink} onClick={() => void window.rpl.openLink(ISSUES)}>
              Falar no GitHub
            </Button>
          </div>
        </div>
      </Card>

      <Dialog
        open={confirm}
        title="Apagar todos os seus dados?"
        onClose={() => !wiping && setConfirm(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)} disabled={wiping}>
              Cancelar
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => void wipe()} disabled={wiping}>
              {wiping ? 'Apagando…' : 'Apagar e reiniciar'}
            </Button>
          </>
        }
      >
        <p>
          Seus registros, farms, perfil e preferências serão apagados deste computador. Isso não pode ser
          desfeito. Se quiser guardar uma cópia antes, use <b>Salvar cópia</b>.
        </p>
        <label className="check-field" style={{ marginTop: 0, whiteSpace: 'normal' }}>
          <input type="checkbox" checked={models} onChange={(e) => setModels(e.target.checked)} />
          Apagar também os modelos de IA baixados (liberam alguns GB)
        </label>
      </Dialog>
    </div>
  )
}
