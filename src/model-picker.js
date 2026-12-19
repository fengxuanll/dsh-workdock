const id = 'dsh-workdock-model-picker'
const slot = 'conversation.input.model'
const toolbarSlot = 'conversation.input.right'
const sameModel = (a, b) => !!a && !!b && a.provider === b.provider && a.model === b.model
const providerRank = id => id === 'deepseek-account' ? 0 : id === 'deepseek-official' ? 1 : 2
const selection = (provider, model, effort) => ({ provider, model, ...effort === undefined ? {} : { reasoningEffort: effort } })

const orderKey = 'dsh-workdock.model-provider-order.v1'

export function readOrder() {
  try {
    const ids = JSON.parse(localStorage.getItem(orderKey))
    if (Array.isArray(ids)) return [...new Set(ids.filter(id => typeof id === 'string' && id))]
  } catch { /* Storage can be unavailable in restricted browsers. */ }
  return []
}

export function moveProvider(ordered, saved, from, to) {
  const ids = ordered.map(group => group.id)
  const start = ids.indexOf(from), end = ids.indexOf(to)
  if (start < 0 || end < 0 || start === end) return saved
  ids.splice(start, 1)
  ids.splice(end, 0, from)
  // Keep temporarily unavailable providers in their previous slots.
  const visible = new Set(ids)
  let index = 0
  const merged = saved.map(id => visible.has(id) ? ids[index++] : id)
  return merged.concat(ids.slice(index))
}

function browse(groups, source, current, query, providerName, order = []) {
  const ranks = new Map(order.map((id, index) => [id, index]))
  const rank = group => ranks.get(group.id) ?? order.length + providerRank(group.id)
  const ordered = groups.filter(group => group.models.length).sort((a, b) => rank(a) - rank(b))
  const active = ordered.find(g => g.id === source) ?? ordered.find(g => g.id === current?.provider) ?? ordered[0]
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const searching = terms.length > 0
  const rows = (searching ? ordered : active ? [active] : []).flatMap(group => {
    const provider = { id: group.id, name: providerName(group) }
    return group.models.flatMap(model => {
      const fields = [model.name, model.id, model.description, provider.name, provider.id].map(text => (text ?? '').toLowerCase())
      return terms.every(term => fields.some(field => field.includes(term))) ? [{ provider, model }] : []
    })
  })
  return { ordered, active, searching, rows }
}

function effortChoices(provider, reasoning, defaultLabel) {
  if (!reasoning) return []
  const hideOff = provider === 'deepseek-account' || provider === 'deepseek-official'
  return [
    ...reasoning.defaultEffort === undefined ? [{ id: undefined, name: defaultLabel }] : [],
    ...reasoning.efforts.filter(e => !hideOff || e.id !== 'off' || reasoning.defaultEffort === 'off'),
  ]
}

function placement(rect, width, height) {
  const edge = 8
  const menuWidth = Math.max(0, Math.min(556, width - edge * 2))
  const left = Math.max(edge, Math.min(rect.right - menuWidth, width - menuWidth - edge))
  const above = Math.max(0, rect.top - edge * 2)
  const below = Math.max(0, height - rect.bottom - edge * 2)
  const up = above >= 320 || above >= below
  return { width: menuWidth, left, height: Math.min(390, up ? above : below),
    top: up ? 'auto' : rect.bottom + edge, bottom: up ? height - rect.top + edge : 'auto' }
}

export { browse, effortChoices, placement, sameModel, selection }

export function currentReasoning(state, defaultLabel) {
  const currentGroup = state.groups.find(group => group.id === state.current?.provider)
  const activeModel = currentGroup?.models.find(model => model.id === state.current.model)
  const reasoning = activeModel?.reasoning
  const effort = state.current?.reasoningEffort ?? reasoning?.defaultEffort
  const choices = effortChoices(state.current?.provider, reasoning, defaultLabel)
  const effortName = choices.find(e => e.id === effort)?.name ?? state.retainedEffort ?? effort
  return { currentGroup, activeModel, reasoning, effort, choices, effortName }
}

