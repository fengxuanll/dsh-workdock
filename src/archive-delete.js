import { createHash } from 'node:crypto';
import { lstat, readdir, realpath, rm, unlink } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

const generation = /^session(?:\.v[1-9][0-9]*)?\.jsonl(?:\.zstd)?$/;
export const deleteUnavailable = '当前会话存储不支持安全的永久删除';

export function archiveDeletionBackend(ctx) {
  const store = ctx.get?.('sessionPersistence');
  const registry = ctx.workspaceRegistry;
  if (isAbsolute(store?.root ?? '') && ['stat', 'locate', 'findLog', 'acquireLease'].every(key => typeof store[key] === 'function') &&
    typeof registry.enqueueOperation === 'function' && typeof registry.requireState === 'function' && typeof registry.setState === 'function') return store;
}

function lstatIfPresent(path) {
  return lstat(path).catch(error => { if (error.code !== 'ENOENT') throw error; });
}

async function deleteTranscript(store, id, assertClosed) {
  const snapshot = await store.stat(id);
  const source = snapshot?.location?.path ?? (await store.findLog(id))?.sourcePath;
  if (!snapshot && !source) return; // An earlier attempt may already have removed the log.
  const expected = snapshot && store.locate(snapshot.header);
  if (!isAbsolute(source ?? '') || snapshot?.header.id !== id || expected?.kind !== 'jsonl' || !isAbsolute(expected.path ?? '') ||
    (snapshot.location && snapshot.location.kind !== 'jsonl') || !generation.test(basename(source))) {
    throw new Error('无法验证会话日志的位置');
  }
  const dir = dirname(source), project = dirname(dir);
  const parts = relative(store.root, dir).split(sep);
  if (parts.length !== 2 || parts.includes('..') || dirname(project) !== store.root ||
    !(await lstat(project)).isDirectory() || !(await lstat(dir)).isDirectory() ||
    (await realpath(dir)) !== (await realpath(dirname(expected.path)))) {
    throw new Error('会话存储目录不符合原生 JSONL 布局');
  }
  const lock = await lstatIfPresent(join(dir, 'session.lock'));
  if (lock && (!lock.isFile() || lock.nlink !== 1)) throw new Error('会话锁文件不安全');

  const lease = await store.acquireLease(id, snapshot.header.cwd, dir);
  try {
    const current = await store.stat(id);
    if (!current || current.revision !== snapshot.revision || current.location?.path !== snapshot.location?.path) {
      throw new Error('会话已发生变化，请刷新后重试');
    }
    const { origin, parentSession } = current.header;
    if (origin === 'subagent' && parentSession && (await store.stat(parentSession))?.formatStatus === 'migration-required') {
      throw new Error('父会话迁移仍需读取此子代理日志，请先迁移父会话');
    }
    const paths = (await readdir(dir, { withFileTypes: true })).filter(entry => generation.test(entry.name));
    if (!paths.some(entry => entry.name === basename(source)) || paths.some(entry => !entry.isFile())) {
      throw new Error('会话目录包含不安全的日志工件');
    }
    assertClosed();
    // ponytail: only unlink known log files, current generation last so a failed unlink can be retried.
    // Never unlink session.lock: on POSIX other writers rely on the same inode.
    for (const entry of paths) if (entry.name !== basename(source)) await unlink(join(dir, entry.name));
    await unlink(source);
  } finally {
    await lease.release();
  }
}

async function closeIdleSession(ctx, id) {
  const agent = ctx.agents.get(id);
  if (!agent) return;
  if (agent.status === 'running') throw new Error('会话正在执行任务，请停止任务或等待完成后重试');
  if (agent.status !== 'idle' || agent.phase?.kind !== 'idle') throw new Error('会话暂时无法关闭，请等待会话就绪后重试');
  if (agent.inbox?.nextTurn?.length !== 0 || agent.inbox?.nextStep?.length !== 0)
    throw new Error('会话有待处理的消息，请清空队列或等待处理完毕后重试');
  // DSH 0.3: the Session controller owns the Web agent's lifecycle effect.
  // Only use its exact per-session teardown; never dispose the shared fiber or bypass a lease.
  const effects = ctx.get?.('sessionController')?.agents?.ctx?.fiber?._disposables;
  const matches = [...(effects ?? [])].filter(fn => fn[Symbol.for('cordis.effect')]?.label === `agentLoop.lifecycle(${id})`);
  if (agent.session.header.id !== id || agent.session.header.origin === 'subagent' || matches.length !== 1) {
    throw new Error('无法安全关闭此会话，请关闭后重试');
  }
  await matches[0]();
}

export async function deleteSessions(ctx, store, ids, forgetWorkdockSession, { archivedOnly }) {
  const registry = ctx.workspaceRegistry;
  // Disposal listeners may themselves queue workspace changes. Recheck closure inside the queue.
  const closeErrors = new Map();
  for (const id of new Set(ids)) {
    if (archivedOnly && !registry.requireState().archivedSessionIds.includes(id)) continue;
    try { await closeIdleSession(ctx, id); }
    catch (error) { closeErrors.set(id, error); }
  }
  // Use the same queue as native archive/restore, not a second plugin-local lock.
  return registry.enqueueOperation(async () => {
    const deletedSessionIds = [], skippedSessionIds = [], failures = [];
    for (const sessionId of new Set(ids)) {
      if (archivedOnly && !registry.requireState().archivedSessionIds.includes(sessionId)) {
        skippedSessionIds.push(sessionId);
        continue;
      }
      const assertClosed = () => {
        if (ctx.agents.get(sessionId) || ctx.get?.('sessions')?.get(sessionId)) {
          throw new Error('会话写入尚未释放或已被重新打开，本次未删除，请重试');
        }
      };
      try {
        if (closeErrors.has(sessionId)) throw closeErrors.get(sessionId);
        assertClosed();
        await deleteTranscript(store, sessionId, assertClosed);
        const spill = ctx.get?.('spillStore');
        if (spill?.constructor.name === 'LocalSpillStore' && isAbsolute(spill.root)) {
          const hash = createHash('sha256').update(sessionId).digest('hex').slice(0, 12);
          await rm(join(spill.root, `session-${hash}`), { recursive: true, force: true });
        }
        await ctx.get?.('sessionProjectionCache')?.requireTable().delete(sessionId);
        for (const workspace of registry.list()) await workspace.detachSession(sessionId);
        await forgetWorkdockSession(sessionId);
        for (const key of ['headers', 'sessionPaths', 'missingSessionPaths', 'invalidSessionPaths']) registry[key]?.delete(sessionId);
        const state = registry.requireState();
        await registry.setState({ ...state,
          archivedSessionIds: state.archivedSessionIds.filter(id => id !== sessionId),
          pinnedSessionIds: state.pinnedSessionIds.filter(id => id !== sessionId),
        });
        deletedSessionIds.push(sessionId);
        try { ctx.emit('api-session/removed', sessionId); }
        catch (error) { ctx.logger?.warn(`Workdock: deleted session ${sessionId}, but notification failed: ${error}`); }
      } catch (error) {
        failures.push({ sessionId, message: error.message ?? String(error) });
      }
    }
    return { deletedSessionIds, skippedSessionIds, failures };
  });
}
