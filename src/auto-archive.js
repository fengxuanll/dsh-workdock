const DAY = 86_400_000;
const INTERVAL = DAY / 24;
const RULE = 'dsh-workdock-auto-archive-days';
const RESTORED = 'dsh-workdock-archive-restored';
export const MAX_DAYS = 3650;
export const validDays = days => Number.isInteger(days) && days >= 1 && days <= MAX_DAYS;

export function ready(sessions, workspaces) {
  return sessions.phase === 'ready' && Array.isArray(sessions.ids) &&
    workspaces.phase === 'ready' && workspaces.state === 'idle' &&
    Array.isArray(workspaces.archivedSessionIds) && Array.isArray(workspaces.pinnedSessionIds);
}

function idle(row, restoredAt, cutoff) {
  if (!row || row.running !== false || row.blank !== false || row.origin === 'subagent' ||
      row.formatStatus === 'migration-required' || !row.retainedBy || row.retainedBy.mainView > 0) return false;
  // The prompt projection can lag a live session/activity notification. Neither
  // timestamp may be newer than the cutoff; missing prompt evidence fails closed.
  const prompt = row.projectionValues?.sessionListMetadata?.lastPromptAt;
  return Number.isFinite(prompt) && prompt > 0 && Number.isFinite(row.updatedAt) && row.updatedAt > 0 &&
    Math.max(prompt, row.updatedAt, restoredAt ?? 0) < cutoff;
}

export function candidates(sessions, workspaces, days, restored, now) {
  if (!validDays(days) || !ready(sessions, workspaces)) return [];
  const exclude = new Set([...workspaces.archivedSessionIds, ...workspaces.pinnedSessionIds]);
  return sessions.ids.filter(id => !exclude.has(id) && idle(sessions.byId[id], restored.get(id), now - days * DAY));
}

// One scheduler per plugin lifetime, independent of the currently mounted page.
export function createAutoArchive(ctx, browser, notify) {
  const {sessions, workspaces} = ctx;
  const listeners = new Set();
  let state = {days:0, busy:false, error:false}, restored = new Map();
  let previous, timer, disposed = false, version = 0, lastCheck = 0, restoring = false;
  const publish = patch => {
    state = {...state, ...patch};
    for (const listener of listeners) listener();
  };
  function load() {
    try {
      const days = Number(browser.localStorage.getItem(RULE));
      const saved = JSON.parse(browser.localStorage.getItem(RESTORED) ?? '{}');
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw Error();
      restored = new Map(Object.entries(saved).filter(([,at]) => Number.isFinite(at) && at > Date.now() - MAX_DAYS * DAY));
      publish({days:validDays(days) ? days : 0, error:false});
    } catch { publish({days:0, error:true}); }
  }
  function observe() {
    const ws = workspaces.list.getSnapshot();
    if (ws.phase !== 'ready' || ws.state !== 'idle' || !Array.isArray(ws.archivedSessionIds)) return;
    if (previous && previous !== ws.archivedSessionIds) {
      const current = new Set(ws.archivedSessionIds);
      const removed = previous.filter(id => !current.has(id));
      if (removed.length) {
        // The same stream covers native restores and Workdock batch restores.
        const now = Date.now();
        for (const id of removed) restored.set(id, now);
        try {
          if (state.days) browser.localStorage.setItem(RESTORED, JSON.stringify(Object.fromEntries(restored)));
          publish({});
        } catch {
          // A lost restore timestamp could immediately re-archive a restored row.
          try { browser.localStorage.removeItem(RULE); } catch { /* storage denied */ }
          stop(); publish({days:0, error:true}); return;
        }
      }
    }
    previous = ws.archivedSessionIds;
  }
  function stop() {
    version++;
    browser.clearTimeout(timer);
    previous = undefined;
  }
  function schedule(delay) {
    browser.clearTimeout(timer);
    if (state.days && !disposed) timer = browser.setTimeout(check, delay);
  }
  function restart(delay) {
    stop();
    observe();
    if (state.days) schedule(delay);
  }
  function configure(days) {
    if (days !== 0 && !validDays(days)) return false;
    try {
      if (days) {
        // While disabled, restores are only remembered in this open window.
        if (restored.size) browser.localStorage.setItem(RESTORED, JSON.stringify(Object.fromEntries(restored)));
        browser.localStorage.setItem(RULE, String(days));
      }
      else browser.localStorage.removeItem(RULE);
    } catch { return false; }
    publish({days});
    restart(0);
    return true;
  }
  async function check() {
    if (!state.days || disposed) return;
    if (state.busy || restoring || !ready(sessions.list.getSnapshot(), workspaces.list.getSnapshot())) {
      schedule(30_000); return;
    }
    const token = version, days = state.days;
    let archived = 0, failed = 0;
    const run = async () => {
      const now = Date.now();
      const ids = candidates(sessions.list.getSnapshot(), workspaces.list.getSnapshot(), days, restored, now);
      for (const id of ids) {
        if (disposed || version !== token || restoring) break;
        const ws = workspaces.list.getSnapshot(), list = sessions.list.getSnapshot();
        if (!ready(list, ws)) break;
        if (!list.ids.includes(id) || ws.archivedSessionIds.includes(id) || ws.pinnedSessionIds.includes(id) ||
            !idle(list.byId[id], restored.get(id), now - days * DAY)) continue;
        try {
          // Never ask the host to stop a turn, schedule, job or descendant.
          await workspaces.archiveSession(id);
          archived++;
        } catch (error) {
          if (error?.rpcError?.code !== 'workspace/session-active') failed++;
        }
      }
    };
    publish({busy:true});
    lastCheck = Date.now();
    try {
      const locks = browser.navigator.locks;
      if (locks) await locks.request(RULE, {ifAvailable:true}, lock => lock && run());
      else await run();
    } catch { failed++; }
    finally {
      if (!disposed) {
        publish({busy:false});
        if (version === token) {
          schedule(INTERVAL);
          if (archived || failed) notify(archived, failed);
        }
      }
    }
  }
  function storage(event) {
    if (event.key !== null && event.key !== RULE && event.key !== RESTORED) return;
    const days = state.days;
    load();
    if (state.days !== days) restart(10_000);
  }
  function resume() {
    if (browser.document.visibilityState === 'visible' && Date.now() - lastCheck >= INTERVAL) schedule(1000);
  }
  function start() {
    if (typeof workspaces.archiveSession !== 'function') return () => {};
    load(); restart(10_000);
    const unsubscribe = workspaces.list.subscribe(observe);
    browser.addEventListener('storage', storage);
    browser.document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true; stop(); unsubscribe();
      browser.removeEventListener('storage', storage);
      browser.document.removeEventListener('visibilitychange', resume);
    };
  }
  return {
    start, configure, getSnapshot:() => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    count:(list, ws, days) => candidates(list, ws, days, restored, Date.now()).length,
    setRestoring(value) { restoring = value; },
  };
}
