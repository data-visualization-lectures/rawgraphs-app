import React from 'react'
import { act, cleanup, render } from '@testing-library/react'
import useTrialGate from './useTrialGate'

const originalFetch = global.fetch

const SAMPLE_URL = 'https://app.dataviz.jp/data/rawgraphs/Bar%20chart.tsv'
const SAMPLE_TEXT = 'name\tvalue\nA\t1\nB\t2'

const chart = {
  metadata: { id: 'rawgraphs.barchart', name: 'Bar chart' },
  dimensions: [{ id: 'x', name: 'X' }],
  visualOptions: {
    width: { type: 'number', label: 'Width', default: 600, group: 'artboard' },
  },
}

function createProps(overrides = {}) {
  return {
    charts: [chart],
    dataLoader: {
      dataSource: { type: 'sample' },
      data: { dataTypes: { name: 'string', value: 'number' } },
      separator: '\t',
      thousandsSeparator: ',',
      decimalsSeparator: '.',
      locale: 'ja-JP',
      stackDimension: undefined,
      unstackedColumns: null,
      loadSample: jest.fn(),
    },
    currentChart: chart,
    mapping: { x: { ids: ['a'], value: ['name'] } },
    visualOptions: { width: 600 },
    importSerializedProject: jest.fn(),
    applyRecommendedRawgraphsChart: jest.fn(),
    resolveCatalogEntryForDataUrl: jest.fn(() => Promise.resolve(null)),
    resolveCatalogEntryById: jest.fn(() => Promise.resolve(null)),
    showProcessingToast: jest.fn(),
    showHeaderMessage: jest.fn(),
    t: (key) => key,
    ...overrides,
  }
}

let hookResult
function TestComponent(props) {
  hookResult = useTrialGate(props)
  return null
}

let gateConfig
function installLibrary() {
  gateConfig = null
  window.DatavizTrialGate = {
    configure: jest.fn((config) => {
      gateConfig = config
    }),
    guard: jest.fn((action, fn) => fn),
    isPreview: () => true,
  }
  window.DatavizAccess = {
    state: 'preview',
    normalizeSampleDataUrl: (value) =>
      typeof value === 'string' && value.startsWith('https://app.dataviz.jp/')
        ? new URL(value).href
        : null,
  }
}

function mockFetch(text = SAMPLE_TEXT, ok = true) {
  global.fetch = jest.fn(() =>
    Promise.resolve({
      ok,
      status: ok ? 200 : 404,
      text: () => Promise.resolve(text),
    })
  )
}

async function flush() {
  for (let i = 0; i < 10; i += 1) await Promise.resolve()
}

beforeEach(() => {
  window.history.pushState({}, '', '/')
  installLibrary()
  mockFetch()
})

afterEach(() => {
  cleanup()
  delete window.DatavizTrialGate
  delete window.DatavizAccess
  global.fetch = originalFetch
  window.history.pushState({}, '', '/')
  jest.clearAllMocks()
})

function mount(props) {
  render(<TestComponent {...props} />)
  act(() => {
    hookResult.trackSample({
      catalogId: 'rg-bar',
      url: SAMPLE_URL,
      separator: '\t',
    })
  })
}

test('calls DatavizTrialGate.configure once with the rawgraphs tool id', () => {
  const props = createProps()
  const { rerender } = render(<TestComponent {...props} />)
  rerender(<TestComponent {...createProps()} />)
  expect(window.DatavizTrialGate.configure).toHaveBeenCalledTimes(1)
  expect(gateConfig.toolId).toBe('rawgraphs')
  expect(typeof gateConfig.serializeState).toBe('function')
  expect(typeof gateConfig.restoreState).toBe('function')
})

test('does nothing without the library', () => {
  delete window.DatavizTrialGate
  expect(() => render(<TestComponent {...createProps()} />)).not.toThrow()
})

test('serializeState returns undefined before a sample is loaded', () => {
  render(<TestComponent {...createProps()} />)
  expect(gateConfig.serializeState()).toBeUndefined()
})

test('serialize → restore round trip rebuilds the project', async () => {
  const props = createProps()
  mount(props)

  const saved = JSON.parse(JSON.stringify(gateConfig.serializeState()))
  expect(saved.chartId).toBe('rawgraphs.barchart')
  expect(saved.sample.catalogId).toBe('rg-bar')

  await act(async () => {
    await gateConfig.restoreState(saved, {})
  })

  expect(global.fetch).toHaveBeenCalledWith(SAMPLE_URL)
  expect(props.importSerializedProject).toHaveBeenCalledTimes(1)
  const project = props.importSerializedProject.mock.calls[0][0]
  expect(project.chart).toBe('rawgraphs.barchart')
  expect(project.mapping).toEqual(saved.mapping)
  expect(project.visualOptions).toEqual(saved.visualOptions)
})

