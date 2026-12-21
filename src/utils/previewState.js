// プレビューモード（未ログインでサンプルを試す）から登録したあとに、画面の状態を戻すための値を作る・検証する。
// 共通ライブラリ（dataviz-auth-client.js の DatavizTrialGate）が serializeState() の戻り値を localStorage に保存し、
// 登録後に restoreState(state) へ渡す。データ本体は保存せず「どのサンプルか＋設定」だけを持ち、
// 戻ったときにサンプルを取り直して設定を当て直す（データ表の手での編集は戻らない）。
// restoreState に来る値は localStorage から読んだもので、書き換えられうるので、ここで型と範囲を検証する。
import { getOptionsConfig, serializeProject } from '@rawgraphs/rawgraphs-core'
import get from 'lodash/get'
import isPlainObject from 'lodash/isPlainObject'
import { localeList } from '../constants'
import {
  normalizeJsonArray,
  parseAndCheckData,
} from '../hooks/useDataLoaderUtils/parser'
import { stackData } from '../hooks/useDataLoaderUtils/stack'

export const PREVIEW_STATE_VERSION = 1

// 読み込み設定で使われる区切り文字（SeparatorSelector が渡す値。タブは実際のタブ文字）
const ALLOWED_SEPARATORS = [',', ';', '|', '\t']
const MAX_SHORT_STRING_LENGTH = 8
const MAX_ID_LENGTH = 200
const MAX_URL_LENGTH = 2000
const MAX_JSON_PATH_LENGTH = 500
const MAX_COLUMN_NAME_LENGTH = 1000
const MAX_MAPPING_ITEMS = 200
const MAX_OPTION_DEPTH = 8
const DATA_TYPE_NAMES = ['number', 'string', 'date', 'boolean']
const MAX_DATE_FORMAT_LENGTH = 100
const MAX_LOCALE_LENGTH = 35

function isShortString(value, max = MAX_SHORT_STRING_LENGTH) {
  return typeof value === 'string' && value.length <= max
}

function invalid(reason) {
  return new Error(`Invalid preview state: ${reason}`)
}

// 今の画面の状態から、保存する値を作る。サンプルを読み込んでいないときは undefined
// （共通ライブラリは state なしで保存し、サンプル ID だけで戻す）。
export function buildPreviewState({
  sample,
  dataSource,
  data,
  separator,
  thousandsSeparator,
  decimalsSeparator,
  locale,
  stackDimension,
  unstackedColumns,
  currentChart,
  mapping,
  visualOptions,
}) {
  if (!sample || typeof sample.url !== 'string' || !sample.url) return undefined
  if (!dataSource || dataSource.type !== 'sample') return undefined
  if (!data || !isPlainObject(data.dataTypes)) return undefined
  const chartId = currentChart?.metadata?.id
  if (typeof chartId !== 'string' || !chartId) return undefined

  const jsonPath =
    typeof dataSource.jsonPath === 'string' ? dataSource.jsonPath : undefined

  return {
    v: PREVIEW_STATE_VERSION,
    sample: {
      catalogId: sample.catalogId || null,
      url: sample.url,
      separator: sample.separator,
      ...(jsonPath !== undefined ? { jsonPath } : {}),
    },
    parse: {
      separator,
      thousandsSeparator,
      decimalsSeparator,
      locale,
      stackDimension: stackDimension || null,
      unstackedColumns: unstackedColumns || null,
    },
    dataTypes: data.dataTypes,
    chartId,
    mapping: mapping || {},
    visualOptions: visualOptions || {},
  }
}

