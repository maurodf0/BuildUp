/** Data nel fuso del telefono, come AAAA-MM-GG. */
export const isoDay = (v = new Date()) => `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
