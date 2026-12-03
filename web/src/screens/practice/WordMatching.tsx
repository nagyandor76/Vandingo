import { Box } from '@mui/material'
import type { Side, WordMatchingTile, WordMatchingView } from '../../practice/practice.ts'
import Tile from './Tile.tsx'
import { toneOf } from './tone.ts'

/** The title above a word-matching Block, and what to do in it, as it is scored by itself once every word is paired. */
export const wordMatchingTitle = 'Párosítsd össze!'
export const wordMatchingHint = 'Koppints egy szóra, majd a párjára.'

/**
 * A word-matching Block: the English words on the left, their meanings shuffled on the right, in rows of one each.
 * Two taps make a pair, starting on either side; tapping a paired item takes its pair apart.
 * Once scored, each pair turns green or red; an unpaired item (time ran out) is red.
 */
export default function WordMatching({ view, onTap }: { view: WordMatchingView; onTap: (side: Side, index: number) => void }) {
  // The n-th word and the n-th meaning share a grid row, so a tile that wraps to more lines makes its neighbour
  // as tall and the rows below stay side by side.
  const tile = (side: Side, { text, index, pair, selected, mark }: WordMatchingTile, row: number) => (
    <Box key={`${side}-${index}`} sx={{ display: 'grid', gridColumn: side === 'word' ? 1 : 2, gridRow: row + 1 }}>
      <Tile text={text} number={pair} tone={toneOf(mark)} selected={selected} onClick={() => onTap(side, index)} />
    </Box>
  )

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}>
      {view.words.map((word, row) => tile('word', word, row))}
      {view.meanings.map((meaning, row) => tile('meaning', meaning, row))}
    </Box>
  )
}
