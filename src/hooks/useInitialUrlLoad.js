import { useEffect, useRef } from 'react'
import { isTrialPreview } from '../utils/trialGate'

// 読み込みに使ったパラメータだけを URL から消す。ほかのパラメータ（lang、登録後の復帰に使う
// dvz_resume・dvz_sample、開発用の dvz_preview など）とハッシュは残す。
export function removeQueryParams(names) {
  let url
  try {
    url = new URL(window.location.href)
  } catch (_error) {
    return
  }
  const present = names.filter((name) => url.searchParams.has(name))
  if (!present.length) return
  present.forEach((name) => url.searchParams.delete(name))
  const state =
    window.history && 'state' in window.history ? window.history.state : null
  window.history.replaceState(
    state,
    document.title,
    `${url.pathname}${url.search}${url.hash}`
  )
}

// プレビュー中（未ログイン）か。ゲートの isPreview と、アクセス状態の両方を見る
function isPreviewNow() {
  if (isTrialPreview()) return true
  const access = window.DatavizAccess
  return !!access && access.state === 'preview'
}

function getToolHeader() {
  return document.querySelector('dataviz-tool-header')
}

export default function useInitialUrlLoad({
  t,
  loadSampleRef,
  resolveCompatibleToolsForDataUrl,
  applyRecommendedRawgraphsChart,
  importSerializedProject,
  installHeaderProcessingToasts,
  showProcessingToast,
  showHeaderMessage,
  setCurrentProjectId,
  onSampleUrlLoaded,
}) {
  // プレビュー中に止められた projectId。依存の変化（言語の切り替えなど）で effect が再実行されても、
  // 同じ projectId で読み込み（とモーダル）を繰り返さない
  const gatedProjectIdRef = useRef(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)

    const dataUrl = params.get('data_url')
    if (dataUrl) {
      showProcessingToast(t('app.processingSample'))
      fetch(dataUrl)
        .then((res) => res.text())
        .then((text) => {
          const separator = dataUrl.endsWith('.tsv') ? '\t' : ','
          if (loadSampleRef.current) {
            loadSampleRef.current(text, separator)
          }
          if (onSampleUrlLoaded) onSampleUrlLoaded(dataUrl, separator)
        })
        .then(() => resolveCompatibleToolsForDataUrl(dataUrl))
        .then((compatibleTools) => {
          applyRecommendedRawgraphsChart(compatibleTools)
        })
        .catch((err) => console.error('data_url load failed:', err))
      removeQueryParams(['data_url', 'projectId'])
      return
    }

    const projectId = params.get('projectId')
    if (!projectId || projectId === gatedProjectIdRef.current) return

    let isActive = true

    const doLoad = async () => {
      try {
        await customElements.whenDefined('dataviz-tool-header')
        if (!isActive) return

        const header = getToolHeader()
        installHeaderProcessingToasts(header)
        const projectData = await header.loadProject(projectId)
        if (!isActive) return
        if (projectData === null || projectData === undefined) {
          // プレビュー中（未ログイン）はヘッダーが読み込みを止めて null を返し、登録を促すモーダルを出す。
          // エラー表示は重ねず、何もしない（?projectId= は残すので、ログインして戻れば読み込める）
          if (isPreviewNow()) {
            gatedProjectIdRef.current = projectId
            return
          }
          // 会員で null は、読み込めなかった（見つからない等）ということなので、従来どおりエラーを出す
          throw new Error('project not loaded')
        }

        importSerializedProject(projectData)
        setCurrentProjectId(projectId)
        removeQueryParams(['projectId'])
      } catch (err) {
        console.error('Project Load Error:', err)
        showHeaderMessage(t('app.projectLoadError'), 'error')
      }
    }

    doLoad()

    return () => {
      isActive = false
    }
  }, [
    applyRecommendedRawgraphsChart,
    importSerializedProject,
    installHeaderProcessingToasts,
    loadSampleRef,
    onSampleUrlLoaded,
    resolveCompatibleToolsForDataUrl,
    setCurrentProjectId,
    showHeaderMessage,
    showProcessingToast,
    t,
  ])
}
