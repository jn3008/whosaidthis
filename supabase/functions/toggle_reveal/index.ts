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
  const { data: gameState, error: stateError } = await supabase
    .from('game_state')
    .select('reveal_owner')
    .eq('id', 1)
    .single()

  if (stateError || !gameState) {
    return jsonResponse({ error: 'Could not load game state' }, 500)
  }

  const { error: updateError } = await supabase
    .from('game_state')
    .update({
      reveal_owner: !gameState.reveal_owner,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)

  if (updateError) {
    return jsonResponse({ error: 'Could not toggle reveal' }, 500)
  }

  return jsonResponse({ ok: true })
})
