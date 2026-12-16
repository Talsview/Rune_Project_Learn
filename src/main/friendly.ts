// Mensagens para o usuário: erros técnicos (do sistema, do banco, de programação) viram uma frase simples.
// O erro original vai para o console, para quem estiver depurando.

const RULES: [RegExp, string][] = [
  [
    /EACCES|EPERM|permission denied|operation not permitted/i,
    'O Windows não deixou o app usar esse arquivo ou pasta. Escolha outra pasta ou feche o programa que está usando o arquivo.'
  ],
  [/ENOSPC|no space left/i, 'O disco está cheio. Libere espaço e tente de novo.'],
  [/ENOENT|no such file/i, 'Não encontrei esse arquivo. Ele pode ter sido movido ou apagado.'],
  [
    /SQLITE|database|constraint failed|no such table/i,
    'Não consegui ler ou gravar os seus dados agora. Feche e abra o app de novo; nada foi apagado.'
  ],
  [/EBUSY|resource busy|locked/i, 'O arquivo está em uso por outro programa. Feche-o e tente de novo.'],
  [
    /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|network/i,
    'Sem internet agora, ou o site está fora do ar.'
  ],
  [
    /Unexpected token|JSON|is not valid JSON/i,
    'Recebi dados num formato que o app não entendeu. Tente de novo mais tarde.'
  ],
  [
    /Cannot read properties|is not a function|is not defined|undefined|null|TypeError|ReferenceError/i,
    'Algo deu errado aqui dentro do app. Tente de novo; se continuar, conte na página do projeto no GitHub.'
  ]
]

/** Devolve a mensagem que o usuário vê. Mensagens já escritas para o usuário passam sem mudança. */
export function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  if (!msg.trim()) return 'Algo deu errado. Tente de novo.'
  for (const [re, text] of RULES) {
    if (re.test(msg)) {
      console.error('[erro]', err)
      return text
    }
  }
  return msg
}
