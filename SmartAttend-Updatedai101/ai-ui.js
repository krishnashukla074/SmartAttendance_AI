// SmartAttend AI Assistant — Professional chatbot UI, task manager & privacy settings.
// Local calculations, optional browser AI and consent-based cloud chat.
// Wrapped in ph-no-capture so analytics never records private academic chat messages.

import { buddy, icon } from './console.js';
import * as L from './logic.js';
import { AI_API_URL } from './config.js';
import {
  buildAcademicContext,
  answerLocally,
  detectBrowserAI,
  askBrowserAI,
  askCoach, coachStats, exactRequest, getDailyUsage, normalizeApiUrl,
  dmy,
} from './ai-engine.js';

const CHAT_KEY = 'smartattend7.ai.chat.v2';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SVG = {
  spark: '<path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const ic = (name, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[name]}</svg>`;

function loadMessages(key) {
  try {
    const arr = JSON.parse(sessionStorage.getItem(key) || '[]');
    return Array.isArray(arr) ? arr.slice(-40) : [];
  } catch { return []; }
}



// Minimal safe markdown renderer: ALWAYS escapes HTML first.
function renderMarkdown(text) {
  const escaped = esc(text || '');
  const lines = escaped.split('\n');
  const out = [];
  let inList = false;

  const inline = (s) => s
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (inList) { out.push('</ul>'); inList = false; }
      continue;
    }
    if (/^[-*•]\s+/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('') || '<p></p>';
}

function projectionCard(p) {
  const percent = n => n == null ? '–' : esc(n)+'%';
  return `<div class="ops-projection">
    <div class="ops-kicker">${icon('pulse',16)} Tomorrow’s forecast</div>
    <div class="ops-change">${percent(p.overallNow)} <span>→</span> <b>${percent(p.overallAfter)}</b></div>
    ${renderMarkdown(p.head)}
    ${p.subjects.map(s=>`<div class="ops-impact">
      <span>${esc(s.subject)}${s.n>1?' ×'+esc(s.n):''}</span>
      <span>${percent(s.now)} → <b class="${s.verdict==='safe'?'meets':'risk'}">${percent(s.after)}</b></span>
    </div>`).join('')}
    <small>Assumes you miss all ${esc(p.total)} unmarked classes. Target ${esc(p.target)}%.</small>
  </div>`;
}

const STARTER_CHIPS = [
  'Can I skip tomorrow?',
  'Lowest subject',
  'Today\'s classes',
  'SGPA summary',
  'My tasks',
  'Give me a study plan',
];

export function openAssistant({ initialQuestion, getState, getSubjects, today, onStateChange, isSampleMode }) {
  // Close any existing dialog first
  const existing = document.querySelector('dialog.sa-ai-dlg');
  if (existing) existing.close();

  const apiUrl = normalizeApiUrl(AI_API_URL);
  let cloud = false, shareStats = false, pending = '', active = null;
  let history = [];
  let tab = 'chat'; // 'chat' | 'tasks' | 'settings'
  const sample = !!isSampleMode?.();
  const chatKey = sample ? CHAT_KEY+'.sample' : CHAT_KEY;
  let messages = loadMessages(chatKey);
  function saveMessages(msgs) {
    messages=msgs.slice(-40);
    try { sessionStorage.setItem(chatKey, JSON.stringify(messages)); } catch {}
  }
  let busy = false;
  let draftText = '';
  let browserAI = { status: 'checking' };
  let dlProgress = null;
  let statusNote = '';

  const stateNow = () => getState();
  const subsNow = () => getSubjects();

  // Reuse exact calculations within an open dialog. Refresh on writes or storage updates.
  let snapshot, source, dirty = true;
  function context(){
    if(dirty || source !== stateNow()){
      source = stateNow();
      snapshot = buildAcademicContext(source,subsNow(),today);
      dirty = false;
    }
    return snapshot;
  }
  function changed(){dirty=true;onStateChange?.();}
  if (!messages.length && !initialQuestion) {
    messages = [{role:'bot', text:'What would you like to check? I can simulate missed classes, find subjects below target or help you plan your week.',source:'local',suggestions:STARTER_CHIPS.slice(0,4),at:Date.now()}];
  }

  const dlg = document.createElement('dialog');
  dlg.className = 'sa-ai-dlg ph-no-capture ph-mask';
  try { dlg.classList.toggle('wide',localStorage.getItem('sa7.ai.wide')==='1'); } catch {}
  dlg.setAttribute('aria-label', 'SmartAttend AI Assistant');
  const appRoot = document.querySelector('.sa');
  if (appRoot && appRoot.dataset.theme) dlg.dataset.theme = appRoot.dataset.theme;

  function statusSummary() {
    const label = cloud ? 'Cloudflare AI on' : browserAI.status === 'available' ? 'On-device AI' : 'Local tools';
    return {dot:cloud ? 'cloud' : 'local', text:(sample ? 'Sample · ' : '') + label};
  }

  function chatControls() {
    if (!apiUrl) return '';
    const disabled = busy ? 'disabled' : '';
    return `<div class="sa-ai-banner ${cloud ? 'ok' : ''}">
      <span>${cloud
        ? 'Cloudflare AI · Last two AI exchanges included' + (shareStats ? ' · Attendance stats on' : '')
        : 'AI chat sends your questions and last two AI exchanges to Cloudflare. Leave out personal details.'}</span>
      <button type="button" data-ai-act="cloud" ${disabled}>${cloud ? 'Turn off' : pending ? 'Enable &amp; send' : 'Enable AI chat'}</button>
    </div>`;
  }

  function pendingTaskCount() {
    const s = stateNow();
    return Array.isArray(s.tasks) ? s.tasks.filter((t) => t && !t.done).length : 0;
  }

  function renderChatBody() {
    const lastIdx = messages.length - 1;

    const msgHtml = messages.map((m, i) => {
      const isUser = m.role === 'user';
      const srcLabel = m.source === 'cloud' ? 'Cloudflare AI' : m.source === 'ondevice' ? 'On-device AI' :
        m.source === 'notice' ? 'Chat status' : m.source === 'gemini' ? 'Gemini' : 'Local tools';
      const retry = !isUser && i === lastIdx && pending && cloud && !busy
        ? '<button type="button" data-ai-act="retry">Retry</button>' : '';
      const chips = (!isUser && i === lastIdx && Array.isArray(m.suggestions) && m.suggestions.length && !busy)
        ? `<div class="sa-ai-chips">${m.suggestions.map((c) => `<button type="button" class="sa-ai-chip" data-ai-act="chip" data-q="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
        : '';
      return `<div class="sa-ai-msg ${isUser ? 'user' : 'bot'}">
        <div class="sa-ai-bubble">${m.projection && Array.isArray(m.projection.subjects) ? projectionCard(m.projection) : renderMarkdown(m.text)}</div>
        ${isUser ? '' : `<div class="sa-ai-meta"><span>${srcLabel}</span>${retry}</div>`}
        ${chips}
      </div>`;
    }).join('');

    const typing = busy ? `<div class="sa-ai-msg bot"><div class="sa-ai-typing" aria-label="Thinking"><i></i><i></i><i></i></div></div>` : '';
    const dlBar = dlProgress !== null
      ? `<div class="sa-ai-banner"><span>Downloading On-Device AI model: <b>${dlProgress}%</b></span></div>`
      : '';

    return `${dlBar}<div class="sa-ai-msgs" role="log" aria-live="polite">${msgHtml}${typing}</div>`;
  }

  function renderTasksBody() {
    const s = stateNow();
    const subs = subsNow();
    const tasks = Array.isArray(s.tasks) ? [...s.tasks] : [];
    tasks.sort((a, b) => Number(!!a.done) - Number(!!b.done) || String(a.due || '9999').localeCompare(String(b.due || '9999')));

    const form = `<form class="sa-ai-task-form" data-ai-form="task">
      <div class="sa-field"><label for="ai-task-title">New academic task</label><input id="ai-task-title" class="sa-input" name="title" placeholder="e.g. Submit DBMS assignment" maxlength="120" required autocomplete="off"></div>
      <div class="sa-ai-task-row2">
        <select class="sa-input" name="subjectId" aria-label="Subject">
          <option value="">Any subject</option>
          ${subs.map((x) => `<option value="${esc(x.id)}">${esc(x.shortName || x.name)}</option>`).join('')}
        </select>
        <input class="sa-input" type="date" name="due" aria-label="Due date">
      </div>
      <button type="submit" class="sa-btn primary sm">Add task</button>
    </form>`;

    const list = tasks.length
      ? `<div class="sa-ai-tasks">${tasks.map((t) => {
          const sub = subs.find((x) => x.id === t.subjectId);
          const overdue = !t.done && t.due && t.due < today;
          return `<div class="sa-ai-task ${t.done ? 'done' : ''}">
            <button type="button" class="sa-ai-chk" data-ai-act="toggleTask" data-id="${esc(t.id)}" aria-label="${t.done ? 'Mark incomplete' : 'Mark complete'}" aria-pressed="${!!t.done}">${t.done ? ic('check', 14) : ''}</button>
            <div class="sa-ai-task-main">
              <div class="sa-ai-task-title">${esc(t.title)}</div>
              <div class="sa-ai-task-sub ${overdue ? 'overdue' : ''}">${[sub ? (sub.shortName || sub.name) : '', t.due ? (overdue ? 'Overdue · ' + dmy(t.due) : 'Due ' + dmy(t.due)) : 'No due date'].filter(Boolean).map(esc).join(' · ')}</div>
            </div>
            <button type="button" class="sa-ai-ibtn" data-ai-act="delTask" data-id="${esc(t.id)}" aria-label="Delete task">${ic('trash', 15)}</button>
          </div>`;
        }).join('')}</div>`
      : `<p class="small muted">No tasks yet. Add assignments, lab submissions, or exam prep above — or type <code>Add task: ...</code> in Chat.</p>`;

    return `${form}${list}`;
  }

  function renderSettingsBody() {
    return `<div class="sa-ai-setcard">
      <b>Chat privacy</b>
      <p class="small muted">Attendance calculations and task updates run locally. Cloud chat turns off when you close the assistant. Your chat stays in this browser tab until cleared.</p>
      ${chatControls()}
      ${cloud ? `<label class="sa-ai-setrow">
        <div><b>Share attendance numbers</b><span>Include target, totals, percentages and counts by subject number for personalized advice. No names, grades or tasks. Changing this resets AI context.</span></div>
        <input type="checkbox" data-ai-in="stats" ${shareStats ? 'checked' : ''} ${busy ? 'disabled' : ''}>
      </label>` : ''}
      <div class="sa-ai-kv"><span>AI replies today</span><b>${getDailyUsage(today).count}</b></div>
      <div class="sa-ai-kv"><span>On-device AI</span><b>${esc(browserAI.status)}</b></div>
      ${browserAI.status === 'downloadable' ? '<button type="button" class="sa-btn sm" data-ai-act="prepOnDevice">Prepare on-device model</button>' : ''}
      ${dlProgress !== null ? `<div class="sa-ai-progress"><i style="width:${dlProgress}%"></i></div>` : ''}
      ${statusNote ? `<p role="status">${esc(statusNote)}</p>` : ''}
    </div>
    <button type="button" class="sa-btn danger sm" data-ai-act="clearChat">${ic('trash',16)}Clear chat history</button>`;
  }

  function render() {
    if (!dlg.isConnected && dlg.hasAttribute('data-closed')) return;
    const priorInput = dlg.querySelector('textarea[name=q]');
    if(priorInput) draftText = priorInput.value;
    const focused = priorInput && document.activeElement===priorInput;
    const selection = focused ? [priorInput.selectionStart,priorInput.selectionEnd] : null;
    const st = statusSummary();
    const usage = getDailyUsage(today);
    const pCount = pendingTaskCount();

    dlg.innerHTML = `
      <header class="sa-ai-head">
        <div class="sa-ai-brand">
          <span class="sa-ai-ico">${buddy}</span>
          <div class="sa-ai-title">
            <b>SmartAttend AI</b>
            <span class="sa-ai-status"><i class="sa-ai-dot ${st.dot}"></i>${esc(st.text)}</span>
          </div>
        </div>
        <div class="sa-ai-head-acts">
          <button type="button" class="sa-ai-ibtn" data-ai-act="resize" aria-pressed="${dlg.classList.contains('wide')}" aria-label="Toggle expanded view" title="Toggle expanded view">${icon('expand',17)}</button>
          <button type="button" class="sa-ai-ibtn" data-ai-act="openSettings" aria-pressed="${tab === 'settings'}" aria-label="Assistant settings">${ic('gear', 17)}</button>
          <button type="button" class="sa-ai-ibtn" data-ai-act="close" aria-label="Close assistant">${ic('close', 18)}</button>
        </div>
      </header>
      <div class="sa-ai-tabs" role="tablist">
        <button type="button" class="sa-ai-tab" role="tab" aria-selected="${tab === 'chat'}" data-ai-act="tab" data-v="chat">Chat</button>
        <button type="button" class="sa-ai-tab" role="tab" aria-selected="${tab === 'tasks'}" data-ai-act="tab" data-v="tasks">Tasks ${pCount ? `<span class="sa-ai-badge">${pCount}</span>` : ''}</button>
        <button type="button" class="sa-ai-tab" role="tab" aria-selected="${tab === 'settings'}" data-ai-act="tab" data-v="settings">Settings</button>
      </div>
      <div class="sa-ai-body" data-ai-scroll>
        ${tab === 'chat' ? renderChatBody() : tab === 'tasks' ? renderTasksBody() : renderSettingsBody()}
      </div>
      ${tab === 'chat' ? `<footer class="sa-ai-foot">
        ${chatControls()}
        <form class="sa-ai-form" data-ai-form="chat">
          <textarea class="sa-ai-input" name="q" rows="1" placeholder="Ask SmartAttend AI…" maxlength="1000" aria-label="Message SmartAttend AI"></textarea>
          <button type="submit" class="sa-ai-send" ${busy ? 'disabled' : ''} aria-label="Send message">${ic('send', 18)}</button>
        </form>
        <div class="sa-ai-hint">
          <span>Attendance calculations stay local</span>
          <span>${usage.count} cloud ${usage.count === 1 ? 'reply' : 'replies'} today</span>
        </div>
      </footer>` : ''}
    `;

    if (tab === 'chat') {
      const input = dlg.querySelector('textarea[name=q]');
      if(input){input.value=draftText; if(focused){input.focus({preventScroll:true});if(selection) input.setSelectionRange(...selection);}}
      const scroller = dlg.querySelector('[data-ai-scroll]');
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function applyLocalAction(action) {
    if (!action) return;
    const s = stateNow();
    if (action.type === 'addTask') {
      s.tasks = Array.isArray(s.tasks) ? s.tasks : [];
      s.tasks.push({
        id: L.uid(),
        title: action.title,
        due: action.due || '',
        subjectId: action.subjectId || '',
        done: false,
        createdAt: Date.now(),
      });
      changed();
    }
  }

  function finish(message) {
    messages.push({role:'bot',at:Date.now(),...message});
    saveMessages(messages);
    render();
  }

  async function handleQuestion(rawQ, retry = false) {
    const question = String(rawQ || '').trim().slice(0,1000);
    if (!question || busy) return;
    pending = '';
    if (!retry) messages.push({role:'user',text:question,at:Date.now()});
    else if (messages.at(-1)?.source === 'notice') messages.pop();
    const ctx = context();
    const local = answerLocally(question,ctx.local,stateNow(),subsNow(),today);
    if (!retry && exactRequest(question,local)) {
      if (local.action) applyLocalAction(local.action);
      finish({source:'local',text:local.reply,projection:local.projection,suggestions:local.suggestions || []});
      return;
    }
    const controller = new AbortController();
    active = controller;
    busy = true;
    render();
    const timer = setTimeout(()=>controller.abort(),25000);
    let result;
    try {
      if (cloud) {
        result = await askCoach({apiUrl,question,history,today,signal:controller.signal,
          stats:shareStats ? coachStats(ctx.local) : null});
      } else {
        if (browserAI.status === 'checking') browserAI = await detectBrowserAI();
        if (browserAI.status === 'available' && active === controller) {
          result = await askBrowserAI({question,context:ctx.cloud});
        }
      }
    } catch {
      result = {ok:false,message:'The AI could not answer this time. Please retry.'};
    } finally {
      clearTimeout(timer);
    }
    if (active !== controller || !dlg.isConnected) return;
    active = null;
    busy = false;
    if (result?.ok && result.reply) {
      if (cloud) history = [...history,{role:'user',content:question.slice(0,600)},
        {role:'assistant',content:result.reply.slice(0,900)}].slice(-4);
      finish({source:result.source,text:result.reply});
    } else {
      pending = question;
      finish({source:'notice',text:cloud ? result?.message || 'No reply received. Please retry.'
        : apiUrl ? 'Choose **Enable & send** below for a personalized AI reply. Your question has stayed on this device so far.'
        : 'AI is unavailable on this device. You can still check attendance and manage tasks locally.'});
    }
  }

  async function refreshEngines() {
    browserAI = await detectBrowserAI();
    if (dlg.isConnected) render();
  }

  function cancelChat() {
    active?.abort();
    active = null;
    busy = cloud = shareStats = false;
    history = [];
    pending = '';
  }

  dlg.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-ai-act]');
    if (!el) return;
    const act = el.dataset.aiAct;
    if (act === 'resize') {
      const wide = dlg.classList.toggle('wide');
      el.setAttribute('aria-pressed', String(wide));
      try {localStorage.setItem('sa7.ai.wide',wide?'1':'0');}catch{}
      return;
    }
    if (act === 'close') { dlg.close(); return; }
    if (act === 'tab') { tab = el.dataset.v; render(); return; }
    if (act === 'openSettings') { tab = tab === 'settings' ? 'chat' : 'settings'; render(); return; }
    if (act === 'cloud' && !busy && apiUrl) {
      if (cloud) cancelChat();
      else cloud = true;
      tab = 'chat';
      if (pending) await handleQuestion(pending,true);
      else render();
      return;
    }
    if (act === 'retry' && pending && cloud) { await handleQuestion(pending,true); return; }
    if (act === 'chip') { await handleQuestion(el.dataset.q || ''); return; }
    if (act === 'clearChat') {
      cancelChat();
      saveMessages([]);
      tab = 'chat';
      render();
      return;
    }
    if (act === 'prepOnDevice') {
      dlProgress = 0;
      render();
      try {
        await askBrowserAI({ question: 'Say ready in one word.', context: {}, timeoutMs: 180000, onProgress: (p) => { dlProgress = p; render(); } });
        browserAI = await detectBrowserAI({force:true});
        statusNote = 'On-Device AI model is ready!';
      } catch {
        statusNote = 'Could not download On-Device AI model in this browser.';
      } finally {
        dlProgress = null;
        render();
      }
      return;
    }
    if (act === 'toggleTask') {
      const s = stateNow();
      const t = (s.tasks || []).find((x) => x.id === el.dataset.id);
      if (t) { t.done = !t.done; changed(); render(); }
      return;
    }
    if (act === 'delTask') {
      const s = stateNow();
      s.tasks = (s.tasks || []).filter((x) => x.id !== el.dataset.id);
      changed();
      render();
    }
  });

  dlg.addEventListener('change', (e) => {
    const el = e.target;
    const key = el.dataset && el.dataset.aiIn;
    if (!key) return;
    if (key === 'stats' && cloud && !busy) {
      shareStats = el.checked;
      history = [];
      render();
    }
  });

  dlg.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('textarea.sa-ai-input')) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(112, el.scrollHeight)}px`;
    }
  });

  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && e.target.matches('textarea.sa-ai-input')) {
      e.preventDefault();
      const form = e.target.closest('form');
      if (form) form.requestSubmit();
    }
  });

  dlg.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-ai-form]');
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.aiForm;
    if (kind === 'chat') {
      const ta = form.querySelector('textarea[name="q"]');
      const q = ta ? ta.value.trim() : '';
      if (!q || busy) return;
      draftText='';
      if (ta) { ta.value = ''; ta.style.height = 'auto'; }
      await handleQuestion(q);
      return;
    }
    if (kind === 'task') {
      const fd = new FormData(form);
      const title = String(fd.get('title') || '').trim().slice(0, 120);
      if (!title) return;
      const s = stateNow();
      s.tasks = Array.isArray(s.tasks) ? s.tasks : [];
      s.tasks.push({
        id: L.uid(),
        title,
        subjectId: String(fd.get('subjectId') || ''),
        due: String(fd.get('due') || ''),
        done: false,
        createdAt: Date.now(),
      });
      changed();
      render();
    }
  });

  dlg.addEventListener('close', () => { cancelChat(); dlg.setAttribute('data-closed',''); themeObs.disconnect(); dlg.remove(); });
  dlg.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === dlg) dlg.close(); });

  const syncTheme = () => {
    const sa = document.querySelector('.sa');
    if (sa && sa.dataset.theme) dlg.dataset.theme = sa.dataset.theme;
  };
  const themeObs = new MutationObserver(syncTheme);
  if (appRoot) themeObs.observe(appRoot, { attributes: true, attributeFilter: ['data-theme'] });
  syncTheme();

  document.body.appendChild(dlg);
  if(initialQuestion) void handleQuestion(initialQuestion);
  else render();
  try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
  refreshEngines();
}