export function registerModelPicker(ctx, React) {
  let order = readOrder()
  const listeners = new Set()
  const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
  const snapshot = () => order
  const { createElement: h, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } = React
  const copy = {
    open: ['Choose model', '选择模型'], search: ['Search models or providers…', '搜索模型或来源…'],
    clear: ['Clear search', '清除搜索'], sources: ['Providers', '模型来源'], models: ['Models', '模型'],
    reorder: ['Drag to reorder or press Alt + ↑/↓', '拖动排序，或按 Alt + ↑/↓ 调整'],
    unsaved: ['Order changed for this page only. Check browser storage permissions.', '顺序仅在当前页面生效，请检查浏览器存储权限。'],
    results: ['Search results', '搜索结果'], none: ['No matching models', '没有匹配的模型'],
    empty: ['No models available', '暂无可用模型'], effort: ['Reasoning', '推理强度'],
    fixed: ['No adjustable reasoning effort', '此模型不支持调整推理强度'],
    default: ['Default', '默认'], done: ['Done', '完成'],
    providerDefault: ['Provider default', '来源默认'], loading: ['Loading models…', '正在加载模型…'],
    saving: ['Saving selection…', '正在保存选择…'], retry: ['Retry', '重试'],
    failed: ['Could not change the selection', '未能切换选择'], original: ['Original picker', '原版选项'],
    back: ['Use three-column picker', '切回三栏'], account: ['DeepSeek Account', 'DeepSeek 账号'],
  }
  const css = `
    .dsh-smp-trigger,.dsh-smp button{font:inherit;color:inherit;cursor:pointer}
    .dsh-smp-trigger{display:flex;align-items:center;gap:5px;min-width:0;max-width:100%;padding:4px 6px;border:0;border-radius:7px;background:transparent;font-size:13px;text-align:left}
    .dsh-smp-trigger:hover,.dsh-smp button:not(.dsh-smp-row):hover{background:var(--dsw-alias-interactive-bg-hover)}
    .dsh-smp-trigger:disabled,.dsh-smp button:disabled,.dsh-smp button[aria-disabled=true]{cursor:default;opacity:.6}
    .dsh-smp-trigger:focus-visible,.dsh-smp :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
    .dsh-smp-caption{display:var(--dsh-composer-model-text-display,block);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .dsh-smp-icon{display:var(--dsh-composer-model-icon-display,none);flex:none}
    .dsh-smp-muted{color:var(--dsw-alias-label-secondary)}
    .dsh-smp{position:fixed;z-index:1000;box-sizing:border-box;display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;border-radius:12px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.4}
    .dsh-smp[data-menu-material]{background:var(--dsw-menu-surface-fill,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1)));backdrop-filter:var(--dsw-menu-backdrop-filter,none);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent,0 0 0 1px var(--dsw-alias-border-l1))}
    .dsh-smp-search,.dsh-smp-heading{box-sizing:border-box;display:flex;align-items:center;gap:6px;height:43px;margin:0 12px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none;color:var(--dsw-alias-label-secondary)}
    .dsh-smp-search svg{flex:none}.dsh-smp-search input[type=search]{color:var(--dsw-alias-label-primary)}
    .dsh-smp-search input{width:100%;min-width:0;border:0;border-radius:5px;padding:5px 4px;background:transparent;color:inherit;font:inherit}
    .dsh-smp-search input::-webkit-search-cancel-button{display:none}
    .dsh-smp :where(.dsh-smp-row,.dsh-smp-plain){box-sizing:border-box;border:0;border-radius:6px;background:transparent}
    .dsh-smp-grid{display:grid;grid-template-columns:46px minmax(0,1fr) 34.5%;grid-template-rows:minmax(0,1fr);min-height:142px;flex:1 1 346px;overflow:hidden}
    .dsh-smp-column{display:flex;flex-direction:column;min-width:0;min-height:0;border-inline-start:1px solid var(--dsw-alias-border-l1)}
    .dsh-smp-scroll{overflow:auto;overscroll-behavior:contain;padding:9px;min-width:0;scrollbar-width:thin}
    .dsh-smp-sources{padding:4px}
    .dsh-smp-heading{justify-content:space-between;font-size:14px;white-space:nowrap}
    .dsh-smp-heading small,.dsh-smp-footer span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}
    .dsh-smp .dsh-smp-row{display:flex;align-items:center;gap:7px;width:100%;min-height:34px;padding:5px 7px;text-align:start;font-size:14px;font-weight:500}
    .dsh-smp .dsh-smp-source{position:relative;justify-content:center;min-height:40px;margin-block-end:3px;padding:2px;text-align:center}
    .dsh-smp .dsh-smp-source[draggable=true]{cursor:grab;user-select:none;position:relative}
    .dsh-smp-source[draggable=true]>*{pointer-events:none}
    .dsh-smp-source[data-dragging=true]{opacity:.45;cursor:grabbing}
    .dsh-smp-source[data-drop]::after{content:'';position:absolute;inset-inline:0;height:2px;background:var(--dsw-alias-brand-primary);border-radius:2px}
    .dsh-smp-source[data-drop=before]::after{top:-3px}
    .dsh-smp-source[data-drop=after]::after{bottom:-3px}
    .dsh-smp .dsh-smp-row:hover:where(:not(:disabled,[aria-disabled=true])){background:var(--dsw-alias-interactive-bg-hover)}
    .dsh-smp-source[aria-pressed=true]::before{content:'';position:absolute;inset-inline-end:0;width:3px;height:20px;border-radius:3px;background:var(--dsw-alias-brand-primary)}
    .dsh-smp-source-mark{display:grid;place-items:center;width:30px;height:30px;font-size:11px;font-weight:700}
    .dsh-smp-source-mark svg{width:18px;height:18px}
    .dsh-smp-row span{min-width:0;overflow-wrap:anywhere}
    .dsh-smp-row svg{flex:none}
    .dsh-smp-check{flex:none;width:14px;height:14px}
    .dsh-smp-model-icon{color:var(--dsw-alias-label-secondary);width:16px;height:16px}
    .dsh-smp-row kbd{margin-inline-start:auto;flex:none;font-family:inherit;font-size:11px;line-height:20px;border-radius:4px;padding:0 4px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
    .dsh-smp-efforts .dsh-smp-row>span{margin-inline-end:auto}
    .dsh-smp-row small{display:block;font-size:11px;color:var(--dsw-alias-label-secondary)}
    .dsh-smp-footer{display:flex;align-items:center;gap:5px;padding:6px 9px;border-top:1px solid var(--dsw-alias-border-l1);flex:none}
    .dsh-smp-footer span{flex:1;min-width:0;color:var(--dsw-alias-label-secondary)}
    .dsh-smp-footer button{flex:none;white-space:nowrap}
    .dsh-smp-footer button{min-height:30px}.dsh-smp-footer .dsh-smp-done{background:var(--dsw-alias-interactive-bg-hover);padding-inline:12px}
    @media(max-width:500px){
      .dsh-smp-grid{grid-template-columns:43px minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;min-height:196px}
      .dsh-smp-sources{grid-row:1/3}.dsh-smp-efforts{border-top:1px solid var(--dsw-alias-border-l1)}
      .dsh-smp-efforts .dsh-smp-heading{height:30px;border:0}.dsh-smp-efforts .dsh-smp-scroll{box-sizing:border-box;height:42px;display:flex;align-items:center;padding:2px 8px 6px}
      .dsh-smp-efforts .dsh-smp-row{width:auto;flex:none;white-space:nowrap}.dsh-smp-row kbd{display:none}
    }
    .dsh-smp-plain{padding:4px 7px}
    .dsh-smp-status{padding:6px 9px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
    .dsh-smp-alert{max-height:88px;overflow:auto;border-top:1px solid var(--dsw-alias-border-l1);flex:none}
  `
  const icon = (path, className) => h('svg', { className, width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true,
    fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: path }))
  const sourceIcons = new Map([
    ['deepseek-account', 'M10.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM3 14v-1a5 5 0 0 1 10 0v1Z'],
    ['deepseek-official', 'M8 2 13 4v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4l5-2Zm-2 6 1.5 1.5 3-3'],
    ['codex-cli', 'M2 3h12v10H2zM4.5 6l2 2-2 2M8.5 10h3'],
  ])
  const check = () => icon('m3.5 8 3 3 6-6')
  const modelCheck = selected => h('span', { className: 'dsh-smp-check', 'aria-hidden': true }, selected && check())
  const button = (text, props, ...children) => h('button', { type: 'button', ...props }, text, ...children)

  function Picker({ locked, directory, available, resolveText, showOriginal, t, useDocumentPortal, useMobile }) {
    const state = useSyncExternalStore(directory.store.subscribe, directory.store.getSnapshot)
    const Portal = useDocumentPortal()
    const mobile = useMobile()
    const menuId = useId()
    const trigger = useRef(null), panel = useRef(null), search = useRef(null), rowList = useRef(null)
    const inFlight = useRef(false), openToken = useRef(0), needsFocus = useRef(false)
    const [open, setOpen] = useState(false), [query, setQuery] = useState(''), [source, setSource] = useState(null)
    const [error, setError] = useState(''), [coords, setCoords] = useState(null)
    const [saving, setSaving] = useState(false)
    const { currentGroup, activeModel, reasoning, effort, choices, effortName } = currentReasoning(state, t('providerDefault'))
    const providerName = group => group.id === 'deepseek-account' ? t('account') : group.name
    const modelName = activeModel?.name ?? state.current?.model ?? t('open')
    const busy = saving || state.pending !== null
    const saved = useSyncExternalStore(subscribe, snapshot)
    const [dragging, setDragging] = useState(null), [target, setTarget] = useState(null)
    const [unsaved, setUnsaved] = useState(false)
    const { ordered, active, searching, rows } = browse(state.groups, source, state.current, query, providerName, saved)
    const dragIndex = ordered.findIndex(group => group.id === dragging)
    const resetDrag = () => { setDragging(null); setTarget(null) }
    const move = (from, to) => {
      const next = moveProvider(ordered, saved, from, to)
      if (next === saved) return
      order = next
      try { localStorage.setItem(orderKey, JSON.stringify(order)); setUnsaved(false) }
      catch { setUnsaved(true) }
      for (const notify of listeners) notify()
    }
    const close = (focus = false) => {
      resetDrag()
      openToken.current++
      setOpen(false)
      if (focus) trigger.current?.focus()
    }
    const load = () => { setError(''); void directory.load().catch(() => { /* catalog status supplies the reason */ }) }
    const show = () => {
      openToken.current++
      setCoords(null); setSource(null); setQuery(''); setError('')
      needsFocus.current = true
      setOpen(true); load()
    }

    useLayoutEffect(() => {
      if (!open || !available || !trigger.current || !panel.current) return
      const doc = trigger.current.ownerDocument
      const view = doc.defaultView
      const update = () => {
        if (!trigger.current || !panel.current) return
        const surface = doc.documentElement
        const next = placement(trigger.current.getBoundingClientRect(), surface.clientWidth, surface.clientHeight)
        setCoords(previous => previous && Object.keys(next).every(k => next[k] === previous[k]) ? previous : next)
      }
      const outside = event => {
        if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close()
      }
      // Selection changes the trigger's label and may scroll the menu's own
      // lists. Neither should re-anchor a popup that is already open.
      const onScroll = event => {
        if (event.target === doc || (event.target instanceof view.Node && event.target.contains(trigger.current))) update()
      }
      update()
      view.addEventListener('resize', update)
      doc.addEventListener('scroll', onScroll, true)
      doc.addEventListener('pointerdown', outside, true)
      return () => {
        view.removeEventListener('resize', update)
        doc.removeEventListener('scroll', onScroll, true); doc.removeEventListener('pointerdown', outside, true)
      }
    }, [open, available])

    useLayoutEffect(() => {
      if (!open || !coords || !needsFocus.current) return
      needsFocus.current = false
      ;(mobile ? panel.current : search.current)?.focus()
    }, [open, coords, mobile])

    const visibleSource = searching ? null : active?.id
    useLayoutEffect(() => { if (rowList.current) rowList.current.scrollTop = 0 }, [visibleSource, query])

    if (!available) return null

    const renderLabel = model => model.badge ? h('span', null, model.name, ' ',
      h('small', { className: 'dsh-smp-muted', style: { display: 'inline' } }, resolveText(model.badge.text))) : model.name
    const submit = async (next, finish = true) => {
      if (inFlight.current || locked || busy) return
      if (sameModel(state.current, next) && (state.current.reasoningEffort ?? reasoning?.defaultEffort) === (next.reasoningEffort ?? reasoning?.defaultEffort)) { close(true); return }
      inFlight.current = true; setSaving(true); setError('')
      const token = openToken.current
      try {
        const result = await directory.select(next)
        if (!result.ok) throw new Error(result.error.message)
        if (token === openToken.current && finish) close(true)
      } catch (failure) {
        // Keep feedback visible even if the user dismissed the pending picker.
        setError(`${t('failed')}: ${failure instanceof Error ? failure.message : String(failure)}`)
      } finally { inFlight.current = false; setSaving(false) }
    }
    const choose = ({ provider, model }) => {
      const next = selection(provider.id, model.id)
      if (!sameModel(state.current, next)) void submit(next, false)
    }
    const onKeys = event => {
      if (event.nativeEvent.isComposing || event.defaultPrevented) return
      if (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && /^[1-9]$/.test(event.key)) {
        const row = rows[Number(event.key) - 1]
        if (row) { event.preventDefault(); event.stopPropagation(); choose(row) }
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation()
        close(true)
        return
      }
      const focusable = Array.from(panel.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'))
        .filter(el => el.getClientRects().length && el.tabIndex >= 0)
      if (event.key === 'Tab') {
        const index = focusable.indexOf(event.target)
        if (index < 0 || (event.shiftKey ? index === 0 : index === focusable.length - 1)) {
          event.preventDefault(); (event.shiftKey ? focusable.at(-1) : focusable[0])?.focus()
        }
        return
      }
      const lane = event.target.dataset?.smpLane
      if (lane === 'source' && event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault(); event.stopPropagation()
        const id = event.target.dataset.provider
        const index = ordered.findIndex(group => group.id === id)
        const next = ordered[index + (event.key === 'ArrowUp' ? -1 : 1)]
        if (next) {
          const row = event.target
          move(id, next.id)
          row.ownerDocument.defaultView.requestAnimationFrame(() => {
            if (row.isConnected) { row.focus(); row.scrollIntoView({ block: 'nearest' }) }
          })
        }
        return
      }
      if (event.target !== search.current && !lane) return
      const lanes = ['source', 'model', 'effort']
      const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      const crossLane = lane && direction && lanes[lanes.indexOf(lane) + direction]
      if (crossLane) {
        const items = focusable.filter(el => el.dataset.smpLane === crossLane)
        const next = items.find(el => el.getAttribute('aria-current') === 'true' || el.getAttribute('aria-pressed') === 'true') ?? items[0]
        if (next) { event.preventDefault(); event.stopPropagation(); next.focus() }
        return
      }
      if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return
      if (lane && event.key === 'Enter') return
      const items = focusable.filter(el => el.dataset.smpLane === (lane ?? 'model'))
      if (event.key === 'Enter' && event.target === search.current) { event.preventDefault(); event.stopPropagation() }
      if (!items.length) return
      event.preventDefault(); event.stopPropagation()
      const index = items.indexOf(event.target)
      if (event.key === 'Enter') { (items.find(el => el.getAttribute('aria-current') === 'true') ?? items[0]).click(); return }
      const delta = event.key === 'ArrowDown' ? 1 : -1
      items[index < 0 ? (delta === 1 ? 0 : items.length - 1) : (index + delta + items.length) % items.length].focus()
    }

    const searchBar = () => h('div', { className: 'dsh-smp-search' }, icon('M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 3 3 3'),
        h('input', { ref: search, type: 'search', autoComplete: 'off', 'aria-label': t('search'), placeholder: t('search'), value: query,
          onChange: e => setQuery(e.target.value) }),
        query && button('×', { className: 'dsh-smp-plain', 'aria-label': t('clear'), onClick: () => { setQuery(''); search.current?.focus() } }))
    const modelPanel = () => [
      h('div', { className: 'dsh-smp-grid', key: 'columns' },
        h('div', { className: 'dsh-smp-scroll dsh-smp-sources', role: 'group', 'aria-label': t('sources') },
          ...ordered.map((group, index) => {
            const name = providerName(group)
            const sourceIcon = sourceIcons.get(group.id)
            const mark = sourceIcon ? icon(sourceIcon) : Array.from(name.trim() || group.id).slice(0, 2).join('').toUpperCase()
            return button(h('span', { className: 'dsh-smp-source-mark', 'aria-hidden': true }, mark), {
              key: group.id, className: 'dsh-smp-row dsh-smp-source', 'data-smp-lane': 'source',
              title: ordered.length > 1 ? `${name} · ${t('reorder')}` : name,
              'aria-label': name, 'aria-pressed': !searching && group.id === active?.id,
              'aria-description': ordered.length > 1 ? `${index + 1}/${ordered.length} · ${t('reorder')}` : undefined,
              'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown', 'data-provider': group.id,
              draggable: ordered.length > 1, 'data-dragging': dragging === group.id,
              'data-drop': target === group.id && dragIndex >= 0 && dragIndex !== index ? (dragIndex < index ? 'after' : 'before') : undefined,
              onDragStart: event => {
                event.stopPropagation()
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('application/x-workdock-provider', group.id)
                setDragging(group.id)
              },
              onDragOver: event => {
                if (dragIndex < 0) return
                event.preventDefault(); event.stopPropagation()
                event.dataTransfer.dropEffect = 'move'
                setTarget(group.id)
              },
              onDragLeave: () => setTarget(previous => previous === group.id ? null : previous),
              onDragEnd: resetDrag,
              onDrop: event => {
                if (dragIndex < 0) return
                event.preventDefault(); event.stopPropagation()
                resetDrag(); move(dragging, group.id)
              },
              onClick: () => { setSource(group.id); setQuery('') } })
          })),
        h('div', { className: 'dsh-smp-column' }, searchBar(),
          h('div', { className: 'dsh-smp-scroll', ref: rowList, role: 'group', 'aria-label': t(searching ? 'results' : 'models') },
          ...rows.map(({ provider, model }, index) => {
            const selected = sameModel(state.current, selection(provider.id, model.id))
            const path = sourceIcons.get(provider.id) ?? 'M8 1 14 4.5v7L8 15l-6-3.5v-7ZM2 4.5 8 8l6-3.5M8 8v7'
            return button(icon(path, 'dsh-smp-model-icon'), {
              key: JSON.stringify([provider.id, model.id]), className: 'dsh-smp-row', 'data-smp-lane': 'model', 'aria-current': selected,
              'aria-keyshortcuts': index < 9 ? `Control+${index + 1}` : undefined,
              title: `${model.name} (${provider.name})`, 'aria-disabled': busy || locked, onClick: () => choose({ provider, model }),
            }, h('span', null, renderLabel(model), searching && h('small', null, provider.name)), modelCheck(selected),
              index < 9 && h('kbd', { 'aria-hidden': true }, `Ctrl+${index + 1}`))
          }), rows.length === 0 && h('div', { className: 'dsh-smp-status', role: 'status' },
            t(state.status === 'loading' ? 'loading' : searching ? 'none' : 'empty')))),
        h('div', { className: 'dsh-smp-column dsh-smp-efforts', role: 'group', 'aria-label': t('effort') },
          h('div', { className: 'dsh-smp-heading' }, t('effort'), h('small', { title: modelName }, modelName)),
          h('div', { className: 'dsh-smp-scroll' },
            ...choices.map(item => button(h('span', null, item.name), {
              key: JSON.stringify([item.id]), className: 'dsh-smp-row', 'data-smp-lane': 'effort',
              'aria-current': item.id === effort, disabled: busy || locked,
              onClick: () => submit(selection(state.current.provider, state.current.model, item.id)),
            }, item.id !== undefined && item.id === reasoning.defaultEffort && h('small', null, t('default')),
            item.id === effort && check())),
            !choices.length && h('div', { className: 'dsh-smp-status' },
              t(state.status === 'loading' ? 'loading' : activeModel ? 'fixed' : 'open'))))),
      h('div', { className: 'dsh-smp-footer', key: 'footer' },
        h('span', { role: 'status' }, busy ? t('saving') : [currentGroup && providerName(currentGroup), modelName, effortName].filter(Boolean).join(' · ')),
        button(t('original'), { className: 'dsh-smp-plain', disabled: busy, onClick: showOriginal }),
        button(t('done'), { className: 'dsh-smp-plain dsh-smp-done', disabled: busy, onClick: () => close(true) })),
    ]

    const statuses = [error || (state.status === 'error' ? state.error : null),
      ...state.failures.map(failure => `${providerName(failure)}: ${failure.message}`)].filter(Boolean)
    return h('div', null, h('style', null, css),
      button(icon('M3 3h10v10H3zM3 7h10M7 7v6', 'dsh-smp-icon'), { ref: trigger, className: 'dsh-smp-trigger', disabled: locked,
        'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? menuId : undefined, 'aria-busy': busy,
        'aria-label': `${t('open')}: ${modelName}${effortName ? `, ${effortName}` : ''}`,
        title: currentGroup ? `${modelName} (${providerName(currentGroup)})` : modelName,
        onClick: () => open ? close(true) : show(), onKeyDown: event => {
          if (event.key === 'ArrowDown' && !open) { event.preventDefault(); show() }
        } },
      h('span', { className: 'dsh-smp-caption' }, activeModel ? renderLabel(activeModel) : modelName),
      effortName && h('span', { className: 'dsh-smp-caption dsh-smp-muted' }, effortName), icon(open ? 'm4.5 9.5 3.5-3.5 3.5 3.5' : 'm4.5 6.5 3.5 3.5 3.5-3.5')),
      !open && error && h('span', { className: 'dsh-smp-status', role: 'alert' }, error),
      open && h(Portal, null, h('div', { className: 'dsh-smp', 'data-menu-material': '', ref: panel, id: menuId, tabIndex: -1, role: 'dialog',
        'aria-label': t('open'), onKeyDown: onKeys, style: coords ?? { visibility: 'hidden' } },
        modelPanel(),
        unsaved && h('div', { className: 'dsh-smp-status', role: 'status' }, t('unsaved')),
        statuses.length > 0 && h('div', { className: 'dsh-smp-status dsh-smp-alert', role: 'status' }, ...statuses.map((message, i) => h('div', { key: i }, message)),
          (state.failures.length > 0 || !error) && button(t('retry'), { className: 'dsh-smp-plain', disabled: busy, onClick: load })))))
  }

  for (const [i, locale] of ['en', 'zh'].entries()) {
    const dict = Object.fromEntries(Object.entries(copy).map(([key, values]) => [key, values[i]]))
    ctx.effect(() => ctx.locale.register(id, locale, dict))
  }
  let native = false
  const available = sessionId => {
    const address = ctx.sessions.subagentAddress(sessionId)
    return !address || address.mode === 'continuable'
  }
  const registerPicker = () => ctx.slots.register({
    // SlotCore renders the lowest numeric priority. Do not redeclare
    // the native entry's children; it keeps ownership for instant fallback.
    name: slot, priority: -10, locale: id,
    inject(sessionId) {
      return { directory: ctx.modelDirectories.directoryFor(sessionId), available: available(sessionId),
        resolveText: text => ctx.locale.resolveText(text), showOriginal: () => setNative(true) }
    },
  }, Picker)
  const registerRestore = () => ctx.slots.register({
    name: toolbarSlot, id: 'dsh-workdock-restore-model-picker', order: 90, locale: id,
    inject: sessionId => ({ available: available(sessionId) }),
  }, function RestorePicker({ available, t }) {
    return available ? h('span', null, h('style', null, css),
      button(t('back'), { className: 'dsh-smp-trigger', onClick: () => setNative(false) })) : null
  })
  let refresh
  function setNative(next) {
    native = next
    refresh?.()
  }
  ctx.slots.inject(toolbarSlot, () => {
    // The standalone picker keeps its restore cell even in native mode.
    // Yield in both modes so its fallback reaches the shipped picker.
    let remove, active
    refresh = () => {
      const standalone = ctx.slots.entries(toolbarSlot).some(entry => entry.options.id === 'restore-split-model-picker')
      const next = standalone ? null : native ? registerRestore : registerPicker
      if (next === active) return
      active = next
      remove?.()
      remove = next === registerPicker ? ctx.slots.inject(slot, registerPicker) : next?.()
    }
    refresh()
    const unsubscribe = ctx.slots.subscribe(toolbarSlot, refresh)
    return () => { refresh = null; unsubscribe(); remove?.() }
  })
}
