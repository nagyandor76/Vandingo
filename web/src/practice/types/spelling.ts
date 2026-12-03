// Spelling: one word per Block, spelled from letter and digit tiles, scored by itself once every letter is placed and read aloud
// only then, as hearing it earlier would give its answer away.

import { speechOf, type BlockOf, type Entry, type QuestionTypeRules } from './rules.ts'

export interface SpellingEntry extends Entry {
  /** For each letter of the word in turn, the index of the tile placed there, if any. */
  placed?: (number | undefined)[]
  /** The letters (by their place in the word) holding a tile, in the order the tiles were placed. */
  placingOrder?: number[]
}

export interface SpellingBlock extends BlockOf<'spelling', SpellingEntry> {
  /** The lower-case letters and digits on the tiles, in the order they are shown: the word's own and two extras. */
  tiles: string[]
}

/** One place in the answer line of a spelling word: a character given in advance, or a letter to place. */
export type SpellingSlot =
  | { given: string }
  | {
      /** The letter placed here, if any; once scored, a right one in the word's own case. */
      letter?: string
      /** Set once the Block is scored: the right letter is here. */
      correct?: boolean
    }

/** A spelling Block as the Participant sees it. */
export interface SpellingView {
  type: 'spelling'
  meaning: string
  slots: SpellingSlot[]
  tiles: { letter: string; used: boolean }[]
  /** Set once the Block is scored: the word as it is written. */
  correctWord?: string
  /** The word can be heard on request: it is scored and has a reading. */
  hearable: boolean
}

/** How many random letters are dealt among the tiles besides the word's own. */
const extraTiles = 2

/** Everything that has a tile, in the order the tiles stand: the digits, then the Hungarian alphabet (a–z among it). */
const tileOrder = [...'0123456789aábcdeéfghiíjklmnoóöőpqrstuúüűvwxyz']
const digits = tileOrder.slice(0, 10)
const accentedLetters = [...'áéíóöőúüű']
const asciiLetters = tileOrder.filter((tile) => !digits.includes(tile) && !accentedLetters.includes(tile))

/** The characters of a spelling word, an accent typed as a separate combining mark joined to its letter. */
const charactersOf = (text: string) => [...text.normalize('NFC')]

/**
 * Only the digits and the letters of the Hungarian alphabet in a spelling word are spelled, in either case; every
 * other character is given.
 */
const isSpelled = (character: string) => tileOrder.includes(character.toLowerCase())

/** The letters and digits to spell, in lower case. */
const spelledLetters = (text: string) => charactersOf(text).filter(isSpelled).map((letter) => letter.toLowerCase())

/** For each letter of a spelling word in turn, whether the tile placed there shows it; an empty slot is wrong. */
const lettersRight = (entry: SpellingEntry, tiles: string[]) =>
  spelledLetters(entry.question.text).map((letter, i) => {
    const tile = entry.placed?.[i]
    return tile !== undefined && tiles[tile] === letter
  })

/** The spelling Block on screen as the Participant sees it. */
function spellingView(block: SpellingBlock): SpellingView {
  const [entry] = block.questions
  const { question, placed = [] } = entry
  const { tiles } = block
  const rightLetters = lettersRight(entry, tiles)
  let letterIndex = 0
  const slots = charactersOf(question.text).map((character): SpellingSlot => {
    if (!isSpelled(character)) return { given: character }
    const slot = letterIndex++
    const tile = placed[slot]
    const letter = tile === undefined ? undefined : tiles[tile]
    if (!block.closed) return { letter }
    return { letter: rightLetters[slot] ? character : letter, correct: rightLetters[slot] }
  })
  const used = new Set(placed)
  return {
    type: 'spelling',
    meaning: question.answer[0],
    slots,
    tiles: tiles.map((letter, i) => ({ letter, used: used.has(i) })),
    ...(block.closed && { correctWord: charactersOf(question.text).join('') }),
    hearable: block.closed && speechOf(question) !== undefined,
  }
}

/**
 * The extra tiles are drawn from the kinds of character the word has, so they don't give away what kind it lacks: a–z
 * for a word with letters, and the accented Hungarian letters too if it has any; the digits for a word with digits.
 */
