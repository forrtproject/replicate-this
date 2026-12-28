import { Link, Navigate, type RouteObject } from 'react-router-dom'
import { RootLayout } from '@/components/layout/RootLayout'
import { RequireAuth } from '@/components/auth/RequireAuth'
import { SignInPage } from '@/pages/SignInPage'
import { RegistryPage } from '@/pages/RegistryPage'
import { NominatePage } from '@/pages/NominatePage'
import { NominationDetailPage } from '@/pages/NominationDetailPage'
import { EditNominationPage } from '@/pages/EditNominationPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { ConnectAccountPage } from '@/pages/ConnectAccountPage'
import { WelcomePage } from '@/pages/WelcomePage'
import { AdminPage } from '@/pages/AdminPage'
import { CommentsModerationPage } from '@/pages/CommentsModerationPage'
import { UsersPage } from '@/pages/UsersPage'
import { DocPage } from '@/pages/DocPage'
import { ResearcherPage } from '@/pages/ResearcherPage'
import { NotFoundPage } from '@/pages/stubs'
import { PAGES } from '@/lib/seo'

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <Navigate to="/nominations" replace /> },
      { path: 'nominations', element: <RegistryPage /> },
      // Old name for the list; kept so existing links and bookmarks still work.
      { path: 'registry', element: <Navigate to="/nominations" replace /> },
      { path: 'researchers/:token', element: <ResearcherPage /> },
      { path: 'nominations/:id', element: <NominationDetailPage /> },
      {
        path: 'nominations/:id/edit',
        element: (
          <RequireAuth>
            <EditNominationPage />
          </RequireAuth>
        ),
      },
      { path: 'sign-in', element: <SignInPage /> },
      // Outside RequireAuth, whose onboarding redirect would interrupt it.
      { path: 'connect-account', element: <ConnectAccountPage /> },
      {
        path: 'guidelines',
        element: (
          <DocPage
            src="/nomination-guidelines.md"
            title={PAGES.guidelines.title}
            description={PAGES.guidelines.description}
            footer={
              <div className="flex flex-wrap items-center gap-4">
                <Link to="/nominate" className="btn-primary">
                  Nominate a study
                </Link>
                <Link to="/nominations" className="text-sm font-medium text-brand-deep hover:underline">
                  Search existing nominations
                </Link>
              </div>
            }
          />
        ),
      },
      {
        path: 'code-of-conduct',
        element: (
          <DocPage
            src="/code-of-conduct.md"
            title={PAGES.codeOfConduct.title}
            description={PAGES.codeOfConduct.description}
          />
        ),
      },
      {
        path: 'nominate',
        element: (
          <RequireAuth>
            <NominatePage />
          </RequireAuth>
        ),
      },
      {
        path: 'dashboard',
        element: (
          <RequireAuth>
            <DashboardPage />
          </RequireAuth>
        ),
      },
      {
        path: 'profile',
        element: (
          <RequireAuth>
            <ProfilePage />
          </RequireAuth>
        ),
      },
      {
        path: 'welcome',
        element: (
          <RequireAuth>
            <WelcomePage />
          </RequireAuth>
        ),
      },
      {
        path: 'admin',
        element: (
          <RequireAuth role="maintainer">
            <AdminPage />
          </RequireAuth>
        ),
      },
      {
        path: 'admin/comments',
        element: (
          <RequireAuth role="maintainer">
            <CommentsModerationPage />
          </RequireAuth>
        ),
      },
      {
        path: 'admin/users',
        element: (
          <RequireAuth role="maintainer">
            <UsersPage />
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
