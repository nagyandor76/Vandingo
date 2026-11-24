import { ButtonBase, Typography } from '@mui/material'

/** The question of a multiple-choice or ordered Block, with 🔊 to read it again if it has a reading. */
export default function QuestionHeader({ text, hearable, onReadAloud }: { text: string; hearable: boolean; onReadAloud: () => void }) {
  return (
    <>
      <Typography variant="h3" component="p" sx={{ fontWeight: 500, mb: 0.5, overflowWrap: 'anywhere' }}>
        {text}
      </Typography>
      {hearable && (
        <ButtonBase aria-label="Felolvasás" onClick={onReadAloud} sx={{ width: 44, height: 44, fontSize: 22, borderRadius: 1, alignSelf: 'flex-start' }}>
          🔊
        </ButtonBase>
      )}
    </>
  )
}
