/** CORS solo per l'app mobile, intestazioni di sicurezza per tutti. */
export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'same-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  })
  if (!event.path.startsWith('/api/')) return
  setResponseHeader(event, 'cache-control', 'no-store')
  const origin = getRequestHeader(event, 'origin')
  if (!origin || !useRuntimeConfig().mobileOrigins.split(',').includes(origin)) return
  setResponseHeaders(event, {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
    'access-control-expose-headers': 'set-auth-token',
    'vary': 'origin',
  })
  if (event.method === 'OPTIONS') return sendNoContent(event)
})