// 列の型。'number' | 'string' | 'date' | 'boolean' の文字列のほか、rawgraphs-core が付けるオブジェクト形式:
// - 日付: { type: 'date', dateFormat: string }
// - 数値: { type: 'number', locale?, decimal?, group?, numerals?: string[10] }（数値の読み取り設定）
function validateDataType(type) {
  if (typeof type === 'string') return DATA_TYPE_NAMES.includes(type)
  if (!isPlainObject(type)) return false
  if (!DATA_TYPE_NAMES.includes(type.type)) return false
  const allowedKeys = ['type']
  if (type.type === 'date') allowedKeys.push('dateFormat')
  if (type.type === 'number') {
    allowedKeys.push('locale', 'decimal', 'group', 'numerals')
  }
  if (Object.keys(type).some((key) => !allowedKeys.includes(key))) return false
  if (
    type.dateFormat !== undefined &&
    !isShortString(type.dateFormat, MAX_DATE_FORMAT_LENGTH)
  ) {
    return false
  }
  if (type.locale !== undefined && !isShortString(type.locale, MAX_LOCALE_LENGTH)) {
    return false
  }
  if (type.decimal !== undefined && !isShortString(type.decimal)) return false
  if (type.group !== undefined && !isShortString(type.group)) return false
  if (
    type.numerals !== undefined &&
    !(
      Array.isArray(type.numerals) &&
      type.numerals.length === 10 &&
      type.numerals.every((digit) => isShortString(digit, 4))
    )
  ) {
    return false
  }
  return true
}

function validateDataTypes(value, label) {
  if (!isPlainObject(value)) throw invalid(`${label} is not an object`)
  const columns = Object.keys(value)
  if (!columns.length) throw invalid(`${label} is empty`)
  columns.forEach((column) => {
    if (column.length > MAX_COLUMN_NAME_LENGTH) {
      throw invalid(`${label} has a too long column name`)
    }
    if (!validateDataType(value[column])) {
      throw invalid(`${label}.${column} is not a data type`)
    }
  })
  return value
}

function isStringArray(value, max, maxLength) {
  return (
    Array.isArray(value) &&
    value.length <= max &&
    value.every((item) => typeof item === 'string' && item.length <= maxLength)
  )
}

// 割り当て: キーはチャートの次元の id だけ。値は
// { ids: string[], value: string[]（列名）, isValid?: boolean, mappedType?: string, config?: { aggregation?: string[] } }
function validateMapping(mapping, chart, dataTypes) {
  if (!isPlainObject(mapping)) throw invalid('mapping')
  const dimensionIds = new Set(
    (chart.dimensions || []).map((dimension) => dimension.id)
  )
  const columns = new Set(Object.keys(dataTypes))
  const result = {}
  Object.keys(mapping).forEach((dimensionId) => {
    if (!dimensionIds.has(dimensionId)) {
      throw invalid(`mapping.${dimensionId} is not a dimension of the chart`)
    }
    const item = mapping[dimensionId]
    const label = `mapping.${dimensionId}`
    if (!isPlainObject(item)) throw invalid(label)
    const allowedKeys = ['ids', 'value', 'isValid', 'mappedType', 'config']
    if (Object.keys(item).some((key) => !allowedKeys.includes(key))) {
      throw invalid(`${label} has an unknown key`)
    }
    if (!isStringArray(item.ids, MAX_MAPPING_ITEMS, MAX_ID_LENGTH)) {
      throw invalid(`${label}.ids`)
    }
    if (
      !isStringArray(item.value, MAX_MAPPING_ITEMS, MAX_COLUMN_NAME_LENGTH) ||
      !item.value.every((column) => columns.has(column))
    ) {
      throw invalid(`${label}.value`)
    }
    if (item.value.length !== item.ids.length) {
      throw invalid(`${label}.ids and value differ in length`)
    }
    if (item.isValid !== undefined && typeof item.isValid !== 'boolean') {
      throw invalid(`${label}.isValid`)
    }
    if (
      item.mappedType !== undefined &&
      !isShortString(item.mappedType, MAX_ID_LENGTH)
    ) {
      throw invalid(`${label}.mappedType`)
    }
    if (item.config !== undefined) {
      if (
        !isPlainObject(item.config) ||
        Object.keys(item.config).some((key) => key !== 'aggregation')
      ) {
        throw invalid(`${label}.config`)
      }
      if (
        item.config.aggregation !== undefined &&
        !isStringArray(
          item.config.aggregation,
          MAX_MAPPING_ITEMS,
          MAX_SHORT_STRING_LENGTH * 4
        )
      ) {
        throw invalid(`${label}.config.aggregation`)
      }
    }
    result[dimensionId] = item
  })
  return result
}

