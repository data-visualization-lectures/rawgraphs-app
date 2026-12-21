import React from 'react'
import { act, cleanup, render } from '@testing-library/react'
import useInitialUrlLoad from './useInitialUrlLoad'

const originalFetch = global.fetch
const originalCustomElements = window.customElements

function TestComponent(props) {
  useInitialUrlLoad(props)
  return null
}

function createProps(overrides = {}) {
  return {
    t: (key) => key,
    loadSampleRef: { current: jest.fn() },
    resolveCompatibleToolsForDataUrl: jest.fn(() => Promise.resolve([])),
    applyRecommendedRawgraphsChart: jest.fn(),
    importSerializedProject: jest.fn(),
    installHeaderProcessingToasts: jest.fn(),
    showProcessingToast: jest.fn(),
    showHeaderMessage: jest.fn(),
    setCurrentProjectId: jest.fn(),
    ...overrides,
  }
}

async function flushAsyncWork() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function appendHeader(loadProject = jest.fn()) {
  const header = document.createElement('dataviz-tool-header')
  header.loadProject = loadProject
  document.body.appendChild(header)
  return header
}

beforeEach(() => {
  window.history.pushState({}, '', '/')
  Object.defineProperty(window, 'customElements', {
    configurable: true,
    value: {
      whenDefined: jest.fn(() => Promise.resolve()),
    },
  })
})

afterEach(() => {
  cleanup()
  delete window.DatavizAccess
  delete window.DatavizTrialGate
  document.body.innerHTML = ''
  global.fetch = originalFetch
  Object.defineProperty(window, 'customElements', {
    configurable: true,
    value: originalCustomElements,
  })
  window.history.pushState({}, '', '/')
  jest.clearAllMocks()
})

test('loads a saved project from projectId query parameter', async () => {
  const projectData = { chart: 'rawgraphs.test' }
  const loadProject = jest.fn(() => Promise.resolve(projectData))
  appendHeader(loadProject)
  window.history.pushState({}, '', '/?projectId=project-123')
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(window.customElements.whenDefined).toHaveBeenCalledWith(
    'dataviz-tool-header'
  )
  expect(props.installHeaderProcessingToasts).toHaveBeenCalled()
  expect(loadProject).toHaveBeenCalledWith('project-123')
  expect(props.importSerializedProject).toHaveBeenCalledWith(projectData)
  expect(props.setCurrentProjectId).toHaveBeenCalledWith('project-123')
  expect(window.location.search).toBe('')
})

test('does not load a saved project from legacy project_id query parameter', async () => {
  const loadProject = jest.fn(() => Promise.resolve({}))
  appendHeader(loadProject)
  window.history.pushState({}, '', '/?project_id=legacy-123')
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(window.customElements.whenDefined).not.toHaveBeenCalled()
  expect(loadProject).not.toHaveBeenCalled()
  expect(props.importSerializedProject).not.toHaveBeenCalled()
  expect(window.location.search).toBe('?project_id=legacy-123')
})

test('keeps data_url loading behavior ahead of projectId loading', async () => {
  const dataUrl = 'https://example.com/data.tsv'
  const text = 'label\tvalue\nA\t1'
  const loadProject = jest.fn(() => Promise.resolve({}))
  const compatibleTools = ['rawgraphs/rawgraphs.barchart']
  appendHeader(loadProject)
  global.fetch = jest.fn(() =>
    Promise.resolve({
      text: () => Promise.resolve(text),
    })
  )
  window.history.pushState(
    {},
    '',
    `/?data_url=${encodeURIComponent(dataUrl)}&projectId=project-123`
  )
  const props = createProps({
    resolveCompatibleToolsForDataUrl: jest.fn(() =>
      Promise.resolve(compatibleTools)
    ),
  })

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(global.fetch).toHaveBeenCalledWith(dataUrl)
  expect(props.loadSampleRef.current).toHaveBeenCalledWith(text, '\t')
  expect(props.resolveCompatibleToolsForDataUrl).toHaveBeenCalledWith(dataUrl)
  expect(props.applyRecommendedRawgraphsChart).toHaveBeenCalledWith(
    compatibleTools
  )
  expect(loadProject).not.toHaveBeenCalled()
  expect(window.location.search).toBe('')
})

