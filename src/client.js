import { compiler } from 'markdown-to-jsx';
import { registerModelPicker } from './model-picker.js';
import { archiveEn, archiveZh, confirmSessionDeletion, createArchive } from './archive.js';

export default function factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useSyncExternalStore } = React;
    const baseCss = `
.dpm button,.dpm input{font:inherit;color:inherit}.dpm button{cursor:pointer;border:1px solid var(--dsw-alias-border-l3,#555);background:transparent;border-radius:9px;padding:7px 11px}.dpm button:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff15)}.dpm button:disabled{opacity:.45;cursor:default}.dpm input{box-sizing:border-box;background:transparent;border:1px solid var(--dsw-alias-border-l3,#555);border-radius:9px;padding:10px;width:100%}.dpm-backdrop{position:fixed;inset:0;background:#0008;display:grid;place-items:center;z-index:1000;padding:20px}.dpm-dialog{box-sizing:border-box;width:min(660px,100%);max-height:85vh;overflow:auto;padding:24px;border:1px solid var(--dsw-alias-border-l3,#555);border-radius:20px;background:var(--dsw-alias-bg-base,#292929);color:var(--dsw-alias-label-primary,#eee);box-shadow:0 24px 90px #0006}.dpm-head,.dpm-row,.dpm-foot{display:flex;align-items:center;gap:10px}.dpm-head{justify-content:space-between;margin-bottom:18px}.dpm h2{font-size:20px;margin:0}.dpm p{opacity:.7;font-size:13px;line-height:1.6}.dpm-list{display:grid;gap:10px;margin:16px 0}.dpm-card{padding:13px;border:1px solid var(--dsw-alias-border-l3,#555);border-radius:12px}.dpm-path{font-size:12px;opacity:.65;word-break:break-all;margin:6px 0 10px}.dpm-row{flex-wrap:wrap}.dpm-row .dpm-grow{flex:1;min-width:100px}.dpm-foot{justify-content:flex-end;margin-top:22px}.dpm .dpm-save{background:var(--dsw-alias-label-primary,#eee);color:var(--dsw-alias-bg-base,#292929)}.dpm .dpm-danger{color:#ef8880}.dpm-error{color:#ef8880;font-size:13px;margin-top:12px;white-space:pre-wrap}.dpm-badge{font-size:11px;color:#8bb6ed;margin-left:8px}.dpm label.dpm-label{display:block;margin:16px 0 8px;font-size:13px}.dpm-mini{font-size:12px!important;padding:4px 8px!important}
.dpm-menu{position:fixed;z-index:1100;box-sizing:border-box;max-height:calc(100vh - 16px);overflow:auto;background:var(--dsw-alias-bg-base,#292929);color:var(--dsw-alias-label-primary,#eee);border:1px solid var(--dsw-alias-border-l3,#555);box-shadow:0 12px 42px #0005}.dpm-menu button{display:block;text-align:left;width:100%;border:0}.dpm-menu button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#8bb6ed);outline-offset:-2px}.dpm-menu-title{opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dpm-error{overflow-wrap:anywhere}.dpm select{font:inherit;color:inherit;background:var(--dsw-alias-bg-base,#292929);border:1px solid var(--dsw-alias-border-l3,#555);border-radius:9px;padding:7px}
`;
    const compactCss = `
.dpm-dialog{padding:16px;border-radius:14px}
.dpm-head{margin-bottom:12px;gap:8px}
.dpm h2{font-size:16px;line-height:1.35}
.dpm button{border-radius:8px;padding:4px 9px;font-size:13px;line-height:18px}
.dpm .dpm-mini{padding:4px 8px;font-size:12px;line-height:16px}
.dpm input{border-radius:8px;padding:7px 9px;font-size:13px}
.dpm select{padding:6px 8px;border-radius:8px;font-size:13px}
.dpm label.dpm-label{display:block;margin:10px 0 6px;font-size:12px;opacity:.72}
.dpm p{font-size:12px;line-height:1.5;margin:6px 0}
.dpm-path{font-size:12px;margin:4px 0 8px}
.dpm-row{gap:6px}
.dpm-badge{font-size:11px;margin-left:6px}
.dpm-error{font-size:12px;margin-top:8px}
.dpm-menu{width:206px;padding:4px;border-radius:10px}
.dpm-menu button{padding:5px 9px;font-size:13px;line-height:18px;border-radius:6px}
.dpm-menu-title{padding:4px 9px;font-size:11px}
.dpm-global{position:fixed;right:16px;bottom:52px;z-index:1200;max-width:min(420px,calc(100vw - 32px));padding:9px 11px;border:1px solid var(--dsw-alias-border-l3,#555);border-radius:10px;background:var(--dsw-alias-bg-base,#292929);color:var(--dsw-alias-label-primary,#eee);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.5}
.dpm-global p{margin:3px 0}
.dpm .dpm-global .dpm-mini{padding:3px 7px;font-size:11px}
`;
    const pageCss = `
.dpm-page{box-sizing:border-box;display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;height:100%;padding:calc(24px + var(--dsh-frame-top-clearance,0px)) 28px 24px max(28px,var(--dsh-frame-leading-clearance,0px));color:var(--dsw-alias-label-primary,#eee);background:var(--dsw-alias-bg-base,#292929)}
.dpm-page-content{display:flex;flex:1;flex-direction:column;min-height:0;min-width:0}.dpm-table tr.dpm-card{border-radius:0;padding:0;border:0}.dpm-page-header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}.dpm-page h1{font-weight:600;font-size:22px;line-height:1.3;margin:0}.dpm-page-header p{margin:5px 0 0}.dpm-page-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}.dpm-page-toolbar input{flex:1;min-width:160px;max-width:540px}.dpm-page-toolbar label{display:flex;align-items:center;gap:8px;font-size:12px}.dpm-page-toolbar .dpm-save{margin-left:auto}
.dpm-table-scroll{flex:1;min-height:0;overflow:auto;border-top:1px solid var(--dsw-alias-border-l3,#555);border-bottom:1px solid var(--dsw-alias-border-l3,#555)}.dpm-table{width:100%;border-collapse:collapse;text-align:left;font-size:13px}.dpm-table th{position:sticky;top:0;z-index:1;background:var(--dsw-alias-bg-base,#292929);font-weight:500;font-size:12px;color:var(--dsw-alias-label-secondary,#aaa);padding:11px 12px;border-bottom:1px solid var(--dsw-alias-border-l3,#555)}.dpm-table td{padding:13px 12px;vertical-align:top;border-bottom:1px solid var(--dsw-alias-border-l3,#555)}.dpm-table tr:last-child td{border-bottom:0}.dpm-table tbody tr:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff09)}.dpm-table td:first-child{min-width:140px;max-width:240px;overflow-wrap:anywhere}.dpm-table strong{font-weight:600}.dpm-table .dpm-path{min-width:180px;max-width:460px;opacity:.8;margin:0;line-height:1.6}.dpm-table .dpm-count{white-space:nowrap}.dpm-table .dpm-actions{width:max-content;white-space:nowrap}.dpm-table .dpm-row{gap:4px}.dpm-table .dpm-actions .dpm-row{flex-wrap:nowrap}.dpm-table .dpm-row button{font-size:12px;padding:3px 7px}.dpm-table .dpm-actions button{flex-shrink:0;white-space:nowrap}.dpm-table .dpm-badge{display:inline-block}.dpm-table-empty{text-align:center;padding:48px 16px!important}
.dpm-pagination{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:14px;font-size:12px}.dpm-pagination label,.dpm-pagination nav{display:flex;align-items:center;gap:8px}.dpm-page :is(button,input,select):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#8bb6ed);outline-offset:2px}.dpm-page .dpm-error{margin:6px 0}.dpm-page-nav{display:flex;align-items:center;gap:8px;width:100%;text-align:left}
@media(max-width:700px){.dpm-page{padding:16px 12px}.dpm-page-header{align-items:flex-start;margin-bottom:14px}.dpm-page h1{font-size:18px}.dpm-page-toolbar input{max-width:none}.dpm-page-toolbar .dpm-save{margin-left:0}.dpm-pagination{gap:10px}.dpm-table td,.dpm-table th{padding:10px 8px}}
`;
    const palette = {red:'#e27676',orange:'#df994f',yellow:'#c2ad44',green:'#64ae85',blue:'#6d9fe0',purple:'#ae8bda'};
    const isHexColor = color => typeof color==='string' && color.length===7 && /^#[0-9a-f]{6}$/i.test(color);
    const colorValue = color => palette[color] || (isHexColor(color)?color:undefined);
    const colorCss = `
[data-dpm-label-color] > span[class*="_title"],[data-dpm-label-color] > span[class*="_projectText"] > span[class*="_title"]{color:var(--dpm-label-color)!important}
.dpm-color-dot{display:inline-block;width:9px;height:9px;flex:none;border-radius:50%;background:var(--dpm-color,transparent);border:1px solid currentColor;box-sizing:border-box;vertical-align:middle;margin-right:7px}.dpm-sidebar-color{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#aaa);border-radius:5px;cursor:pointer}.dpm-sidebar-color .dpm-color-dot{margin:0}.dpm-sidebar-color:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff15)}.dpm-sidebar-color:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#8bb6ed);outline-offset:-2px}.dpm-color-menu button[aria-checked=true]{background:var(--dsw-alias-interactive-bg-hover,#ffffff15)}
.dpm-color-custom{display:grid;gap:7px;margin:4px 6px;padding:9px 0 2px;border-top:1px solid var(--dsw-alias-border-l3,#555);font-size:12px}.dpm-color-inputs{display:grid;grid-template-columns:30px minmax(0,1fr);align-items:center;gap:7px}.dpm-color-custom input{height:30px;padding:4px 7px;border-radius:5px;min-width:0;font-size:12px}.dpm-color-custom input[type=color]{padding:2px;cursor:pointer}.dpm-color-custom input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#8bb6ed);outline-offset:1px}.dpm-color-custom input[aria-invalid=true]{border-color:#ef8880}.dpm-color-hint{font-size:11px;color:var(--dsw-alias-label-secondary,#aaa)}.dpm-color-custom button{border:1px solid var(--dsw-alias-border-l3,#555);padding:3px 8px;text-align:center}
`;
    const turnCss = `
.dpm-turn-hidden{display:block!important}.dpm-turn-hidden:not(.dpm-turn-placeholder){height:0!important;min-height:0!important;margin-block:0!important;padding-block:0!important;border-block-width:0!important;overflow:hidden!important}.dpm-turn-hidden > :not(.dpm-turn-restore){display:none!important}
.dpm-turn-placeholder{margin-block:0!important;padding-block:0!important}.dpm-turn-restore{display:flex;align-items:center;gap:8px;min-height:22px;padding:0;margin:0;color:var(--dsw-alias-label-secondary,#aaa);font-size:12px;line-height:22px}.dpm-turn-restore button,.dpm-turn-action{font:inherit;color:var(--dsw-alias-label-secondary,#aaa);background:transparent;border:0;border-radius:6px;padding:4px 8px;cursor:pointer;font-size:12px}.dpm-turn-restore button:hover,.dpm-turn-action:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff15)}.dpm-turn-restore button:focus-visible,.dpm-turn-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#8bb6ed);outline-offset:2px}
.dpm-turn-restore button{padding:0 4px;line-height:22px}.dpm-turn-action-seat{display:inline-flex;align-items:center;flex:none}.dpm-turn-hide-button{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:4px;flex:none}.dpm-turn-hide-button:disabled{opacity:.4;cursor:default}.dpm-turn-restore-all{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:24px;height:24px;padding:4px;flex:none;vertical-align:middle}
`;
    const favoriteCss = `
.dpm-page .dpm-tabs{flex-wrap:wrap}
.dpm-favorite-content article p{opacity:1;font:inherit}.dpm-favorite-content a{color:var(--dsw-alias-state-business-primary);text-decoration:underline}
.dpm-favorite-content :is(th,td){border:1px solid var(--dsw-alias-border-l3);padding:4px 8px}
.dpm-code{background:var(--dsw-alias-interactive-bg-hover);padding:10px;border-radius:8px}.dpm-code .dpm-row{justify-content:flex-end}.dpm-code .dpm-row span{margin-right:auto}.dpm-code pre{margin-bottom:0}
.dpm-tabs{display:flex;gap:8px;margin-bottom:16px}.dpm-tabs button[aria-pressed=true]{border-color:var(--dsw-alias-state-business-primary,#8bb6ed);background:var(--dsw-alias-interactive-bg-hover,#ffffff15)}.dpm-favorites{display:flex;flex-direction:column;flex:1;min-height:0}.dpm-favorite-columns{display:grid;grid-template-columns:minmax(220px,32%) minmax(0,1fr);flex:1;min-height:0;border-block:1px solid var(--dsw-alias-border-l3,#555)}.dpm-favorite-list{overflow:auto;padding:8px 12px 8px 0;border-right:1px solid var(--dsw-alias-border-l3,#555)}.dpm .dpm-favorite-item{display:block;width:100%;text-align:left;border:0;border-radius:6px;padding:12px;margin-bottom:4px}.dpm-favorite-item[aria-current=true]{background:var(--dsw-alias-interactive-bg-hover,#ffffff15);box-shadow:inset 3px 0 #c2ad44}.dpm-favorite-item strong{display:block;overflow-wrap:anywhere}.dpm-favorite-meta{display:block;font-size:12px;opacity:.65;line-height:1.6;overflow-wrap:anywhere}.dpm-favorite-snippet{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.6;margin-top:6px}.dpm-favorite-detail{overflow:auto;padding:16px 24px;min-width:0}.dpm-favorite-content{margin:20px 0;overflow-wrap:anywhere;font-size:14px;line-height:1.7}.dpm-favorite-content pre{overflow:auto;white-space:pre-wrap}.dpm-favorite-content table{display:block;overflow:auto}.dpm-favorite-content img{max-width:100%}.dpm-favorite-detail textarea{box-sizing:border-box;width:100%;min-height:88px;resize:vertical;font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l3,#555);border-radius:8px;padding:8px}.dpm-favorite-highlight{outline:2px solid #c2ad44;outline-offset:4px}.dpm-favorite-button{font:inherit;color:var(--dsw-alias-label-secondary,#aaa);background:transparent;border:0;border-radius:6px;cursor:pointer;padding:4px 6px;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px}.dpm-favorite-button[aria-pressed=true]{color:#c2ad44}.dpm-favorite-button:disabled{opacity:.4;cursor:default}.dpm-favorite-button:focus-visible,.dpm-favorite-detail textarea:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#8bb6ed);outline-offset:2px}@media(max-width:700px){.dpm-favorite-columns{display:flex;flex-direction:column;overflow:auto}.dpm-favorite-list{max-height:35vh;flex:none;border-right:0;border-bottom:1px solid var(--dsw-alias-border-l3,#555);padding:4px 0}.dpm-favorite-detail{overflow:visible;padding:16px 4px}}`;
    const css = baseCss + compactCss + pageCss + colorCss + turnCss + favoriteCss;
    const zh = {title:'Workdock',save:'保存',cancel:'取消',close:'关闭',pin:'置顶',unpin:'取消置顶',reload:'刷新',conflict:'操作失败',backToChat:'返回聊天',clipboardUnavailable:'剪贴板不可用。',treeProjectUnavailable:'工作区已不存在，请刷新后重试。',treeOrderUnavailable:'当前宿主不支持工作区排序。'};
    const en = {title:'Workdock',save:'Save',cancel:'Cancel',close:'Close',pin:'Pin',unpin:'Unpin',reload:'Refresh',conflict:'Operation failed',backToChat:'Back to chat',clipboardUnavailable:'Clipboard is unavailable.',treeProjectUnavailable:'Workspace no longer exists. Refresh and try again.',treeOrderUnavailable:'Workspace ordering is unavailable.'};
    Object.assign(zh,{colorLabel:'颜色标记',colorNone:'无颜色',colorSaved:'颜色标记已更新',colorCustom:'自定义颜色',colorPicker:'选择自定义颜色',colorHex:'HEX 色值',colorHexHint:'格式：#RRGGBB，如 #FF8800',colorApply:'应用',red:'红色',orange:'橙色',yellow:'黄色',green:'绿色',blue:'蓝色',purple:'紫色'});
    Object.assign(en,{colorLabel:'Color label',colorNone:'No color',colorSaved:'Color label updated',colorCustom:'Custom color',colorPicker:'Choose custom color',colorHex:'HEX color',colorHexHint:'Format: #RRGGBB, e.g. #FF8800',colorApply:'Apply',red:'Red',orange:'Orange',yellow:'Yellow',green:'Green',blue:'Blue',purple:'Purple'});
    Object.assign(zh,{hideTurn:'隐藏本轮',hiddenTurn:'本轮对话已隐藏',restoreTurn:'恢复显示',restoreTurns:'恢复全部隐藏轮次',hideTurnNote:'仅在当前浏览器隐藏；原始历史和模型上下文不变，不减少上下文用量。',hideStorageError:'无法保存隐藏状态，请检查浏览器本地存储权限。'});
    Object.assign(en,{hideTurn:'Hide turn',hiddenTurn:'This turn is hidden',restoreTurn:'Show turn',restoreTurns:'Show all hidden turns',hideTurnNote:'Hidden only in this browser. History and model context are unchanged; context usage is not reduced.',hideStorageError:'Cannot save hidden turns. Check browser local storage permissions.'});
    Object.assign(zh,{favorites:'收藏回复',favorite:'收藏回复',unfavorite:'取消收藏',favoriteSaved:'已收藏，可在 Workdock 的「收藏回复」中查找',favoriteRemoved:'已取消收藏',favoriteSearch:'搜索正文、标题、备注或会话',favoriteAll:'全部工作区',favoriteUnassigned:'未关联工作区',favoriteProject:'所属工作区',favoriteEmpty:'暂无收藏。在回复操作栏点击星标，即可在这里查找。',favoriteNoResults:'没有匹配的收藏，试试其他关键词或全部工作区。',favoriteSelect:'选择一条收藏查看完整回复。',favoriteTitle:'收藏标题',favoriteNote:'我的备注',favoriteUpdated:'收藏已更新',favoriteSource:'回到原对话',favoriteMissing:'来源不可用或已删除，收藏快照仍保留。',favoriteCopy:'复制回复',favoriteCode:'代码',favoriteWrap:'自动换行',favoriteUnwrap:'取消换行',favoriteFootnotes:'脚注',favoriteCopied:'回复已复制',favoriteLoading:'正在读取收藏…',favoriteSnapshot:'收藏时的回复快照；附件文件不另行备份。',favoriteDiscard:'放弃收藏标题或备注的未保存修改？',favoritePending:'生成完成后可收藏',favoriteReload:'重新读取收藏'});
    Object.assign(en,{favorites:'Saved replies',favorite:'Save reply',unfavorite:'Unsave reply',favoriteSaved:'Reply saved. Find it in Workdock > Saved replies.',favoriteRemoved:'Reply unsaved',favoriteSearch:'Search content, title, notes or session',favoriteAll:'All workspaces',favoriteUnassigned:'No workspace',favoriteProject:'Workspace',favoriteEmpty:'No saved replies. Use the star in a reply action bar to save one.',favoriteNoResults:'No matching replies. Try other keywords or all workspaces.',favoriteSelect:'Select a saved reply to read it in full.',favoriteTitle:'Saved title',favoriteNote:'My notes',favoriteUpdated:'Saved reply updated',favoriteSource:'Back to original chat',favoriteMissing:'The source is unavailable or deleted. The saved snapshot is kept.',favoriteCopy:'Copy reply',favoriteCode:'Code',favoriteWrap:'Wrap lines',favoriteUnwrap:'Unwrap lines',favoriteFootnotes:'Footnotes',favoriteCopied:'Reply copied',favoriteLoading:'Loading saved replies…',favoriteSnapshot:'Snapshot at save time. Attachment files are not backed up.',favoriteDiscard:'Discard unsaved title or notes?',favoritePending:'Save after generation completes',favoriteReload:'Reload saved replies'});
    Object.assign(zh,{copyCode:'复制代码',codeCopied:'代码已复制'});
    Object.assign(en,{copyCode:'Copy code',codeCopied:'Code copied'});
    Object.assign(zh,{moveProject:'移动到项目',moveEmpty:'没有其他可用项目',moveDone:'已移动会话，工作目录保持不变',moveBusy:'正在移动会话…'});
    Object.assign(en,{moveProject:'Move to project',moveEmpty:'No other projects available',moveDone:'Session moved. Working directory unchanged.',moveBusy:'Moving session…'});
    Object.assign(zh,archiveZh);
    Object.assign(en,archiveEn);
    return {
      inject: ['slots', 'layout', 'remote', 'remote:session', 'sessions', 'workspaces', 'uiWorkspace', 'locale', 'contextMenus'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('dsh-workdock', { zh, en }));
        ctx.inject?.(['modelDirectories'], scope => registerModelPicker(scope, React));
        const t = ctx.locale.bind('dsh-workdock');
        let notice = null;
        const noticeListeners = new Set();
        let noticeVersion = 0, noticeTimer = null;
        const NOTICE_LIFETIME = 3000;
        const noticeSource = {subscribe(fn){noticeListeners.add(fn);return()=>noticeListeners.delete(fn);},getSnapshot:()=>noticeVersion};
        function publishNotice() {noticeVersion++;for(const fn of noticeListeners)fn();}
        function clearNoticeTimer() {if(noticeTimer!==null){clearTimeout(noticeTimer);noticeTimer=null;}}
        function dismissNotice() {clearNoticeTimer();notice=null;publishNotice();}
        function announce(text, error=false) {clearNoticeTimer();notice={text,error};if(!error&&NOTICE_LIFETIME>0)noticeTimer=setTimeout(dismissNotice,NOTICE_LIFETIME);publishNotice();}
        ctx.effect(() => () => clearNoticeTimer());
        // Presentation-only preferences: never touch Session events, model surfaces,
        // summaries or host persistence. Store identities only, not message text.
        const HIDDEN_TURNS_KEY='dsh-workdock-hidden-turns:v1:';
        const validTurn=value=>typeof value==='string'&&/^(0|[1-9]\d*)$/.test(value)&&Number.isSafeInteger(Number(value));
        const hiddenTurns=new Map(),hiddenListeners=new Set();
        let hiddenVersion=0,refreshHiddenTurns=()=>{};
        const hiddenSource={subscribe(fn){hiddenListeners.add(fn);return()=>hiddenListeners.delete(fn);},getSnapshot:()=>hiddenVersion};
        const hiddenKey=sessionId=>HIDDEN_TURNS_KEY+encodeURIComponent(sessionId);
        function readHiddenTurns(sessionId){
          try{const value=JSON.parse(localStorage.getItem(hiddenKey(sessionId))||'[]');return new Set(Array.isArray(value)?value.filter(validTurn):[]);}catch{return new Set();}
        }
        function turnsFor(sessionId){if(!hiddenTurns.has(sessionId))hiddenTurns.set(sessionId,readHiddenTurns(sessionId));return hiddenTurns.get(sessionId);}
        function publishHiddenTurns(){hiddenVersion++;refreshHiddenTurns();for(const fn of hiddenListeners)fn();}
        function changeHiddenTurns(sessionId,turn,hidden){
          if(!sessionId||(turn!==null&&!validTurn(String(turn))))return;
          // Re-read before writes so another tab's unrelated hidden turns survive.
          const next=readHiddenTurns(sessionId);
          if(turn===null)next.clear();else if(hidden)next.add(String(turn));else next.delete(String(turn));
          try{if(next.size)localStorage.setItem(hiddenKey(sessionId),JSON.stringify([...next]));else localStorage.removeItem(hiddenKey(sessionId));}
          catch{announce(t('hideStorageError'),true);return;}
          hiddenTurns.set(sessionId,next);publishHiddenTurns();return true;
        }
        function HideTurn({turn}){
          const {createPortal}=require('react-dom');
          // turnTail receives a scoped Turn location, not the numeric DOM turn.
          // Keep numeric owners working for older hosts and lightweight previews.
          const turnId=turn!==null&&typeof turn==='object'?turn.turn:turn;
          const origin=useRef(null),[target,setTarget]=useState(null);
          useEffect(()=>{
            // The public turnTail slot sits above the native action row. Portal
            // only our own control; never move React-owned native buttons/time.
            const tail=origin.current?.closest('[data-turn-tail]');if(!tail)return;
            const mount=document.createElement('span');mount.className='dpm-turn-action-seat';
            const sync=()=>{
              const row=[...tail.querySelectorAll('[data-clock="end"]')].find(node=>node.closest('[data-turn-tail]')===tail);
              const endInfo=row?.lastElementChild,clock=endInfo?.lastElementChild;
              if(endInfo?.tagName==='SPAN'&&[...endInfo.classList].some(name=>name.endsWith('_endInfo'))&&clock?.tagName==='SPAN'&&[...clock.classList].some(name=>name.endsWith('_timeEnd'))){
                if(mount.parentNode!==endInfo||mount.nextSibling!==clock)endInfo.insertBefore(mount,clock);
                setTarget(current=>current===mount?current:mount);
              }else{mount.remove();setTarget(current=>current===null?current:null);}
            };
            const observer=new MutationObserver(sync);observer.observe(tail,{childList:true,subtree:true});sync();
            return()=>{observer.disconnect();mount.remove();};
          },[]);
          const button=h('button',{type:'button',className:'dpm-turn-action dpm-turn-hide-button','data-dpm-hide-turn':turnId,disabled:!validTurn(String(turnId)),'aria-label':t('hideTurn'),title:`${t('hideTurn')} — ${t('hideTurnNote')}`,onClick:event=>{
            const occurrence=event.currentTarget.closest('[data-conversation-session]');
            const sessionId=occurrence?.getAttribute('data-conversation-session');
            if(changeHiddenTurns(sessionId,turnId,true)){
              const first=[...occurrence.querySelectorAll('.dpm-turn-placeholder')].find(node=>node.getAttribute('data-chat-turn')===String(turnId)&&node.closest('[data-conversation-session]')===occurrence);
              first?.querySelector('.dpm-turn-restore button')?.focus();
            }
          }},h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'m3 3 18 18M10.58 10.58a2 2 0 0 0 2.84 2.84M9.88 5.09A10.94 10.94 0 0 1 12 5c5.5 0 9 7 9 7a17 17 0 0 1-3.42 4.42M6.53 6.53A18.35 18.35 0 0 0 3 12s3.5 7 9 7a10.94 10.94 0 0 0 5.47-1.53'})));
          return h(React.Fragment,null,h('span',{ref:origin,hidden:true,'data-dpm-turn-origin':''}),target?createPortal(button,target):null);
        }
        function RestoreHiddenTurns({sessionId}){
          useSyncExternalStore(hiddenSource.subscribe,hiddenSource.getSnapshot);
          const count=sessionId?turnsFor(sessionId).size:0;
          const label=`${t('restoreTurns')} (${count})`;
          return count?h('button',{type:'button',className:'dpm-turn-action dpm-turn-restore-all',title:label,'aria-label':label,onClick:()=>changeHiddenTurns(sessionId,null,false)},h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z'}),h('circle',{cx:12,cy:12,r:3}))):null;
        }
        ctx.effect(()=>{
          const marked=new Set(),restores=new Map(),hiddenChildren=new Map();
          const style=document.createElement('style');style.textContent=turnCss;document.head.append(style);
          const clean=node=>{
            node.classList.remove('dpm-turn-hidden','dpm-turn-placeholder');restores.get(node)?.remove();restores.delete(node);
            for(const child of hiddenChildren.get(node)??[])child.removeAttribute('hidden');hiddenChildren.delete(node);
          };
          const options={childList:true,subtree:true,attributes:true,attributeFilter:['data-chat-turn','data-conversation-session','class']};
          const observer=new MutationObserver(sync);
          function sync(){
            observer.disconnect();
            try{
              const current=new Set();
              for(const occurrence of document.querySelectorAll('[data-conversation-session][data-conversation-region="chat"]')){
                const sessionId=occurrence.getAttribute('data-conversation-session');if(!sessionId)continue;
                const hidden=turnsFor(sessionId),groups=new Map();
                for(const node of occurrence.querySelectorAll('[data-chat-turn][data-chat-flow-key]')){
                  // Embedded conversations and nested process members own separate
                  // seats. Only hide outer seats within this exact occurrence.
                  if(node.closest('[data-conversation-session]')!==occurrence||node.closest('[data-conversation-region]')!==occurrence)continue;
                  const turn=node.getAttribute('data-chat-turn');if(!validTurn(turn))continue;
                  const parent=node.parentElement?.closest('[data-chat-turn]');
                  if(parent&&occurrence.contains(parent)&&parent.getAttribute('data-chat-turn')===turn)continue;
                  if(!groups.has(turn))groups.set(turn,[]);groups.get(turn).push(node);
                }
                for(const [turn,nodes] of groups){
                  for(const [index,node] of nodes.entries()){
                    if(!hidden.has(turn)){if(marked.has(node))clean(node);continue;}
                    current.add(node);if(!node.classList.contains('dpm-turn-hidden'))node.classList.add('dpm-turn-hidden');
                    const first=index===0;if(node.classList.contains('dpm-turn-placeholder')!==first)node.classList.toggle('dpm-turn-placeholder',first);
                    // Keep outer seats in flow with zero-height boxes so native
                    // binary-search scrolling still sees monotonic positions.
                    // Native anchor queries exclude [hidden] descendants.
                    let children=hiddenChildren.get(node);if(!children){children=new Set();hiddenChildren.set(node,children);}
                    for(const child of children)if(child.parentElement!==node){child.removeAttribute('hidden');children.delete(child);}
                    for(const child of node.children)if(child!==restores.get(node)&&!child.hasAttribute('hidden')){child.setAttribute('hidden','');children.add(child);}
                    if(!first){restores.get(node)?.remove();restores.delete(node);continue;}
                    let control=restores.get(node);
                    if(!control){control=document.createElement('div');control.className='dpm-turn-restore';const label=document.createElement('span'),button=document.createElement('button');button.type='button';control.append(label,button);restores.set(node,control);}
                    if(control.firstChild.textContent!==t('hiddenTurn'))control.firstChild.textContent=t('hiddenTurn');
                    const button=control.lastChild;if(button.textContent!==t('restoreTurn'))button.textContent=t('restoreTurn');button.title=t('hideTurnNote');button.onclick=()=>{
                      if(changeHiddenTurns(sessionId,turn,false))occurrence.querySelector(`[data-dpm-hide-turn="${turn}"]`)?.focus();
                    };
                    if(control.parentElement!==node)node.append(control);
                  }
                }
              }
              for(const node of marked)if(!current.has(node))clean(node);
              marked.clear();for(const node of current)marked.add(node);
            }finally{observer.observe(document.body,options);}
          }
          function storage(event){if(event.key===null||event.key.startsWith(HIDDEN_TURNS_KEY)){hiddenTurns.clear();publishHiddenTurns();}}
          refreshHiddenTurns=sync;window.addEventListener('storage',storage);sync();
          return()=>{refreshHiddenTurns=()=>{};observer.disconnect();window.removeEventListener('storage',storage);for(const node of marked)clean(node);marked.clear();style.remove();};
        });
        let colorCache = {}, colorRequest = null, colorVersion = 0;
        const colorListeners = new Set();
        const colorSource = {subscribe(fn){colorListeners.add(fn);return()=>colorListeners.delete(fn);},getSnapshot:()=>colorVersion};
        function publishColor(request){colorRequest=request;colorVersion++;for(const fn of colorListeners)fn();}
        const colorFor = target => colorCache[`${target.target}:${target.id}`] ?? null;
        function openColor(target,trigger){
          const rect=trigger.getBoundingClientRect();
          publishColor({...target,trigger,x:rect.left,y:rect.bottom});
        }
        function ColorDot({color}){return h('span',{className:'dpm-color-dot',style:{'--dpm-color':colorValue(color)},'aria-hidden':true});}
        // Reorder the host model, not its virtualized DOM: this moves each native
        // workspace together with its sessions, expansion and keyboard state.
        const TREE_PINS_KEY='dsh-workdock-pinned-workspaces',TREE_ORDER_KEY='dsh-workdock-workspace-unpinned-order';
        function readWorkspaceIds(key){try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?[...new Set(value.filter(id=>typeof id==='string'&&id.length>0&&id.length<=500))]:[];}catch{return [];}}
        let treePins=readWorkspaceIds(TREE_PINS_KEY),treeOrderBusy=false,treeOrderDisposed=false,reconcileTreePins=()=>{};
        const treePinListeners=new Set();
        const treePinSource={subscribe(fn){treePinListeners.add(fn);return()=>treePinListeners.delete(fn);},getSnapshot:()=>treePins};
        const workspaceIds=()=>ctx.workspaces.list.getSnapshot().items.map(w=>w.workspaceId);
        function pinnedOrder(ids,pins){const valid=pins.filter(id=>ids.includes(id));return [...valid,...ids.filter(id=>!valid.includes(id))];}
        async function applyWorkspaceOrder(order){
          if(typeof ctx.workspaces.insertBefore!=='function')throw new Error(t('treeOrderUnavailable'));
          for(let i=0;i<order.length;i++){
            if(treeOrderDisposed)return;
            const current=workspaceIds();
            if(!current.includes(order[i])||current[i]===order[i])continue;
            await ctx.workspaces.insertBefore(order[i],current[i]);
          }
        }
        async function setTreePin(id,pinned){
          if(treeOrderBusy||treeOrderDisposed)return;
          if(typeof ctx.workspaces.insertBefore!=='function')throw new Error(t('treeOrderUnavailable'));
          const original=workspaceIds();if(!original.includes(id))throw new Error(t('treeProjectUnavailable'));
          const next=pinned?[id,...treePins.filter(value=>value!==id)]:treePins.filter(value=>value!==id);
          const previousPins=localStorage.getItem(TREE_PINS_KEY),previousOrder=localStorage.getItem(TREE_ORDER_KEY);
          const baseline=treePins.length?readWorkspaceIds(TREE_ORDER_KEY):original;
          const desired=pinnedOrder(original,next);
          if(!pinned){
            desired.splice(desired.indexOf(id),1);
            const anchor=baseline.slice(baseline.indexOf(id)+1).find(value=>desired.includes(value)&&!next.includes(value));
            desired.splice(anchor?desired.indexOf(anchor):desired.length,0,id);
          }
          treeOrderBusy=true;
          try{
            // Validate storage before any remote write; publish the new state only
            // after the authoritative native reorder has succeeded.
            localStorage.setItem(TREE_ORDER_KEY,JSON.stringify(baseline));
            localStorage.setItem(TREE_PINS_KEY,JSON.stringify(next));
            await applyWorkspaceOrder(desired);
            if(!treeOrderDisposed){treePins=next;for(const fn of treePinListeners)fn();}
          }catch(error){
            try{if(previousOrder===null)localStorage.removeItem(TREE_ORDER_KEY);else localStorage.setItem(TREE_ORDER_KEY,previousOrder);if(previousPins===null)localStorage.removeItem(TREE_PINS_KEY);else localStorage.setItem(TREE_PINS_KEY,previousPins);}catch{/* Preserve the original failure when storage itself is unavailable. */}
            try{if(original.join('\0')!==workspaceIds().join('\0'))await applyWorkspaceOrder(original);}catch{/* Host reports rollback failure through its own state; never publish a successful pin. */}
            throw error;
          }finally{treeOrderBusy=false;reconcileTreePins();}
        }
        async function call(sessionId, args, signal) {
          // Resolve relative to the page so Desktop's dsh-app protocol forwarding
          // and web deployments under a reverse-proxy directory both work.
          const base=new URL(document.baseURI);base.search='';base.hash='';
          if(!base.pathname.endsWith('/'))base.pathname+='/';
          const response=await fetch(new URL('api/dsh-workdock',base),{
            method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
            body:JSON.stringify({sessionId,args}),signal,
          });
          const result=await response.json();
          signal?.throwIfAborted();
          if(!response.ok||!result.ok)throw new Error(result.error||t('conflict'));
          const value=result.value;
          if(args.action==='list'||args.action==='set_color') {colorCache=value.colors||{};colorVersion++;for(const fn of colorListeners)fn();}
          return value;
        }
        // Durable snapshots live on the owner-authenticated Host, never in localStorage.
        let favorites=[],favoriteVersion=0,favoriteLoad=null,favoriteLoaded=false;
        const favoriteListeners=new Set();
        const favoriteSource={subscribe(fn){favoriteListeners.add(fn);return()=>favoriteListeners.delete(fn);},getSnapshot:()=>favoriteVersion};
        function publishFavorites(){favoriteVersion++;for(const fn of favoriteListeners)fn();}
        async function loadFavorites(force=false){
          if(favoriteLoad)return favoriteLoad;
          if(favoriteLoaded&&!force)return favorites;
          favoriteLoad=call(undefined,{action:'favorite_list'}).then(value=>{favorites=value.favorites;favoriteLoaded=true;publishFavorites();return favorites;}).finally(()=>{favoriteLoad=null;});
          return favoriteLoad;
        }
        function adoptFavorite(value){favorites=[value,...favorites.filter(item=>item.id!==value.id)];publishFavorites();}
        function forgetFavorite(id){favorites=favorites.filter(item=>item.id!==id);publishFavorites();}
        function Star({filled}){return h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:filled?'currentColor':'none',stroke:'currentColor',strokeWidth:1.6,'aria-hidden':true},h('path',{d:'m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9Z'}));}
        function SaveReply({sessionId,messageId,useChat}){
          // Use this occurrence's provider, including embedded or historical chats.
          const tail=useChat(snapshot=>snapshot.nodes.values().find(node=>node.kind==='turn-tail'&&node.data.closing?.finalNode.messageId===messageId));
          const user=useChat(snapshot=>{
            if(!tail)return;
            for(const key of snapshot.locations.getTurn(tail.data.turn)){
              const node=snapshot.nodes.get(key);
              if(node?.kind==='user')return node;
            }
          });
          useSyncExternalStore(favoriteSource.subscribe,favoriteSource.getSnapshot);
          const [busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState('');const lock=useRef(false);
          useEffect(()=>{let live=true;loadFavorites(true).then(()=>{if(live)setLoaded(true);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[sessionId]);
          const closing=tail?.data.closing,content=(closing?.blocks??[]).filter(block=>block.kind==='text').map(block=>block.text).join('');
          const sourceKey='message:'+messageId,saved=favorites.find(item=>item.sessionId===sessionId&&item.sourceKey===sourceKey);
          const label=t(saved?'unfavorite':'favorite');
          async function toggle(){
            if(lock.current)return;lock.current=true;setBusy(true);setError('');
            try{
              if(!loaded){await loadFavorites(true);setLoaded(true);setError('');return;}
              if(saved){await call(undefined,{action:'favorite_remove',id:saved.id,revision:saved.revision});forgetFavorite(saved.id);announce(t('favoriteRemoved'));}
              else{
                const question=(user?.data.content??[]).filter(block=>block.type==='text').map(block=>block.text).join('');
                const title=(question.trim().split('\n')[0]||content.trim().split('\n')[0]).slice(0,500);
                const sessionTitle=ctx.sessions.list.getSnapshot().byId[sessionId]?.displayTitle??'';
                const value=await call(sessionId,{action:'favorite_save',sourceKey,turn:tail.data.turn,seq:tail.data.seq,content,title,sessionTitle});adoptFavorite(value.favorite);announce(t('favoriteSaved'));
              }
            }catch(e){setError(e.message);announce(e.message,true);}finally{lock.current=false;setBusy(false);}
          }
          // assistant-actions is only created by the Host for a closed reply. No
          // DOM text scraping: retain the authored Markdown, not copy-button labels.
          return h(React.Fragment,null,h('style',null,favoriteCss),h('button',{type:'button',className:'dpm-favorite-button','aria-label':!loaded&&error?t('favoriteReload'):label,'aria-pressed':Boolean(saved),title:error||(!closing?t('favoritePending'):label),disabled:busy||(!error&&(!loaded||!content.trim())),onClick:toggle},h(Star,{filled:Boolean(saved)})));
        }
        let stopFavoriteJump=()=>{},favoriteJumpEpoch=0;
        ctx.effect(()=>()=>{favoriteJumpEpoch++;stopFavoriteJump();});
        async function goToFavorite(item){
          const token=++favoriteJumpEpoch;stopFavoriteJump();
          let reference;
          try{
            reference=ctx.sessions.retain(item.sessionId,{source:'mainView',facets:{conversation:true}});await reference.ready;
            if(token!==favoriteJumpEpoch)return;
            if(item.seq!==undefined)await ctx.sessions.binding(item.sessionId).session.loadThrough(item.seq);
            if(token!==favoriteJumpEpoch)return;
            changeHiddenTurns(item.sessionId,item.turn,false);
            ctx.layout.selectPanel(null);ctx.uiWorkspace.openSession(item.sessionId);
            let timer,highlightTimer,highlight,stopped=false;
            const observer=new MutationObserver(find);
            function cleanup(){stopped=true;observer.disconnect();clearTimeout(timer);clearTimeout(highlightTimer);highlight?.classList.remove('dpm-favorite-highlight');}
            function find(){
              if(stopped)return;
              const occurrence=[...document.querySelectorAll('[data-conversation-session][data-conversation-region="chat"]')].find(node=>node.getAttribute('data-conversation-session')===item.sessionId);
              const node=occurrence&&[...occurrence.querySelectorAll('[data-chat-turn][data-chat-flow-key]')].find(node=>node.getAttribute('data-chat-turn')===String(item.turn)&&node.closest('[data-conversation-session]')===occurrence);
              if(!node)return;
              observer.disconnect();clearTimeout(timer);highlight=node;node.scrollIntoView?.({block:'center',behavior:'instant'});node.classList.add('dpm-favorite-highlight');highlightTimer=setTimeout(cleanup,2400);
            }
            observer.observe(document.body,{childList:true,subtree:true});timer=setTimeout(()=>{cleanup();announce(t('favoriteMissing'),true);},6000);stopFavoriteJump=cleanup;find();
          }catch(e){if(token===favoriteJumpEpoch)announce(t('favoriteMissing')+' '+e.message,true);}finally{reference?.release();}
        }
        // Saved replies are untrusted Markdown, not HTML or live attachments.
        function SavedCode({children}){
          const code=useRef(null),[wrap,setWrap]=useState(false);
          async function copy(){
            try{
              if(!navigator.clipboard?.writeText)throw Error(t('clipboardUnavailable'));
              await navigator.clipboard.writeText(code.current.textContent);announce(t('codeCopied'));
            }catch(e){announce(e.message,true);}
          }
          return h('div',{className:'dpm-code'},
            h('div',{className:'dpm-row'},h('span',null,t('favoriteCode')),
              h('button',{type:'button',onClick:()=>setWrap(!wrap)},t(wrap?'favoriteUnwrap':'favoriteWrap')),
              h('button',{type:'button',onClick:copy},t('copyCode'))),
            h('pre',{ref:code,style:{whiteSpace:wrap?'pre-wrap':'pre'}},children));
        }
        const SavedMarkdown=React.memo(function SavedMarkdown({text}){
          try{
            return compiler(text,{
              disableParsingRawHTML:true,disableAutoLink:true,disableFrontmatter:true,wrapper:'article',forceWrapper:true,
              overrides:{
                pre:SavedCode,
                img:({alt})=>alt||null,
                a:({href,children})=>/^(https?:\/\/|mailto:)/i.test(href)
                  ?h('a',{href,target:'_blank',rel:'noopener noreferrer'},children):children,
              },
            });
          }catch{return h('pre',null,text);}
        });
        function FavoritesPanel({workspaces,onGuard}){
          useSyncExternalStore(favoriteSource.subscribe,favoriteSource.getSnapshot);
          const [filter,setFilter]=useState('*'),[search,setSearch]=useState(''),[selected,setSelected]=useState(null),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
          const lock=useRef(false),epoch=useRef(0);
          const item=favorites.find(value=>value.id===selected),dirty=Boolean(item&&draft&&(draft.title!==item.title||draft.note!==item.note));
          const dirtyRef=useRef(false);dirtyRef.current=dirty;
          useEffect(()=>{onGuard(()=>!lock.current&&(!dirtyRef.current||window.confirm(t('favoriteDiscard'))));return()=>onGuard(null);},[]);
          useEffect(()=>{if(!dirty)return;const unload=e=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',unload);return()=>window.removeEventListener('beforeunload',unload);},[dirty]);
          async function reload(){const token=++epoch.current;setLoading(true);setError('');try{await loadFavorites(true);}catch(e){if(token===epoch.current)setError(e.message);}finally{if(token===epoch.current)setLoading(false);}}
          useEffect(()=>{reload();return()=>{epoch.current++;};},[]);
          const query=search.trim().toLowerCase();
          const visible=favorites.filter(value=>(filter==='*'||(value.projectId??'')===filter)&&[value.title,value.note,value.content,value.sessionTitle].some(text=>text.toLowerCase().includes(query))).sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id));
          function choose(next){if(lock.current||dirty&&!window.confirm(t('favoriteDiscard')))return;setSelected(next?.id??null);setDraft(next?{title:next.title,note:next.note}:null);setError('');}
          const known=new Map(workspaces.map(w=>[w.workspaceId,w.title]));for(const value of favorites)if(value.projectId&&!known.has(value.projectId))known.set(value.projectId,value.projectTitle);
          function snippet(value){const at=query?value.content.toLowerCase().indexOf(query):-1;return (at>30?'…':'')+value.content.slice(Math.max(0,at-30),Math.max(0,at-30)+160);}
          async function mutate(remove=false){
            if(lock.current||!item)return;lock.current=true;setBusy(true);setError('');
            try{if(remove){await call(undefined,{action:'favorite_remove',id:item.id,revision:item.revision});forgetFavorite(item.id);setSelected(null);setDraft(null);announce(t('favoriteRemoved'));}
              else{const value=await call(undefined,{action:'favorite_update',id:item.id,revision:item.revision,...draft});adoptFavorite(value.favorite);setDraft({title:value.favorite.title,note:value.favorite.note});announce(t('favoriteUpdated'));}}
            catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
          }
          const button=(text,onClick,props={})=>h('button',{type:'button',disabled:busy,onClick,...props},text);
          return h('div',{className:'dpm-favorites'},h('div',{className:'dpm-page-toolbar'},h('input',{type:'search',value:search,'aria-label':t('favoriteSearch'),placeholder:t('favoriteSearch'),onChange:e=>setSearch(e.target.value)}),h('select',{'aria-label':t('favoriteProject'),value:filter,onChange:e=>{if(dirty&&!window.confirm(t('favoriteDiscard')))return;setFilter(e.target.value);setSelected(null);setDraft(null);}},h('option',{value:'*'},t('favoriteAll')),h('option',{value:''},t('favoriteUnassigned')),[...known].map(([id,title])=>h('option',{key:id,value:id},title))),button(t('reload'),()=>{if(dirty&&!window.confirm(t('favoriteDiscard')))return;setSelected(null);setDraft(null);reload();})),
            error&&h('div',{className:'dpm-error',role:'alert'},error),loading&&h('p',{role:'status'},t('favoriteLoading')),
            h('div',{className:'dpm-favorite-columns'},h('div',{className:'dpm-favorite-list','aria-label':t('favorites')},visible.map(value=>h('button',{type:'button',key:value.id,className:'dpm-favorite-item','aria-current':value.id===selected,disabled:busy,onClick:()=>choose(value)},h('strong',null,value.title),h('span',{className:'dpm-favorite-meta'},(known.get(value.projectId)||value.projectTitle||t('favoriteUnassigned'))+' / '+value.sessionTitle),h('span',{className:'dpm-favorite-meta'},new Date(value.createdAt).toLocaleString()),h('span',{className:'dpm-favorite-snippet'},snippet(value)))),!loading&&!visible.length&&h('p',{role:'status'},t(query||filter!=='*'?'favoriteNoResults':'favoriteEmpty'))),
            h('section',{className:'dpm-favorite-detail','aria-label':t('favoriteSelect')},item&&draft?h(React.Fragment,null,
              h('label',{className:'dpm-label',htmlFor:'dpm-favorite-title'},t('favoriteTitle')),h('input',{id:'dpm-favorite-title',value:draft.title,maxLength:500,disabled:busy,onChange:e=>setDraft({...draft,title:e.target.value})}),h('p',null,(known.get(item.projectId)||item.projectTitle||t('favoriteUnassigned'))+' / '+item.sessionTitle),
              h('div',{className:'dpm-row'},button(t('favoriteSource'),()=>{if(!dirty||window.confirm(t('favoriteDiscard')))goToFavorite(item);}),button(t('favoriteCopy'),async()=>{try{if(!navigator.clipboard?.writeText)throw Error(t('clipboardUnavailable'));await navigator.clipboard.writeText(item.content);announce(t('favoriteCopied'));}catch(e){setError(e.message);}}),button(t('unfavorite'),()=>mutate(true),{className:'dpm-danger'})),h('p',null,t('favoriteSnapshot')),
              h('div',{className:'dpm-favorite-content'},h(SavedMarkdown,{key:item.id,text:item.content})),h('label',{className:'dpm-label',htmlFor:'dpm-favorite-note'},t('favoriteNote')),h('textarea',{id:'dpm-favorite-note',value:draft.note,maxLength:32768,disabled:busy,onChange:e=>setDraft({...draft,note:e.target.value})}),h('div',{className:'dpm-foot'},button(t('cancel'),()=>choose(item),{disabled:busy||!dirty}),button(t('save'),()=>mutate(),{disabled:busy||!dirty||!draft.title.trim(),className:'dpm-save'}))):h('p',null,t('favoriteSelect')))));
        }
        const PAGE_ID = 'dsh-workdock-projects';
        // 原生树会虚拟化和重绘；仅管理自己注入的按钮，不替换状态图标。
        ctx.effect(()=>{
          const mounted=new Map();
          const clearLabel=row=>{row.removeAttribute('data-dpm-label-color');row.style.removeProperty('--dpm-label-color');};
          const style=document.createElement('style');style.textContent=colorCss;document.head.append(style);
          const sync=()=>{
            for(const [row,button] of mounted)if(!row.isConnected){clearLabel(row);button.remove();mounted.delete(row);}
            const workspaces=ctx.workspaces.list.getSnapshot().items;
            for(const row of document.querySelectorAll('[data-row-key^="workspace:"],[data-row-key^="session:"]')){
              const key=row.getAttribute('data-row-key'),isSession=key.startsWith('session:');
              const workspace=isSession?null:workspaces.find(w=>w.workspaceId===key.slice(10));
              if(!isSession&&!workspace){clearLabel(row);mounted.get(row)?.remove();mounted.delete(row);continue;}
              const target=isSession?{target:'session',id:key.slice(8)}:{target:'workspace',id:workspace.workspaceId};
              let button=mounted.get(row);
              if(!button){
                button=document.createElement('button');button.type='button';button.className='dpm-sidebar-color';
                button.setAttribute('aria-haspopup','menu');
                const dot=document.createElement('span');dot.className='dpm-color-dot';dot.setAttribute('aria-hidden','true');button.append(dot);
                button.addEventListener('pointerdown',e=>e.stopPropagation());
                button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();openColor(button.colorTarget,button);});
                mounted.set(row,button);
              }
              button.colorTarget=target;
              const color=colorFor(target),label=t('colorLabel')+': '+(isHexColor(color)?color:t(color||'colorNone'));
              if(color){row.dataset.dpmLabelColor=color;row.style.setProperty('--dpm-label-color',colorValue(color));}
              else clearLabel(row);
              if(button.title!==label){button.title=label;button.setAttribute('aria-label',label);}
              if(button.dataset.color!==(color||'')){button.dataset.color=color||'';button.firstChild.style.setProperty('--dpm-color',colorValue(color)||'transparent');}
              if(button.parentElement!==row)row.append(button);
            }
          };
          const observer=new MutationObserver(sync);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-row-key']});
          colorListeners.add(sync);
          const unsubscribe=ctx.workspaces.list.subscribe?.(sync);
          sync();call(undefined,{action:'list'}).catch(e=>announce(e.message,true));
          return()=>{observer.disconnect();unsubscribe?.();colorListeners.delete(sync);for(const [row,button] of mounted){clearLabel(row);button.remove();}mounted.clear();style.remove();};
        });
        function ColorOverlay(){
          useSyncExternalStore(colorSource.subscribe,colorSource.getSnapshot);
          const request=colorRequest,menu=useRef(null),lock=useRef(false),current=useRef(request);current.current=request;
          const [busy,setBusy]=useState(false),[error,setError]=useState(''),[position,setPosition]=useState({left:8,top:8});
          const [custom,setCustom]=useState('#6d9fe0');
          const validCustom=isHexColor(custom);
          const close=(focus=false)=>{publishColor(null);if(focus)request?.trigger?.focus({preventScroll:true});};
          useEffect(()=>{
            setError('');setBusy(false);lock.current=false;
            if(!request)return;
            setCustom(colorValue(colorFor(request))||palette.blue);
            const rect=menu.current?.getBoundingClientRect();
            setPosition({left:Math.max(8,Math.min(request.x,window.innerWidth-(rect?.width||206)-8)),top:Math.max(8,Math.min(request.y,window.innerHeight-(rect?.height||260)-8))});
            (menu.current?.querySelector('[aria-checked=true]')||menu.current?.querySelector('input[type=text]'))?.focus({preventScroll:true});
            const outside=e=>{if(!menu.current?.contains(e.target))close();};
            const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}};
            const dismiss=()=>close();
            // Native session titles marquee via scrollLeft while hovered. Capture
            // sees those non-bubbling events too, but they do not move the anchor.
            // Likewise, scrolling the picker or another pane must not dismiss it.
            const onScroll=e=>{
              if(menu.current?.contains(e.target))return;
              if(e.target===document||e.target===window||e.target?.contains?.(request.trigger))close();
            };
            document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);window.addEventListener('resize',dismiss);document.addEventListener('scroll',onScroll,true);
            return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);window.removeEventListener('resize',dismiss);document.removeEventListener('scroll',onScroll,true);};
          },[request]);
          async function select(color){
            if(lock.current)return;lock.current=true;setBusy(true);setError('');
            try{await call(undefined,{action:'set_color',target:request.target,id:request.id,color});if(current.current===request){close(true);announce(t('colorSaved'));}}
            catch(e){if(current.current===request)setError(e.message);}
            finally{if(current.current===request){lock.current=false;setBusy(false);}}
          }
          function keyboard(e){
            if(!['ArrowDown','ArrowUp','Home','End','Tab'].includes(e.key))return;
            if(e.key!=='Tab'&&e.target.matches('input'))return;
            const items=[...menu.current.querySelectorAll(e.key==='Tab'?'button:not(:disabled),input:not(:disabled)':'[role=menuitemradio]:not(:disabled)')];if(!items.length)return;e.preventDefault();
            const index=items.indexOf(document.activeElement),back=e.key==='ArrowUp'||e.key==='Tab'&&e.shiftKey;
            items[e.key==='Home'?0:e.key==='End'?items.length-1:(index+(back?-1:1)+items.length)%items.length].focus();
          }
          if(!request)return null;
          return h('div',{className:'dpm'},h('style',null,css),h('div',{ref:menu,className:'dpm-menu dpm-color-menu','data-window-drag-exclude':'',role:'menu','aria-label':t('colorLabel'),style:position,onKeyDown:keyboard},
            h('div',{className:'dpm-menu-title'},t('colorLabel')),
            [null,...Object.keys(palette)].map(color=>h('button',{key:color||'none',type:'button',role:'menuitemradio','aria-checked':colorFor(request)===color,disabled:busy,onClick:()=>select(color)},h(ColorDot,{color}),t(color||'colorNone'))),
            h('form',{className:'dpm-color-custom','aria-label':t('colorCustom'),onSubmit:e=>{e.preventDefault();if(validCustom)select(custom.toLowerCase());}},
              h('label',{htmlFor:'dpm-color-hex'},t('colorCustom')),
              h('div',{className:'dpm-color-inputs'},
                h('input',{type:'color','aria-label':t('colorPicker'),disabled:busy,value:validCustom?custom.toLowerCase():palette.blue,onChange:e=>setCustom(e.target.value)}),
                h('input',{id:'dpm-color-hex',type:'text','aria-label':t('colorHex'),'aria-describedby':'dpm-color-hint','aria-invalid':!validCustom,disabled:busy,value:custom,placeholder:'#FF8800',maxLength:7,spellCheck:false,onChange:e=>setCustom(e.target.value)})),
              h('span',{id:'dpm-color-hint',className:'dpm-color-hint'},t('colorHexHint')),
              h('button',{type:'submit',disabled:busy||!validCustom},t('colorApply'))),
            error&&h('div',{className:'dpm-error',role:'alert'},error)));
        }
        const {useArchive,ArchivePanel}=createArchive(React,ctx,t,announce,sessionIds=>call(undefined,{action:'delete_archived_sessions',sessionIds}),SavedMarkdown);
        // React calls these callbacks without a receiver. Keep the DSH list instance.
        const subscribeSessions=listener=>ctx.sessions.list.subscribe(listener);
        const readSessions=()=>ctx.sessions.list.getSnapshot();
        function WorkdockPage(){
          const archive=useArchive(),favoriteGuard=useRef(null);
          const [tab,setTab]=useState('favorites'),[restoring,setRestoring]=useState(false);
          const [state,setState]=useState({canDeleteArchivedSessions:false});
          const sessions=useSyncExternalStore(subscribeSessions,readSessions);
          useEffect(()=>{
            const controller=new AbortController();
            call(undefined,{action:'list'},controller.signal).then(setState).catch(error=>{
              if(!controller.signal.aborted)announce(error.message,true);
            });
            return()=>controller.abort();
          },[]);
          function changeTab(value){
            if(value===tab||restoring||favoriteGuard.current&&!favoriteGuard.current())return;
            if(value===null)ctx.layout.selectPanel(null);
            else setTab(value);
          }
          const button=(text,value)=>h('button',{type:'button',disabled:restoring,onClick:()=>changeTab(value),'aria-pressed':value===null?undefined:tab===value},text);
          return h('div',{className:'dpm dpm-page'},h('style',null,css),
            h('section',{className:'dpm-page-content','aria-label':t('title')},
              h('header',{className:'dpm-page-header'},h('div',null,h('h1',null,t('title')),tab==='archive'&&h('p',null,t('archiveHint'))),button(t('backToChat'),null)),
              h('nav',{className:'dpm-tabs','aria-label':t('title')},button(t('favorites'),'favorites'),
                button(t('archived')+(archive&&archive.phase!=='pending'&&archive.state!=='error'?' ('+archive.archivedSessionIds.length+')':''),'archive')),
              tab==='favorites'?h(FavoritesPanel,{workspaces:archive?.items??[],onGuard:value=>{favoriteGuard.current=value;}}):
                h(ArchivePanel,{archive,sessions,state,onBusy:setRestoring})));
        }
        function ExperienceOverlay() {
          useSyncExternalStore(noticeSource.subscribe,noticeSource.getSnapshot);
          return h('div',{className:'dpm'},h('style',null,css),
            notice&&h('div',{className:'dpm-global','data-window-drag-exclude':''},
              notice&&h('div',{role:notice.error?'alert':'status'},notice.text),
              notice&&h('button',{className:'dpm-mini','aria-label':t('close'),onClick:dismissNotice},'×')));
        }
        ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:PAGE_ID,id:PAGE_ID,locale:'dsh-workdock'},WorkdockPage));
        // Keep saved pins leading when the native snapshot reloads or new
        // workspaces arrive; unpinned workspaces retain their current order.
        ctx.effect(()=>{
          let scheduled=false,failedSignature=null;
          function sync(){
            if(scheduled||treeOrderBusy||treeOrderDisposed||!treePins.length||typeof ctx.workspaces.insertBefore!=='function')return;
            const snapshot=ctx.workspaces.list.getSnapshot();
            if(snapshot.phase&&snapshot.phase!=='ready')return;
            scheduled=true;
            queueMicrotask(async()=>{
              scheduled=false;if(treeOrderBusy||treeOrderDisposed)return;
              const ids=workspaceIds(),desired=pinnedOrder(ids,treePins);
              const signature=JSON.stringify([ids,treePins]);
              if(ids.join('\0')===desired.join('\0')||signature===failedSignature)return;
              treeOrderBusy=true;
              try{await applyWorkspaceOrder(desired);failedSignature=null;}
              catch(error){failedSignature=JSON.stringify([workspaceIds(),treePins]);if(!treeOrderDisposed)announce(error.message,true);}
              finally{treeOrderBusy=false;sync();}
            });
          }
          const storage=event=>{if(event.key===TREE_PINS_KEY||event.key===null){treePins=readWorkspaceIds(TREE_PINS_KEY);for(const fn of treePinListeners)fn();}};
          const unsubPins=treePinSource.subscribe(sync),unsubWorkspaces=ctx.workspaces.list.subscribe?.(sync)||(()=>{});
          reconcileTreePins=sync;
          window.addEventListener('storage',storage);sync();
          return()=>{treeOrderDisposed=true;reconcileTreePins=()=>{};unsubPins();unsubWorkspaces();window.removeEventListener('storage',storage);};
        });
        ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({
          name:'sidebar.panellist',id:PAGE_ID,label:'Workdock',order:300,
        },({size,active})=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:active?'currentColor':'none',stroke:'currentColor',strokeWidth:1.6,strokeLinejoin:'round','aria-hidden':true},
          h('path',{d:'M5 3h14v18l-7-5-7 5Z'}))));
        ctx.slots.inject('contextMenu.icon',()=>ctx.slots.register({name:'contextMenu.icon',key:'dsh-workdock.delete-session-spacer'},()=>
          h('span',{'aria-hidden':true,style:{display:'inline-block',width:16,height:16}})));
        // Extend the host menu between Edit (100) and Reveal (200). The host owns all triggers.
        if(ctx.contextMenus)ctx.effect(()=>ctx.contextMenus.register({
          id:'dsh-workdock.workspace',target:'workspace',order:150,
          observe:()=>[ctx.locale,treePinSource],
          resolve:({workspaceId})=>{
            const item=(id,key,action)=>({
              id,label:t(id),icon:{key},
              run:()=>action().catch(error=>ctx.contextMenus.notify(error.message)),
            });
            const pin=treePins.includes(workspaceId)?'unpin':'pin';
            return [
              item(pin,`workspace.${pin}`,()=>setTreePin(workspaceId,pin==='pin')),
            ];
          },
        }));
        const movingSessions=new Set();
        if(ctx.contextMenus)ctx.effect(()=>ctx.contextMenus.register({
          id:'dsh-workdock.move-session',target:'session',order:Number.MAX_SAFE_INTEGER-1,
          observe:()=>[ctx.locale,{
            subscribe:listener=>ctx.workspaces.list.subscribe(listener),
            getSnapshot:()=>ctx.workspaces.list.getSnapshot(),
          }],
          resolve:({sessionId})=>{
            const {items}=ctx.workspaces.list.getSnapshot();
            const fromWorkspaceId=items.find(w=>w.sessionIds.includes(sessionId))?.workspaceId??null;
            const options=items.filter(w=>w.workspaceId!==fromWorkspaceId);
            const children=options.map(({workspaceId,title})=>({
              id:`workspace:${workspaceId}`,
              label:options.some(w=>w.workspaceId!==workspaceId&&w.title===title)?`${title} · ${workspaceId.slice(0,8)}`:title||workspaceId,
              async run(){
                if(movingSessions.has(sessionId))return;
                movingSessions.add(sessionId);
                try{await call(sessionId,{action:'move_session',fromWorkspaceId,workspaceId});announce(t('moveDone'));}
                catch(error){announce(error.message,true);}
                finally{movingSessions.delete(sessionId);}
              },
            }));
            if(!children.length||movingSessions.has(sessionId))children.splice(0,children.length,{id:'status',label:t(movingSessions.has(sessionId)?'moveBusy':'moveEmpty'),disabled:true});
            return [{id:'move-to-project',label:t('moveProject'),children}];
          },
        }));
        const deletingSessions = new Set();
        if(ctx.contextMenus)ctx.effect(()=>ctx.contextMenus.register({
          id:'dsh-workdock.delete-session',target:'session',order:Number.MAX_SAFE_INTEGER,observe:()=>[ctx.locale],
          resolve:({sessionId,displayTitle})=>[{
            id:'delete-session',label:t('sessionMenuDelete'),icon:{key:'dsh-workdock.delete-session-spacer'},danger:true,separatorBefore:true,
            async run(){
              const title = displayTitle || ctx.sessions.list.getSnapshot().byId[sessionId]?.displayTitle || sessionId;
              if(deletingSessions.has(sessionId) || !confirmSessionDeletion(t,[title],'sessionMenuDeleteOne'))return;
               deletingSessions.add(sessionId);
               try {
                 const current = () => Object.values(ctx.sessions.list.getSnapshot().byId).find(s=>s.retainedBy?.mainView>0)?.id;
                 const wasCurrent = current() === sessionId;
                 const result = await call(undefined,{action:'delete_session',sessionIds:[sessionId]});
                 if(!result.deletedSessionIds.includes(sessionId))throw Error(result.failures[0]?.message || t('conflict'));
                 announce(t('archiveDeleted').replace('{count}',1));
                 // The removal notification may already have cleared the selection.
                 if(wasCurrent && (current() ?? sessionId) === sessionId)ctx.uiWorkspace.startSession();
              } catch(error) {
                announce(error.message || t('conflict'),true);
              } finally {
                deletingSessions.delete(sessionId);
              }
            },
          }],
        }));
        ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({name:'conversation.chat.assistant-actions',id:'dsh-workdock-save-reply',order:20}, SaveReply));
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({name:'conversation.chat.turnTail',id:'dsh-workdock-hide-turn',order:90}, HideTurn));
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({name:'conversation.composer.dock',id:'dsh-workdock-restore-turns',order:11,inject:sessionId=>({sessionId})}, RestoreHiddenTurns));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({name:'shell.overlay',id:'dsh-workdock-colors',order:23}, ColorOverlay));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({name:'shell.overlay',id:'dsh-workdock-experience',order:21}, ExperienceOverlay));
      }
    };
}
