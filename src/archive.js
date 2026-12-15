import { createAutoArchive, MAX_DAYS, ready, validDays } from './auto-archive.js';

export const archiveZh = {
  archived:'已归档', archiveSearch:'搜索会话名称', archiveSort:'按最后更新时间排序',
  archiveHint:'恢复会话不会打开聊天。列表显示最后更新时间，不是归档时间。',
  archiveNewest:'最近更新在前', archiveOldest:'最早更新在前', archiveUpdated:'最后更新',
  archiveSelect:'全选当前结果', archiveRestore:'恢复', archiveBatch:'恢复所选',
  archiveRestoring:'正在恢复 {current}/{total}…', archiveRestored:'已恢复 {count} 个会话',
  archiveFailed:'{count} 个会话恢复失败，可重试', archiveSkipped:'已跳过 {count} 个不再归档的会话',
  archiveEmpty:'暂无归档会话。在侧栏的会话菜单中选择“归档”后，可在这里恢复。',
  archiveNoResults:'没有匹配的归档会话。', archiveReset:'清除筛选', archiveLoading:'正在读取归档会话…',
  archiveUnavailable:'无法读取归档列表，请检查连接后刷新页面。', archiveUnsupported:'当前宿主不支持恢复会话。',
  autoTitle:'自动归档', autoOff:'已关闭', autoRule:'闲置超过 {days} 天', autoDays:'闲置天数', autoUnit:'天',
  autoEnable:'启用自动归档', autoUpdate:'保存天数', autoDisable:'关闭自动归档', autoChecking:'正在检查…',
  autoHelp:'从最近一次发消息、更新或恢复会话起算。跳过本窗口打开、运行中和置顶的会话。设置保存在此浏览器，应用打开时每小时检查一次。',
  autoPreview:'保存后立即检查所有项目，预计归档 {count} 个会话。', autoInvalid:'请输入 1 到 3650 之间的整数。',
  autoDone:'已自动归档 {count} 个会话', autoFailed:'自动归档失败：{count} 个，下次检查时重试。',
  autoStorage:'无法读写自动归档设置，请检查浏览器存储权限。',
};

export const archiveEn = {
  archived:'Archived', archiveSearch:'Search session titles', archiveSort:'Sort by last update',
  archiveHint:'Restoring a session does not open it. Dates show the last update, not the archive date.',
  archiveNewest:'Last updated: newest first', archiveOldest:'Last updated: oldest first', archiveUpdated:'Last updated',
  archiveSelect:'Select all results', archiveRestore:'Restore', archiveBatch:'Restore selected',
  archiveRestoring:'Restoring {current}/{total}…', archiveRestored:'Restored: {count}',
  archiveFailed:'Failed to restore: {count}. Try again.', archiveSkipped:'Skipped (no longer archived): {count}',
  archiveEmpty:'No archived sessions. Choose Archive in the sidebar session menu to move a session here.',
  archiveNoResults:'No matching archived sessions.', archiveReset:'Clear filters', archiveLoading:'Loading archived sessions…',
  archiveUnavailable:'Cannot load archived sessions. Check your connection and reload the page.', archiveUnsupported:'This host cannot restore sessions.',
  autoTitle:'Auto-archive', autoOff:'Off', autoRule:'Inactive for over {days} days', autoDays:'Days inactive', autoUnit:'days',
  autoEnable:'Enable auto-archive', autoUpdate:'Save days', autoDisable:'Turn off auto-archive', autoChecking:'Checking…',
  autoHelp:'Time starts with the latest prompt, update or restore. Open, running and pinned sessions are skipped. This browser checks hourly while the app is open.',
  autoPreview:'Saving checks all projects immediately. Estimated sessions to archive: {count}.', autoInvalid:'Enter a whole number from 1 to 3650.',
  autoDone:'Auto-archived: {count}', autoFailed:'Auto-archive failed: {count}. Will retry on the next check.',
  autoStorage:'Cannot access auto-archive settings. Check browser storage permissions.',
};

