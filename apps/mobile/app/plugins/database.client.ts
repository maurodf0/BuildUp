import { Capacitor } from '@capacitor/core'
import { serialized } from '~/db/driver'
import { createRepository } from '~/db/repository'
import type { Repository } from '~/db/repository'
import { migrate } from '~/db/schema'

async function open(): Promise<Repository> {
  const driver = serialized(Capacitor.isNativePlatform()
    ? await (await import('~/db/native')).openNative()
    : (await import('~/db/web')).openWeb())
  await migrate(driver)
  return createRepository(driver)
}

export default defineNuxtPlugin(() => {
  let opening: Promise<Repository> | undefined
  const database = () => {
    opening ??= open().catch((e) => {
      opening = undefined
      throw e
    })
    return opening
  }
  return { provide: { database } }
})
