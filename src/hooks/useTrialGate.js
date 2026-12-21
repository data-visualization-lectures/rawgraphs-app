import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getCatalogEntryFileUrl,
  getSampleSeparatorForFormat,
} from '../utils/rawgraphsCatalog'
import { resolveDatavizLocale } from '../utils/datavizLocale'
import {
  buildPreviewState,
  buildProjectFromSample,
  validatePreviewState,
} from '../utils/previewState'

// ?projectId= が URL にあるときは、保存したプロジェクトの読み込みを優先する
// （プレビューの状態の保存・復帰・サンプルの読み込みはしない）
function hasProjectIdParam() {
  try {
    return new URLSearchParams(window.location.search).has('projectId')
  } catch (_error) {
    return false
  }
}

function getTrialGate() {
  const gate = window.DatavizTrialGate
  return gate && typeof gate.configure === 'function' ? gate : null
}

// サンプル置き場の URL か判定し、正規化済みの URL を返す（共通ライブラリの判定を使う）。
// ライブラリが無いときは null（復帰はライブラリが呼ぶので、そのときは使われない）
function normalizeSampleDataUrl(value) {
  const access = window.DatavizAccess
  if (!access || typeof access.normalizeSampleDataUrl !== 'function') return null
  return access.normalizeSampleDataUrl(value)
}

async function fetchSampleText(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`sample fetch failed: ${res.status}`)
  return res.text()
}

// プレビュー中かどうか（共通ライブラリの DatavizAccess.state === 'preview'）。状態が変わると更新する。
export function useIsTrialPreview() {
  const read = () => {
    const access = window.DatavizAccess
    return !!access && access.state === 'preview'
  }
  const [isPreview, setIsPreview] = useState(read)

  useEffect(() => {
    const onChange = (event) => {
      setIsPreview(event?.detail?.state === 'preview')
    }
    document.addEventListener('dataviz-access-change', onChange)
    // 登録前に状態が変わっていた場合に備えて読み直す
    setIsPreview(read())
    return () => document.removeEventListener('dataviz-access-change', onChange)
  }, [])

  return isPreview
}

