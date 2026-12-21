import { useEffect, useRef } from 'react'
import { RAWGRAPHS_TOOL_ID } from '../utils/rawgraphsCatalog'

export default function useToolHeaderIntegration({
  t,
  currentProjectId,
  currentProjectName,
  exportProject,
  getThumbnailDataUri,
  importSerializedProject,
  loadSample,
  applyRecommendedRawgraphsChart,
  installHeaderProcessingToasts,
  showProcessingToast,
  showHeaderMessage,
  setCurrentProjectId,
  setCurrentProjectName,
  onSampleLoaded,
}) {
  const loadSampleRef = useRef(loadSample)

  useEffect(() => {
    loadSampleRef.current = loadSample
  }, [loadSample])

  useEffect(() => {
    const configureHeader = () => {
      const header = document.querySelector('dataviz-tool-header')
      if (!header) return
      installHeaderProcessingToasts(header)

      if (typeof header.setConfig === 'function') {
        header.setConfig({
          backgroundColor: '#06c26c',
          logo: {
            type: 'image',
            src: '/logo_rawgraphs.png',
            href: '/',
          },
          buttons: [
            {
              id: 'load-project-btn',
              label: t('app.loadProject'),
              action: () => header.showLoadModal(),
              // プレビュー中は止める（ヘッダー側の showLoadModal でも止まるが、ボタンの時点で止める）
              gate: 'project_load',
              align: 'right',
            },
            {
              id: 'save-project-btn',
              label: t('app.saveProject'),
              // プレビュー中はサムネイルを作る前に止める
              gate: 'project_save',
              action: async () => {
                showProcessingToast(t('app.processingSavePrep'))
                const projectData = exportProject()
                const thumbnailDataUri = await getThumbnailDataUri()
                header.showSaveModal({
                  name: currentProjectName || undefined,
                  data: projectData,
                  thumbnailDataUri,
                  existingProjectId: currentProjectId || undefined,
                })
              },
              align: 'right',
            },
          ],
        })
      }

      if (typeof header.setProjectConfig === 'function') {
        header.setProjectConfig({
          appName: 'rawgraphs',
          onProjectLoad: (projectData, meta) => {
            importSerializedProject(projectData)
            if (meta && !meta.isGroupProject && meta.projectId) {
              setCurrentProjectId(meta.projectId)
            }
            if (meta?.projectName) {
              setCurrentProjectName(meta.projectName)
            }
          },
          onProjectSave: (meta) => {
            setCurrentProjectId(meta.id)
            setCurrentProjectName(meta.name)
          },
          onProjectDelete: (projectId) => {
            if (currentProjectId === projectId) {
              setCurrentProjectId(null)
              setCurrentProjectName(null)
            }
          },
        })
      }

      if (typeof header.setSampleConfig === 'function') {
        header.setSampleConfig({
          toolId: RAWGRAPHS_TOOL_ID,
          onSampleSelect: (detail) => {
            showProcessingToast(t('app.processingSample'))
            applyRecommendedRawgraphsChart(detail.compatibleTools || [])
            fetch(detail.url)
              .then((res) => {
                if (!res.ok) {
                  throw new Error(`sample fetch failed: ${res.status}`)
                }
                return res.text()
              })
              .then((text) => {
                const separator = detail.format === 'tsv' ? '\t' : ','
                if (loadSampleRef.current) {
                  loadSampleRef.current(text, separator)
                }
                if (onSampleLoaded) {
                  onSampleLoaded({
                    catalogId: detail.catalogId || null,
                    url: detail.url,
                    separator,
                  })
                }
              })
              .catch((err) => {
                console.error('sample load failed:', err)
                showHeaderMessage(
                  `${t('sample.loadingError')}${err.message || ''}`,
                  'error'
                )
              })
          },
        })
      }
    }

    if (customElements.get('dataviz-tool-header')) {
      configureHeader()
    } else {
      customElements.whenDefined('dataviz-tool-header').then(configureHeader)
    }
  }, [
    t,
    importSerializedProject,
    exportProject,
    getThumbnailDataUri,
    currentProjectId,
    currentProjectName,
    applyRecommendedRawgraphsChart,
    installHeaderProcessingToasts,
    showProcessingToast,
    showHeaderMessage,
    setCurrentProjectId,
    setCurrentProjectName,
    onSampleLoaded,
  ])

  return loadSampleRef
}
