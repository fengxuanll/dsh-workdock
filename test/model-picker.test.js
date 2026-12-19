import { test } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { browse, currentReasoning, effortChoices, placement, sameModel, selection, registerModelPicker, moveProvider, readOrder } from '../src/model-picker.js'

const groups = [
  { id: 'codex-cli', name: 'Codex CLI', models: [{ id: 'sol', name: 'GPT-Sol' }, { id: 'astra', name: 'GPT-Astra' }] },
  { id: 'subscription', name: 'ChatGPT subscription', models: [{ id: 'sol', name: 'GPT-Sol' }] },
  { id: 'deepseek-account', name: 'DeepSeek Account', models: [{ id: 'pro', name: 'DeepSeek Pro', description: 'Vision' }] },
  { id: 'hidden', name: 'Hidden', models: [] },
]
const name = group => group.name
const current = selection('subscription', 'sol', 'high')

test('moves providers both ways without changing the active source or clearing search', () => {
  const initial = browse(groups, null, current, '', name)
  const order = moveProvider(initial.ordered, [], 'subscription', 'deepseek-account')
  assert.deepEqual(order, ['subscription', 'deepseek-account', 'codex-cli'])
  const after = browse(groups, 'codex-cli', current, 'sol', name, order)
  assert.equal(after.active.id, 'codex-cli')
  assert.deepEqual(after.rows.map(row => row.provider.id), ['subscription', 'codex-cli'])
  assert.deepEqual(moveProvider(after.ordered, order, 'subscription', 'codex-cli'), initial.ordered.map(g => g.id))
  assert.equal(moveProvider(after.ordered, order, 'missing', 'codex-cli'), order)
  assert.equal(moveProvider(after.ordered, order, 'subscription', 'subscription'), order)
})

test('appends new providers and retains temporarily missing positions', () => {
  const saved = ['codex-cli', 'hidden', 'subscription']
  const { ordered } = browse(groups, null, current, '', name, saved)
  assert.deepEqual(ordered.map(g => g.id), ['codex-cli', 'subscription', 'deepseek-account'])
  assert.deepEqual(moveProvider(ordered, saved, 'subscription', 'codex-cli'),
    ['subscription', 'hidden', 'codex-cli', 'deepseek-account'])
})

test('reads valid saved IDs once and tolerates unavailable or corrupt storage', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const storage = { getItem: () => '["subscription",null,"subscription",1,"codex-cli"]' }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  assert.deepEqual(readOrder(), ['subscription', 'codex-cli'])
  storage.getItem = () => '{'
  assert.deepEqual(readOrder(), [])
  storage.getItem = () => { throw new Error('denied') }
  assert.deepEqual(readOrder(), [])
})

test('yields to the standalone picker, follows the session and restores the native control', () => {
  const model = 'conversation.input.model', toolbar = 'conversation.input.right'
  const entries = new Map()
  let standalone = true, refresh, dispose
  const slots = {
    entries: () => standalone ? [{ options: { id: 'restore-split-model-picker' } }] : [],
    subscribe(key, fn) { assert.equal(key, toolbar); refresh = fn; return () => { refresh = null } },
    inject(key, fn) {
      const release = fn()
      if (key === toolbar) dispose = release
      return release
    },
    register(options, component) {
      assert.ok(!entries.has(options.name))
      entries.set(options.name, { ...options, component })
      return () => entries.delete(options.name)
    },
  }
  registerModelPicker({ slots, effect: fn => fn(), locale: { register() {} },
    sessions: { subagentAddress: id => id === 'root' ? null : { mode: id } },
    modelDirectories: { directoryFor: id => ({ id }) },
  }, React)
  assert.equal(entries.size, 0)
  standalone = false; refresh()
  const picker = entries.get(model)
  assert.equal(picker.inject('root').directory.id, 'root')
  assert.equal(picker.inject('continuable').available, true)
  assert.equal(picker.inject('readonly').available, false)
  picker.inject('root').showOriginal()
  assert.ok(!entries.has(model))
  const restore = entries.get(toolbar)
  const view = restore.component({ ...restore.inject('root'), t: key => key })
  view.props.children[1].props.onClick()
  assert.ok(entries.has(model) && !entries.has(toolbar))
  standalone = true; refresh()
  assert.equal(entries.size, 0)
  standalone = false; refresh(); dispose()
  assert.equal(entries.size, 0)
  assert.equal(refresh, null)
})

