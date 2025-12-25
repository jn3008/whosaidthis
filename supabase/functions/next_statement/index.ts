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
    .select('statement_order, current_index')
    .eq('id', 1)
    .single()

  if (stateError || !gameState) {
    return jsonResponse({ error: 'Could not load game state' }, 500)
  }

  const order = Array.isArray(gameState.statement_order)
    ? gameState.statement_order
    : []
  const nextIndex =
    typeof gameState.current_index === 'number'
      ? gameState.current_index + 1
      : 0

  if (!order.length) {
    return jsonResponse({ error: 'No statement order found' }, 400)
  }

  if (nextIndex >= order.length) {
    const { error: updateError } = await supabase
      .from('game_state')
      .update({
        phase: 'results',
        current_statement_id: null,
        reveal_owner: false,
        current_index: order.length - 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)

    if (updateError) {
      return jsonResponse({ error: 'Could not end game' }, 500)
    }

    return jsonResponse({ ok: true, done: true })
  }

  const { error: updateError } = await supabase
    .from('game_state')
    .update({
      phase: 'reveal',
      current_statement_id: order[nextIndex],
      reveal_owner: false,
      current_index: nextIndex,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)

  if (updateError) {
    return jsonResponse({ error: 'Could not advance statement' }, 500)
  }

  return jsonResponse({ ok: true })
})
