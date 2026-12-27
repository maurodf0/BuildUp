import type { Brand, Contact, LeadState, PublicPage } from '@buildup/shared'

export interface Lead { id: string, name: string, phone: string, email: string, goal: string, message: string, source: string, state: LeadState, note: string, nextOn: string | null, clientId: string | null, createdAt: string }
export interface Visit { day: string, source: string, count: number }
export interface GrowthData { leads: Lead[], visits: Visit[] }
export interface ProfileData { brand: Brand, contact: Contact, page: PublicPage | null, draft: Omit<PublicPage, 'slug' | 'published'>, canBrand: boolean, address: string }
export const DEFAULT_ACCENT = '#2443f5'
/** Canali suggeriti per i link: il nome finisce nell'indirizzo e nei conteggi. */
export const SOURCES = ['instagram', 'whatsapp', 'google', 'palestra', 'volantino'] as const
