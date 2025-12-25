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
  const { data: statements, error: statementsError } = await supabase
    .from('statements')
    .select('id')

  if (statementsError) {
    return jsonResponse({ error: 'Could not load statements' }, 500)
  }

  const statementIds = (statements || []).map((row) => row.id)
  if (!statementIds.length) {
    return jsonResponse({ error: 'No statements found' }, 400)
  }

  for (let i = statementIds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[statementIds[i], statementIds[j]] = [statementIds[j], statementIds[i]]
  }

  const { error: updateError } = await supabase
    .from('game_state')
    .update({
      started: true,
      phase: 'reveal',
      current_statement_id: statementIds[0],
      reveal_owner: false,
      statement_order: statementIds,
      current_index: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)

  if (updateError) {
    return jsonResponse({ error: 'Could not start game' }, 500)
  }

  return jsonResponse({ ok: true })
})
