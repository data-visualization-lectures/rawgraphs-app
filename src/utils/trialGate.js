// dataviz-auth-client.js の window.DatavizTrialGate（プレビューモードのゲート）を呼ぶための薄い包み。
// 共通ライブラリを読み込めなかったときは、今までどおり素通しにする（ログイン済みの人の邪魔をしない）。
// 会員のときは DatavizTrialGate.guard が fn を同期で呼ぶので、挙動は変わらない。

function getTrialGate() {
  if (typeof window === 'undefined') return null
  const gate = window.DatavizTrialGate
  return gate && typeof gate.guard === 'function' ? gate : null
}

export function guardTrialAction(action, fn) {
  const gate = getTrialGate()
  return gate ? gate.guard(action, fn) : fn
}

export function isTrialPreview() {
  const gate = getTrialGate()
  return !!gate && typeof gate.isPreview === 'function' && gate.isPreview()
}

// 素通しなら true を同期で返す。止めたら false（モーダルはライブラリが出す）。
// 判定待ちのときだけ Promise<boolean> を返す（素通しと決まれば true）。
export function checkTrialAction(action) {
  const gate = getTrialGate()
  if (!gate) return true
  let allowed = false
  const result = gate.guard(action, () => {
    allowed = true
  })()
  if (allowed) return true
  if (result && typeof result.then === 'function') {
    return result.then(
      () => allowed,
      () => false
    )
  }
  return false
}
