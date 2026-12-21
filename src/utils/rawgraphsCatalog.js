export const RAWGRAPHS_TOOL_ID = 'rawgraphs'
export const DEFAULT_DATAVIZ_AUTH_URL = 'https://app.dataviz.jp'

export function getRawgraphsCatalogUrl(baseUrl) {
  const resolvedBaseUrl =
    baseUrl ||
    (typeof window !== 'undefined' ? window.datavizAuthUrl : undefined) ||
    DEFAULT_DATAVIZ_AUTH_URL

  return `${resolvedBaseUrl}/catalog.json`
}

export function parseCompatibleToolToken(token) {
  const value = String(token || '').trim()
  const slashIndex = value.indexOf('/')
  if (slashIndex === -1) {
    return {
      baseTool: value,
      chartKey: null,
    }
  }

  return {
    baseTool: value.slice(0, slashIndex),
    chartKey: value.slice(slashIndex + 1) || null,
  }
}

export function findRecommendedRawgraphsChartId(compatibleTools) {
  const match = (compatibleTools || [])
    .map(parseCompatibleToolToken)
    .find((token) => token.baseTool === RAWGRAPHS_TOOL_ID && token.chartKey)
  return match?.chartKey || null
}

// URL を比べる前にそろえる。カタログの fileUrl はファイル名に空白を含む（例 "Bar chart - Netflix.tsv"）が、
// ?data_url= やサンプル置き場の判定（DatavizAccess.normalizeSampleDataUrl）を通った URL は %20 になるため、
// 文字列のままでは一致しない。new URL().href で同じ表記にしてから比べる。
// 相対 URL（/data/x.tsv など）も、ページの URL を基準に絶対 URL にして比べる。
export function normalizeCatalogUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  const base =
    typeof window !== 'undefined' && window.location
      ? window.location.href
      : undefined
  try {
    return new URL(value.trim(), base).href
  } catch (_error) {
    return null
  }
}

export function findCatalogEntryForDataUrl(entries, dataUrl) {
  const target = normalizeCatalogUrl(dataUrl)
  if (!target) return undefined
  const matches = (value) => normalizeCatalogUrl(value) === target

  return (entries || []).find((item) => {
    if (!item) return false
    if (matches(item.fileUrl) || matches(item.fileUrlEn)) return true

    return (item.variants || []).some(
      (variant) =>
        !!variant && (matches(variant.fileUrl) || matches(variant.fileUrlEn))
    )
  })
}

export function findCatalogEntryById(entries, catalogId) {
  if (typeof catalogId !== 'string' || !catalogId) return undefined
  return (entries || []).find((item) => !!item && item.id === catalogId)
}

// カタログの項目から読み込む URL を選ぶ（サンプルピッカーと同じく、英語のときは fileUrlEn を優先）。
// 項目に fileUrl が無く variants だけのときは、最初の variant を使う。
export function getCatalogEntryFileUrl(entry, locale) {
  if (!entry) return null
  const source =
    entry.fileUrl || entry.fileUrlEn
      ? entry
      : (entry.variants || []).find(
          (variant) => !!variant && (variant.fileUrl || variant.fileUrlEn)
        )
  if (!source) return null
  return (locale === 'en' && source.fileUrlEn) || source.fileUrl || null
}

export function getSampleSeparatorForFormat(format) {
  return format === 'tsv' ? '\t' : ','
}

export function getCompatibleToolsForDataUrl(entries, dataUrl) {
  return findCatalogEntryForDataUrl(entries, dataUrl)?.compatibleTools || []
}