test('does nothing when loadProject is blocked in preview mode (returns null)', async () => {
  window.DatavizAccess = { state: 'preview' }
  const loadProject = jest.fn(() => Promise.resolve(null))
  appendHeader(loadProject)
  window.history.pushState({}, '', '/?projectId=project-123&lang=en')
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(loadProject).toHaveBeenCalledWith('project-123')
  expect(props.importSerializedProject).not.toHaveBeenCalled()
  expect(props.setCurrentProjectId).not.toHaveBeenCalled()
  expect(props.showHeaderMessage).not.toHaveBeenCalled()
  expect(window.location.search).toBe('?projectId=project-123&lang=en')
})

test('also treats DatavizTrialGate.isPreview() as preview mode', async () => {
  window.DatavizTrialGate = { guard: jest.fn(), isPreview: () => true }
  const loadProject = jest.fn(() => Promise.resolve(null))
  appendHeader(loadProject)
  window.history.pushState({}, '', '/?projectId=project-123')
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(props.showHeaderMessage).not.toHaveBeenCalled()
  expect(window.location.search).toBe('?projectId=project-123')
})

test('shows the load error when loadProject returns null for a member', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  window.DatavizAccess = { state: 'authenticated' }
  const loadProject = jest.fn(() => Promise.resolve(null))
  appendHeader(loadProject)
  window.history.pushState({}, '', '/?projectId=project-123')
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(props.importSerializedProject).not.toHaveBeenCalled()
  expect(props.setCurrentProjectId).not.toHaveBeenCalled()
  expect(props.showHeaderMessage).toHaveBeenCalledWith(
    'app.projectLoadError',
    'error'
  )
  consoleError.mockRestore()
})

test('shows the load error when loadProject returns null and the library is missing', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const loadProject = jest.fn(() => Promise.resolve(null))
  appendHeader(loadProject)
  window.history.pushState({}, '', '/?projectId=project-123')
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(props.showHeaderMessage).toHaveBeenCalledWith(
    'app.projectLoadError',
    'error'
  )
  consoleError.mockRestore()
})

test('removes only projectId after loading a project', async () => {
  const loadProject = jest.fn(() => Promise.resolve({ chart: 'x' }))
  appendHeader(loadProject)
  window.history.pushState(
    {},
    '',
    '/?lang=en&projectId=project-123&dvz_sample=rg-a#top'
  )
  const props = createProps()

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(props.importSerializedProject).toHaveBeenCalled()
  expect(window.location.search).toBe('?lang=en&dvz_sample=rg-a')
  expect(window.location.hash).toBe('#top')
})

test('removes only data_url and keeps other query parameters', async () => {
  const dataUrl = 'https://app.dataviz.jp/data/rawgraphs/Bar%20chart.csv'
  global.fetch = jest.fn(() =>
    Promise.resolve({
      text: () => Promise.resolve('a,b\n1,2'),
    })
  )
  window.history.pushState(
    {},
    '',
    `/?lang=en&data_url=${encodeURIComponent(
      dataUrl
    )}&dvz_resume=abc&dvz_preview=1`
  )
  const onSampleUrlLoaded = jest.fn()
  const props = createProps({ onSampleUrlLoaded })

  render(<TestComponent {...props} />)

  await act(async () => {
    await flushAsyncWork()
  })

  expect(props.loadSampleRef.current).toHaveBeenCalledWith('a,b\n1,2', ',')
  expect(onSampleUrlLoaded).toHaveBeenCalledWith(dataUrl, ',')
  expect(window.location.search).toBe('?lang=en&dvz_resume=abc&dvz_preview=1')
})