const styles = `
.dpm-archive{display:flex;flex-direction:column;min-height:0;flex:1;overflow:auto;container-type:inline-size}
.dpm-archive select{min-width:0;max-width:100%}
.dpm-archive .dpm-page-toolbar{margin-bottom:8px}
.dpm-archive .dpm-page-toolbar input{min-width:min(180px,100%)}
.dpm-archive input[type=checkbox]{width:15px;height:15px;padding:0;margin:0;flex:none;cursor:pointer;accent-color:var(--dsw-alias-state-business-primary)}
.dpm-archive-actions,.dpm-archive label{display:flex;align-items:center;gap:10px;font-size:13px}
.dpm-archive-actions{flex-wrap:wrap;justify-content:space-between;padding:8px 4px}
.dpm-archive label{cursor:pointer;min-width:0}
.dpm-archive-list{margin:0;padding:0;list-style:none;overflow:auto;min-height:min(140px,30vh);border-block:1px solid var(--dsw-alias-border-l3)}
.dpm-archive-list li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:16px;padding:12px 4px;font-size:13px}
.dpm-archive-list li+li{border-top:1px solid var(--dsw-alias-border-l3)}
.dpm-archive-list li:hover,.dpm-archive-list li:has(:checked){background:var(--dsw-alias-interactive-bg-hover)}
.dpm-archive-list label span{overflow-wrap:anywhere;font-weight:500}
.dpm-archive-list small,.dpm-archive-list time{display:block;font-size:12px;font-weight:400;color:var(--dsw-alias-label-secondary)}
.dpm-archive-list small{margin-top:4px}
.dpm-archive [role=status],.dpm-archive [role=alert]{font-size:13px;overflow-wrap:anywhere;padding:6px 4px}
.dpm-archive [role=alert]{max-height:25vh;overflow:auto;flex:none}
.dpm-auto{font-size:13px;margin-bottom:12px;border-block:1px solid var(--dsw-alias-border-l3);padding:10px 4px}
.dpm-auto summary{cursor:pointer;font-weight:500}.dpm-auto summary span{font-weight:400;color:var(--dsw-alias-label-secondary);margin-left:10px}
.dpm-auto .dpm-row{margin-top:12px}.dpm-auto input[type=number]{width:86px;padding:7px}.dpm-auto p{margin:8px 0 0}
@container (max-width:560px){.dpm-archive-list li{grid-template-columns:minmax(0,1fr) auto;gap:4px 8px}.dpm-archive-list button{grid-column:2;grid-row:1/3}.dpm-archive-list time{padding-left:25px}.dpm-archive .dpm-page-toolbar input{flex-basis:100%}.dpm-archive select{flex:1}}
`;

// Workdock can bind a session to a different project from its sidebar workspace.
// Match ProjectManager.projectFor first; keep native-only workspaces filterable.
function archiveRows(workspaces, sessions, {projects, bindings = {}}, t) {
  const byProject = new Map(projects.map(p => [p.id, p]));
  const byRoot = new Map(), bySession = new Map();
  for (const p of projects) {
    for (const path of p.sessionRoots) byRoot.set(path, byRoot.has(path) ? null : p);
  }
  for (const w of workspaces.items) {
    for (const id of w.sessionIds) bySession.set(id, w);
  }
  return workspaces.archivedSessionIds.map(id => {
    const session = sessions.byId[id], workspace = bySession.get(id);
    const bound = bindings[id] ?? bindings[session?.parentId];
    const project = bound ? byProject.get(bound) : byRoot.get(session?.cwd) ?? byRoot.get(workspace?.path);
    const updated = session?.updatedAt;
    return {
      id, title: session?.displayTitle || session?.title || id,
      group: project ? `project:${project.id}` : workspace ? `workspace:${workspace.workspaceId}` : 'none',
      label: project?.title || workspace?.title || t('favoriteUnassigned'),
      updated: Number.isFinite(updated) && updated > 0 && updated <= 8.64e15 ? updated : null,
    };
  });
}

