import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { COUNCIL_MENU, DATA_ISSUE_ROUTE, flatMenu, STAFF_MENU } from './parts'
import { NotFound, Placeholder } from './screens/Placeholder'
import { S01SignIn } from './screens/S01SignIn'
import { S02Overview } from './screens/S02Overview'
import { S03Outcomes } from './screens/S03Outcomes'
import { S04Funnel } from './screens/S04Funnel'
import { S09CouncilData } from './screens/S09CouncilData'
import { S10Exports } from './screens/S10Exports'
import { S18States } from './screens/S18States'

/** The built screens (silos KD and KF). Every other menu entry gets a placeholder. */
const BUILT: Record<string, () => React.JSX.Element> = {
  '/': S02Overview,
  '/outcomes': S03Outcomes,
  '/outcomes/funnel': S04Funnel,
  '/council-data': S09CouncilData,
  '/exports': S10Exports,
  '/states': S18States,
}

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
      {STAFF_MENU.map((entry) => (
        <Route key={entry.to} path={entry.to} element={<Placeholder title={entry.label} screen={entry.screen} staffOnly />} />
      ))}
      <Route path={DATA_ISSUE_ROUTE} element={<Placeholder title="Report a data issue" />} />
      <Route path="/privacy" element={<Placeholder title="Privacy notice" />} />
      <Route path="/accessibility" element={<Placeholder title="Accessibility" />} />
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
