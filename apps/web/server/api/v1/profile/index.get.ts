import { profileOf } from '../../../services/profile.ts'

export default coachHandler({}, async ({ tx, organizationId }) => {
  const { organization, ...found } = await profileOf(tx, organizationId)
  return { ...found, canBrand: canUseStudio(organization), address: `${useRuntimeConfig().publicUrl}/c/` }
})