export function createArchive(React, ctx, t, announce) {
  const {workspaces} = ctx;
  const auto = createAutoArchive(ctx, window, (archived, failed) => {
    const messages = [];
    if (archived) messages.push(t('autoDone').replace('{count}', archived));
    if (failed) messages.push(t('autoFailed').replace('{count}', failed));
    announce(messages.join(' · '), Boolean(failed));
  });
  ctx.effect(auto.start);
  const {createElement:h, useState, useEffect, useRef, useMemo} = React;
  const subscribe = listener => workspaces.list.subscribe?.(listener) ?? (() => {});
  const snapshot = () => {
    const current = workspaces.list.getSnapshot();
    return Array.isArray(current.archivedSessionIds) ? current : null;
  };
  function useArchive() {
    return React.useSyncExternalStore(subscribe, snapshot);
  }

  function AutoSettings({archive, sessions, rule, busy}) {
    const [draft, setDraft] = useState(null), [failed, setFailed] = useState(false);
    const input = draft ?? String(rule.days || 30), days = Number(input);
    const valid = validDays(days);
    const pending = !ready(sessions, archive);
    const status = rule.days ? t('autoRule').replace('{days}', rule.days) : t('autoOff');
    function save(value) {
      if (auto.configure(value)) { setDraft(null); setFailed(false); }
      else setFailed(true);
    }
    return h('details', {className:'dpm-auto'},
      h('summary', null, t('autoTitle'), h('span', null, rule.busy ? t('autoChecking') : status)),
      h('div', {className:'dpm-row'},
        h('label', null, t('autoDays'), h('input', {type:'number', min:1, max:MAX_DAYS, step:1, value:input,
          'aria-label':t('autoDays'), 'aria-invalid':!valid, onChange:e=>setDraft(e.target.value)}), t('autoUnit')),
        h('button', {type:'button', className:'dpm-save', disabled:pending || !valid || busy || rule.busy || rule.error || rule.days===days,
          onClick:()=>save(days)}, t(rule.days?'autoUpdate':'autoEnable')),
        rule.days>0 && h('button', {type:'button', onClick:()=>save(0)}, t('autoDisable'))),
      h('p', null, t('autoHelp')),
      (failed || rule.error) ? h('div', {role:'alert'}, t('autoStorage')) : !valid ? h('div', {role:'alert'}, t('autoInvalid')) :
        days!==rule.days && h('div', {role:'status'}, pending ? t('archiveLoading') : t('autoPreview').replace('{count}', auto.count(sessions, archive, days))));
  }

  function ArchivePanel({archive, sessions, state, onBusy}) {
    const [query, setQuery] = useState(''), [group, setGroup] = useState(null);
    const [order, setOrder] = useState('newest'), [selection, setSelection] = useState(new Set());
    const [progress, setProgress] = useState(''), [result, setResult] = useState(null);
    const job = useRef(null), selectAll = useRef(null);
    useEffect(() => () => { job.current = null; }, []);
    const rows = useMemo(() => archive ? archiveRows(archive, sessions, state, t) : [], [archive, sessions, state]);
    const groups = new Map(rows.map(row => [row.group, row.label]));
    // Never expand a project-scoped selection when its last row disappears.
    const filter = group?.id ?? '';
    if (filter && !groups.has(filter)) groups.set(filter, group.label);
    const term = query.trim().toLowerCase();
    const visible = rows.filter(row => (!filter || row.group === filter) && row.title.toLowerCase().includes(term))
      .sort((a,b) => Number(!a.updated) - Number(!b.updated) ||
        (order === 'newest' ? b.updated - a.updated : a.updated - b.updated) || a.id.localeCompare(b.id));
    const selected = visible.filter(row => selection.has(row.id));
    const busy = Boolean(progress);
    const rule = React.useSyncExternalStore(auto.subscribe, auto.getSnapshot);
    const unavailable = !archive || archive.state === 'error';
    const loading = archive?.phase === 'pending' || sessions.phase === 'pending';
    const supported = typeof workspaces.unarchiveSession === 'function';
    const disabled = busy || rule.busy || !supported || unavailable || loading;
    useEffect(() => {
      if (selectAll.current) selectAll.current.indeterminate = selected.length > 0 && selected.length < visible.length;
      if (selection.size !== selected.length) setSelection(new Set(selected.map(row => row.id)));
    }, [selection, selected.length, visible.length, disabled]);

    function changeFilters(search, projectId) {
      setQuery(search); setGroup(projectId ? {id:projectId, label:groups.get(projectId)} : null);
      setSelection(new Set()); setResult(null);
    }
    function toggle(id) {
      const next = new Set(selection);
      if (!next.delete(id)) next.add(id);
      setSelection(next);
    }
    async function restore(targets) {
      if (job.current || disabled || auto.getSnapshot().busy || !targets.length) return;
      const token = job.current = {};
      auto.setRestoring(true);
      onBusy(true);
      const failures = [];
      let restored = 0, skipped = 0;
      setResult(null);
      // Each response contains the entire archive set. Serialize the writes and
      // recheck membership before each one, including changes from other clients.
      for (const [index, row] of targets.entries()) {
        if (job.current !== token) break;
        setProgress(t('archiveRestoring').replace('{current}', index+1).replace('{total}', targets.length));
        try {
          const current = snapshot();
          if (!current || current.phase === 'pending' || current.state === 'error') throw new Error(t('archiveUnavailable'));
          if (!current.archivedSessionIds.includes(row.id)) { skipped++; continue; }
          await workspaces.unarchiveSession(row.id);
          restored++;
        } catch (error) {
          failures.push({id:row.id, title:row.title, message:error?.message || t('conflict')});
        }
      }
      auto.setRestoring(false);
      if (job.current !== token) return;
      job.current = null;
      onBusy(false);
      setResult({restored, skipped, failures}); setProgress('');
    }

    const button = (text, onClick, props) => h('button', {type:'button', onClick, disabled, ...props}, text);
    const count = (key, n) => t(key).replace('{count}', n);
    if (unavailable || loading) return h('p', {role:unavailable?'alert':'status'}, t(unavailable?'archiveUnavailable':'archiveLoading'));
    return h('section', {className:'dpm-archive', 'aria-label':t('archived')},
      h('style', null, styles),
      typeof workspaces.archiveSession === 'function' && h(AutoSettings, {archive, sessions, rule, busy}),
      h('div', {className:'dpm-page-toolbar'},
        h('input', {type:'search', value:query, disabled:busy, placeholder:t('archiveSearch'), 'aria-label':t('archiveSearch'),
          onChange:e => changeFilters(e.target.value, filter)}),
        h('select', {value:filter, disabled:busy, 'aria-label':t('favoriteProject'), onChange:e => changeFilters(query, e.target.value)},
          h('option', {value:''}, t('favoriteAll')),
          [...groups].sort((a,b) => a[1].localeCompare(b[1])).map(([id,label]) => h('option', {key:id, value:id}, label))),
        h('select', {value:order, disabled:busy, 'aria-label':t('archiveSort'), onChange:e => setOrder(e.target.value)},
          h('option', {value:'newest'}, t('archiveNewest')), h('option', {value:'oldest'}, t('archiveOldest')))),
      !supported && h('div', {role:'alert'}, t('archiveUnsupported')),
      progress && h('div', {role:'status'}, progress),
      result && h('div', {role:'status'}, count('archiveRestored', result.restored),
        result.skipped > 0 && ` · ${count('archiveSkipped', result.skipped)}`),
      result?.failures.length > 0 && h('div', {role:'alert', className:'dpm-error'}, count('archiveFailed', result.failures.length),
        result.failures.map(f => h('div', {key:f.id}, `${f.title}: ${f.message}`))),
      visible.length > 0 ? h(React.Fragment, null,
        h('div', {className:'dpm-archive-actions'},
          h('label', null, h('input', {ref:selectAll, type:'checkbox', disabled, checked:selected.length === visible.length,
            onChange:e => setSelection(new Set(e.target.checked ? visible.map(row => row.id) : []))}), `${t('archiveSelect')} (${visible.length})`),
          button(`${t('archiveBatch')} (${selected.length})`, () => restore(selected), {disabled:disabled || !selected.length, className:'dpm-save'})),
        h('ul', {className:'dpm-archive-list', 'aria-busy':busy}, visible.map(row =>
          h('li', {key:row.id},
            h('label', null, h('input', {type:'checkbox', checked:selection.has(row.id), disabled, onChange:() => toggle(row.id)}),
              h('span', {title:row.id}, row.title, h('small', null, row.label))),
            row.updated ? h('time', {dateTime:new Date(row.updated).toISOString(), title:t('archiveUpdated')}, new Date(row.updated).toLocaleString()) : h('span', null, '—'),
            button(t('archiveRestore'), () => restore([row]), {'aria-label':`${t('archiveRestore')}: ${row.title}`})))))
        : !busy && h('div', {className:'dpm-table-empty', role:'status'}, t(rows.length?'archiveNoResults':'archiveEmpty'),
          (query || filter) && button(t('archiveReset'), () => changeFilters('', ''), {disabled:false})));
  }
  return {useArchive, ArchivePanel};
}
