import { type RefObject, useLayoutEffect, useRef, useState } from 'react'
import { Box, Button, ButtonBase, Stack, Typography } from '@mui/material'
import type { SpellingView } from '../../practice/practice.ts'

/** The title above a spelling Block, and what to do in it, as it is scored by itself once every letter is placed. */
export const spellingTitle = 'Rakd ki angolul!'
export const spellingHint = 'Koppints a betűkre sorban.'

/** The footer button beside the hint of a spelling Block: takes the last placed letter back. */
export function TakeBackLast({ onTakeBackLast }: { onTakeBackLast: () => void }) {
  return (
    <Button variant="outlined" aria-label="Utolsó betű vissza" sx={{ minWidth: 64, fontSize: 20 }} onClick={onTakeBackLast}>
      ⌫
    </Button>
  )
}

/**
 * A spelling Block: the Hungarian meaning, the answer line with its spaces and punctuation given, and the letter
 * tiles. A tapped tile fills the next empty slot and fades; a tapped letter in the answer line goes back. Once
 * scored, each letter turns green or red, a right one showing the word's own case; a wrong word shows the correct
 * one below. A scored word with a reading can be heard again; before scoring it is never read, as that would give
 * its spelling away.
 */
export default function Spelling({ view: spelling, closed, allCorrect, onPlace, onTakeBack, onReadAloud }: {
  view: SpellingView
  closed: boolean
  allCorrect?: boolean
  onPlace: (tile: number) => void
  onTakeBack: (place: number) => void
  onReadAloud: () => void
}) {
  const answerLine = useRef<HTMLDivElement>(null)
  const width = useWidth(answerLine)
  const words = wordsOf(spelling.slots)
  // The longest word must fit on one line, so the slots shrink for it.
  const longest = Math.max(...words.map((word) => word.length))
  const slotWidth = fitSize(width, longest, slotGap, maxSlotWidth)
  const fontSize = Math.round(slotWidth * 0.8)
  return (
    <Stack spacing={2.5} sx={{ alignItems: 'center', pt: 1 }}>
      <Typography variant="h2" component="p" sx={{ textAlign: 'center' }}>
        {spelling.meaning}
      </Typography>
      <Stack
        ref={answerLine}
        direction="row"
        sx={{ width: '100%', flexWrap: 'wrap', justifyContent: 'center', columnGap: 2, rowGap: 1 }}
        aria-label="Válasz"
      >
        {width > 0 && words.map((word) => (
          // A line breaks only between words, never inside one.
          <Stack key={word[0].place} direction="row" sx={{ gap: `${slotGap}px` }}>
            {word.map(({ slot, place }) => {
              if ('given' in slot) {
                return (
                  <Box key={place} sx={{ display: 'grid', placeItems: 'end center', fontSize, fontWeight: 600 }}>
                    {slot.given}
                  </Box>
                )
              }
              const tone = slot.correct === undefined ? undefined : slot.correct ? 'success.main' : 'error.main'
              return (
                <ButtonBase
                  key={place}
                  onClick={() => onTakeBack(place)}
                  disabled={closed || slot.letter === undefined}
                  aria-label={slot.letter ? `${slot.letter} vissza` : 'üres hely'}
                  sx={{
                    width: slotWidth,
                    height: Math.round(slotWidth * 1.3),
                    display: 'grid',
                    placeItems: 'center',
                    fontSize,
                    fontWeight: 700,
                    borderBottom: 2,
                    borderColor: tone ?? 'text.secondary',
                    color: tone ?? 'text.primary',
                  }}
                >
                  {slot.letter}
                </ButtonBase>
              )
            })}
          </Stack>
        ))}
      </Stack>
      {(spelling.hearable || (spelling.correctWord && !allCorrect)) && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {spelling.correctWord && !allCorrect && (
            <Typography sx={{ fontWeight: 600 }}>
              Helyesen: <Box component="span" sx={{ color: 'success.main' }}>{spelling.correctWord}</Box>
            </Typography>
          )}
          {spelling.hearable && (
            <ButtonBase aria-label="Felolvasás" onClick={onReadAloud} sx={{ width: 44, height: 44, fontSize: 22, borderRadius: 1 }}>
              🔊
            </ButtonBase>
          )}
        </Stack>
      )}
      <LetterTiles tiles={spelling.tiles} closed={closed} onPlace={onPlace} />
    </Stack>
  )
}

/** The widest a letter slot of the answer line grows, and the gap between slots of a word. */
const maxSlotWidth = 28
const slotGap = 4

/** The answer line split into words at its spaces, each slot with its place in the whole line. */
function wordsOf(slots: SpellingView['slots']) {
  const words: { slot: SpellingView['slots'][number]; place: number }[][] = [[]]
  slots.forEach((slot, place) => {
    if ('given' in slot && slot.given === ' ') words.push([])
    else words.at(-1)!.push({ slot, place })
  })
  return words.filter((word) => word.length > 0)
}

/** The widest a letter tile grows, and the gap between tiles. */
const maxTileSize = 64
const tileGap = 6
/** The fewest rows that still leave tiles this big are used; if none does, the most rows, for the biggest tiles. */
const largeTileSize = 56
const maxTileRows = 3

/** How big each of `count` items in a row can be to fill the width with gaps between them, up to a limit. */
const fitSize = (width: number, count: number, gap: number, max: number) =>
  Math.min(max, Math.floor((width - (count - 1) * gap) / count))

/**
 * The letter tiles of a spelling Block, filling the width: in as few rows as keep them large, at most three, and as
 * big as the width allows up to a limit, so a short word gets large tiles in one row.
 */
function LetterTiles({ tiles, closed, onPlace }: {
  tiles: SpellingView['tiles']
  closed: boolean
  onPlace: (tile: number) => void
}) {
  const grid = useRef<HTMLDivElement>(null)
  const width = useWidth(grid)
  const columnsIn = (rows: number) => Math.ceil(tiles.length / rows)
  const fewerRows = Array.from({ length: maxTileRows - 1 }, (_, i) => i + 1)
  const rows = fewerRows.find((r) => fitSize(width, columnsIn(r), tileGap, maxTileSize) >= largeTileSize) ?? maxTileRows
  const columns = columnsIn(rows)
  const size = fitSize(width, columns, tileGap, maxTileSize)

  return (
    <Box
      ref={grid}
      sx={{ width: '100%', display: 'grid', justifyContent: 'center', gap: `${tileGap}px`, gridTemplateColumns: `repeat(${columns}, ${size}px)` }}
    >
      {width > 0 &&
        tiles.map((tile, i) => (
          <ButtonBase
            key={i}
            onClick={() => onPlace(i)}
            disabled={tile.used || closed}
            aria-label={tile.letter}
            sx={{
              width: size,
              height: size,
              borderRadius: 1,
              border: 1.5,
              borderColor: 'divider',
              bgcolor: 'background.paper',
              boxShadow: '0 1px 2px rgba(16,24,40,0.06)',
              fontSize: Math.round(size * 0.45),
              fontWeight: 700,
              opacity: tile.used || closed ? 0.3 : 1,
              transition: 'opacity 120ms',
            }}
          >
            {tile.letter}
          </ButtonBase>
        ))}
    </Box>
  )
}

/**
 * The element's content width in pixels, kept up to date as it resizes; measured before the first paint, so what
 * depends on it never flashes empty.
 */
function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}
