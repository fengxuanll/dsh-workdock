import { defineDomain } from '@deepseek-ai/dsh-storage-domain';
import { z } from 'zod';
import { WorkdockStore, visibleColors, LABEL_COLORS, HEX_COLOR } from '../core.js';
import { favoriteSchema, favoriteActions, favoriteInput, operateFavorite, FAVORITE_CONTENT_BYTES } from '../favorites.js';
import { archiveDeletionBackend, deleteSessions, deleteUnavailable } from './archive-delete.js';

export const inject = ['storageDomain', 'workspaceRegistry', 'connection', 'agents'];
const labelColor = z.union([z.enum(LABEL_COLORS), z.string().length(7).regex(HEX_COLOR)]);
// Keep the original domain and pass through retired fields without publishing
// them to clients or applying legacy directory choices to native workspaces.
const spec = defineDomain({ name: 'dsh_project_manager', version: 1, tables: {}, global: {
  schema: z.looseObject({
    favorites: z.array(favoriteSchema).optional(),
    colors: z.record(z.string(), labelColor).optional(),
    workspaceColorsMigrated: z.boolean().optional(),
  }),
  initial: { projects: [], bindings: {} },
} });
const sessionId = z.string().min(1).max(500);
const apiSchema = z.object({
  sessionId: sessionId.optional(),
  args: z.object({
    action: z.enum(['list', 'set_color', 'move_session', 'delete_archived_sessions', 'delete_session', ...favoriteActions]),
    fromWorkspaceId: sessionId.nullable().optional(), workspaceId: sessionId.optional(),
    ...favoriteInput,
    sessionIds: z.array(sessionId).min(1).optional(),
    target: z.enum(['workspace', 'session']).optional(), color: labelColor.nullable().optional(),
    id: z.string().max(500).optional(), title: z.string().max(500).optional(),
    revision: z.number().int().nonnegative().optional(),
  }),
});

async function moveSession(registry, id, from, to) {
  const source = registry.resolveBySession(id);
  const target = registry.list().find(row => row.id === to);
  if (!target || (source?.id ?? null) !== from) throw Error('工作区或会话归属已变化，请重新打开菜单');
  if (from === to) return { workspaceId: to };
  const next = source?.sessionIds[source.sessionIds.indexOf(id) + 1];
  await source?.detachSession(id);
  try {
    await target.attachSession(id);
  } catch (error) {
    if (source && !registry.resolveBySession(id)) {
      try { await source.attachSession(id); }
      catch { throw Error('移动失败，无法恢复原分组，请在未分组会话中检查。会话历史已保留。'); }
      try { await source.insertSessionBefore(id, next); }
      catch { throw Error('移动失败，已恢复原分组，但未能恢复排序。'); }
    }
    throw error;
  }
  return { workspaceId: to };
}

export async function apply(ctx) {
  const moving = new Set();
  const domain = await ctx.storageDomain.open(spec);
  ctx.effect(() => () => domain.close());
  const manager = new WorkdockStore(domain.global);
  await manager.migrateColors(ctx.workspaceRegistry);

  // Connection admits exact Fetch routes only for authenticated owners.
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/dsh-workdock', methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      const json = (status, value) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
      const fail = (status, error) => json(status, { ok: false, error });
      const success = value => json(200, { ok: true, value });
      try {
        if (request.signal.aborted) return fail(499, '请求已取消');
        const text = await request.text();
        // JSON escaping can expand a valid 1 MiB snapshot sixfold.
        if (text.length > 6 * FAVORITE_CONTENT_BYTES + 32768) return fail(413, '请求过大');
        let raw;
        try { raw = JSON.parse(text); }
        catch { return fail(text.length > 131072 ? 413 : 400, 'Workdock 请求参数无效'); }
        if (raw?.args?.action !== 'favorite_save' && text.length > 131072) return fail(413, '请求过大');
        const parsed = apiSchema.safeParse(raw);
        if (!parsed.success) return fail(400, 'Workdock 请求参数无效');
        const { args, sessionId } = parsed.data;
        if (args.action === 'move_session') {
          if (!sessionId || !args.workspaceId || args.fromWorkspaceId === undefined) return fail(400, '请指定会话和工作区');
          if (moving.has(sessionId)) return fail(409, '正在移动此会话');
          moving.add(sessionId);
          try { return success(await moveSession(ctx.workspaceRegistry, sessionId, args.fromWorkspaceId, args.workspaceId)); }
          finally { moving.delete(sessionId); }
        }
        if (args.action === 'delete_archived_sessions' || args.action === 'delete_session') {
          const archivedOnly = args.action === 'delete_archived_sessions';
          if (sessionId || !args.sessionIds || (!archivedOnly && args.sessionIds.length !== 1)) {
            return fail(400, '请明确指定要删除的会话');
          }
          const backend = archiveDeletionBackend(ctx);
          if (!backend) return fail(501, deleteUnavailable);
          return success(await deleteSessions(ctx, backend, args.sessionIds, id => manager.forgetSession(id), { archivedOnly }));
        }
        if (favoriteActions.includes(args.action)) {
          let workspace;
          if (args.action === 'favorite_save') {
            const session = sessionId && ctx.agents.get(sessionId)?.session;
            if (!session || (session.header.id ?? session.id) !== sessionId) return fail(409, '当前聊天尚未就绪，请打开聊天后重试');
            workspace = ctx.workspaceRegistry.resolveBySession(sessionId);
          }
          return success(await operateFavorite(manager, args, sessionId, workspace));
        }
        if (args.action === 'set_color') return success(await manager.setColor(args));
        return success({ colors: visibleColors(domain.global.get().colors), canDeleteArchivedSessions: Boolean(archiveDeletionBackend(ctx)) });
      } catch (error) { return fail(error.status ?? 400, error.message); }
    },
  }));
}
