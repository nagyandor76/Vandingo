import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router'
import { Alert, Box, Button, ButtonBase, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import { fetchQuestions, fetchQuizzes, fetchSubjects, saveResult } from '../api.ts'
import { playBlockSound, speak, stopSpeaking } from '../audio.ts'
import {
  createPractice,
  type Practice as PracticeModule,
  type PracticeResult,
  type PracticeSnapshot,
  type SaveStatus,
} from '../practice/practice.ts'
import { formatTime } from '../format.ts'
import MultipleChoice, { multipleChoiceTitle } from './practice/MultipleChoice.tsx'
import Ordered, { orderedTitle } from './practice/Ordered.tsx'
import Spelling, { spellingHint, spellingTitle, TakeBackLast } from './practice/Spelling.tsx'
import TrueFalse, { trueFalseTitle } from './practice/TrueFalse.tsx'
import WordMatching, { wordMatchingHint, wordMatchingTitle } from './practice/WordMatching.tsx'
import Screen from './Screen.tsx'

const data = { fetchSubjects, fetchQuestions, fetchQuizzes, saveResult }
const audio = { speak, stop: stopSpeaking, playBlockSound }

const loading: PracticeSnapshot = { phase: 'loading' }
const noSubscription = () => () => {}
const loadingSnapshot = () => loading

/** The Practice shown on this screen, from its start until the screen is left. */
function usePractice(participant: string, subject: string, from: number, to: number, complete: boolean) {
  const [practice, setPractice] = useState<PracticeModule>()
  useEffect(() => {
    if (!complete) return
    const started = createPractice({ participant, subject, from, to }, { data, audio })
    setPractice(started)
    return () => started.dispose()
  }, [participant, subject, from, to, complete])
  const snapshot = useSyncExternalStore(practice?.subscribe ?? noSubscription, practice?.getSnapshot ?? loadingSnapshot)
  return { practice, snapshot }
}

/** One Practice, from the first Block to the summary. Leaving before the end saves nothing. */
export default function Practice() {
  const [params] = useSearchParams()
  const participant = params.get('participant') ?? ''
  const subject = params.get('subject') ?? ''
  const from = Number(params.get('from'))
  const to = Number(params.get('to'))
  // Only reachable from the start screen; a hand-typed address may lack any of these.
  const complete = Boolean(participant && subject && from && to)
  const { practice, snapshot } = usePractice(participant, subject, from, to, complete)

  if (!complete) {
    return (
      <Screen title="Gyakorlás">
        <Alert severity="warning">Előbb válaszd ki a Kitöltőt, a tantárgyat és a szinteket.</Alert>
        <Button component={RouterLink} to="/kitoltes" variant="contained" fullWidth>
          Kitöltés
        </Button>
      </Screen>
    )
  }
  if (snapshot.phase === 'load-failed') {
    return (
      <Screen title="Gyakorlás">
        <Alert severity="error">Nem sikerült betölteni a kérdéseket.</Alert>
      </Screen>
    )
  }
  if (!practice || snapshot.phase === 'loading') {
    return (
      <Screen title="Gyakorlás">
        <CircularProgress sx={{ alignSelf: 'center' }} />
      </Screen>
    )
  }
  if (snapshot.phase === 'empty') {
    return (
      <Screen title="Gyakorlás">
        <Alert severity="info">Ebben a tartományban nincs elég kitölthető kérdés.</Alert>
      </Screen>
    )
  }
  if (snapshot.phase === 'finished') {
    return <Summary result={snapshot.result} passed={snapshot.passed} saveStatus={snapshot.saveStatus} onRetry={practice.retrySave} />
  }

  const { blockIndex, blockCount, progress, closed, allCorrect, correctInBlock, questionCount, closesByHand, remainingSeconds, resultReady, timedOut } = snapshot
  const onScreen = blockOnScreen(snapshot, practice)

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 2, pt: 2, maxWidth: 600, width: '100%', mx: 'auto' }}>
        <ButtonBase
          component={RouterLink}
          to="/"
          aria-label="Kilépés"
          sx={{ width: 40, height: 40, ml: -1, fontSize: 20, color: 'text.secondary', borderRadius: 1 }}
        >
          ✕
        </ButtonBase>
        <Box sx={{ flex: 1, height: 6, bgcolor: 'grey.200', borderRadius: 3, overflow: 'hidden' }}>
          <Box sx={{ width: `${progress * 100}%`, height: '100%', bgcolor: 'primary.main', transition: 'width 300ms' }} />
        </Box>
        <Typography
          aria-label="Hátralévő idő"
          sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: remainingSeconds <= 10 ? 'error.main' : 'text.primary' }}
        >
          {formatTime(remainingSeconds)}
        </Typography>
      </Stack>

      <Stack spacing={1.25} sx={{ px: 2, py: 2, flex: 1, maxWidth: 600, width: '100%', mx: 'auto' }}>
        <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="h3" component="h1">
            {onScreen.title}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {snapshot.subjectName} · {blockIndex + 1}/{blockCount}
          </Typography>
        </Stack>
        {onScreen.block}
      </Stack>

      <Box
        sx={{
          position: 'sticky',
          bottom: 0,
          borderTop: 1,
          borderColor: closed ? (allCorrect ? 'success.main' : 'error.main') : 'divider',
          bgcolor: closed ? (allCorrect ? 'success.soft' : 'error.soft') : 'background.paper',
          px: 2,
          pt: 1.5,
          pb: 'calc(12px + env(safe-area-inset-bottom))',
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ maxWidth: 600, mx: 'auto', alignItems: 'center' }}>
          {closed && (
            <Typography sx={{ flex: 1, fontWeight: 700, color: allCorrect ? 'success.main' : 'error.main' }}>
              {timedOut ? 'Lejárt az idő. ' : ''}
              {allCorrect ? 'Mind helyes.' : `${correctInBlock} / ${questionCount} helyes`}
            </Typography>
          )}
          {closed ? (
            <Button variant="contained" color={allCorrect ? 'primary' : 'error'} sx={{ minWidth: 140 }} onClick={practice.next}>
              {resultReady ? 'Eredmény' : 'Következő'}
            </Button>
          ) : !closesByHand ? (
            // These Blocks are scored by themselves once the Participant is done: what to do, and the type's tool.
            <>
              <Typography color="text.secondary" sx={{ flex: 1, minHeight: 48, display: 'flex', alignItems: 'center' }}>
                {onScreen.hint}
              </Typography>
              {onScreen.tool}
            </>
          ) : (
            <Button variant="contained" fullWidth onClick={practice.close}>
              Kész
            </Button>
          )}
        </Stack>
      </Box>
    </Box>
  )
}