function isOptionValue(value, depth) {
  if (
    value === null ||
    ['string', 'number', 'boolean'].includes(typeof value)
  ) {
    return typeof value !== 'number' || Number.isFinite(value)
  }
  if (depth >= MAX_OPTION_DEPTH) return false
  // 入れ子の中では、色の一覧などの配列も許す
  if (Array.isArray(value)) {
    return value.length <= 1000 && value.every((v) => isOptionValue(v, depth + 1))
  }
  if (isPlainObject(value)) {
    return Object.keys(value).every((key) => isOptionValue(value[key], depth + 1))
  }
  return false
}

// 見た目の設定: キーはチャートの visualOptions（getOptionsConfig）にあるものだけ。
// 値はプリミティブか plain object だけ
function validateVisualOptions(visualOptions, chart) {
  if (!isPlainObject(visualOptions)) throw invalid('visualOptions')
  const allowed = getOptionsConfig(chart.visualOptions)
  Object.keys(visualOptions).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(allowed, key)) {
      throw invalid(`visualOptions.${key} is not an option of the chart`)
    }
    const value = visualOptions[key]
    if (Array.isArray(value) || !isOptionValue(value, 0)) {
      throw invalid(`visualOptions.${key}`)
    }
  })
  return visualOptions
}

// 型と範囲を検証し、使う値だけを取り出して返す。おかしければ例外を投げる。
// charts: 存在するチャートの一覧（ID・次元・見た目の設定の照合に使う）
export function validatePreviewState(state, { charts }) {
  if (!isPlainObject(state)) throw invalid('not an object')
  if (state.v !== PREVIEW_STATE_VERSION) throw invalid('unknown version')

  const sample = state.sample
  if (!isPlainObject(sample)) throw invalid('sample is missing')
  const catalogId =
    sample.catalogId === null || sample.catalogId === undefined
      ? null
      : sample.catalogId
  if (
    catalogId !== null &&
    !(
      typeof catalogId === 'string' &&
      catalogId.length <= MAX_ID_LENGTH &&
      /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(catalogId)
    )
  ) {
    throw invalid('sample.catalogId')
  }
  const url =
    typeof sample.url === 'string' && sample.url.length <= MAX_URL_LENGTH
      ? sample.url
      : null
  if (!url && !catalogId) throw invalid('sample has neither url nor catalogId')
  let jsonPath
  if (sample.jsonPath !== undefined) {
    if (!isShortString(sample.jsonPath, MAX_JSON_PATH_LENGTH)) {
      throw invalid('sample.jsonPath')
    }
    jsonPath = sample.jsonPath
  }

  const parse = state.parse
  if (!isPlainObject(parse)) throw invalid('parse is missing')
  if (!ALLOWED_SEPARATORS.includes(parse.separator)) {
    throw invalid('parse.separator')
  }
  if (!isShortString(parse.thousandsSeparator)) {
    throw invalid('parse.thousandsSeparator')
  }
  if (!isShortString(parse.decimalsSeparator)) {
    throw invalid('parse.decimalsSeparator')
  }
  if (
    typeof parse.locale !== 'string' ||
    !Object.prototype.hasOwnProperty.call(localeList, parse.locale)
  ) {
    throw invalid('parse.locale')
  }
  const stackDimension =
    parse.stackDimension === null || parse.stackDimension === undefined
      ? null
      : parse.stackDimension
  if (
    stackDimension !== null &&
    !(
      typeof stackDimension === 'string' &&
      stackDimension.length <= MAX_COLUMN_NAME_LENGTH
    )
  ) {
    throw invalid('parse.stackDimension')
  }
  const unstackedColumns =
    parse.unstackedColumns === null || parse.unstackedColumns === undefined
      ? null
      : validateDataTypes(parse.unstackedColumns, 'parse.unstackedColumns')
  if (stackDimension !== null && unstackedColumns === null) {
    throw invalid('parse.unstackedColumns is required when stacked')
  }

  const dataTypes = validateDataTypes(state.dataTypes, 'dataTypes')

  const chart =
    typeof state.chartId === 'string'
      ? (charts || []).find((item) => item?.metadata?.id === state.chartId)
      : undefined
  if (!chart) throw invalid('unknown chart')
  const mapping = validateMapping(state.mapping, chart, dataTypes)
  const visualOptions = validateVisualOptions(state.visualOptions, chart)

  return {
    sample: {
      catalogId,
      url,
      separator: ALLOWED_SEPARATORS.includes(sample.separator)
        ? sample.separator
        : parse.separator,
      jsonPath,
    },
    parse: {
      separator: parse.separator,
      thousandsSeparator: parse.thousandsSeparator,
      decimalsSeparator: parse.decimalsSeparator,
      locale: parse.locale,
      stackDimension,
      unstackedColumns,
    },
    dataTypes,
    chartId: state.chartId,
    mapping,
    visualOptions,
  }
}

