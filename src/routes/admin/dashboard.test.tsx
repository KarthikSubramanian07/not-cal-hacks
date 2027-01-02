import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { AdminApplicationRow } from '@shared/api'
import { fakeApi } from '@/test/fake-api'
import { AdminDashboard } from './dashboard'

const row = (n: number): AdminApplicationRow => ({
  id: `app${n}`,
  type: 'hacker',
  status: 'submitted',
  applicantName: `Applicant ${n}`,
  applicantEmail: `a${n}@example.edu`,
  school: '',
  reviewCount: 0,
  avgScore: null,
  submittedAt: 1,
  updatedAt: 1,
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('loads the rest of the pool on request', async () => {
  const pool = [1, 2, 3, 4, 5].map(row)
  const calls = fakeApi(({ path }) => {
    if (!path.startsWith('/admin/applications?')) return { status: 500 }
    const offset = Number(new URLSearchParams(path.split('?')[1]).get('offset') ?? 0)
    return { body: { total: pool.length, applications: pool.slice(offset, offset + 3) } }
  })
  render(
    <MemoryRouter>
      <AdminDashboard />
    </MemoryRouter>,
  )

  expect(await screen.findByText('Showing 3 of 5')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Load more' }))

  expect(await screen.findByText('Applicant 5')).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: /Applicant \d/ })).toHaveLength(5)
  expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  expect(calls.at(-1)?.path).toContain('offset=3')
})
