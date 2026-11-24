import { Stack } from '@mui/material'
import type { OrderedView } from '../../practice/practice.ts'
import QuestionHeader from './QuestionHeader.tsx'
import Tile from './Tile.tsx'
import { toneOf } from './tone.ts'

/** The title above an ordered Block. */
export const orderedTitle = 'Tedd sorba!'

/**
 * An ordered Block: the question, the chosen items on top with their number in the order built, then the rest.
 * A tap on an item gives it the next number and moves it up; a tap on a chosen one takes it back to its place,
 * the ones after it moving up. „Kész” scores the Block. Once scored, a right item in its right place turns green;
 * a chosen wrong item turns red; a right item in another place or missed turns red with its right number beside it;
 * the rest fade. Long items wrap, and the page scrolls above the footer. 🔊 reads the question again if it has a reading.
 */
export default function Ordered({ view, onToggle, onReadAloud }: {
  view: OrderedView
  onToggle: (item: number) => void
  onReadAloud: () => void
}) {
  return (
    <Stack spacing={1.25}>
      <QuestionHeader text={view.text} hearable={view.hearable} onReadAloud={onReadAloud} />
      {view.items.map((item, i) => (
        <Tile
          key={item.text}
          text={item.text}
          number={item.position}
          tone={toneOf(item.mark)}
          selected={false}
          faded={item.faded}
          rightPosition={item.rightPosition}
          onClick={() => onToggle(i)}
        />
      ))}
    </Stack>
  )
}
