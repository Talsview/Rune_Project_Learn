// Limpa marcação da wiki que às vezes vem nos nomes dos guias: "Stringing [[shortbow]]s" → "Stringing shortbows".
export function cleanWikiText(text: string): string {
  return text
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
