import React from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import Paste from './Paste'

afterEach(() => {
  cleanup()
  delete window.DatavizTrialGate
})

function setup() {
  const setUserInput = jest.fn()
  const setLoadingError = jest.fn()
  const { container } = render(
    <Paste
      userInput=""
      setUserInput={setUserInput}
      setLoadingError={setLoadingError}
    />
  )
  return { textarea: container.querySelector('textarea'), setUserInput, setLoadingError }
}

test('without the library typing calls setUserInput synchronously', () => {
  const { textarea, setUserInput, setLoadingError } = setup()
  fireEvent.change(textarea, { target: { value: 'a,b' } })
  expect(setUserInput).toHaveBeenCalledWith('a,b')
  expect(setLoadingError).toHaveBeenCalledWith(null)
})

test('for a member (allow) typing runs synchronously', () => {
  window.DatavizTrialGate = {
    guard: (action, fn) => (...args) => fn(...args),
    isPreview: () => false,
  }
  const { textarea, setUserInput } = setup()
  fireEvent.change(textarea, { target: { value: 'a,b' } })
  expect(setUserInput).toHaveBeenCalledTimes(1)
  expect(setUserInput).toHaveBeenCalledWith('a,b')
  expect(textarea.getAttribute('data-dvz-gate')).toBe('import_paste')
})

test('in preview (block) typing is stopped', () => {
  const guard = jest.fn(() => () => undefined)
  window.DatavizTrialGate = { guard, isPreview: () => true }
  const { textarea, setUserInput } = setup()
  fireEvent.change(textarea, { target: { value: 'a,b' } })
  expect(guard).toHaveBeenCalledWith('import_paste', expect.any(Function))
  expect(setUserInput).not.toHaveBeenCalled()
})
