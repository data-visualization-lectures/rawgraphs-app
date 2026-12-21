import React, { useState } from 'react'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import { decodeBuffer } from '../../../utils/decodeFile'
import { guardTrialAction } from '../../../utils/trialGate'
import S from './UrlFetch.module.scss'

export async function fetchData(source) {
  const response = await fetch(source.url)
  const buffer = await response.arrayBuffer()
  return decodeBuffer(buffer)
}

export default function UrlFetch({ userInput, setUserInput, setLoadingError }) {
  const { t } = useTranslation()
  const [url, setUrl] = useState('')

  const fetchUrl = async (url) => {
    const source = { type: 'url', url }
    let data
    try {
      data = await fetchData(source)
      setUserInput(data, source)
      setLoadingError(null)
    } catch (e) {
      setLoadingError(t('urlFetch.error') + e.message)
    }
  }
  // プレビュー中は URL からの読み込みを止める（入力の時点で止め、fetch もしない）。
  // 貼り付けは共通ライブラリが data-dvz-gate で止める
  const handleChange = (value) =>
    guardTrialAction('import_url', (nextUrl) => {
      setUrl(nextUrl)
      fetchUrl(nextUrl)
    })(value)

  return (
    <input
      data-dvz-gate="import_url"
      className={classNames('w-100', S['url-input'])}
      value={url}
      onChange={(e) => handleChange(e.target.value)}
    />
  )
}