/** What the screen shows of the Block on screen, each type from its own screen file. */
interface BlockOnScreen {
  /** The title above the Block. */
  title: string
  /** What to do in a Block that is scored by itself, without a „Kész” button. */
  hint?: string
  /** A footer button beside the hint, while a Block that is scored by itself is open. */
  tool?: ReactNode
  block: ReactNode
}

/** The Block on screen, by its type. */
function blockOnScreen(snapshot: Extract<PracticeSnapshot, { phase: 'running' }>, practice: PracticeModule): BlockOnScreen {
  const { view, blockIndex, closed, allCorrect } = snapshot
  switch (view.type) {
    case 'true-false':
      return {
        title: trueFalseTitle,
        block: <TrueFalse key={blockIndex} view={view} closed={closed} onAnswer={practice.answer} onReadAloud={practice.readAloud} />,
      }
    case 'word-matching':
      return { title: wordMatchingTitle, hint: wordMatchingHint, block: <WordMatching view={view} onTap={practice.tap} /> }
    case 'spelling':
      return {
        title: spellingTitle,
        hint: spellingHint,
        tool: <TakeBackLast onTakeBackLast={practice.takeBackLast} />,
        block: (
          <Spelling
            key={blockIndex}
            view={view}
            closed={closed}
            allCorrect={allCorrect}
            onPlace={practice.place}
            onTakeBack={practice.takeBack}
            onReadAloud={() => practice.readAloud(0)}
          />
        ),
      }
    case 'multiple-choice':
      return {
        title: multipleChoiceTitle,
        block: <MultipleChoice view={view} onToggle={practice.toggle} onReadAloud={() => practice.readAloud(0)} />,
      }
    case 'ordered':
      return { title: orderedTitle, block: <Ordered view={view} onToggle={practice.toggle} onReadAloud={() => practice.readAloud(0)} /> }
  }
}

function Summary({ result, passed, saveStatus, onRetry }: {
  result: PracticeResult
  passed: boolean
  saveStatus: SaveStatus
  onRetry: () => void
}) {
  return (
    <Screen title="Eredmény">
      <Paper sx={{ p: 2.5, textAlign: 'center', ...(passed && { borderColor: 'success.main', bgcolor: 'success.soft' }) }}>
        <Typography variant="h1" component="p" sx={{ fontSize: 48, color: passed ? 'success.main' : 'text.primary' }}>
          {result.scorePercent}%
        </Typography>
        <Typography variant="h3" component="p" sx={{ color: passed ? 'success.main' : 'text.secondary' }}>
          {passed ? 'Teljesítve!' : 'Nem teljesítve'}
        </Typography>
      </Paper>
      <Stack direction="row" spacing={1.5}>
        <Tally label="Helyes" value={result.correct} color="success.main" />
        <Tally label="Hibás" value={result.incorrect} color="error.main" />
      </Stack>
      {saveStatus === 'saving' && <Alert severity="info">Mentés…</Alert>}
      {saveStatus === 'failed' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={onRetry}>
              Újra
            </Button>
          }
        >
          Nem sikerült elmenteni az eredményt.
        </Alert>
      )}
      <Button component={RouterLink} to="/kitoltes" variant="contained" size="large" fullWidth>
        Új gyakorlás
      </Button>
      <Button component={RouterLink} to="/" variant="outlined" fullWidth>
        Kezdőképernyő
      </Button>
    </Screen>
  )
}

function Tally({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Paper sx={{ flex: 1, p: 1.5, textAlign: 'center' }}>
      <Typography variant="h2" component="p" sx={{ color }}>
        {value}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
    </Paper>
  )
}
