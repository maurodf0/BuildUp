export default defineEventHandler((event) => {
  setHeader(event, 'content-type', 'text/plain')
  return `User-agent: *\nAllow: /\nSitemap: ${useRuntimeConfig().public.siteUrl}/sitemap.xml\n`
})
