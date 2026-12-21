import {
  DEFAULT_DATAVIZ_AUTH_URL,
  findCatalogEntryById,
  findCatalogEntryForDataUrl,
  getCatalogEntryFileUrl,
  getSampleSeparatorForFormat,
  findRecommendedRawgraphsChartId,
  getCompatibleToolsForDataUrl,
  getRawgraphsCatalogUrl,
  parseCompatibleToolToken,
} from './rawgraphsCatalog'

describe('rawgraphs catalog utilities', () => {
  test('builds catalog URL from configured or default base URL', () => {
    expect(getRawgraphsCatalogUrl('https://example.com')).toBe(
      'https://example.com/catalog.json'
    )
    expect(getRawgraphsCatalogUrl()).toBe(
      `${DEFAULT_DATAVIZ_AUTH_URL}/catalog.json`
    )
  })

  test('parses compatible tool tokens', () => {
    expect(parseCompatibleToolToken('rawgraphs/rawgraphs.barchart')).toEqual({
      baseTool: 'rawgraphs',
      chartKey: 'rawgraphs.barchart',
    })
    expect(parseCompatibleToolToken('rawgraphs')).toEqual({
      baseTool: 'rawgraphs',
      chartKey: null,
    })
  })

  test('finds the first rawgraphs chart recommendation', () => {
    expect(
      findRecommendedRawgraphsChartId([
        'table-cleaner',
        'rawgraphs/rawgraphs.linechart',
      ])
    ).toBe('rawgraphs.linechart')
    expect(findRecommendedRawgraphsChartId(['rawgraphs'])).toBeNull()
  })

  test('finds catalog entries by primary and variant URLs', () => {
    const entries = [
      {
        fileUrl: 'https://example.com/a.csv',
        compatibleTools: ['rawgraphs/rawgraphs.barchart'],
      },
      {
        fileUrl: 'https://example.com/b.csv',
        variants: [{ fileUrlEn: 'https://example.com/b-en.csv' }],
        compatibleTools: ['rawgraphs/rawgraphs.linechart'],
      },
    ]

    expect(
      findCatalogEntryForDataUrl(entries, 'https://example.com/a.csv')
    ).toBe(entries[0])
    expect(
      findCatalogEntryForDataUrl(entries, 'https://example.com/b-en.csv')
    ).toBe(entries[1])
    expect(
      getCompatibleToolsForDataUrl(entries, 'https://example.com/b-en.csv')
    ).toEqual(['rawgraphs/rawgraphs.linechart'])
  })

  test('matches file URLs with spaces against percent-encoded URLs', () => {
    const entries = [
      {
        id: 'rg-bar',
        fileUrl: 'https://app.dataviz.jp/data/rawgraphs/Bar chart - Netflix.tsv',
        fileUrlEn:
          'https://app.dataviz.jp/data/rawgraphs-en/Bar chart - Netflix.tsv',
        compatibleTools: ['rawgraphs/rawgraphs.barchart'],
      },
    ]

    expect(
      findCatalogEntryForDataUrl(
        entries,
        'https://app.dataviz.jp/data/rawgraphs/Bar%20chart%20-%20Netflix.tsv'
      )
    ).toBe(entries[0])
    expect(
      findCatalogEntryForDataUrl(
        entries,
        'https://app.dataviz.jp/data/rawgraphs-en/Bar chart - Netflix.tsv'
      )
    ).toBe(entries[0])
    expect(
      getCompatibleToolsForDataUrl(
        entries,
        'https://app.dataviz.jp/data/rawgraphs/Bar%20chart%20-%20Netflix.tsv'
      )
    ).toEqual(['rawgraphs/rawgraphs.barchart'])
    expect(findCatalogEntryForDataUrl(entries, 'not a url')).toBeUndefined()
    expect(findCatalogEntryForDataUrl(entries, '')).toBeUndefined()
  })

  test('finds entries by id and picks the file URL for the locale', () => {
    const entries = [
      { id: 'a', fileUrl: 'https://x/a.csv', fileUrlEn: 'https://x/en/a.csv' },
      {
        id: 'b',
        variants: [{ fileUrl: 'https://x/b1.csv' }, { fileUrl: 'https://x/b2.csv' }],
      },
    ]
    expect(findCatalogEntryById(entries, 'a')).toBe(entries[0])
    expect(findCatalogEntryById(entries, 'zzz')).toBeUndefined()
    expect(findCatalogEntryById(entries, null)).toBeUndefined()
    expect(getCatalogEntryFileUrl(entries[0], 'ja')).toBe('https://x/a.csv')
    expect(getCatalogEntryFileUrl(entries[0], 'en')).toBe('https://x/en/a.csv')
    expect(getCatalogEntryFileUrl(entries[1], 'en')).toBe('https://x/b1.csv')
    expect(getCatalogEntryFileUrl(null, 'ja')).toBeNull()
    expect(getSampleSeparatorForFormat('tsv')).toBe('\t')
    expect(getSampleSeparatorForFormat('csv')).toBe(',')
  })
})

describe('normalizeCatalogUrl with relative URLs', () => {
  test('resolves a relative URL against the page URL', () => {
    const { normalizeCatalogUrl } = require('./rawgraphsCatalog')
    expect(normalizeCatalogUrl('/data/Bar chart.tsv')).toBe(
      new URL('/data/Bar%20chart.tsv', window.location.href).href
    )
  })

  test('matches a relative catalog URL with the absolute data_url', () => {
    const {
      findCatalogEntryForDataUrl,
    } = require('./rawgraphsCatalog')
    const absolute = new URL('/data/Bar chart.tsv', window.location.href).href
    const entries = [{ id: 'a', fileUrl: '/data/Bar chart.tsv' }]
    expect(findCatalogEntryForDataUrl(entries, absolute)?.id).toBe('a')
    expect(findCatalogEntryForDataUrl(entries, '/data/Bar%20chart.tsv')?.id).toBe('a')
  })
})
