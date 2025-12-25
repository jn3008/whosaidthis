import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { assertAdminPin, handlePreflight, jsonResponse } from '../_shared/utils.ts'

Deno.serve(async (req) => {
  const preflight = handlePreflight(req)
  if (preflight) {
    return preflight
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const { pin, statement_id } = await req.json().catch(() => ({}))
  if (!assertAdminPin(pin)) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  if (!statement_id) {
    return jsonResponse({ error: 'Missing statement_id' }, 400)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Missing Supabase config' }, 500)
  }

  const supabase = createClient(supabaseUrl, serviceKey)

  const { data: statementRow, error: statementFetchError } = await supabase
    .from('statements')
    .select('player_id')
    .eq('id', statement_id)
    .single()

  if (statementFetchError || !statementRow) {
    return jsonResponse({ error: 'Could not load statement' }, 500)
  }

  const { error: guessesError } = await supabase
    .from('guesses')
    .delete()
    .eq('statement_id', statement_id)

  if (guessesError) {
    return jsonResponse({ error: 'Could not delete guesses' }, 500)
  }

  const { error: statementError } = await supabase
    .from('statements')
    .delete()
    .eq('id', statement_id)

  if (statementError) {
    return jsonResponse({ error: 'Could not delete statement' }, 500)
  }

  const { count } = await supabase
    .from('statements')
    .select('id', { count: 'exact', head: true })
    .eq('player_id', statementRow.player_id)

  if (!count) {
    const { error: playerError } = await supabase
      .from('players')
      .delete()
      .eq('id', statementRow.player_id)

    if (playerError) {
      return jsonResponse({ error: 'Could not delete player' }, 500)
    }
  }

  return jsonResponse({ ok: true })
})
