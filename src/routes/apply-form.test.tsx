import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { deferred, fakeApi } from '@/test/fake-api'
import { AuthProvider } from '@/lib/auth'
import { ApplyFormPage } from './apply-form'

const complete = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  school: 'UC Berkeley',
  gradYear: 2028,
  major: 'EECS',
  experienceLevel: 'first',
  tracks: ['AI'],
  tshirtSize: 'M',
  whyNotCalHacks: 'a'.repeat(60),
  proudestProject: 'b'.repeat(60),
}

const draft = (answers: object) => ({
  application: { id: 'app1', type: 'hacker', status: 'draft', answers },
})

const renderForm = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <ApplyFormPage type="hacker" />
      </AuthProvider>
    </MemoryRouter>,
  )

const type = async (label: string, value: string) =>
  fireEvent.change(await screen.findByLabelText(label, { exact: false }), { target: { value } })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('saves the last edit when someone leaves before the autosave fires', async () => {
  const calls = fakeApi(({ method }) => ({ body: method === 'POST' ? draft({}) : {} }))
  const view = renderForm()
  await type('School', 'UC Berkeley')
  view.unmount()

  const saves = calls.filter((c) => c.method === 'PATCH')
  expect(saves).toEqual([
    {
      method: 'PATCH',
      path: '/applications/app1',
      body: { answers: { school: 'UC Berkeley' } },
      keepalive: true,
    },
  ])
})

it('saves the last edit when the page is hidden, and only once', async () => {
  const calls = fakeApi(({ method }) => ({ body: method === 'POST' ? draft({}) : {} }))
  const view = renderForm()
  await type('School', 'UC Berkeley')
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  fireEvent(document, new Event('visibilitychange'))
  view.unmount()

  expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1)
})

it('does not send a second save behind the submit', async () => {
  const save = deferred()
  const calls = fakeApi(async ({ method, path }) => {
    if (method === 'PATCH') await save.promise
    return { body: path === '/applications' ? draft(complete) : {} }
  })
  const view = renderForm()
  await type('School', 'Waterloo')
  fireEvent.click(screen.getByRole('tab', { name: /review/i }))
  fireEvent.click(screen.getByRole('button', { name: 'Submit application' }))

  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
  await new Promise((resolve) => setTimeout(resolve, 900))
  save.resolve()
  await waitFor(() => expect(calls.at(-1)?.path).toBe('/applications/app1/submit'))
  view.unmount()

  const saves = calls.filter((c) => c.method === 'PATCH')
  expect(saves).toHaveLength(1)
  expect(saves[0]?.body).toMatchObject({ answers: { school: 'Waterloo' } })
})
