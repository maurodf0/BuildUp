const buckets = new Map<string, { count: number, resetAt: number }>()

/** Limite per finestra, in memoria: vale per singola istanza del server. */
export function limit(key: string, max: number, windowMs: number): void {
  const now = Date.now()
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k)
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs })
  else if (++bucket.count > max) throw createError({ statusCode: 429, statusMessage: 'too_many_requests' })
}