test('opens on the current provider and switches to the explicit provider', () => {
  const initial = browse(groups, null, current, '', name)
  assert.deepEqual(initial.ordered.map(g => g.id), ['deepseek-account', 'codex-cli', 'subscription'])
  assert.deepEqual(initial.rows.map(r => r.provider.id), ['subscription'])
  const switched = browse(groups, 'codex-cli', current, '  ', name)
  assert.deepEqual(switched.rows.map(r => r.model.id), ['sol', 'astra'])
  assert.equal(browse(groups, 'missing', current, '', name).active.id, 'subscription')
})

test('search spans providers, distinguishes duplicate names and matches combined terms', () => {
  const search = query => browse(groups, 'deepseek-account', current, query, name).rows
  assert.deepEqual(search('GPT-SOL').map(r => r.provider.id), ['codex-cli', 'subscription'])
  assert.deepEqual(search('Codex sol').map(r => r.provider.id), ['codex-cli'])
  assert.deepEqual(search('vision').map(r => r.model.id), ['pro'])
  assert.deepEqual(search('does not exist'), [])
})

test('uses the full route as identity and omits provider-default effort in requests', () => {
  assert.equal(sameModel(current, selection('subscription', 'sol')), true)
  assert.equal(sameModel(current, selection('codex-cli', 'sol')), false)
  assert.deepEqual(selection('subscription', 'sol'), { provider: 'subscription', model: 'sol' })
  assert.equal(current.reasoningEffort, 'high')
})

test('keeps adapter effort choices and the native DeepSeek off policy', () => {
  const reasoning = { efforts: [{ id: 'off', name: 'Off' }, { id: 'high', name: 'High' }] }
  assert.deepEqual(effortChoices('deepseek-account', reasoning, 'Default').map(e => e.id), [undefined, 'high'])
  assert.deepEqual(effortChoices('deepseek-official', { ...reasoning, defaultEffort: 'off' }, 'Default').map(e => e.id), ['off', 'high'])
  assert.deepEqual(effortChoices('subscription', reasoning, 'Default').map(e => e.id), [undefined, 'off', 'high'])
})

test('reasoning column follows the selected route, not the browsed provider or a duplicate model ID', () => {
  const catalog = structuredClone(groups)
  catalog[1].models[0].reasoning = { defaultEffort: 'low', efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] }
  const resolve = current => currentReasoning({ groups: catalog, current }, 'Default')
  assert.equal(resolve(current).effortName, 'High')
  assert.equal(resolve(selection('subscription', 'sol')).effortName, 'Low')
  assert.deepEqual(resolve(selection('codex-cli', 'sol')).choices, [])
  assert.deepEqual(resolve(null).choices, [])
})

test('clamps the popover on narrow screens and flips when space above is insufficient', () => {
  assert.deepEqual(placement({ right: 300, top: 540, bottom: 572 }, 320, 600),
    { width: 304, left: 8, height: 390, top: 'auto', bottom: 68 })
  assert.deepEqual(placement({ right: 850, top: 45, bottom: 75 }, 900, 440),
    { width: 556, left: 294, height: 349, top: 83, bottom: 'auto' })
})

test('changing the amount of content cannot flip the open picker', () => {
  const rect = { right: 650, top: 250, bottom: 280 }
  assert.equal(placement(rect, 900, 640, 230).top, 288)
  assert.deepEqual(placement(rect, 900, 640, 230), placement(rect, 900, 640, 360))
})