function extraTilePool(letters: string[]): string[] {
  const has = (kind: string[]) => letters.some((letter) => kind.includes(letter))
  return [
    ...(has(digits) ? digits : []),
    ...(has(asciiLetters) || has(accentedLetters) ? asciiLetters : []),
    ...(has(accentedLetters) ? accentedLetters : []),
  ]
}

/** Tiles in the order they stand. */
const byTileOrder = (a: string, b: string) => tileOrder.indexOf(a) - tileOrder.indexOf(b)

/**
 * The tiles of a spelling word: one per letter or digit and the extra random ones, digits first, then letters in the
 * order of the Hungarian alphabet, so the same letters stand side by side. The first extra tile falls among the word's
 * own (after its first tile in that order, before its last), so the tiles never show the word in one piece; the others
 * may be any. A word with none of its kind between its first and last tile (`a`, `ab`) gets any extra tiles.
 */
function dealTiles(text: string, random: () => number): string[] {
  const letters = spelledLetters(text)
  const ranks = letters.map((letter) => tileOrder.indexOf(letter))
  const [first, last] = [Math.min(...ranks), Math.max(...ranks)]
  const pool = extraTilePool(letters)
  const between = pool.filter((tile) => tileOrder.indexOf(tile) > first && tileOrder.indexOf(tile) < last)
  const pick = (from: string[]) => from[Math.floor(random() * from.length)]
  const extras = Array.from({ length: extraTiles }, (_, i) => pick(i === 0 && between.length > 0 ? between : pool))
  return [...letters, ...extras].sort(byTileOrder)
}

/** Takes back the tile on one letter of the spelling word, given by the letter's place in the word. */
function takeBackLetter(block: SpellingBlock, placed: (number | undefined)[], letter: number) {
  const [entry] = block.questions
  const placingOrder = (entry.placingOrder ?? []).filter((placedLetter) => placedLetter !== letter)
  return { block: { ...block, questions: [{ ...entry, placed: placed.with(letter, undefined), placingOrder }] } }
}

export const spelling: QuestionTypeRules<SpellingBlock, SpellingView> = {
  blockSize: 1,
  form: (questions, random) => ({
    type: 'spelling',
    questions: questions.map((question) => ({ question })),
    closed: false,
    tiles: dealTiles(questions[0].text, random),
  }),
  readOnceScored: ({ questions: [entry] }) => speechOf(entry.question),
  /**
   * `place`: places a tile, given by its index, in the first empty letter slot; a used tile is ignored.
   * `takeBackLast`: takes the last placed letter back to its tile.
   * `takeBack`: takes back the letter placed at a place in the answer line, counting given characters too; an empty
   * or given place is ignored.
   */
  act(block, action) {
    const [entry] = block.questions
    if (action.verb === 'place') {
      const { tile } = action
      const placed = entry.placed ?? spelledLetters(entry.question.text).map(() => undefined)
      const slot = placed.indexOf(undefined)
      const onScreen = Number.isInteger(tile) && tile >= 0 && tile < block.tiles.length
      if (slot < 0 || !onScreen || placed.includes(tile)) return undefined
      const placingOrder = [...(entry.placingOrder ?? []), slot]
      return { block: { ...block, questions: [{ ...entry, placed: placed.with(slot, tile), placingOrder }] }, close: true }
    }
    if (action.verb === 'takeBackLast') {
      const last = entry.placingOrder?.at(-1)
      return last === undefined || !entry.placed ? undefined : takeBackLetter(block, entry.placed, last)
    }
    if (action.verb === 'takeBack') {
      const characters = charactersOf(entry.question.text)
      if (!isSpelled(characters[action.place] ?? '')) return undefined
      const letter = characters.slice(0, action.place).filter(isSpelled).length
      return entry.placed?.[letter] === undefined ? undefined : takeBackLetter(block, entry.placed, letter)
    }
    return undefined
  },
  closesByHand: false,
  /** Only once every letter slot of the word holds a tile; `placed` has one entry per letter once a tile is placed. */
  closable: ({ questions: [{ placed }] }) => placed !== undefined && !placed.includes(undefined),
  /** Right only with every letter right. */
  score: (block) => ({
    ...block,
    questions: block.questions.map((entry) => ({ ...entry, correct: lettersRight(entry, block.tiles).every(Boolean) })),
  }),
  view: spellingView,
}
