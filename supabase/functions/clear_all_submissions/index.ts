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

  const { pin } = await req.json().catch(() => ({}))
  if (!assertAdminPin(pin)) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Missing Supabase config' }, 500)
  }

  const supabase = createClient(supabaseUrl, serviceKey)

  const { error: guessesError } = await supabase
    .from('guesses')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000')
  if (guessesError) {
    return jsonResponse({ error: 'Could not delete guesses' }, 500)
  }

  const { error: statementsError } = await supabase
    .from('statements')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000')
  if (statementsError) {
    return jsonResponse({ error: 'Could not delete statements' }, 500)
  }

  const { error: playersError } = await supabase
    .from('players')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000')
  if (playersError) {
    return jsonResponse({ error: 'Could not delete players' }, 500)
  }

  const { error: resetError } = await supabase
    .from('game_state')
    .update({
      started: false,
      phase: 'lobby',
      current_statement_id: null,
      reveal_owner: false,
      statement_order: null,
      current_index: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)

  if (resetError) {
    return jsonResponse({ error: 'Could not reset game state' }, 500)
  }

  return jsonResponse({ ok: true })
})
