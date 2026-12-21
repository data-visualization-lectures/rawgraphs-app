import {
  checkTrialAction,
  guardTrialAction,
  isTrialPreview,
} from './trialGate'

// 共通ライブラリの guard を、allow（同期で実行）/ block（止める）/ wait（判定待ち）で真似る
function makeGate(mode, { waitResult = true } = {}) {
  return {
    guard: jest.fn((action, fn) => (...args) => {
      if (mode === 'allow') return fn(...args)
      if (mode === 'block') return undefined
      return Promise.resolve(waitResult).then((ok) =>
        ok ? fn(...args) : undefined
      )
    }),
    isPreview: jest.fn(() => mode !== 'allow'),
  }
}

afterEach(() => {
  delete window.DatavizTrialGate
})

describe('without the library', () => {
  test('guardTrialAction returns fn as is', () => {
    const fn = jest.fn(() => 'done')
    expect(guardTrialAction('export_image', fn)).toBe(fn)
  })

  test('checkTrialAction allows synchronously', () => {
    expect(checkTrialAction('project_load')).toBe(true)
  })

  test('isTrialPreview is false', () => {
    expect(isTrialPreview()).toBe(false)
  })
})

describe('allow (member)', () => {
  test('guardTrialAction runs fn synchronously', () => {
    window.DatavizTrialGate = makeGate('allow')
    const fn = jest.fn(() => 'done')
    expect(guardTrialAction('export_image', fn)()).toBe('done')
    expect(fn).toHaveBeenCalledTimes(1)
    expect(window.DatavizTrialGate.guard).toHaveBeenCalledWith(
      'export_image',
      fn
    )
  })

  test('checkTrialAction returns true synchronously', () => {
    window.DatavizTrialGate = makeGate('allow')
    expect(checkTrialAction('project_load')).toBe(true)
  })

  test('isTrialPreview is false', () => {
    window.DatavizTrialGate = makeGate('allow')
    expect(isTrialPreview()).toBe(false)
  })
})

describe('block (preview)', () => {
  test('guardTrialAction does not run fn', () => {
    window.DatavizTrialGate = makeGate('block')
    const fn = jest.fn()
    expect(guardTrialAction('import_paste', fn)('x')).toBeUndefined()
    expect(fn).not.toHaveBeenCalled()
  })

  test('checkTrialAction returns false synchronously', () => {
    window.DatavizTrialGate = makeGate('block')
    expect(checkTrialAction('project_load')).toBe(false)
  })

  test('isTrialPreview is true', () => {
    window.DatavizTrialGate = makeGate('block')
    expect(isTrialPreview()).toBe(true)
  })
})

describe('wait (state not decided yet)', () => {
  test('guardTrialAction runs fn after the decision', async () => {
    window.DatavizTrialGate = makeGate('wait')
    const fn = jest.fn(() => 'done')
    const result = guardTrialAction('import_url', fn)('a')
    expect(fn).not.toHaveBeenCalled()
    await expect(result).resolves.toBe('done')
    expect(fn).toHaveBeenCalledWith('a')
  })

  test('checkTrialAction resolves true when allowed', async () => {
    window.DatavizTrialGate = makeGate('wait', { waitResult: true })
    const result = checkTrialAction('project_load')
    expect(typeof result.then).toBe('function')
    await expect(result).resolves.toBe(true)
  })

  test('checkTrialAction resolves false when blocked', async () => {
    window.DatavizTrialGate = makeGate('wait', { waitResult: false })
    await expect(checkTrialAction('project_load')).resolves.toBe(false)
  })

  test('checkTrialAction resolves false when the decision rejects', async () => {
    window.DatavizTrialGate = {
      guard: () => () => Promise.reject(new Error('boom')),
    }
    await expect(checkTrialAction('project_load')).resolves.toBe(false)
  })
})
