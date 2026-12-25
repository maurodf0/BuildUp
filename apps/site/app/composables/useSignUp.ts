import { writeHandoff } from '@buildup/shared'
import type { ProgramContent } from '@buildup/shared'

/** Tutti i pulsanti portano all'iscrizione con ciò che il visitatore ha già fatto: scheda, email, campagna. */
export function useSignUp() {
  const { appUrl } = useRuntimeConfig().public
  const draft = useState<ProgramContent | null>('draft', () => null)
  const campaign = useState('campaign', () => '')
  onMounted(() => {
    const query = new URLSearchParams(location.search)
    const kept = new URLSearchParams([...query].filter(([k]) => k.startsWith('utm_')))
    if (kept.size) campaign.value = `&${kept}`
  })
  const link = (email?: string) => `${appUrl}/accesso?nuovo=1${campaign.value}${writeHandoff({ ...(email ? { email } : {}), ...(draft.value ? { draft: draft.value } : {}) })}`
  return { draft, link, href: computed(() => link()), signIn: `${appUrl}/accesso` }
}
