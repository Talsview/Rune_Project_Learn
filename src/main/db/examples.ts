// Exemplos aprovados do assistente (pedido → farm aceito pelo usuário). Só são gravados se o usuário ligar a opção.
// Servem de base para, no futuro, treinar um modelo próprio do app. Ficam só neste computador.
import { getDb } from './index'
import { newId } from '../../shared/farms'

export function saveExample(question: string, answer: string, model: string): void {
  getDb()
    .prepare('INSERT INTO ai_examples (id, question, answer, model, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(
      newId(),
      question.slice(0, 8000),
      answer.slice(0, 60_000),
      model.slice(0, 120),
      new Date().toISOString()
    )
}

export function countExamples(): number {
  return (getDb().prepare('SELECT COUNT(*) AS n FROM ai_examples').get() as { n: number }).n
}

export function clearExamples(): void {
  getDb().exec('DELETE FROM ai_examples')
}

/** Um exemplo por linha no formato de conversa usado para treinar modelos (JSONL). */
export function examplesJsonl(): string {
  const rows = getDb()
    .prepare('SELECT question, answer, model, created_at FROM ai_examples ORDER BY created_at')
    .all() as unknown as { question: string; answer: string; model: string; created_at: string }[]
  return rows
    .map((r) =>
      JSON.stringify({
        messages: [
          { role: 'user', content: r.question },
          { role: 'assistant', content: '```rplfarm\n' + r.answer + '\n```' }
        ],
        meta: { model: r.model, createdAt: r.created_at }
      })
    )
    .join('\n')
}

/** Exemplos aprovados com a resposta já no formato final (bloco rplfarm). */
export function approvedExamples(): { question: string; answer: string }[] {
  const rows = getDb()
    .prepare('SELECT question, answer FROM ai_examples ORDER BY created_at')
    .all() as unknown as {
    question: string
    answer: string
  }[]
  return rows.map((r) => ({ question: r.question, answer: '```rplfarm\n' + r.answer + '\n```' }))
}
