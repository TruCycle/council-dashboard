import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { COUNCIL_MENU, DATA_ISSUE_ROUTE, flatMenu, STAFF_MENU } from './parts'
import { NotFound, Placeholder } from './screens/Placeholder'
import { S01SignIn } from './screens/S01SignIn'
import { S02Overview } from './screens/S02Overview'
import { S03Outcomes } from './screens/S03Outcomes'
import { S04Funnel } from './screens/S04Funnel'
import { S17Leaderboard } from './screens/S17Leaderboard'
import { S11Definitions } from './screens/S11Definitions'
import { S12Operations } from './screens/S12Operations'
import { S13Admin } from './screens/S13Admin'
import { S09CouncilData } from './screens/S09CouncilData'
import { S10Exports } from './screens/S10Exports'
import { S18States } from './screens/S18States'
import { S05Flows } from './screens/S05Flows'
import { S06StayedWithOwner } from './screens/S06StayedWithOwner'
import { S07Zones } from './screens/S07Zones'
import { S08FlyTipping } from './screens/S08FlyTipping'
import { S16BulkyChain } from './screens/S16BulkyChain'
import { AccessibilityPage, DataIssuePage, PrivacyPage } from './screens/SupportPages'

/** The built screens (silos KD, KE, KF, KG and KH). Every other menu entry gets a placeholder. */
const BUILT: Record<string, () => React.JSX.Element> = {
  '/': S02Overview,
  '/outcomes': S03Outcomes,
  '/outcomes/funnel': S04Funnel,
  '/leaderboard': S17Leaderboard,
  '/council-data': S09CouncilData,
  '/exports': S10Exports,
  '/outcomes/stayed-with-owner': S06StayedWithOwner,
  '/exchange-flows': S05Flows,
  '/zones': S07Zones,
  '/bulky-waste-chain': S16BulkyChain,
  '/fly-tipping': S08FlyTipping,
  '/states': S18States,
  '/definitions': S11Definitions,
}

/** The staff screens (silo KH). Each one asks the Worker before it shows anything. */
const STAFF_BUILT: Record<string, () => React.JSX.Element> = {
  '/staff/operations': S12Operations,
  '/staff/admin': S13Admin,
}

/** The routes of the built screens. Every other menu route is a placeholder. */
export const BUILT_ROUTES: readonly string[] = Object.keys(BUILT)

/**
 * Every route of the dashboard. Each route is a view. No route makes, takes
 * or changes anything (rule R-23).
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<S01SignIn />} />
      {flatMenu(COUNCIL_MENU).map((entry) => {
        const Built = BUILT[entry.to]
        return (
          <Route
            key={entry.to}
            path={entry.to}
            element={Built ? <Built /> : <Placeholder title={entry.label} screen={entry.screen} />}
          />
        )
      })}
      {STAFF_MENU.map((entry) => {
        const Built = STAFF_BUILT[entry.to]
        return (
          <Route
            key={entry.to}
            path={entry.to}
            element={Built ? <Built /> : <Placeholder title={entry.label} screen={entry.screen} staffOnly />}
          />
        )
      })}
      <Route path={DATA_ISSUE_ROUTE} element={<DataIssuePage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/accessibility" element={<AccessibilityPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