test('restoreState throws when the saved state is invalid', async () => {
  const props = createProps()
  mount(props)
  const saved = JSON.parse(JSON.stringify(gateConfig.serializeState()))

  await expect(
    gateConfig.restoreState({ ...saved, chartId: 'unknown' }, {})
  ).rejects.toThrow(/Invalid preview state/)
  await expect(
    gateConfig.restoreState(
      { ...saved, mapping: { evil: { ids: [], value: [] } } },
      {}
    )
  ).rejects.toThrow(/Invalid preview state/)
  expect(props.importSerializedProject).not.toHaveBeenCalled()
})

test('restoreState throws when the sample cannot be fetched', async () => {
  const props = createProps()
  mount(props)
  const saved = JSON.parse(JSON.stringify(gateConfig.serializeState()))
  mockFetch('', false)

  await expect(gateConfig.restoreState(saved, {})).rejects.toThrow(
    /sample fetch failed/
  )
  expect(props.importSerializedProject).not.toHaveBeenCalled()
})

test('restoreState throws when the sample columns changed', async () => {
  const props = createProps()
  mount(props)
  const saved = JSON.parse(JSON.stringify(gateConfig.serializeState()))
  mockFetch('other\tvalue\nA\t1')

  await expect(gateConfig.restoreState(saved, {})).rejects.toThrow(
    /columns changed/
  )
})

test('restoreState throws for a sample url outside the allowed origin', async () => {
  const props = createProps()
  mount(props)
  const saved = JSON.parse(JSON.stringify(gateConfig.serializeState()))
  saved.sample.url = 'https://evil.example.com/x.tsv'
  saved.sample.catalogId = null

  await expect(gateConfig.restoreState(saved, {})).rejects.toThrow(
    /sample url/
  )
  expect(global.fetch).not.toHaveBeenCalled()
})

describe('with ?projectId= in the URL', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/?projectId=project-123')
  })

  test('serializeState returns undefined', () => {
    mount(createProps())
    expect(gateConfig.serializeState()).toBeUndefined()
  })

  test('restoreState does nothing', async () => {
    window.history.pushState({}, '', '/')
    const props = createProps()
    mount(props)
    const saved = JSON.parse(JSON.stringify(gateConfig.serializeState()))
    window.history.pushState({}, '', '/?projectId=project-123')

    await act(async () => {
      await gateConfig.restoreState(saved, {})
    })
    expect(global.fetch).not.toHaveBeenCalled()
    expect(props.importSerializedProject).not.toHaveBeenCalled()
  })

  test('sample_only resume does nothing', async () => {
    const props = createProps()
    mount(props)
    await act(async () => {
      document.dispatchEvent(
        new CustomEvent('dataviz-trial-resume', {
          detail: { restored: 'sample_only', sampleId: 'rg-bar' },
        })
      )
      await flush()
    })
    expect(props.resolveCatalogEntryById).not.toHaveBeenCalled()
    expect(props.showProcessingToast).not.toHaveBeenCalled()
    expect(props.dataLoader.loadSample).not.toHaveBeenCalled()
  })
})

describe('dataviz-trial-resume', () => {
  const entry = {
    id: 'rg-bar',
    format: 'tsv',
    fileUrl: 'https://app.dataviz.jp/data/rawgraphs/Bar chart.tsv',
    compatibleTools: ['rawgraphs/rawgraphs.barchart'],
  }

  function dispatch(detail) {
    return act(async () => {
      document.dispatchEvent(
        new CustomEvent('dataviz-trial-resume', { detail })
      )
      await flush()
    })
  }

  test('sample_only loads the sample and applies the recommended chart', async () => {
    const props = createProps({
      resolveCatalogEntryById: jest.fn(() => Promise.resolve(entry)),
    })
    render(<TestComponent {...props} />)

    await dispatch({ restored: 'sample_only', sampleId: 'rg-bar' })

    expect(props.showProcessingToast).toHaveBeenCalledWith(
      'app.processingSample'
    )
    expect(props.resolveCatalogEntryById).toHaveBeenCalledWith('rg-bar')
    expect(global.fetch).toHaveBeenCalledWith(SAMPLE_URL)
    expect(props.applyRecommendedRawgraphsChart).toHaveBeenCalledWith(
      entry.compatibleTools
    )
    expect(props.dataLoader.loadSample).toHaveBeenCalledWith(
      SAMPLE_TEXT,
      '\t'
    )
    expect(props.showHeaderMessage).not.toHaveBeenCalled()
  })

  test('sample_only shows an error for an unknown sample', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    const props = createProps()
    render(<TestComponent {...props} />)

    await dispatch({ restored: 'sample_only', sampleId: 'nope' })

    expect(props.dataLoader.loadSample).not.toHaveBeenCalled()
    expect(props.showHeaderMessage).toHaveBeenCalledWith(
      expect.stringContaining('sample.loadingError'),
      'error'
    )
    consoleError.mockRestore()
  })

  test('ignores other restore results', async () => {
    const props = createProps()
    render(<TestComponent {...props} />)

    await dispatch({ restored: 'full', sampleId: 'rg-bar' })
    await dispatch({ restored: 'sample_only' })

    expect(props.resolveCatalogEntryById).not.toHaveBeenCalled()
  })
})
