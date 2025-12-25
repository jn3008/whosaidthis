import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { supabase } from './lib/supabase'
import './App.css'

function App() {
  const [darkMode, setDarkMode] = useState(
    localStorage.getItem('whosaidthis_dark_mode') === 'true',
  )

  useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode)
    localStorage.setItem('whosaidthis_dark_mode', String(darkMode))
  }, [darkMode])

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>Who Said This?</h1>
        </div>
        <nav className="app-nav">
          <NavLink to="/submit" className="nav-button">
            {/* <NavLink to="/submit" className="button"> */}
            Submit
          </NavLink>
          <NavLink to="/play" className="nav-button">
            {/* <NavLink to="/play" className="button"> */}
            Play
          </NavLink>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label="Toggle dark mode"
          >
            <span className="material-symbols-rounded">
              {darkMode ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
          <NavLink
            to="/admin"
            className="icon-link nav-button"
            aria-label="Admin"
          >
            <span className="material-symbols-rounded">settings</span>
          </NavLink>
        </nav>
      </header>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<Navigate to="/submit" replace />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/play" element={<PlayPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/submissions" element={<AdminSubmissionsPage />} />
        </Routes>
      </main>
    </div>
  )
}

function SubmitPage() {
  const [name, setName] = useState('')
  const [statements, setStatements] = useState(['', '', ''])
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const updateStatement = (index, value) => {
    setStatements((prev) => {
      const next = [...prev]
      next[index] = value
      return next
    })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess(false)

    const trimmedName = name.trim()
    const trimmedStatements = statements.map((entry) => entry.trim())
    const filledStatements = trimmedStatements.filter((entry) => entry.length)

    if (!trimmedName) {
      setError('Please enter your name.')
      return
    }

    if (filledStatements.length < 2 || filledStatements.length > 3) {
      setError('Please add 2 or 3 statements.')
      return
    }

    setStatus('submitting')

    const { data: player, error: playerError } = await supabase
      .from('players')
      .insert({ name: trimmedName })
      .select()
      .single()

    if (playerError) {
      setStatus('idle')
      if (playerError.code === '23505') {
        setError('That name was already used. Try a different one.')
      } else {
        setError('Could not save your name. Try again.')
      }
      return
    }

    const payload = filledStatements.map((statementText) => ({
      player_id: player.id,
      statement_text: statementText,
    }))

    const { error: statementError } = await supabase
      .from('statements')
      .insert(payload)

    if (statementError) {
      setStatus('idle')
      setError('Could not save your statements. Try again.')
      return
    }

    localStorage.setItem('whosaidthis_name', trimmedName)
    setStatus('idle')
    setSuccess(true)
    setName('')
    setStatements(['', '', ''])
  }

  return (
    <section className="panel">

      <div className='title-strip'>
        <h2>Submit your statements</h2>
      </div>
      <div className='other-strip'>
        <p className="muted">
          Add 2-3 short, anonymous statements. Your name is only for deduping.
        </p>
      </div>
      <form className="form-grid" onSubmit={handleSubmit}>
        <label className="field">
          <div className='title-strip'>
            <span>Name</span>
          </div>
          <div className='other-strip'>
            <input
              type="text"
              placeholder="e.g. Mohammed"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        </label>
        <label className="field">
          <div className='title-strip'>
            <span>Statement 1</span>
          </div>
          <div className='other-strip'>
            <textarea
              rows="2"
              placeholder="I once..."
              value={statements[0]}
              onChange={(event) => updateStatement(0, event.target.value)}
            />
          </div>
        </label>
        <label className="field">
          <div className='title-strip'>
            <span>Statement 2</span>
          </div>
          <div className='other-strip'>
            <textarea
              rows="2"
              placeholder="My guilty pleasure..."
              value={statements[1]}
              onChange={(event) => updateStatement(1, event.target.value)}
            />
          </div>
        </label>
        <label className="field">
          <div className='title-strip'>
            <span>Statement 3</span>
          </div>
          <div className='other-strip'>
            <textarea
              rows="2"
              placeholder="Something surprising..."
              value={statements[2]}
              onChange={(event) => updateStatement(2, event.target.value)}
            />
          </div>
        </label>
        <div className='other-strip'>
          {error ? <p className="muted error">{error}</p> : null}
          {success ? (
            <p className="muted success">
              Submitted. Head to /play to join the game.
            </p>
          ) : null}
        </div>
        <div className='other-strip flex justify-center text-2xl'>
          <button type="submit" disabled={status === 'submitting'}>
            {status === 'submitting' ? 'Submitting...' : 'Submit'}
          </button>
        </div>
      </form>
    </section>
  )
}

