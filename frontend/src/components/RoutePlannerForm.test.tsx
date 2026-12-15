import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RoutePlannerForm } from '@/components/RoutePlannerForm'

describe('RoutePlannerForm', () => {
  it('validates invalid load weight and submits valid parameters', async () => {
    const user = userEvent.setup()
    const onAnalyze = vi.fn()
    render(<RoutePlannerForm loading={false} onAnalyze={onAnalyze} />)

    const weightInput = screen.getByLabelText(/Load Weight/i)
    await user.clear(weightInput)
    await user.type(weightInput, '250000')
    await user.click(screen.getByRole('button', { name: /Analyze Safest Routes/i }))

    expect(screen.getByText(/Load weight must be between 0 and 200,000 lb/i)).toBeInTheDocument()
    expect(onAnalyze).not.toHaveBeenCalled()

    await user.clear(weightInput)
    await user.type(weightInput, '42000')
    await user.click(screen.getByRole('button', { name: '50 mi' }))
    await user.click(screen.getByRole('button', { name: /Analyze Safest Routes/i }))

    expect(onAnalyze).toHaveBeenCalledTimes(1)
    expect(onAnalyze.mock.calls[0][0].load_weight_lb).toBe(42000)
    expect(onAnalyze.mock.calls[0][0].checkpoint_interval_miles).toBe(50)
  })
})
