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
  const { data, error } = await supabase
    .from('statements')
    .select('id, statement_text, player:players(id, name)')
    .order('created_at', { ascending: true })

  if (error) {
    return jsonResponse({ error: 'Could not load submissions' }, 500)
  }

  const submissions = (data || []).map((row) => ({
    id: row.id,
    statement_text: row.statement_text,
    player_id: row.player?.id || '',
    player_name: row.player?.name || 'Unknown',
  }))

  return jsonResponse({ submissions })
})
