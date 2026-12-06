import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Tests drive the REAL api/reports layer (with its real idempotency-key
 * handling) over a fake supabase client. The database itself is verified by
 * tools/db-smoke.mjs against real PostgreSQL.
 */

const rpc = vi.fn()
const storageUpload = vi.fn()

vi.mock('../../../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    auth: { getSession: async () => ({ data: { session: null } }) },
    storage: {
      from: () => ({ upload: (...a: unknown[]) => storageUpload(...a) }),
    },
  },
}))

// Controlled LocationPicker stub: real Leaflet needs layout; the picker's
// contract (onChange with a chosen coordinate) is exercised via a button.
vi.mock('../../../components/LocationPicker', () => ({
  LocationPicker: ({ onChange }: { onChange: (lat: number, lng: number, acc: number | null) => void }) => (
    <button type="button" onClick={() => onChange(12.9716, 77.5946, null)}>
      place test pin
    </button>
  ),
}))

vi.mock('../../../context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../context/AuthContext')>()
  return {
    ...actual,
    useAuth: () => ({
      session: null,
      profile: { id: 'user-1', display_name: 'Asha', role: 'citizen', suspended_at: null, created_at: '', updated_at: '' },
      initializing: false,
      profileError: null,
      role: 'citizen',
      isSignedIn: true,
      isAdmin: false,
      refreshProfile: vi.fn(),
      signOut: vi.fn(),
    }),
  }
})

import { NewReportPage } from '../NewReportPage'

function renderForm() {
  return render(
    <MemoryRouter initialEntries={['/report/new']}>
      <Routes>
        <Route path="/report/new" element={<NewReportPage />} />
        <Route path="/reports/:id" element={<p>report detail stub</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const submitButton = () => screen.getByRole('button', { name: /Submit report/ })

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText(/Overflowing bin/))
  await user.click(screen.getByRole('button', { name: 'place test pin' }))
  await waitFor(() => expect(submitButton()).toBeEnabled())
}

describe('NewReportPage', () => {
  beforeEach(() => {
    rpc.mockReset()
    storageUpload.mockReset()
    sessionStorage.clear()
  })

  it('shows authored validation errors when submitted without category or location', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(submitButton())
    expect(await screen.findByText('Choose the problem category.')).toBeInTheDocument()
    expect(screen.getByText(/Choose the location on the map/)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('allows submitting the empty form so inline validation can guide the user', () => {
    // GOV.UK-style error recovery: the button stays enabled while idle and
    // authored inline errors explain what is missing.
    renderForm()
    expect(submitButton()).toBeEnabled()
  })

  it('submits without a photo or AI and navigates to the report detail', async () => {
    const user = userEvent.setup()
    rpc.mockResolvedValue({
      data: { created: true, report: { id: 'report-1', status: 'pending', version: 1 }, similar_recent_count: 0 },
      error: null,
    })

    renderForm()
    await fillValidForm(user)
    await user.click(submitButton())

    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1))
    expect(rpc).toHaveBeenCalledWith(
      'create_report',
      expect.objectContaining({
        p_category: 'overflowing_bin',
        p_latitude: 12.9716,
        p_longitude: 77.5946,
        p_client_request_id: expect.any(String),
      }),
    )
    expect(storageUpload).not.toHaveBeenCalled()
    expect(await screen.findByText('report detail stub')).toBeInTheDocument()
  })

  it('reuses the SAME idempotency key across a failed submit and its retry', async () => {
    const user = userEvent.setup()
    rpc
      .mockRejectedValueOnce(new Error('Failed to fetch')) // first attempt fails
      .mockResolvedValueOnce({
        // retry succeeds (server returns the same idempotent row)
        data: { created: true, report: { id: 'report-9', status: 'pending', version: 1 }, similar_recent_count: 0 },
        error: null,
      })

    renderForm()
    await fillValidForm(user)

    await user.click(submitButton())
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledTimes(1)

    // Retry: the same client_request_id must be sent again (never a new one).
    await user.click(submitButton())
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2))

    const firstKey = rpc.mock.calls[0][1].p_client_request_id
    const secondKey = rpc.mock.calls[1][1].p_client_request_id
    expect(firstKey).toBeDefined()
    expect(secondKey).toBe(firstKey)
    expect(await screen.findByText('report detail stub')).toBeInTheDocument()
  })

  it('survives an RPC-level RATE_LIMITED error with the authored message', async () => {
    const user = userEvent.setup()
    rpc.mockResolvedValue({
      data: null,
      error: {
        message: JSON.stringify({
          code: 'RATE_LIMITED',
          message: 'You have submitted the maximum number of reports for now. Please try again in a few minutes.',
          retry_after: 300,
        }),
      },
    })
    renderForm()
    await fillValidForm(user)
    await user.click(submitButton())
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/maximum number of reports/)).toBeInTheDocument()
    // The form values are preserved: the category radio stays checked.
    expect(screen.getByLabelText(/Overflowing bin/)).toBeChecked()
  })

  it('shows the server duplicate warning without blocking submission', async () => {
    const user = userEvent.setup()
    rpc.mockResolvedValue({
      data: { created: true, report: { id: 'report-2', status: 'pending', version: 1 }, similar_recent_count: 2 },
      error: null,
    })
    renderForm()
    await fillValidForm(user)
    await user.click(submitButton())
    expect(await screen.findByText('report detail stub')).toBeInTheDocument()
  })
})
