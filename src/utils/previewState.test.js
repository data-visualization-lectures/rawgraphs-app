import { deserializeProject } from '@rawgraphs/rawgraphs-core'
import {
  buildPreviewState,
  buildProjectFromSample,
  validatePreviewState,
} from './previewState'

const chart = {
  metadata: { id: 'rawgraphs.barchart', name: 'Bar chart' },
  dimensions: [],
  visualOptions: {},
}
const charts = [chart]
const chartIds = charts.map((c) => c.metadata.id)

const sampleText = 'name\tvalue\nA\t1\nB\t2'

function baseLoaderState(overrides = {}) {
  return {
    sample: {
      catalogId: 'rg-bar',
      url: 'https://app.dataviz.jp/data/rawgraphs/Bar chart.tsv',
      separator: '\t',
    },
    dataSource: { type: 'sample' },
    data: { dataTypes: { name: 'string', value: 'number' } },
    separator: '\t',
    thousandsSeparator: ',',
    decimalsSeparator: '.',
    locale: 'ja-JP',
    stackDimension: undefined,
    unstackedColumns: null,
    currentChart: chart,
    mapping: { x: { ids: ['a'], value: ['name'] } },
    visualOptions: { width: 600, colorScale: { scaleType: 'ordinal' } },
    ...overrides,
  }
}

describe('buildPreviewState', () => {
  test('returns undefined when no sample is loaded', () => {
    expect(buildPreviewState(baseLoaderState({ sample: null }))).toBeUndefined()
    expect(
      buildPreviewState(baseLoaderState({ dataSource: { type: 'paste' } }))
    ).toBeUndefined()
    expect(buildPreviewState(baseLoaderState({ data: null }))).toBeUndefined()
    expect(
      buildPreviewState(baseLoaderState({ currentChart: null }))
    ).toBeUndefined()
  })

  test('captures sample, parse options, types, chart, mapping and options', () => {
    const state = buildPreviewState(baseLoaderState())
    expect(state).toEqual({
      v: 1,
      sample: {
        catalogId: 'rg-bar',
        url: 'https://app.dataviz.jp/data/rawgraphs/Bar chart.tsv',
        separator: '\t',
      },
      parse: {
        separator: '\t',
        thousandsSeparator: ',',
        decimalsSeparator: '.',
        locale: 'ja-JP',
        stackDimension: null,
        unstackedColumns: null,
      },
      dataTypes: { name: 'string', value: 'number' },
      chartId: 'rawgraphs.barchart',
      mapping: { x: { ids: ['a'], value: ['name'] } },
      visualOptions: { width: 600, colorScale: { scaleType: 'ordinal' } },
    })
    // localStorage に JSON で保存できること
    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
  })
})

describe('validatePreviewState', () => {
  const valid = () => JSON.parse(JSON.stringify(buildPreviewState(baseLoaderState())))

  test('accepts a valid state', () => {
    const state = validatePreviewState(valid(), { chartIds })
    expect(state.chartId).toBe('rawgraphs.barchart')
    expect(state.sample.catalogId).toBe('rg-bar')
    expect(state.parse.stackDimension).toBeNull()
  })

  test.each([
    ['not an object', () => 'x'],
    ['wrong version', (s) => ({ ...s, v: 2 })],
    ['unknown chart', (s) => ({ ...s, chartId: 'rawgraphs.unknown' })],
    ['mapping not an object', (s) => ({ ...s, mapping: [] })],
    ['visualOptions not an object', (s) => ({ ...s, visualOptions: null })],
    ['dataTypes not an object', (s) => ({ ...s, dataTypes: 'x' })],
    [
      'bad data type',
      (s) => ({ ...s, dataTypes: { name: 1, value: 'number' } }),
    ],
    [
      'bad separator',
      (s) => ({ ...s, parse: { ...s.parse, separator: 'abc' } }),
    ],
    ['bad locale', (s) => ({ ...s, parse: { ...s.parse, locale: 'xx-XX' } })],
    [
      'stacked without unstacked columns',
      (s) => ({ ...s, parse: { ...s.parse, stackDimension: 'name' } }),
    ],
    [
      'bad catalog id',
      (s) => ({ ...s, sample: { ...s.sample, catalogId: '../x' } }),
    ],
    [
      'neither url nor id',
      (s) => ({ ...s, sample: { separator: '\t' } }),
    ],
  ])('rejects %s', (_label, mutate) => {
    expect(() =>
      validatePreviewState(mutate(valid()), { chartIds })
    ).toThrow(/Invalid preview state/)
  })
})