function PlayPage() {
  const storedName = localStorage.getItem('whosaidthis_name') || ''
  const [gameState, setGameState] = useState({
    started: false,
    reveal_owner: false,
    current_statement_id: null,
    current_index: null,
    statement_order: null,
    phase: 'lobby',
  })
  const [statementText, setStatementText] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [players, setPlayers] = useState([])
  const [scores, setScores] = useState([])
  const [guessesCount, setGuessesCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guessName, setGuessName] = useState(storedName)
  const [guessLocked, setGuessLocked] = useState(
    localStorage.getItem('whosaidthis_guess_locked') === 'true' && !!storedName,
  )
  const [guessPlayerId, setGuessPlayerId] = useState('')
  const [guessStatus, setGuessStatus] = useState('idle')
  const [guessMessage, setGuessMessage] = useState('')
  const [hostPin, setHostPin] = useState('')
  const [hostAction, setHostAction] = useState('idle')
  const [hostMessage, setHostMessage] = useState('')
  const [hasGuessed, setHasGuessed] = useState(false)

  useEffect(() => {
    let cancelled = false

    const fetchPlayers = async () => {
      const { data, error: playersError } = await supabase
        .from('statements')
        .select('player:players(id, name)')

      if (!cancelled && !playersError) {
        const unique = new Map()
        ;(data || []).forEach((row) => {
          if (row.player?.id) {
            unique.set(row.player.id, row.player)
          }
        })
        const list = Array.from(unique.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        )
        setPlayers(list)
      }
    }

    fetchPlayers()
    const interval = setInterval(fetchPlayers, 5000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    setGuessPlayerId('')
    setGuessMessage('')
    setHasGuessed(false)
    setGuessesCount(0)
  }, [gameState.current_statement_id])

  useEffect(() => {
    if (!gameState.started && gameState.phase === 'lobby') {
      localStorage.removeItem('whosaidthis_guess_locked')
      setGuessLocked(false)
      setHasGuessed(false)
      setGuessMessage('')
      setGuessPlayerId('')
    }
  }, [gameState.started, gameState.phase])

  useEffect(() => {
    if (guessLocked && !guessName) {
      localStorage.removeItem('whosaidthis_guess_locked')
      setGuessLocked(false)
    }
  }, [guessLocked, guessName])

  useEffect(() => {
    if (!players.length || !guessLocked || !guessName) {
      return
    }
    const nameExists = players.some((player) => player.name === guessName)
    if (!nameExists) {
      localStorage.removeItem('whosaidthis_guess_locked')
      setGuessLocked(false)
    }
  }, [players, guessLocked, guessName])

  useEffect(() => {
    let cancelled = false

    const fetchGameState = async () => {
      const { data, error: stateError } = await supabase
        .from('game_state')
        .select(
          'started, reveal_owner, current_statement_id, phase, current_index, statement_order',
        )
        .eq('id', 1)
        .single()

      if (stateError) {
        if (!cancelled) {
          setError('Could not load game state.')
          setLoading(false)
        }
        return
      }

      if (cancelled) {
        return
      }

      setError('')
      setGameState(data)

      if (!data.started || !data.current_statement_id) {
        setStatementText('')
        setOwnerName('')
        setGuessesCount(0)
        setLoading(false)
        return
      }

      const { data: statementData, error: statementError } = await supabase
        .from('statements')
        .select('statement_text, player:players(name)')
        .eq('id', data.current_statement_id)
        .single()

      if (!cancelled) {
        if (statementError || !statementData) {
          setStatementText('')
          setOwnerName('')
        } else {
          setStatementText(statementData.statement_text)
          setOwnerName(statementData.player?.name || '')
        }
        const { count } = await supabase
          .from('guesses')
          .select('id', { count: 'exact', head: true })
          .eq('statement_id', data.current_statement_id)
        setGuessesCount(count || 0)
        setLoading(false)
      }
    }

    fetchGameState()
    const interval = setInterval(fetchGameState, 2000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    const isResults = gameState.phase === 'results'
    document.body.classList.toggle('results-mode', isResults)

    if (!isResults) {
      setScores([])
      return undefined
    }

    let cancelled = false

    const fetchScores = async () => {
      const playerNames = players.map((player) => player.name)
      const { data, error: guessesError } = await supabase
        .from('guesses')
        .select('guesser_name, guessed_player_id, statement:statements(player_id)')

      if (guessesError || !data || cancelled) {
        return
      }

      const totals = new Map()
      playerNames.forEach((playerName) => {
        totals.set(playerName, { correct: 0, total: 0 })
      })
      data.forEach((guess) => {
        const guesser = guess.guesser_name
        const statementOwner = guess.statement?.player_id
        if (!guesser || !statementOwner || !guess.guessed_player_id) {
          return
        }
        const current = totals.get(guesser) || { correct: 0, total: 0 }
        current.total += 1
        if (guess.guessed_player_id === statementOwner) {
          current.correct += 1
        }
        totals.set(guesser, current)
      })

      const sorted = Array.from(totals.entries())
        .map(([name, stats]) => ({
          name,
          score: stats.correct,
          total: stats.total,
          accuracy: stats.total
            ? Math.round((stats.correct / stats.total) * 100)
            : 0,
        }))
        .sort(
          (a, b) =>
            b.accuracy - a.accuracy ||
            b.score - a.score ||
            a.name.localeCompare(b.name),
        )

      if (!cancelled) {
        setScores(sorted)
      }
    }

    fetchScores()

    return () => {
      cancelled = true
      document.body.classList.remove('results-mode')
    }
  }, [gameState.phase, players])

  const totalStatements = Array.isArray(gameState.statement_order)
    ? gameState.statement_order.length
    : null
  const currentRound =
    typeof gameState.current_index === 'number'
      ? gameState.current_index + 1
      : null
  const isResults = gameState.phase === 'results'

  useEffect(() => {
    let cancelled = false
    const trimmedName = guessName.trim()

    if (!gameState.current_statement_id || !trimmedName || isResults) {
      setHasGuessed(false)
      return undefined
    }

    const checkGuess = async () => {
      const { count } = await supabase
        .from('guesses')
        .select('id', { count: 'exact', head: true })
        .eq('statement_id', gameState.current_statement_id)
        .eq('guesser_name', trimmedName)

      if (!cancelled) {
        const alreadyGuessed = Boolean(count)
        setHasGuessed(alreadyGuessed)
        if (alreadyGuessed) {
          setGuessMessage('You already guessed this round.')
        }
      }
    }

    checkGuess()

    return () => {
      cancelled = true
    }
  }, [gameState.current_statement_id, guessName, isResults])

  const handleGuessSubmit = async (event) => {
    event.preventDefault()
    setGuessMessage('')

    if (!gameState.started || !gameState.current_statement_id || isResults) {
      setGuessMessage('No active statement to guess yet.')
      return
    }

    const trimmedName = guessName.trim()
    if (!trimmedName) {
      setGuessMessage('Please enter your name to submit a guess.')
      return
    }

    if (!guessPlayerId) {
      setGuessMessage('Pick a name to guess.')
      return
    }

    if (hasGuessed) {
      setGuessMessage('You already guessed this round.')
      return
    }

    setGuessStatus('submitting')
    const { error: guessError } = await supabase.from('guesses').insert({
      statement_id: gameState.current_statement_id,
      guesser_name: trimmedName,
      guessed_player_id: guessPlayerId,
    })

    if (guessError) {
      if (guessError.code === '23505') {
        setGuessMessage('You already guessed this round.')
      } else {
        setGuessMessage('Could not save your guess. Try again.')
      }
      setGuessStatus('idle')
      return
    }

    localStorage.setItem('whosaidthis_name', trimmedName)
    localStorage.setItem('whosaidthis_guess_locked', 'true')
    setGuessLocked(true)
    setHasGuessed(true)
    setGuessStatus('idle')
    setGuessMessage('Guess submitted.')
  }

  const handlePlayAgain = async () => {
    if (!hostPin.trim()) {
      setHostMessage('Enter the host PIN to reset.')
      return
    }

    setHostAction('resetting')
    setHostMessage('')

    const { error } = await supabase.functions.invoke('reset_game', {
      body: { pin: hostPin.trim() },
    })

    if (error) {
      setHostMessage('Could not reset. Check the PIN and try again.')
      setHostAction('idle')
      return
    }

    localStorage.removeItem('whosaidthis_guess_locked')
    setGuessLocked(false)
    setHostAction('idle')
    setHostMessage('Game reset. Name lock cleared on this device.')
  }

  const handleClearLock = () => {
    localStorage.removeItem('whosaidthis_guess_locked')
    setGuessLocked(false)
  }

  return (
    <section className="panel">
      <div className='title-strip'>
        <h2>Play</h2>
        {error ? <p className="muted error">{error}</p> : null}
      </div>

      {isResults ? (
        <div className='other-strip'>
          <div className="results">
            <h3>Game over</h3>
            <p className="muted">Final scores</p>
            {scores.length ? (
              <ul className="score-list">
                {scores.map((entry, index) => (
                  <li key={entry.name}>
                    <span className="score-rank">#{index + 1}</span>
                    <span className="score-name">{entry.name}</span>
                    <span className="score-points">
                      {entry.score} / {entry.total} ({entry.accuracy}%)
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No guesses were submitted.</p>
            )}
            <div className="host-reset">
              <label className="field">
                <span>Host PIN</span>
                <input
                  type="password"
                  placeholder="Enter PIN"
                  value={hostPin}
                  onChange={(event) => setHostPin(event.target.value)}
                />
              </label>
              {hostMessage ? <p className="muted">{hostMessage}</p> : null}
              <button
                type="button"
                disabled={hostAction === 'resetting'}
                onClick={handlePlayAgain}
              >
                {hostAction === 'resetting' ? 'Resetting...' : 'Play again'}
              </button>
              {/* <button
                type="button"
                className="ghost-button"
                onClick={handleClearLock}
              >
                Clear name lock (this device)
              </button> */}
              {/* <p className="muted subtle">
                Ask everyone to refresh to unlock their name on their device.
              </p> */}
            </div>
          </div>
        </div>

      ) : (
        <>
          <div className='other-strip'>
            <div className="card">
              {!gameState.started ? (
                <p className="muted">Waiting for the host to start...</p>
              ) : null}
              {gameState.started && loading ? (
                <p className="muted">Loading statement...</p>
              ) : null}
              {gameState.started && !loading ? (
                <div className="statement-placeholder">
                  {statementText || 'Waiting for the next statement.'}
                </div>
              ) : null}
              {gameState.reveal_owner && ownerName ? (
                <p className="muted">Revealed: {ownerName}</p>
              ) : null}
              {currentRound && totalStatements ? (
                <p className="muted">
                  Round {currentRound} of {totalStatements}
                </p>
              ) : null}
              {gameState.started && !loading && gameState.current_statement_id ? (
                <p className="muted">Guesses this round: {guessesCount}</p>
              ) : null}
            </div>
          </div>
          <form className="guess" onSubmit={handleGuessSubmit}>
            <label className="field">
              <div className='title-strip'>
                <span>Your name</span>
              </div>
              <div className='other-strip'>
                <select
                  value={guessName}
                  onChange={(event) => setGuessName(event.target.value)}
                  disabled={guessLocked}
                >
                  <option value="">Pick your name</option>
                  {players.map((player) => (
                    <option key={player.id} value={player.name}>
                      {player.name}
                    </option>
                  ))}
                </select>
                {/* </div> */}
                {/* <div className='other-strip'> */}
                <p className="muted subtle">
                  Name locks after your first guess.
                  {guessLocked ? <span className="lock-badge">LOCKED</span> : null}
                </p>
              </div>
            </label>
            <label className="field">
              <div className='title-strip'>
                <span>Guess who said it</span>
              </div>
              <div className='other-strip'>
                <select
                  value={guessPlayerId}
                  onChange={(event) => setGuessPlayerId(event.target.value)}
                  disabled={hasGuessed}
                >
                  <option value="">Pick a name</option>
                  {players.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.name}
                    </option>
                  ))}
                </select>
              </div>
            </label>
            <div className='other-strip flex justify-center mt-4 text-2xl'>

              {guessMessage ? <p className="muted">{guessMessage}</p> : null}
              <button
                type="submit"
                disabled={
                  guessStatus === 'submitting' ||
                  !gameState.started ||
                  hasGuessed
                }
              >
                {guessStatus === 'submitting'
                  ? 'Submitting...'
                  : 'Submit guess'}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  )
}

function AdminPage() {
  const [pin, setPin] = useState('')
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')
  const [snapshot, setSnapshot] = useState({
    playersCount: 0,
    statementsCount: 0,
    gameState: null,
    statementText: '',
    scoreStats: [],
    guessesCount: 0,
  })

  useEffect(() => {
    let cancelled = false

    const fetchSnapshot = async () => {
      const [{ count: playersCount }, { count: statementsCount }] =
        await Promise.all([
          supabase.from('players').select('*', { count: 'exact', head: true }),
          supabase
            .from('statements')
            .select('*', { count: 'exact', head: true }),
        ])

      const { data: gameState } = await supabase
        .from('game_state')
        .select(
          'started, phase, reveal_owner, current_index, statement_order, current_statement_id',
        )
        .eq('id', 1)
        .single()

      let statementText = ''
      let guessesCount = 0
      if (gameState?.current_statement_id) {
        const { data: statementData } = await supabase
          .from('statements')
          .select('statement_text')
          .eq('id', gameState.current_statement_id)
          .single()
        statementText = statementData?.statement_text || ''

        const { count } = await supabase
          .from('guesses')
          .select('id', { count: 'exact', head: true })
          .eq('statement_id', gameState.current_statement_id)
        guessesCount = count || 0
      }

      if (cancelled) {
        return
      }

      const { data: guessesData } = await supabase
        .from('guesses')
        .select(
          'guesser_name, guessed_player_id, statement:statements(player_id)',
        )

      const totals = new Map()
      ;(guessesData || []).forEach((guess) => {
        const guesser = guess.guesser_name
        const statementOwner = guess.statement?.player_id
        if (!guesser || !statementOwner || !guess.guessed_player_id) {
          return
        }
        const current = totals.get(guesser) || { correct: 0, total: 0 }
        current.total += 1
        if (guess.guessed_player_id === statementOwner) {
          current.correct += 1
        }
        totals.set(guesser, current)
      })

      const scoreStats = Array.from(totals.entries())
        .map(([name, stats]) => ({
          name,
          correct: stats.correct,
          total: stats.total,
          accuracy: stats.total
            ? Math.round((stats.correct / stats.total) * 100)
            : 0,
        }))
        .sort(
          (a, b) =>
            b.accuracy - a.accuracy ||
            b.correct - a.correct ||
            a.name.localeCompare(b.name),
        )

      setSnapshot({
        playersCount: playersCount || 0,
        statementsCount: statementsCount || 0,
        gameState,
        statementText,
        scoreStats,
        guessesCount,
      })
    }

    fetchSnapshot()
    const interval = setInterval(fetchSnapshot, 3000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  const handleAction = async (action) => {
    if (!pin.trim()) {
      setMessage('Enter the admin PIN first.')
      return
    }

    setStatus(action)
    setMessage('')

    const { error } = await supabase.functions.invoke(action, {
      body: { pin: pin.trim() },
    })

    if (error) {
      setMessage(error.message || 'Action failed. Check the PIN and try again.')
      setStatus('idle')
      return
    }

    setMessage('Action complete.')
    setStatus('idle')
  }

  const totalStatements = Array.isArray(snapshot.gameState?.statement_order)
    ? snapshot.gameState.statement_order.length
    : null
  const currentRound =
    typeof snapshot.gameState?.current_index === 'number'
      ? snapshot.gameState.current_index + 1
      : null
  const isResults = snapshot.gameState?.phase === 'results'

  return (
    <section className="panel">
      <div className='title-strip'>
        <h2>Host controls</h2>
      </div>
      <div className='other-strip'>
        {/* <NavLink to="/admin/submissions" className="ghost-button"> */}
        <NavLink to="/admin/submissions" className="nav-button">
          Manage submissions
        </NavLink>
      </div>
      <div className='other-strip '>
        <label className="field">
          <span>Admin PIN</span>
          <input
            type="password"
            placeholder="Enter PIN"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
          />
        </label>
        <div className="button-row">
          <button
            type="button"
            className="button-dark"
            disabled={status !== 'idle' || snapshot.gameState?.started}
            onClick={() => handleAction('start_game')}
          >
            Start game
          </button>
          <button
            type="button"
            disabled={status !== 'idle'}
            onClick={() => handleAction('next_statement')}
          >
            Next statement
          </button>
          <button
            type="button"
            disabled={status !== 'idle'}
            onClick={() => handleAction('toggle_reveal')}
          >
            Toggle reveal
          </button>
          <button
            type="button"
            disabled={status !== 'idle'}
            onClick={() => handleAction('reset_game')}
          >
            Play again
          </button>
        </div>
        {message ? <p className="muted">{message}</p> : null}
        <div className="stats">
          <div className="stat-card">
            <p className="muted">Players</p>
            <p className="stat-value">{snapshot.playersCount}</p>
          </div>
          <div className="stat-card">
            <p className="muted">Statements</p>
            <p className="stat-value">{snapshot.statementsCount}</p>
          </div>
          <div className="stat-card">
            <p className="muted">Status</p>
            <p className="stat-value">
              {snapshot.gameState?.started ? 'Live' : 'Lobby'}
            </p>
          </div>
        </div>
        {snapshot.statementText ? (
          <div className="card">
            <p className="muted">Current statement</p>
            <div className="statement-placeholder">{snapshot.statementText}</div>
            {currentRound && totalStatements && !isResults ? (
              <p className="muted">
                Round {currentRound} of {totalStatements}
              </p>
            ) : null}
            {snapshot.gameState?.current_statement_id ? (
              <p className="muted">
                Guesses this round: {snapshot.guessesCount}
              </p>
            ) : null}
          </div>
        ) : null}
        {snapshot.scoreStats.length ? (
          <div className="card">
            <p className="muted">Accuracy by player</p>
            <ul className="score-list admin-score-list">
              {snapshot.scoreStats.map((entry) => (
                <li key={entry.name}>
                  <span className="score-name">{entry.name}</span>
                  <span className="score-points">
                    {entry.correct}/{entry.total} ({entry.accuracy}%)
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="ghost-button"
              onClick={() => handleAction('clear_guesses')}
              disabled={status !== 'idle'}
            >
              Clear accuracy
            </button>
          </div>
        ) : null}
      </div>
    </section>
  )
}

function AdminSubmissionsPage() {
  const [pin, setPin] = useState('')
  const [mode, setMode] = useState('statements')
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const loadSubmissions = async () => {
    if (!pin.trim()) {
      setMessage('Enter the admin PIN first.')
      return
    }

    setLoading(true)
    setMessage('')

    const { data, error } = await supabase.functions.invoke(
      'list_submissions',
      {
        body: { pin: pin.trim() },
      },
    )

    if (error) {
      setMessage('Could not load submissions. Check the PIN and try again.')
      setLoading(false)
      return
    }

    setEntries(data?.submissions || [])
    setLoading(false)
  }

  useEffect(() => {
    setEntries([])
  }, [mode])

  const handleDeleteStatement = async (statementId) => {
    if (!pin.trim()) {
      setMessage('Enter the admin PIN first.')
      return
    }

    setMessage('')
    const { error } = await supabase.functions.invoke('delete_statement', {
      body: { pin: pin.trim(), statement_id: statementId },
    })

    if (error) {
      setMessage('Could not delete statement. Try again.')
      return
    }

    setEntries((prev) => prev.filter((entry) => entry.id !== statementId))
  }

  const handleDeletePlayer = async (playerId) => {
    if (!pin.trim()) {
      setMessage('Enter the admin PIN first.')
      return
    }

    setMessage('')
    const { error } = await supabase.functions.invoke(
      'delete_player_submissions',
      {
        body: { pin: pin.trim(), player_id: playerId },
      },
    )

    if (error) {
      setMessage('Could not delete player submissions. Try again.')
      return
    }

    setEntries((prev) => prev.filter((entry) => entry.player_id !== playerId))
  }

  const handleClearAll = async () => {
    if (!pin.trim()) {
      setMessage('Enter the admin PIN first.')
      return
    }

    setMessage('')
    const { error } = await supabase.functions.invoke('clear_all_submissions', {
      body: { pin: pin.trim() },
    })

    if (error) {
      setMessage('Could not clear submissions. Try again.')
      return
    }

    setEntries([])
    setMessage('All submissions cleared.')
  }

  const playerEntries = entries.reduce((acc, entry) => {
    const existing = acc.get(entry.player_id) || {
      player_id: entry.player_id,
      player_name: entry.player_name,
      count: 0,
    }
    existing.count += 1
    acc.set(entry.player_id, existing)
    return acc
  }, new Map())

  return (
    <section className="panel">
      <div className='title-strip'>
        <h2>Manage submissions</h2>
      </div>
      <div className='other-strip'>
        <label className="field">
          <span>Admin PIN</span>
          <input
            type="password"
            placeholder="Enter PIN"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
          />
        </label>
        <div className="button-row">
          <button type="button" onClick={loadSubmissions} disabled={loading}>
            {loading ? 'Loading...' : 'Load submissions'}
          </button>
          <button type="button" onClick={handleClearAll} className="ghost-button">
            Clear all submissions
          </button>
        </div>
        <div className="toggle-row">
          <button
            type="button"
            className={mode === 'statements' ? 'active-toggle' : 'ghost-button'}
            onClick={() => setMode('statements')}
          >
            By statement
          </button>
          <button
            type="button"
            className={mode === 'players' ? 'active-toggle' : 'ghost-button'}
            onClick={() => setMode('players')}
          >
            By player
          </button>
        </div>
        {message ? <p className="muted">{message}</p> : null}
        {mode === 'statements' ? (
          <ul className="submission-list">
            {entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <p className="submission-text">{entry.statement_text}</p>
                  <p className="muted">— {entry.player_name}</p>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => handleDeleteStatement(entry.id)}
                >
                  X
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="submission-list">
            {Array.from(playerEntries.values()).map((entry) => (
              <li key={entry.player_id}>
                <div>
                  <p className="submission-text">{entry.player_name}</p>
                  <p className="muted">{entry.count} statements</p>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => handleDeletePlayer(entry.player_id)}
                >
                  X
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default App
