import { useEffect } from 'react'
import { AppLink } from '../parts/AppLink'
import { Badge, Banner, Brand, CAPTION, LinkButton, TEXT_LINK } from '../parts'

/** A 44 px high target. The padding and the negative margin cancel, so the line does not move. */
const INLINE_LINK = `${TEXT_LINK} -my-3 inline-block py-3`

/**
 * S1 Sign in. A static page. Cloudflare Access signs the officer in before
 * the dashboard opens: this page has no password field and makes no call.
 */
export function S01SignIn() {
  useEffect(() => {
    document.title = 'Sign in · TruCycle council dashboard'
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-tc-brand-haze text-sm leading-5 text-tc-brand-ink">
      <Banner />
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
        <div className="grid w-full max-w-[1040px] overflow-hidden rounded-tc-xl border border-tc-brand-line bg-tc-brand-surface md:grid-cols-2">
          <div className="on-dark flex flex-col gap-5 bg-tc-brand-deep p-6 text-tc-brand-surface sm:p-12 md:min-h-[600px]">
            <Brand />
            <div className="mt-8 md:mt-auto">
              <Badge tone="strong">Council dashboard</Badge>
              <p className="mt-4 text-[28px] leading-[34px] font-semibold tracking-[-0.03em] sm:text-4xl sm:leading-[42px]">
                Reuse and bulky waste data for your council area.
              </p>
              <p className="mt-4 text-base leading-6 text-tc-brand-onDeep">
                Counts for your zones, updated each week. Your council sees its own data only.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-[18px] p-6 sm:p-12">
            <h1 className="text-[30px] leading-9 font-semibold tracking-[-0.02em]">Sign in</h1>
            <p className="text-base leading-6 text-tc-brand-body">For accredited council officials.</p>
            <LinkButton to="/" variant="primary" className="min-h-12">
              Continue with your council account
            </LinkButton>
            <p className={CAPTION}>
              Your council&apos;s identity provider signs you in with multi-factor authentication. TruCycle keeps no
              council password.
            </p>
            <section aria-labelledby="read-only-title" className="flex flex-col gap-1.5 rounded-tc-md bg-tc-brand-soft p-4">
              <h2 id="read-only-title" className="text-sm leading-5 font-semibold">
                This dashboard is read only
              </h2>
              <p className={CAPTION}>
                No item can be listed, claimed or collected here. You can view counts, export files and upload your
                council&apos;s own totals.
              </p>
            </section>
            <p className={CAPTION}>
              No access? Ask your council&apos;s dashboard owner.{' '}
              <AppLink to="/privacy" className={INLINE_LINK}>
                Privacy notice
              </AppLink>{' '}
              ·{' '}
              <AppLink to="/accessibility" className={INLINE_LINK}>
                Accessibility
              </AppLink>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
