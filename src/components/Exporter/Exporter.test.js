import React from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import Exporter from './Exporter'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}))

const originalSerializer = global.XMLSerializer
const originalCreateObjectURL = window.URL.createObjectURL
const originalRevokeObjectURL = window.URL.revokeObjectURL

beforeEach(() => {
  global.XMLSerializer = function () {
    this.serializeToString = () => '<svg></svg>'
  }
  window.URL.createObjectURL = jest.fn(() => 'blob:x')
  window.URL.revokeObjectURL = jest.fn()
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  delete window.DatavizTrialGate
  global.XMLSerializer = originalSerializer
  window.URL.createObjectURL = originalCreateObjectURL
  window.URL.revokeObjectURL = originalRevokeObjectURL
  jest.restoreAllMocks()
})

const rawViz = { _node: { firstChild: {} } }

test('for a member (allow) the download runs synchronously in the click', () => {
  window.DatavizTrialGate = {
    guard: (action, fn) => (...args) => fn(...args),
    isPreview: () => false,
  }
  const { getByText } = render(<Exporter rawViz={rawViz} />)
  fireEvent.click(getByText('exporter.download'))
  expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1)
  expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1)
})

test('without the library the download runs as before', () => {
  const { getByText } = render(<Exporter rawViz={rawViz} />)
  fireEvent.click(getByText('exporter.download'))
  expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1)
})

test('in preview (block) the download is stopped with export_image', () => {
  const guard = jest.fn(() => () => undefined)
  window.DatavizTrialGate = { guard, isPreview: () => true }
  const { getByText } = render(<Exporter rawViz={rawViz} />)
  fireEvent.click(getByText('exporter.download'))
  expect(guard).toHaveBeenCalledWith('export_image', expect.any(Function))
  expect(window.URL.createObjectURL).not.toHaveBeenCalled()
})
