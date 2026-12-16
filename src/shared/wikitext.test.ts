import { describe, expect, it } from 'vitest'
import { cleanWikiText } from './wikitext'

describe('limpeza de texto da wiki', () => {
  it('tira links e negrito', () => {
    expect(cleanWikiText('Stringing [[shortbow]]s')).toBe('Stringing shortbows')
    expect(cleanWikiText('Killing [[Abyssal demon|abyssal demons]]')).toBe('Killing abyssal demons')
    expect(cleanWikiText("'''Bold''' <span>x</span>")).toBe('Bold x')
    expect(cleanWikiText('Pontas de Bronze')).toBe('Pontas de Bronze')
  })
})
