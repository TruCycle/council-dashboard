// The one place where the web app gets its data.
//
// Today it returns the stand-in of silo KD. To swap to the fixtures of silo
// KA, replace the import below with:
//   import { showcase } from '@council/fixtures'
// and add "@council/fixtures": "*" to web/package.json. Change nothing else:
// no screen imports the stand-in.
//
// This module makes no network call. The Worker route replaces it later.
import type { Showcase } from './showcase'
import { standin as showcase } from './standin'

export type { Showcase } from './showcase'

export function loadShowcase(): Promise<Showcase> {
  return Promise.resolve(showcase)
}
