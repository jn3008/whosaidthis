const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers':
    'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  })

export const assertAdminPin = (pin: string | undefined) => {
  const adminPin = Deno.env.get('ADMIN_PIN')
  if (!adminPin || !pin || pin !== adminPin) {
    return false
  }
  return true
}

export const handlePreflight = (req: Request) => {
  if (req.method !== 'OPTIONS') {
    return null
  }
  return new Response('ok', { headers: corsHeaders })
}