// プレビューモードのゲート（window.DatavizTrialGate）に、登録後の復帰の仕組みを渡す。
// - serializeState: 今のサンプル＋読み込み設定＋列の型＋チャート＋割り当て＋見た目の設定
// - restoreState: サンプルを取り直し、保存済みプロジェクトと同じ経路（importSerializedProject）で当て直す
// - getSampleId: 今のサンプルの catalog ID
// - 'dataviz-trial-resume' で restored が 'sample_only' のときは、そのサンプルだけを読み込み直す
// configure は 1 回だけ呼び、最新の値は ref から読む。
export default function useTrialGate({
  charts,
  dataLoader,
  currentChart,
  mapping,
  visualOptions,
  importSerializedProject,
  applyRecommendedRawgraphsChart,
  resolveCatalogEntryForDataUrl,
  resolveCatalogEntryById,
  showProcessingToast,
  showHeaderMessage,
  t,
}) {
  const currentSampleRef = useRef(null)
  const latestRef = useRef(null)
  latestRef.current = {
    charts,
    dataLoader,
    currentChart,
    mapping,
    visualOptions,
    importSerializedProject,
    applyRecommendedRawgraphsChart,
    resolveCatalogEntryForDataUrl,
    resolveCatalogEntryById,
    showProcessingToast,
    showHeaderMessage,
    t,
  }

  // サンプルピッカーから読み込んだとき
  const trackSample = useCallback(({ catalogId, url, separator }) => {
    currentSampleRef.current = {
      catalogId: catalogId || null,
      url,
      separator,
    }
  }, [])

  // ?data_url= から読み込んだとき。カタログで ID を引く
  const trackSampleUrl = useCallback((url, separator) => {
    const sample = { catalogId: null, url, separator }
    currentSampleRef.current = sample
    const { resolveCatalogEntryForDataUrl: resolveEntry } = latestRef.current
    if (!resolveEntry) return
    resolveEntry(url)
      .then((entry) => {
        if (entry && entry.id && currentSampleRef.current === sample) {
          currentSampleRef.current = { ...sample, catalogId: entry.id }
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const gate = getTrialGate()
    if (!gate) return undefined

    const serializeState = () => {
      if (hasProjectIdParam()) return undefined
      const latest = latestRef.current
      const loader = latest.dataLoader
      return buildPreviewState({
        sample: currentSampleRef.current,
        dataSource: loader.dataSource,
        data: loader.data,
        separator: loader.separator,
        thousandsSeparator: loader.thousandsSeparator,
        decimalsSeparator: loader.decimalsSeparator,
        locale: loader.locale,
        stackDimension: loader.stackDimension,
        unstackedColumns: loader.unstackedColumns,
        currentChart: latest.currentChart,
        mapping: latest.mapping,
        visualOptions: latest.visualOptions,
      })
    }

    const restoreState = async (rawState, info) => {
      if (hasProjectIdParam()) return
      const latest = latestRef.current
      const state = validatePreviewState(rawState, {
        charts: latest.charts,
      })
      let url = state.sample.url ? normalizeSampleDataUrl(state.sample.url) : null
      if (!url) {
        const catalogId = state.sample.catalogId || info?.sampleId || null
        const entry = catalogId
          ? await latest.resolveCatalogEntryById(catalogId)
          : null
        url = normalizeSampleDataUrl(
          getCatalogEntryFileUrl(entry, resolveDatavizLocale())
        )
      }
      if (!url) throw new Error('Invalid preview state: sample url')

      const text = await fetchSampleText(url)
      const current = latestRef.current
      const chart = current.charts.find(
        (item) => item.metadata?.id === state.chartId
      )
      const project = buildProjectFromSample({ text, state, chart })
      current.importSerializedProject(project)
      currentSampleRef.current = {
        catalogId: state.sample.catalogId,
        url,
        separator: state.sample.separator,
      }
    }

    gate.configure({
      toolId: 'rawgraphs',
      serializeState,
      restoreState,
      getSampleId: () => currentSampleRef.current?.catalogId || null,
    })
    return undefined
  }, [])

  // 状態の記録が無い（別のブラウザで登録を終えた等）・復帰に失敗したときは、サンプルだけを読み込み直す
  useEffect(() => {
    const onResume = (event) => {
      const detail = event?.detail
      if (!detail || detail.restored !== 'sample_only' || !detail.sampleId) {
        return
      }
      if (hasProjectIdParam()) return
      const latest = latestRef.current
      const sampleId = detail.sampleId
      latest.showProcessingToast(latest.t('app.processingSample'))
      latest
        .resolveCatalogEntryById(sampleId)
        .then(async (entry) => {
          if (!entry) throw new Error(`unknown sample: ${sampleId}`)
          const fileUrl = getCatalogEntryFileUrl(entry, resolveDatavizLocale())
          const url = normalizeSampleDataUrl(fileUrl) || fileUrl
          if (!url) throw new Error(`sample has no file: ${sampleId}`)
          const text = await fetchSampleText(url)
          const separator = getSampleSeparatorForFormat(entry.format)
          const current = latestRef.current
          current.applyRecommendedRawgraphsChart(entry.compatibleTools || [])
          current.dataLoader.loadSample(text, separator)
          currentSampleRef.current = { catalogId: entry.id, url, separator }
        })
        .catch((err) => {
          console.error('sample resume failed:', err)
          const current = latestRef.current
          current.showHeaderMessage(
            `${current.t('sample.loadingError')}${err.message || ''}`,
            'error'
          )
        })
    }
    document.addEventListener('dataviz-trial-resume', onResume)
    return () => document.removeEventListener('dataviz-trial-resume', onResume)
  }, [])

  return { trackSample, trackSampleUrl }
}
