import { canBrand, profileOf } from '../../../services/profile.ts'

export default coachHandler({}, async ({ tx, organizationId }) => {
  const { organization, ...found } = await profileOf(tx, organizationId)
  return { ...found, canBrand: canBrand(organization), address: `${useRuntimeConfig().publicUrl}/c/` }
})
