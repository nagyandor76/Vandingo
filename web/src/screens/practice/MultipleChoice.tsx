import { Stack } from '@mui/material'
import type { MultipleChoiceView } from '../../practice/practice.ts'
import QuestionHeader from './QuestionHeader.tsx'
import Tile from './Tile.tsx'
import { toneOf } from './tone.ts'

/** The title above a multiple-choice Block. */
export const multipleChoiceTitle = 'Válaszd ki a helyeseket!'

/**
 * A multiple-choice Block: the question and its options in a column. A tap chooses an option or lets go of it;
 * a chosen one carries a ✓. „Kész” scores the Block. Once scored, a right answer chosen turns green, a wrong option
 * chosen or a right answer missed turns red, and the rest fade; the ✓ stays, telling a wrong choice from a miss.
 * Each option takes the full width; a long one wraps into a taller tile. 🔊 reads the question again
 * if it has a reading.
 */
export default function MultipleChoice({ view, onToggle, onReadAloud }: {
  view: MultipleChoiceView
  onToggle: (option: number) => void
  onReadAloud: () => void
}) {
  return (
    <Stack spacing={1.25}>
      <QuestionHeader text={view.text} hearable={view.hearable} onReadAloud={onReadAloud} />
      {view.options.map((option, i) => (
        <Tile
          key={i}
          text={option.text}
          tone={toneOf(option.mark)}
          selected={option.chosen && !option.mark}
          checked={option.chosen}
          faded={option.faded}
          onClick={() => onToggle(i)}
        />
      ))}
    </Stack>
  )
}
