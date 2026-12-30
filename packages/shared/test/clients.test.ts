import { describe, expect, it } from 'vitest'
import { importable, parseDay, readClients, splitTable } from '../src/index.ts'

describe('importare clienti', () => {
  it('legge un incolla da Excel con titoli, in qualsiasi ordine', () => {
    const { rows, ignored } = readClients(splitTable('Cognome\tNome\tCellulare\tScadenza\tEtichette\tSaldo\nRossi\tGiulia\t333 1234567\t31/12/2026\tOnline, Forza\t40\nBianchi\tMarco\t\t\t\t'))
    expect(rows[0]!.client).toEqual({ name: 'Giulia Rossi', phone: '333 1234567', goal: '', tags: ['online', 'forza'], renewsOn: '2026-12-31', privateNote: '' })
    expect(rows[1]!.client.name).toBe('Marco Bianchi')
    expect(ignored).toEqual(['Saldo'])
  })
  it('legge un CSV con virgolette, punto e virgola e righe a capo nelle note', () => {
    const { rows } = readClients(splitTable('\uFEFFNome;Note\r\n"Neri; Anna";"Prima riga\r\nseconda ""riga"""\r\n'))
    expect(rows).toHaveLength(1)
    expect(rows[0]!.client).toMatchObject({ name: 'Neri; Anna', privateNote: 'Prima riga\nseconda "riga"' })
  })
  it('senza titoli usa la prima colonna come nome e riconosce il telefono', () => {
    const { rows } = readClients(splitTable('Giulia Rossi\tdimagrire\t+39 333 1234567\nMarco Bianchi\tforza\t'))
    expect(rows.map(r => [r.client.name, r.client.phone])).toEqual([['Giulia Rossi', '+39 333 1234567'], ['Marco Bianchi', '']])
  })
  it('segnala doppioni e righe senza nome, senza scartare chi ha solo un dato illeggibile', () => {
    const { rows } = readClients(splitTable('Nome\tTelefono\tScadenza\nGiulia  Rossi\tnon so\tboh\ngiulia rossi\t\t\n\t3331234567\t\nLuca Verdi\t\t'), ['LUCA VERDI'])
    expect(rows.map(importable)).toEqual([true, false, false, false])
    expect(rows[0]!.problems.map(p => p.kind)).toEqual(['phone', 'date'])
  })
  it('capisce le date scritte in modi diversi', () => {
    expect(['31/12/2026', '1-2-27', '2026-12-31T00:00:00', '46387', '31/02/2026', 'domani'].map(parseDay)).toEqual(['2026-12-31', '2027-02-01', '2026-12-31', '2026-12-31', null, null])
  })
})
