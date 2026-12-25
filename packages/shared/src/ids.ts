import { v7 } from 'uuid'

/** UUIDv7: generabile offline e ordinabile nel tempo. */
export const newId = (): string => v7()