function sameColumns(a, b) {
  if (a.length !== b.length) return false
  const set = new Set(a)
  return b.every((column) => set.has(column))
}

function columnsOf(rows) {
  const first = rows.find((row) => isPlainObject(row))
  return first ? Object.keys(first) : []
}

// 取り直したサンプルの本文と、検証済みの状態（validatePreviewState の戻り値）から、
// 保存済みプロジェクトと同じ形の値（rawgraphs-core の serializeProject）を作る。
// これを useRawgraphsProject の importSerializedProject に渡すと、クラウドからの読み込みと同じ経路で戻る。
// サンプルの列が保存時と合わなければ（サンプルが更新されたなど）例外を投げる。
export function buildProjectFromSample({ text, state, chart }) {
  if (typeof text !== 'string' || !text) throw invalid('sample is empty')
  if (!chart || chart.metadata?.id !== state.chartId) {
    throw invalid('chart does not match')
  }
  const { parse } = state
  const [dataType, parsed, error] = parseAndCheckData(text, {
    separator: parse.separator,
  })
  if (error || !dataType) throw invalid('sample could not be parsed')

  let rows
  const dataSource = { type: 'sample' }
  if (dataType === 'json') {
    if (state.sample.jsonPath === undefined) {
      throw invalid('jsonPath is missing for a JSON sample')
    }
    // JsonViewer は最上位の配列を選ぶと '' を渡す（lodash の get は '' を解決しない）
    const selected =
      state.sample.jsonPath === ''
        ? parsed
        : get(parsed, state.sample.jsonPath, null)
    if (!Array.isArray(selected)) throw invalid('jsonPath is not an array')
    rows = normalizeJsonArray(selected)
    dataSource.jsonPath = state.sample.jsonPath
  } else {
    rows = parsed
  }
  if (!Array.isArray(rows) || !rows.length) throw invalid('sample has no rows')

  let userData = rows
  let unstackedData = null
  let unstackedColumns = null
  if (parse.stackDimension !== null) {
    if (!sameColumns(columnsOf(rows), Object.keys(parse.unstackedColumns))) {
      throw invalid('sample columns changed')
    }
    if (!Object.keys(parse.unstackedColumns).includes(parse.stackDimension)) {
      throw invalid('stack column is missing')
    }
    unstackedData = rows
    unstackedColumns = parse.unstackedColumns
    userData = stackData(rows, parse.stackDimension)
  }

  if (!sameColumns(columnsOf(userData), Object.keys(state.dataTypes))) {
    throw invalid('sample columns changed')
  }

  return serializeProject({
    userInput: text,
    userData,
    userDataType: dataType,
    parseError: null,
    unstackedData,
    unstackedColumns,
    data: { dataTypes: state.dataTypes },
    separator: parse.separator,
    thousandsSeparator: parse.thousandsSeparator,
    decimalsSeparator: parse.decimalsSeparator,
    locale: parse.locale,
    stackDimension: parse.stackDimension,
    dataSource,
    currentChart: chart,
    mapping: state.mapping,
    visualOptions: state.visualOptions,
  })
}
