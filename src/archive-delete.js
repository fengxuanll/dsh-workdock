export const deleteUnavailable = '当前会话存储不支持安全的永久删除';

export function archiveDeletionBackend(ctx) {
  const registry = ctx.workspaceRegistry;
  if (typeof registry?.deleteSession === 'function' && Array.isArray(registry.archivedSessionIds)) return registry;
}

export async function deleteSessions(ctx, registry, ids, forgetWorkdockSession, { archivedOnly }) {
  if (!registry) throw new Error(deleteUnavailable);
  const deleted = new Set(), skippedSessionIds = [], failures = [];
  for (const sessionId of new Set(ids)) {
    // A previous root may already have removed a selected descendant.
    if (deleted.has(sessionId)) continue;
    if (archivedOnly && !registry.archivedSessionIds.includes(sessionId)) {
      skippedSessionIds.push(sessionId);
      continue;
    }
    try {
      const agent = ctx.agents.get(sessionId);
      if (agent && (agent.status !== 'idle' || agent.phase?.kind !== 'idle' ||
          agent.inbox?.nextTurn?.length !== 0 || agent.inbox?.nextStep?.length !== 0)) {
        throw new Error('会话仍在运行或有待处理的消息，请等待处理完毕后重试');
      }
      // DSH owns teardown, write locks, history, descendant deletion and registry updates.
      const removed = await registry.deleteSession(sessionId);
      for (const id of removed) deleted.add(id);
      for (const id of removed) {
        try { await forgetWorkdockSession(id); }
        catch (error) { ctx.logger?.warn(`Workdock: failed to clean up deleted session ${id}: ${error}`); }
      }
    } catch (error) {
      failures.push({ sessionId, message: error?.message ?? String(error) });
    }
  }
  return { deletedSessionIds: [...deleted], skippedSessionIds, failures };
}
