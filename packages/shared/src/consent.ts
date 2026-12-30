/** Cambia insieme al testo mostrato: resta traccia di cosa è stato accettato. Un testo nuovo si chiede di nuovo. */
export const CONSENT_KINDS = ['health', 'photos', 'import', 'videos'] as const
export type ConsentKind = typeof CONSENT_KINDS[number]
export const CONSENT_VERSIONS: Record<ConsentKind, string> = { health: '2027-01', photos: '2026-12', import: '2027-01', videos: '2027-01' }
