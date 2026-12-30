/** Cambia insieme al testo mostrato: resta traccia di cosa è stato accettato. Un testo nuovo si chiede di nuovo. */
export const CONSENT_KINDS = ['health', 'photos', 'import', 'videos'] as const
export type ConsentKind = typeof CONSENT_KINDS[number]
export const CONSENT_VERSIONS: Record<ConsentKind, string> = { health: '2027-02', photos: '2026-12', import: '2027-01', videos: '2027-01' }
/** Il primo testo che nomina passi, sonno e acqua: chi l'ha accettato non va richiesto di nuovo per le abitudini. */
export const HABITS_CONSENT = '2027-01'
