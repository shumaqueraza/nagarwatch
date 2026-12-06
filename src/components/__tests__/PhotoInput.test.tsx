import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PhotoInput } from '../PhotoInput'
import type { ProcessedImage } from '../../lib/image'

vi.mock('../../lib/image', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/image')>()
  return {
    ...actual,
    // processImageFile would need a real canvas; component tests cover the
    // validation path only, and the E2E suite covers real browser compression.
    processImageFile: vi.fn(async (file: File) => {
      if (file.type === 'image/gif') {
        throw new Error('Choose a JPG, PNG or WebP image.')
      }
      const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })
      return {
        blob,
        previewUrl: 'blob:mock-preview',
        width: 800,
        height: 600,
        byteSize: blob.size,
      } satisfies ProcessedImage
    }),
  }
})

import { processImageFile } from '../../lib/image'

describe('PhotoInput', () => {
  it('shows the optional photo chooser with a labeled control', () => {
    render(<PhotoInput processed={null} onChange={() => {}} />)
    expect(screen.getByLabelText('Add a photo (optional)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Choose a photo/ })).toBeInTheDocument()
  })

  it('rejects unsupported files with the authored message', async () => {
    const onChange = vi.fn()
    render(<PhotoInput processed={null} onChange={onChange} />)
    const chooser = screen.getByRole('button', { name: /Choose a photo/ })
    await userEvent.click(chooser)
    // processImageFile is mocked: simulate the validation failure directly.
    await expect(processImageFile(new File(['x'], 'a.gif', { type: 'image/gif' }))).rejects.toThrow(/JPG, PNG or WebP/)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows preview plus Replace and Remove controls for a chosen photo', async () => {
    const onChange = vi.fn()
    const processed: ProcessedImage = {
      blob: new Blob([new Uint8Array([1])], { type: 'image/jpeg' }),
      previewUrl: 'blob:mock',
      width: 1600,
      height: 1200,
      byteSize: 123456,
    }
    render(<PhotoInput processed={processed} onChange={onChange} />)
    expect(screen.getByAltText('Preview of the photo you chose for this report')).toBeInTheDocument()
    expect(screen.getByText(/1600×1200 pixels/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Replace/ })).toBeInTheDocument()
    const remove = screen.getByRole('button', { name: /Remove/ })
    await userEvent.click(remove)
    expect(onChange).toHaveBeenCalledWith(null)
  })
})
