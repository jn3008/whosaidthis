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

  const { pin, player_id } = await req.json().catch(() => ({}))
  if (!assertAdminPin(pin)) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  if (!player_id) {
    return jsonResponse({ error: 'Missing player_id' }, 400)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Missing Supabase config' }, 500)
  }

  const supabase = createClient(supabaseUrl, serviceKey)

  const { data: statementRows, error: statementError } = await supabase
    .from('statements')
    .select('id')
    .eq('player_id', player_id)

  if (statementError) {
    return jsonResponse({ error: 'Could not load statements' }, 500)
  }

  const statementIds = (statementRows || []).map((row) => row.id)
  if (statementIds.length) {
    const { error: guessesError } = await supabase
      .from('guesses')
      .delete()
      .in('statement_id', statementIds)

    if (guessesError) {
      return jsonResponse({ error: 'Could not delete guesses' }, 500)
    }
  }

  const { error: deleteStatementsError } = await supabase
    .from('statements')
    .delete()
    .eq('player_id', player_id)

  if (deleteStatementsError) {
    return jsonResponse({ error: 'Could not delete statements' }, 500)
  }

  const { error: deletePlayerError } = await supabase
    .from('players')
    .delete()
    .eq('id', player_id)

  if (deletePlayerError) {
    return jsonResponse({ error: 'Could not delete player' }, 500)
  }

  return jsonResponse({ ok: true })
})
