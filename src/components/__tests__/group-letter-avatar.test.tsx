import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { GroupLetterAvatar } from '../group-letter-avatar'

describe('GroupLetterAvatar', () => {
  it('takes the first letter of a latin group name and uppercases it', () => {
    render(<GroupLetterAvatar group='default' />)
    expect(screen.getByText('D')).toBeInTheDocument()
  })

  it('skips separator characters before the first letter', () => {
    render(<GroupLetterAvatar group='- _ cmb-openai' />)
    expect(screen.getByText('C')).toBeInTheDocument()
  })

  it('keeps a CJK group name initial as-is', () => {
    render(<GroupLetterAvatar group='国内模型-标准' />)
    expect(screen.getByText('国')).toBeInTheDocument()
  })

  it('is decorative so screen readers skip it', () => {
    const { container } = render(<GroupLetterAvatar group='vip' />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('renders nothing for an empty group name', () => {
    const { container } = render(<GroupLetterAvatar group='   ' />)
    expect(container.firstElementChild).toBeNull()
  })

  it('gives the same group the same colour class on every render', () => {
    const { container: first } = render(<GroupLetterAvatar group='CMB-国模' />)
    const { container: second } = render(<GroupLetterAvatar group='CMB-国模' />)
    expect(first.firstElementChild?.className).toBe(
      second.firstElementChild?.className
    )
  })
})
