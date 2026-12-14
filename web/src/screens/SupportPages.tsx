import type { ReactNode } from 'react'
import { AppLink } from '../parts/AppLink'
import { Badge, Card, CAPTION, TEXT_LINK } from '../parts'
import { StaticPage } from './Placeholder'

/** A 44 px high target. The padding and the negative margin cancel, so the line does not move. */
const INLINE_LINK = `${TEXT_LINK} -my-3 inline-block py-3`

function ProseList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-5 text-tc-brand-body">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function SupportCard({
  title,
  eyebrow,
  children,
}: {
  title: string
  eyebrow?: ReactNode
  children: ReactNode
}) {
  return (
    <Card title={title} eyebrow={eyebrow} className="max-w-3xl">
      <div className="mt-3 space-y-3 text-sm leading-5 text-tc-brand-body">{children}</div>
    </Card>
  )
}

/**
 * Report a data issue. Static only. The page does not send a form, open a
 * mailbox, or call the network (rule R-23).
 */
export function DataIssuePage() {
  return (
    <StaticPage
      title="Report a data issue"
      lead="Note what looks wrong. This page does not send a message."
    >
      <div className="flex flex-col gap-4">
        <SupportCard
          title="What to note"
          eyebrow={<Badge tone="neutral">No send</Badge>}
        >
          <p>Write these points down and send them through your council&apos;s usual channel to TruCycle:</p>
          <ProseList
            items={[
              'The screen and the week you looked at.',
              'The figure or label that looks wrong.',
              'What you expected to see, in one short sentence.',
              'The time of day (UK) when you saw it.',
            ]}
          />
        </SupportCard>
        <SupportCard title="What this page does not do">
          <p>
            This page has no form and no send button. It does not open your mail app. It does not call the
            network. Nothing you type on other screens is kept here.
          </p>
          <p className={CAPTION}>
            A suppressed figure (shown as the word “Suppressed”) is a privacy rule, not a data fault. Ask about
            those only if the same figure appears as a number on another screen of the same week. A dash means
            that no figure was supplied.
          </p>
        </SupportCard>
      </div>
    </StaticPage>
  )
}

/**
 * Privacy notice for the synthetic showcase. The formal resident notice waits
 * for the owner (package L4 / DEP-343).
 */
export function PrivacyPage() {
  return (
    <StaticPage title="Privacy notice" lead="This showcase uses synthetic data only.">
      <div className="flex flex-col gap-4">
        <SupportCard
          title="Showcase data"
          eyebrow={<Badge tone="neutral">Synthetic</Badge>}
        >
          <p>
            The council dashboard showcase shows invented councils, wards and counts. It holds no real
            resident, address, postcode or place name.
          </p>
          <ProseList
            items={[
              'Counts are for a council area only. They are not a list of items or people.',
              'Small counts are hidden so that a person cannot be found by subtraction.',
              'The dashboard is read only. No item can be listed, claimed, collected, edited or removed here.',
            ]}
          />
        </SupportCard>
        <SupportCard title="Formal notice">
          <p>
            The formal resident privacy notice and the data-sharing agreement with each pilot council are
            still drafts. They need the owner&apos;s approval before any real council data is shown.
          </p>
          <p className={CAPTION}>
            Until then, treat every screen as a synthetic demonstration. See also{' '}
            <AppLink to="/accessibility" className={INLINE_LINK}>
              Accessibility
            </AppLink>
            .
          </p>
        </SupportCard>
      </div>
    </StaticPage>
  )
}

/**
 * Accessibility statement for the showcase. Automated axe checks are evidence
 * for the build, not a certificate.
 */
export function AccessibilityPage() {
  return (
    <StaticPage
      title="Accessibility"
      lead="How the showcase screens are meant to work with assistive tools."
    >
      <div className="flex flex-col gap-4">
        <SupportCard
          title="What we aim for"
          eyebrow={<Badge tone="neutral">WCAG 2.2 AA aim</Badge>}
        >
          <ProseList
            items={[
              'Each screen has one main heading. After a move, focus lands on that heading.',
              'A skip link moves focus to the main content without changing the address.',
              'Tables expose captions and spoken text for suppressed and empty cells.',
              'Controls are usable with a keyboard. Menu Escape closes the small-screen menu.',
            ]}
          />
        </SupportCard>
        <SupportCard title="What the build checks">
          <p>
            Acceptance tests run axe-core on each showcase screen. A green check means the automated rules
            found no issue on that run. It is not a certificate and it does not replace a human review.
          </p>
          <p className={CAPTION}>
            If a screen blocks you, note the screen name and the tool you use, then follow{' '}
            <AppLink to="/data-issue" className={INLINE_LINK}>
              Report a data issue
            </AppLink>
            .
          </p>
        </SupportCard>
      </div>
    </StaticPage>
  )
}
