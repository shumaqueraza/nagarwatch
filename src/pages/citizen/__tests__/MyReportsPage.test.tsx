import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

const getMyReports = vi.fn()

vi.mock('../../../lib/api/reports', () => ({
  getMyReports: (...args: unknown[]) => getMyReports(...args),
  createReport: vi.fn(),
  uploadReportImage: vi.fn(),
  attachReportImage: vi.fn(),
  getMyReportDetail: vi.fn(),
  requestReview: vi.fn(),
  getOrCreateSubmissionKey: vi.fn(),
  clearSubmissionKey: vi.fn(),
}))

import { MyReportsPage } from '../MyReportsPage'

const sampleReport = (id: string, status: string) => ({
  id,
  reporter_id: 'user-1',
  category: 'overflowing_bin',
  description: null,
  latitude: 12.97,
  longitude: 77.59,
  landmark: null,
  status,
  severity: null,
  assigned_team: null,
  photo_path: null,
  resolution_photo_path: null,
  resolution_note: null,
  rejection_reason: null,
  ai_category: null,
  ai_severity: null,
  ai_description: null,
  ai_processed_at: null,
  ai_consent_at: null,
  version: 1,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-02T10:00:00Z',
  last_public_update_at: '2026-12-02T10:00:00Z',
})

function renderPage(initialEntry = '/reports') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <MyReportsPage />
    </MemoryRouter>,
  )
}

describe('MyReportsPage states', () => {
  it('shows a loading state first', () => {
    getMyReports.mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('shows an honest empty state with a next step', async () => {
    getMyReports.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 5 })
    renderPage()
    expect(await screen.findByText(/submitted any reports yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Report a problem/ })).toBeInTheDocument()
  })

  it('shows an error state with a retry action', async () => {
    getMyReports.mockRejectedValue(new Error('Failed to fetch'))
    renderPage()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  it('shows populated data with status text, category and dates', async () => {
    getMyReports.mockResolvedValue({
      items: [sampleReport('abc-1', 'in_progress'), sampleReport('abc-2', 'resolved')],
      total: 2,
      page: 1,
      page_size: 5,
    })
    renderPage()
    expect(await screen.findByText('Overflowing bin - NW-ABC-1')).toBeInTheDocument()
    expect(screen.getAllByText('In progress').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Resolved').length).toBeGreaterThan(0)
    expect(screen.getByText(/1–2 of 2 reports/)).toBeInTheDocument()
  })

  it('pages reports five at a time', async () => {
    const user = userEvent.setup()
    getMyReports.mockResolvedValue({
      items: [sampleReport('abc-1', 'pending'), sampleReport('abc-2', 'pending')],
      total: 12,
      page: 1,
      page_size: 5,
    })
    renderPage('/reports')
    await waitFor(() => expect(getMyReports).toHaveBeenCalledWith(1, 5, null))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(getMyReports).toHaveBeenLastCalledWith(2, 5, null))
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    await waitFor(() => expect(getMyReports).toHaveBeenLastCalledWith(1, 5, null))
  })

  it('passes the status filter from the URL to the server-side query', async () => {
    getMyReports.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 5 })
    renderPage('/reports?status=pending')
    await waitFor(() => expect(getMyReports).toHaveBeenCalledWith(1, 5, 'pending'))
    expect(await screen.findByText(/No reports with this status/)).toBeInTheDocument()
  })

  it('filters via the status select', async () => {
    const user = userEvent.setup()
    getMyReports.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 5 })
    renderPage()
    await waitFor(() => expect(getMyReports).toHaveBeenCalled())
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'rejected')
    await waitFor(() => expect(getMyReports).toHaveBeenLastCalledWith(1, 5, 'rejected'))
  })
})