describe('buildProjectFromSample', () => {
  test('builds a project that rawgraphs-core can deserialize', () => {
    const state = validatePreviewState(
      buildPreviewState(baseLoaderState()),
      { chartIds }
    )
    const project = buildProjectFromSample({ text: sampleText, state, chart })
    const restored = deserializeProject(JSON.stringify(project), charts)

    expect(restored.currentChart).toBe(chart)
    expect(restored.userData).toEqual([
      { name: 'A', value: '1' },
      { name: 'B', value: '2' },
    ])
    expect(restored.dataTypes).toEqual({ name: 'string', value: 'number' })
    expect(restored.separator).toBe('\t')
    expect(restored.locale).toBe('ja-JP')
    expect(restored.dataSource).toEqual({ type: 'sample' })
    expect(restored.mapping).toEqual(state.mapping)
    expect(restored.visualOptions).toEqual(state.visualOptions)
  })

  test('throws when the sample columns no longer match', () => {
    const state = validatePreviewState(
      buildPreviewState(
        baseLoaderState({
          data: { dataTypes: { name: 'string', amount: 'number' } },
        })
      ),
      { chartIds }
    )
    expect(() =>
      buildProjectFromSample({ text: sampleText, state, chart })
    ).toThrow(/columns changed/)
  })

  test('re-applies the stack operation', () => {
    const text = 'name\t2020\t2021\nA\t1\t2'
    const state = validatePreviewState(
      buildPreviewState(
        baseLoaderState({
          stackDimension: 'name',
          unstackedColumns: { name: 'string', 2020: 'number', 2021: 'number' },
          data: {
            dataTypes: { name: 'string', column: 'string', value: 'number' },
          },
        })
      ),
      { chartIds }
    )
    const project = buildProjectFromSample({ text, state, chart })
    const restored = deserializeProject(JSON.stringify(project), charts)
    expect(restored.stackDimension).toBe('name')
    expect(restored.userData).toEqual([
      { name: 'A', column: '2020', value: '1' },
      { name: 'A', column: '2021', value: '2' },
    ])
    expect(restored.unstackedData).toEqual([
      { name: 'A', 2020: '1', 2021: '2' },
    ])
  })

  test('selects the saved JSON path for JSON samples', () => {
    const text = JSON.stringify({ rows: [{ name: 'A', value: 1 }] })
    const state = validatePreviewState(
      buildPreviewState(
        baseLoaderState({
          dataSource: { type: 'sample', jsonPath: 'rows' },
          separator: ',',
        })
      ),
      { chartIds }
    )
    const project = buildProjectFromSample({ text, state, chart })
    expect(project.userInputFormat).toBe('json')
    expect(project.dataSource).toEqual({ type: 'sample', jsonPath: 'rows' })
    expect(project.rawData).toEqual([['A', 1]])

    const topLevel = validatePreviewState(
      buildPreviewState(
        baseLoaderState({
          dataSource: { type: 'sample', jsonPath: '' },
          separator: ',',
        })
      ),
      { chartIds }
    )
    const topProject = buildProjectFromSample({
      text: JSON.stringify([{ name: 'B', value: 2 }]),
      state: topLevel,
      chart,
    })
    expect(topProject.rawData).toEqual([['B', 2]])
  })

  test('throws when the chart does not match', () => {
    const state = validatePreviewState(
      buildPreviewState(baseLoaderState()),
      { chartIds }
    )
    expect(() =>
      buildProjectFromSample({ text: sampleText, state, chart: null })
    ).toThrow(/chart/)
  })
})
