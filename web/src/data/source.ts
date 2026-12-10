// The one place where the web app gets its data.
//
// Today it returns the stand-in of silo KD. To swap to the fixtures of silo
// KA, replace the import below with:
//   import { showcase } from '@council/fixtures/showcase'
// and add "@council/fixtures": "*" to web/package.json. Change nothing else:
// no screen imports the stand-in.
//
// `@council/fixtures/showcase` is the entry that holds council A only. NEVER
// import the root of the package (`@council/fixtures`): it also holds the
// data of other councils, and `npm run check:dist` fails the build for it.
//
// Network code of the web app may live only in this folder, and it only
// reads. Today this module makes no network call.
import type { Showcase } from './showcase'
import { standin as showcase } from './standin'

export type { Showcase } from './showcase'

export function loadShowcase(): Promise<Showcase> {
  return Promise.resolve(showcase)
}
