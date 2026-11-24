import { Stack } from '@mui/material'
import type { Side, WordMatchingTile, WordMatchingView } from '../../practice/practice.ts'
import Tile from './Tile.tsx'
import { toneOf } from './tone.ts'

/** The title above a word-matching Block, and what to do in it, as it is scored by itself once every word is paired. */
export const wordMatchingTitle = 'Párosítsd össze!'
export const wordMatchingHint = 'Koppints egy szóra, majd a párjára.'

/**
 * A word-matching Block: the English words on the left, their meanings shuffled on the right.
 * Two taps make a pair, starting on either side; tapping a paired item takes its pair apart.
 * Once scored, each pair turns green or red; an unpaired item (time ran out) is red.
 */
export default function WordMatching({ view, onTap }: { view: WordMatchingView; onTap: (side: Side, index: number) => void }) {
  const tile = (side: Side, { text, index, pair, selected, mark }: WordMatchingTile) => (
    <Tile
      key={`${side}-${index}`}
      text={text}
      number={pair}
      tone={toneOf(mark)}
      selected={selected}
      onClick={() => onTap(side, index)}
    />
  )

  return (
    <Stack direction="row" spacing={1.25}>
      <Stack spacing={1.25} sx={{ flex: 1, minWidth: 0 }}>
        {view.words.map((word) => tile('word', word))}
      </Stack>
      <Stack spacing={1.25} sx={{ flex: 1, minWidth: 0 }}>
        {view.meanings.map((meaning) => tile('meaning', meaning))}
      </Stack>
    </Stack>
  )
}
