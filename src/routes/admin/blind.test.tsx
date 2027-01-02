import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminApplicationDetail } from '@shared/api'
import { deferred, fakeApi } from '@/test/fake-api'
import { AdminApplication } from './application'
import { AdminReview } from './review'

const NAME = 'Mira Moreau'

const detail = (blinded: boolean): AdminApplicationDetail => ({
  id: 'app1',
  type: 'hacker',
  status: 'under_review',
  alias: 'A3F9',
  blinded,
  applicantName: blinded ? null : NAME,
  applicantEmail: blinded ? null : 'mira@example.edu',
  answers: blinded ? { school: 'UC Berkeley' } : { firstName: 'Mira', school: 'UC Berkeley' },
  submittedAt: 1,
  createdAt: 1,
  updatedAt: 1,
  reviews: [],
  myReview: {
    id: 'r1',
    reviewerId: 'me',
    reviewerName: 'Me',
    technical: 2,
    passion: 2,
    fit: 2,
    total: 6,
    comment: 'first pass',
    createdAt: 1,
  },
})

const asQueue = (application: AdminApplicationDetail) => ({
  application,
  remaining: 1,
  calibration: { myAverage: null, teamAverage: null, myCount: 0, teamCount: 0 },
})

const pages = [
  {
    page: 'review queue',
    path: '/admin/review',
    body: (blinded: boolean) => asQueue(detail(blinded)),
  },
  {
    page: 'application page',
    path: '/admin/applications/app1',
    body: (blinded: boolean) => ({ application: detail(blinded) }),
  },
]

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/review" element={<AdminReview />} />
        <Route path="/admin/applications/:id" element={<AdminApplication />} />
      </Routes>
    </MemoryRouter>,
  )

const toggle = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const comment = () => screen.getByPlaceholderText(/^optional/i)

beforeEach(() => {
  window.localStorage.clear()
  // Motion rejects animations cut short by an unmount, so there are none here.
  vi.spyOn(window, 'matchMedia').mockReturnValue({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as MediaQueryList)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe.each(pages)('blind mode on the $page', ({ path, body }) => {
  it('ignores an identity that arrives after blind is back on', async () => {
    const identity = deferred()
    const answered = deferred()
    fakeApi(async (call) => {
      const blinded = call.path.endsWith('blind=1')
      if (!blinded) {
        await identity.promise
        setTimeout(answered.resolve, 20)
      }
      return { body: body(blinded) }
    })
    open(path)
    await screen.findByText(/blind mode is on/i)

    toggle(/blind on/i)
    toggle(/identity shown/i)
    identity.resolve()
    await answered.promise

    expect(screen.getByText(/blind mode is on/i)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('Mira')
  })

  it('hides the identity at once, even if the blind copy never loads', async () => {
    window.localStorage.setItem('nch:blind', 'false')
    fakeApi((call) => (call.path.endsWith('blind=1') ? { status: 500 } : { body: body(false) }))
    open(path)
    await screen.findAllByText(new RegExp(NAME))

    toggle(/identity shown/i)

    expect(document.body.textContent).not.toMatch(/Mira|mira@/)
  })

  it('keeps an unsaved review across the toggle', async () => {
    const calls = fakeApi((call) => ({ body: body(call.path.endsWith('blind=1')) }))
    open(path)
    await waitFor(() => expect(comment()).toHaveValue('first pass'))
    fireEvent.change(comment(), { target: { value: 'second thoughts' } })
    fireEvent.click(screen.getByRole('button', { name: 'Technical: 5' }))

    toggle(/blind on/i)
    await screen.findAllByText(new RegExp(NAME))

    expect(calls).toHaveLength(2)
    expect(comment()).toHaveValue('second thoughts')
    expect(screen.getByRole('button', { name: 'Technical: 5' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

describe('an application that will not load', () => {
  it.each([
    { status: 404, heading: 'No such application' },
    { status: 500, heading: 'Could not load that application' },
  ])('says "$heading" on a $status', async ({ status, heading }) => {
    fakeApi(() => ({ status }))
    open('/admin/applications/app1')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(heading)
  })
})
