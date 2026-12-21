import React, { useCallback } from 'react'
import { Button } from 'react-bootstrap'
import { useDropzone } from 'react-dropzone'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { decodeBuffer } from '../../../utils/decodeFile'
import S from './UploadFile.module.scss'
import { isTrialPreview } from '../../../utils/trialGate'

export default function UploadFile({
  setUserInput,
  setLoadingError,
}) {
  const { t } = useTranslation()
  const onDrop = useCallback(
    (acceptedFiles) => {
      // プレビュー中は自分のファイルを読まない（選択・ドロップは共通ライブラリが止めるが、念のため）
      if (isTrialPreview()) return
      const reader = new FileReader()
      reader.addEventListener('load', (e) => {
        const text = decodeBuffer(e.target.result)
        setUserInput(text)
        setLoadingError(null)
      })
      if (acceptedFiles.length) {
        reader.readAsArrayBuffer(acceptedFiles[0])
      }
    },
    [setLoadingError, setUserInput]
  )
  const {
    getRootProps,
    getInputProps,
    isDragReject,
    isDragAccept,
  } = useDropzone({
    onDrop,
    accept:
      'text/csv,text/plain,application/json,application/vnd.ms-excel,text/tsv,text/tab-separated-values',
    maxFiles: 1,
  })
  return (
    <div
      className={classNames(S.dropzone, {
        [S.reject]: isDragReject,
        [S.accept]: isDragAccept,
      })}
      {...getRootProps()}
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
