import { randomUUID } from 'node:crypto'
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startOwnServer } from './own-server.ts'
import type { OwnServer } from './own-server.ts'

/** Contro un archivio S3 vero (MinIO). TEST_S3_ENDPOINT=http://localhost:9100, credenziali minioadmin. */
const endpoint = process.env.TEST_S3_ENDPOINT
const BUCKET = 'buildup-test'
const KEYS = { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' }
type Call = ReturnType<OwnServer['person']>
let server: OwnServer
const signUp = async (name: string) => {
  const call = server.person()
  await call('POST', '/api/auth/sign-up/email', { name, email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
  return call
}
const coach = async (name: string) => {
  const call = await signUp(name)
  await call('POST', '/api/v1/setup', { name })
  return call
}
const put = (url: string, body: Uint8Array<ArrayBuffer>, type: string) => fetch(url, { method: 'PUT', body, headers: { 'content-type': type } }).then(r => r.status)

describe.skipIf(!endpoint)('file su un archivio S3 vero', () => {
  beforeAll(async () => {
    await new S3Client({ endpoint, region: 'eu-central-1', forcePathStyle: true, credentials: KEYS }).send(new CreateBucketCommand({ Bucket: BUCKET })).catch(() => undefined)
    server = await startOwnServer('files', 3192, { NUXT_S3_ENDPOINT: endpoint!, NUXT_S3_BUCKET: BUCKET, NUXT_S3_ACCESS_KEY_ID: KEYS.accessKeyId, NUXT_S3_SECRET_ACCESS_KEY: KEYS.secretAccessKey })
  })
  afterAll(() => server?.stop())

  const clip = new Uint8Array(2048).fill(7)
  const exercise = { name: 'Panca di Marta', muscle: 'petto', equipment: 'bilanciere', measure: 'reps', loaded: true, step: '2.5', loadNote: null, videoUrl: null }
  const upload = async (call: Call, bytes = clip) => {
    const { key, uploadUrl } = (await call('POST', '/api/v1/exercises/video', { type: 'video/mp4', size: bytes.length })).json()
    expect(await put(uploadUrl, bytes, 'video/mp4')).toBe(200)
    return key as string
  }

  it('video: caricamento, riproduzione, sostituzione, isolamento', async () => {
    const marta = await coach('Marta')
    expect((await marta('POST', '/api/v1/exercises/video', { type: 'video/mp4', size: 100_000_001 })).status).toBe(400)
    expect((await marta('POST', '/api/v1/exercises/video', { type: 'text/html', size: 10 })).status).toBe(400)
    const { key: missing, uploadUrl } = (await marta('POST', '/api/v1/exercises/video', { type: 'video/mp4', size: clip.length })).json()
    expect(await put(uploadUrl, new Uint8Array(4096), 'video/mp4')).toBe(403)
    expect(await put(uploadUrl, clip, 'text/html')).toBe(403)
    expect((await marta('POST', '/api/v1/exercises', { ...exercise, videoKey: missing })).status).toBe(422)

    const key = await upload(marta)
    const { id } = (await marta('POST', '/api/v1/exercises', { ...exercise, videoKey: key })).json()
    const own = (await marta('GET', '/api/v1/exercises')).json().find((e: { id: string }) => e.id === id)
    expect(own).toMatchObject({ videoOwn: true, videoUrl: `${server.base}/api/v1/videos/${id}` })
    expect(JSON.stringify(own)).not.toContain(key)
    // Chi si allena apre il link nel browser del telefono, dove non c'è una sessione.
    const watch = () => server.person()('GET', `/api/v1/videos/${id}`)
    const { status, location } = await watch()
    expect(status).toBe(302)
    expect(new Uint8Array(await (await fetch(location!)).arrayBuffer())).toEqual(clip)

    const luca = await coach('Luca')
    expect((await luca('POST', '/api/v1/exercises', { ...exercise, videoKey: key })).status).toBe(404)
    expect((await luca('PATCH', `/api/v1/exercises/${id}`, { videoKey: null })).status).toBe(404)

    const other = await upload(marta, new Uint8Array(1000).fill(9))
    expect((await marta('PATCH', `/api/v1/exercises/${id}`, { videoKey: other })).status).toBe(200)
    expect((await (await fetch((await watch()).location!)).arrayBuffer()).byteLength).toBe(1000)
    // Il file sostituito viene eliminato davvero.
    await expect.poll(() => fetch(location!).then(r => r.status), { timeout: 15_000 }).toBe(404)
    expect((await marta('PATCH', `/api/v1/exercises/${id}`, { videoKey: null })).status).toBe(200)
    expect((await watch()).status).toBe(404)
  }, 40_000)

  it('foto: solo con consenso, visibili al coach, eliminate con l\'account', async () => {
    const marta = await coach('Marta')
    const { id: clientId } = (await marta('POST', '/api/v1/clients', { name: 'Giulia' })).json()
    const { code } = (await marta('POST', `/api/v1/clients/${clientId}/invite`, {})).json()
    const giulia = await signUp('Giulia')
    await giulia('POST', '/api/v1/invites/accept', { code })
    const id = randomUUID()
    const photo = { id, pose: 'front', takenOn: '2026-12-25', size: clip.length }
    expect((await giulia('POST', '/api/v1/client/photos', photo)).status).toBe(403)
    await giulia('POST', '/api/v1/client/consents', { kind: 'photos', granted: true, textVersion: '2026-12' })
    const { uploadUrl } = (await giulia('POST', '/api/v1/client/photos', photo)).json()
    expect(await put(uploadUrl, clip, 'image/jpeg')).toBe(200)
    expect((await giulia('POST', `/api/v1/client/photos/${id}`)).status).toBe(200)
    const [seen] = (await marta('GET', `/api/v1/clients/${clientId}/photos`)).json()
    expect((await fetch(seen.url)).status).toBe(200)
    // Senza firma il file non si apre.
    expect((await fetch(seen.url.split('?')[0])).status).toBe(403)
    const luca = await coach('Luca')
    expect((await luca('GET', `/api/v1/clients/${clientId}/photos`)).status).toBe(404)
    expect((await giulia('DELETE', '/api/v1/account', { password: 'una-password-lunga' })).status).toBe(200)
    await expect.poll(() => fetch(seen.url).then(r => r.status), { timeout: 15_000 }).toBe(404)
  }, 40_000)

  it('video di tecnica: consenso, visibile solo quando arriva, commento del coach, eliminato davvero', async () => {
    const marta = await coach('Marta')
    const { id: clientId } = (await marta('POST', '/api/v1/clients', { name: 'Giulia' })).json()
    const { code } = (await marta('POST', `/api/v1/clients/${clientId}/invite`, {})).json()
    const giulia = await signUp('Giulia')
    await giulia('POST', '/api/v1/invites/accept', { code })
    const id = randomUUID()
    const video = { id, exerciseId: 'base-squat', exerciseName: 'Squat', note: 'Scendo abbastanza?', type: 'video/mp4', size: clip.length }
    expect((await giulia('POST', '/api/v1/client/videos', video)).status).toBe(403)
    await giulia('POST', '/api/v1/client/consents', { kind: 'videos', granted: true, textVersion: '2027-01' })
    const { uploadUrl } = (await giulia('POST', '/api/v1/client/videos', video)).json()
    expect((await giulia('POST', `/api/v1/client/videos/${id}`)).status).toBe(422)
    const seen = async () => (await marta('GET', `/api/v1/clients/${clientId}/form-videos`)).json()
    expect(await seen()).toEqual([])
    expect(await put(uploadUrl, clip, 'video/mp4')).toBe(200)
    expect((await giulia('POST', `/api/v1/client/videos/${id}`)).status).toBe(200)
    expect((await marta('GET', '/api/v1/today')).json().videos).toMatchObject([{ id, exercise: 'Squat' }])
    const [{ url }] = await seen()
    expect((await fetch(url)).status).toBe(200)
    expect((await marta('POST', `/api/v1/form-videos/${id}/reply`, { reply: 'Sì, tieni le ginocchia fuori.', moments: [{ at: 2.4, note: '', shapes: [] }, { at: 1.5, note: 'Qui', shapes: [{ kind: 'angle', points: [[0.2, 0.4], [0.5, 0.6], [0.7, 0.3]] }] }] })).status).toBe(200)
    expect((await marta('POST', `/api/v1/form-videos/${id}/reply`, { reply: '', moments: [{ at: 1, note: '', shapes: [] }] })).status).toBe(400)
    expect((await seen())[0].moments).toEqual([{ at: 1.5, note: 'Qui', shapes: [{ kind: 'angle', points: [[0.2, 0.4], [0.5, 0.6], [0.7, 0.3]] }] }])
    expect((await giulia('GET', '/api/v1/client/videos')).json()).toMatchObject([{ id, reply: 'Sì, tieni le ginocchia fuori.' }])
    expect((await marta('GET', '/api/v1/today')).json().videos).toEqual([])
    expect((await giulia('DELETE', `/api/v1/client/videos/${id}`)).status).toBe(200)
    await expect.poll(() => fetch(url).then(r => r.status), { timeout: 15_000 }).toBe(404)
  }, 40_000)
})
