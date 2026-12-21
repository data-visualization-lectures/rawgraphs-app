import React, { useCallback } from 'react'
import { Button } from 'react-bootstrap'
import { useDropzone } from 'react-dropzone'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import S from './LoadProject.module.scss'
import { deserializeProject } from '@rawgraphs/rawgraphs-core'
import charts from '../../../charts'
import { checkTrialAction, isTrialPreview } from '../../../utils/trialGate'


export default function LoadProject({ onProjectSelected, setLoadingError }) {
  const { t } = useTranslation()
  const onDrop = useCallback(
    (acceptedFiles) => {
      // プレビュー中はプロジェクトファイルを読まない（ドロップは共通ライブラリが止めるが、念のため）
      if (isTrialPreview()) return
      const reader = new FileReader()
      reader.addEventListener('load', (e) => {
        try {
          const project = deserializeProject(e.target.result, charts)
          setLoadingError(null)
          onProjectSelected(project)
        } catch (e) {
          setLoadingError(e.message)
        }
      })
      if (acceptedFiles.length) {
        reader.readAsText(acceptedFiles[0])
      }
    },
    [onProjectSelected, setLoadingError]
  )
  const {
    getRootProps,
    getInputProps,
    isDragReject,
    isDragAccept,
    open,
  } = useDropzone({
    onDrop,
    accept: '.rawgraphs',
    maxFiles: 1,
  })

  // プレビュー中は .rawgraphs ファイルの読み込み（project_load）を止める。
  // react-dropzone はルートのクリック・Enter/Space で input[type=file] を click() するので、
  // その前に止める（止めないと共通ライブラリが import_file として止め、見出しが合わない）。
  // stopPropagation すると react-dropzone の既定の処理（ファイル選択を開く）が呼ばれない。
  // 会員のときは checkTrialAction が同期で true を返し、今までどおり開く。
  const gateOpenDialog = useCallback(
    (event) => {
      if (
        event.type === 'keydown' &&
        event.keyCode !== 32 &&
        event.keyCode !== 13
      ) {
        return
      }
      const result = checkTrialAction('project_load')
      if (result === true) return
      event.stopPropagation()
      event.preventDefault()
      if (result && typeof result.then === 'function') {
        result.then((ok) => {
          if (ok) open()
        })
      }
    },
    [open]
  )
  return (
    <div
      className={classNames(S.dropzone, {
        [S.reject]: isDragReject,
        [S.accept]: isDragAccept,
      })}
      {...getRootProps({ onClick: gateOpenDialog, onKeyDown: gateOpenDialog })}
    >
      <input {...getInputProps()} />
      <span>{t('uploadFile.drag')}</span>
      <span>{t('uploadFile.dialog')}</span>
      <Button className={S['browse-button']} color="primary">
        {t('uploadFile.browse')}
      </Button>
      {isDragAccept && <p>{t('uploadFile.accepted')}</p>}
      {isDragReject && <p>{t('uploadFile.rejected')}</p>}
    </div>
  )
}
