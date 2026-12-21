import React, { useCallback } from 'react'
import { guardTrialAction } from '../../../utils/trialGate'

export default function Paste({ userInput, setUserInput, setLoadingError }) {
  // プレビュー中は貼り付け・直接入力を止める。貼り付け（paste）とドロップは共通ライブラリが
  // data-dvz-gate で止めるが、キーボードでの入力は拾わないので onChange もゲートで包む。
  // 値はイベントから先に取り出しておく（判定待ちのあとで呼ばれても読めるように）
  const handleChange = useCallback(
    (str) =>
      guardTrialAction('import_paste', (value) => {
        setUserInput(value)
        setLoadingError(null)
      })(str),
    [setLoadingError, setUserInput]
  )

  return (
    <textarea
      data-dvz-gate="import_paste"
      value={userInput}
      onChange={(e) => handleChange(e.target.value)}
      style={{
        backgroundColor: 'white',
        border: '1px solid lightgrey',
        borderRadius: 4,
        width: '100%',
        padding: '1rem',
        minHeight: '250px',
        height: '40vh',
      }}
    />
  )
}
