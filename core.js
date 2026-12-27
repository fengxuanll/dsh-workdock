export const LABEL_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Only expose current label keys. Old records remain available for rollback. */
export function visibleColors(colors = {}) {
  return Object.fromEntries(Object.entries(colors).filter(([key]) => key.startsWith('workspace:') || key.startsWith('session:')));
}

/** Every mutation is serialized; persistence must succeed before publishing state. */
export class WorkdockStore {
  constructor(store) {
    this.store = store;
    this.tail = Promise.resolve();
  }
  snapshot() { return structuredClone(this.store.get()); }
  run(action) {
    const task = this.tail.then(action);
    this.tail = task.catch(() => {});
    return task;
  }
  // Before serving requests, copy legacy colors once. DSH permits duplicate main
  // directories, so avoid guessing when either side of a match is ambiguous.
  async migrateColors(registry) {
    const state = this.snapshot();
    if (state.workspaceColorsMigrated || !Array.isArray(state.projects) || !state.projects.length) return;
    const byPath = new Map(), byWorkspace = new Map();
    for (const workspace of registry.list()) {
      const path = registry.environments.mainDirectory(workspace.defaultEnvironmentId);
      byPath.set(path, byPath.has(path) ? null : workspace.id);
    }
    for (const project of state.projects) {
      if (!Array.isArray(project?.sessionRoots)) continue;
      const matches = byPath.has(project.primary) ? [project.primary] : project.sessionRoots.filter(path => byPath.has(path));
      if (matches.length !== 1) continue;
      const id = byPath.get(matches[0]);
      if (id) byWorkspace.set(id, byWorkspace.has(id) ? null : project.id);
    }
    for (const [id, oldId] of byWorkspace) {
      const color = oldId && state.colors?.[`project:${oldId}`];
      if (color) state.colors[`workspace:${id}`] ??= color;
    }
    state.workspaceColorsMigrated = true;
    await this.store.set(state);
  }
  setColor({ target, id, color }) {
    return this.run(async () => {
      if (!['workspace', 'session'].includes(target) || typeof id !== 'string' || !id.trim() || id.length > 500) throw new Error('颜色标记目标无效');
      if (color !== null && !LABEL_COLORS.includes(color) && !(typeof color === 'string' && color.length === 7 && HEX_COLOR.test(color))) throw new Error('颜色标记无效');
      const state = this.snapshot();
      const key = `${target}:${id}`;
      state.colors ??= {};
      if (color === null) delete state.colors[key];
      else state.colors[key] = color.toLowerCase();
      await this.store.set(state);
      return { colors: visibleColors(state.colors) };
    });
  }
  forgetSession(id) {
    return this.run(async () => {
      const state = this.snapshot();
      const key = `session:${id}`;
      if (!Object.hasOwn(state.colors ?? {}, key)) return;
      delete state.colors[key];
      await this.store.set(state);
    });
  }
}
