import { deserializeProject } from '@rawgraphs/rawgraphs-core'
import {
  buildPreviewState,
  buildProjectFromSample,
  validatePreviewState,
} from './previewState'

const chart = {
  metadata: { id: 'rawgraphs.barchart', name: 'Bar chart' },
  dimensions: [
    { id: 'x', name: 'X', validTypes: ['string'], required: true },
    { id: 'y', name: 'Y', validTypes: ['number'], aggregation: true },
  ],
  visualOptions: {
    width: { type: 'number', label: 'Width', default: 600, group: 'artboard' },
    colorScale: { type: 'colorScale', label: 'Color', default: {}, group: 'colors' },
    title: { type: 'text', label: 'Title', default: '', group: 'artboard' },
  },
}
const charts = [chart]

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

  test('accepts date formats, aggregation and nested option objects', () => {
    const state = valid()
    state.dataTypes = {
      name: { type: 'date', dateFormat: 'YYYY-MM-DD' },
      value: {
        type: 'number',
        locale: 'en-US',
        decimal: '.',
        group: ',',
        numerals: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
      },
      flag: 'boolean',
    }
    state.mapping = {
      x: { ids: ['a'], value: ['name'], isValid: true, mappedType: 'date' },
      y: {
        ids: ['b'],
        value: ['value'],
        isValid: true,
        mappedType: 'number',
        config: { aggregation: ['sum'] },
      },
    }
    state.visualOptions = {
      width: 600,
      title: 'x',
      colorScale: { scaleType: 'ordinal', userScaleValues: [{ domain: 'a', range: '#fff' }] },
    }
    expect(
      validatePreviewState(state, { charts }).mapping
    ).toEqual(state.mapping)
  })

  test('accepts a state saved with an empty mapping and options', () => {
    const state = { ...valid(), mapping: {}, visualOptions: {} }
    expect(() => validatePreviewState(state, { charts })).not.toThrow()
  })

  test('accepts a state with a mapping config that is undefined', () => {
    const state = valid()
    state.mapping = { x: { ids: ['a'], value: ['name'], config: undefined } }
    expect(() => validatePreviewState(state, { charts })).not.toThrow()
  })

  test('accepts a valid state', () => {
    const state = validatePreviewState(valid(), { charts })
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
      'unknown data type name',
      (s) => ({ ...s, dataTypes: { name: 'object', value: 'number' } }),
    ],
    [
      'unknown data type name in an object',
      (s) => ({ ...s, dataTypes: { name: { type: 'evil' }, value: 'number' } }),
    ],
    [
      'dateFormat on a non-date type',
      (s) => ({
        ...s,
        dataTypes: { name: { type: 'string', dateFormat: 'YYYY' }, value: 'number' },
      }),
    ],
    [
      'numeral list of the wrong length',
      (s) => ({
        ...s,
        dataTypes: { name: 'string', value: { type: 'number', numerals: ['0'] } },
      }),
    ],
    [
      'number parsing option on a string type',
      (s) => ({
        ...s,
        dataTypes: { name: { type: 'string', decimal: '.' }, value: 'number' },
      }),
    ],
    [
      'number parsing option that is not a string',
      (s) => ({
        ...s,
        dataTypes: { name: 'string', value: { type: 'number', group: 1 } },
      }),
    ],
    [
      'extra key in a data type object',
      (s) => ({
        ...s,
        dataTypes: { name: { type: 'date', dateFormat: 'YYYY', x: 1 }, value: 'number' },
      }),
    ],
    [
      'mapping key that is not a dimension',
      (s) => ({ ...s, mapping: { z: { ids: ['a'], value: ['name'] } } }),
    ],
    [
      'mapping with a prototype key',
      (s) => ({
        ...s,
        mapping: JSON.parse('{"__proto__": {"ids": [], "value": []}}'),
      }),
    ],
    [
      'mapping value that is not an object',
      (s) => ({ ...s, mapping: { x: 'name' } }),
    ],
    [
      'mapping ids that are not strings',
      (s) => ({ ...s, mapping: { x: { ids: [1], value: ['name'] } } }),
    ],
    [
      'mapping value with a column that does not exist',
      (s) => ({ ...s, mapping: { x: { ids: ['a'], value: ['nope'] } } }),
    ],
    [
      'mapping value missing',
      (s) => ({ ...s, mapping: { x: { ids: ['a'] } } }),
    ],
    [
      'mapping ids and value of different length',
      (s) => ({ ...s, mapping: { x: { ids: ['a', 'b'], value: ['name'] } } }),
    ],
    [
      'mapping with an unknown key',
      (s) => ({
        ...s,
        mapping: { x: { ids: ['a'], value: ['name'], extra: true } },
      }),
    ],
    [
      'mapping isValid that is not a boolean',
      (s) => ({
        ...s,
        mapping: { x: { ids: ['a'], value: ['name'], isValid: 'yes' } },
      }),
    ],
    [
      'mapping mappedType that is not a string',
      (s) => ({
        ...s,
        mapping: { x: { ids: ['a'], value: ['name'], mappedType: {} } },
      }),
    ],
    [
      'mapping config with an unknown key',
      (s) => ({
        ...s,
        mapping: { y: { ids: ['a'], value: ['value'], config: { foo: [] } } },
      }),
    ],
    [
      'mapping aggregation that is not an array of strings',
      (s) => ({
        ...s,
        mapping: {
          y: { ids: ['a'], value: ['value'], config: { aggregation: [1] } },
        },
      }),
    ],
    [
      'visualOptions key that is not an option of the chart',
      (s) => ({ ...s, visualOptions: { width: 600, evil: 1 } }),
    ],
    [
      'visualOptions array value',
      (s) => ({ ...s, visualOptions: { width: [600] } }),
    ],
    [
      'visualOptions value nested too deeply',
      (s) => {
        let deep = 1
        for (let i = 0; i < 20; i += 1) deep = { a: deep }
        return { ...s, visualOptions: { colorScale: deep } }
      },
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
      validatePreviewState(mutate(valid()), { charts })
    ).toThrow(/Invalid preview state/)
  })
})

describe('buildProjectFromSample', () => {
  test('builds a project that rawgraphs-core can deserialize', () => {
    const state = validatePreviewState(
      buildPreviewState(baseLoaderState()),
      { charts }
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
      { charts }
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
      { charts }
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
      { charts }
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
      { charts }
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
      { charts }
    )
    expect(() =>
      buildProjectFromSample({ text: sampleText, state, chart: null })
    ).toThrow(/chart/)
  })
})
