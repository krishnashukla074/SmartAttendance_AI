// SmartAttend AI Assistant — Professional chatbot UI, task manager & privacy settings.
// Strictly ₹0: prefers Local Smart Engine (logic.js) and Chrome On-Device AI before Cloud Gemini.
// Wrapped in ph-no-capture so analytics never records private academic chat messages.

import { buddy, icon } from './console.js';
import * as L from './logic.js';
import { AI_API_URL } from './config.js';
import {
  buildAcademicContext,
  answerLocally,
  detectBrowserAI,
  askBrowserAI,
  checkCloudAI,
  askCloudGemini,
  getDailyUsage,
  getCooldownRemaining,
  normalizeApiUrl,
  cloudTopicFor,
  CLOUD_TOPICS,
  dmy,
} from './ai-engine.js';

const CHAT_KEY = 'smartattend7.ai.chat.v2';
const PREFS_KEY = 'smartattend7.ai.prefs.v2';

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

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      mode: ['auto', 'local', 'ondevice', 'cloud'].includes(raw.mode) ? raw.mode : 'local',
      
      cloudConsent: raw.cloudConsent === true,
      includeNames: false,
      includeTasks: false,
    };
  } catch {
    return { mode: 'local', cloudConsent: false, includeNames: false, includeTasks: false };
  }
}

function savePrefs(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {}
}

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

export function openAssistant({ initialQuestion, getState, getSubjects, today, onStateChange, getIdToken, isSampleMode }) {
  // Close any existing dialog first
  const existing = document.querySelector('dialog.sa-ai-dlg');
  if (existing) existing.remove();

  const prefs = loadPrefs();
  const effectiveUrl = () => normalizeApiUrl(AI_API_URL);

  if (!effectiveUrl()) { prefs.cloudConsent = false; if (prefs.mode === 'cloud') prefs.mode = 'local'; }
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
  let cloudAI = { status: effectiveUrl() ? 'not_checked' : 'unset', configured: false, model: '', authRequired: false };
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
    if(sample) return { dot:'local', text:'Sample data · Local' };
    const cd = getCooldownRemaining();
    if (cd > 0 && (prefs.mode === 'cloud' || cloudAI.status === 'ready')) {
      return { dot: 'warn', text: `Gemini paused (${cd}s) · Local ready` };
    }
    if (prefs.mode === 'local') return { dot: 'local', text: 'On this device' };
    if (prefs.mode === 'ondevice') {
      return browserAI.status === 'available'
        ? { dot: 'ok', text: 'On-Device AI ready · ₹0 private' }
        : { dot: 'warn', text: `On-Device: ${browserAI.status}` };
    }
    if (prefs.mode === 'cloud') {
      if (cloudAI.status === 'ready' && prefs.cloudConsent) return { dot: 'ok', text: `Gemini ready · ${cloudAI.model || 'free tier'}` };
      if (cloudAI.status === 'ready') return { dot: 'warn', text: 'Gemini found · Enable consent in Settings' };
      return { dot: 'local', text: 'Local fallback · Cloud pilot unavailable' };
    }
    // Auto
    if (cloudAI.status === 'ready' && prefs.cloudConsent) return { dot: 'ok', text: `Auto · Local + Gemini (${cloudAI.model || 'free'})` };
    if (browserAI.status === 'available') return { dot: 'ok', text: 'Auto · Local + On-Device AI' };
    if (cloudAI.status === 'ready' && !prefs.cloudConsent) return { dot: 'warn', text: 'Auto · Gemini ready (review privacy)' };
    return { dot: 'local', text: 'On this device' };
  }

  function pendingTaskCount() {
    const s = stateNow();
    return Array.isArray(s.tasks) ? s.tasks.filter((t) => t && !t.done).length : 0;
  }

  function renderChatBody() {
    const cd = getCooldownRemaining();
    const banner = (() => {
      if (sample) return '';
      if (cd > 0) {
        return `<div class="sa-ai-banner warn"><span>Free Gemini quota is cooling down (${cd}s left). Exact local calculations still work!</span></div>`;
      }
      if (cloudAI.status === 'ready' && !prefs.cloudConsent && prefs.mode !== 'local') {
        return `<div class="sa-ai-banner ok"><span><b>Gemini is connected!</b> Opt in to use generic topics only; your academic records stay local.</span><button type="button" data-ai-act="openSettings">Review</button></div>`;
      }
      if (statusNote) {
        return `<div class="sa-ai-banner"><span>${esc(statusNote)}</span><button type="button" data-ai-act="dismissNote">Hide</button></div>`;
      }
      return '';
    })();

    const canOfferGemini = false; // personalized questions never leave the device
    const lastIdx = messages.length - 1;

    const msgHtml = messages.map((m, i) => {
      const isUser = m.role === 'user';
      const srcLabel = m.source === 'gemini'
        ? `${esc(m.model || 'Gemini')}${m.cached ? ' · cached' : ''}`
        : m.source === 'ondevice'
        ? 'On-Device AI · ₹0 private'
        : 'Calculated locally';
      const askCloudBtn = (!isUser && m.source === 'local' && canOfferGemini && m.question && i === lastIdx)
        ? `<button type="button" data-ai-act="escalate" data-i="${i}">Ask Gemini to explain</button>`
        : '';
      const chips = (!isUser && i === lastIdx && Array.isArray(m.suggestions) && m.suggestions.length && !busy)
        ? `<div class="sa-ai-chips">${m.suggestions.map((c) => `<button type="button" class="sa-ai-chip" data-ai-act="chip" data-q="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
        : '';
      return `<div class="sa-ai-msg ${isUser ? 'user' : 'bot'}">
        <div class="sa-ai-bubble">${m.projection && Array.isArray(m.projection.subjects) ? projectionCard(m.projection) : renderMarkdown(m.text)}</div>
        ${isUser ? '' : `<div class="sa-ai-meta"><span>${srcLabel}</span>${askCloudBtn}</div>`}
        ${chips}
      </div>`;
    }).join('');

    const typing = busy ? `<div class="sa-ai-msg bot"><div class="sa-ai-typing" aria-label="Thinking"><i></i><i></i><i></i></div></div>` : '';
    const dlBar = dlProgress !== null
      ? `<div class="sa-ai-banner"><span>Downloading On-Device AI model: <b>${dlProgress}%</b></span></div>`
      : '';

    return `${banner}${dlBar}<div class="sa-ai-msgs" role="log" aria-live="polite">${msgHtml}${typing}</div>`;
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
    const usage = getDailyUsage(today);
    if(sample) return '<div class="sa-ai-setcard">Sample mode uses local calculations. Exit sample data to configure browser AI or check the cloud connection.</div><button class="sa-btn" data-ai-act="clearChat">Clear sample chat</button>';
    const cd = getCooldownRemaining();
    const urlVal = effectiveUrl();
    const cloudLabel = cloudAI.status === 'ready'
      ? `Connected (${cloudAI.model || 'Gemini'}${cloudAI.authRequired ? ', auth required' : ''})`
      : cloudAI.status === 'unconfigured'
      ? 'Reachable, but GEMINI_API_KEY is not set on server'
      : cloudAI.status === 'checking'
      ? 'Checking…'
      : cloudAI.status === 'unset'
      ? 'Not configured (Local & On-Device still work)'
      : ({not_checked:'Not checked',unsafe:'Blocked: backend lacks required safety controls',disabled:'Pilot disabled',sign_in:'Sign in to check eligibility',ineligible:'Not eligible for cloud pilot'}[cloudAI.status] || 'Offline / unreachable');

    return `<div class="sa-ai-setcard">
      <b>Assistant Mode</b>
      <select class="sa-input" data-ai-in="mode" aria-label="Assistant mode">
        <option value="auto" ${prefs.mode === 'auto' ? 'selected' : ''}>Auto (Local first → On-Device${effectiveUrl() ? ' → Gemini' : ''})</option>
        <option value="local" ${prefs.mode === 'local' ? 'selected' : ''}>Fast local · offline</option>
        <option value="ondevice" ${prefs.mode === 'ondevice' ? 'selected' : ''}>Browser AI · Gemini Nano</option>
        <option value="cloud" ${effectiveUrl() ? '' : 'disabled'} ${prefs.mode === 'cloud' ? 'selected' : ''}>Cloud Gemini · Worker</option>
      </select>
      <div class="sa-ai-kv"><span>Local engine</span><b>Always ready · ₹0</b></div>
      <div class="sa-ai-kv"><span>Browser On-Device AI</span><b>${esc(browserAI.status)}</b></div>
      <div class="sa-ai-kv"><span>Cloud Gemini proxy</span><b>${esc(cloudLabel)}</b></div>
      <div class="sa-ai-kv"><span>Cloud calls today</span><b>${usage.count}${cd > 0 ? ` (cooldown ${cd}s)` : ''}</b></div>
      ${browserAI.status === 'downloadable' ? `<button type="button" class="sa-btn sm" data-ai-act="prepOnDevice">Prepare On-Device AI model</button>` : ''}
      ${dlProgress !== null ? `<div class="sa-ai-progress"><i style="width:${dlProgress}%"></i></div>` : ''}
    </div>

    ${effectiveUrl() && !sample ? `<div class="sa-ai-setcard">
      <b>Cloud Gemini (approved adult pilot)</b>
      <p class="small muted">Connection is configured by the developer. Public users use local or on-device AI. Only approved adults in India may use generic Gemini topics; no academic records, notes, or chat messages are sent.</p>
      <p class="small muted">Backend: ${esc(urlVal || 'Not configured')}</p>
      <button type="button" class="sa-btn sm" data-ai-act="checkCloud">Check connection</button>
      <label class="sa-ai-setrow">
        <div><b>Allow generic cloud requests</b><span>Google may use free-tier inputs to improve services. Only fixed public topics are submitted.</span></div>
        <input type="checkbox" data-ai-in="cloudConsent" ${prefs.cloudConsent ? 'checked' : ''} ${cloudAI.status !== 'ready' ? 'disabled' : ''}>
      </label>
      ${cloudAI.status === 'ready' && prefs.cloudConsent ? Object.keys(CLOUD_TOPICS).map(q => `<button type="button" class="sa-btn sm" data-ai-act="cloudTopic" data-q="${esc(q)}">${esc(q)}</button>`).join('') : ''}
    </div>` : ''}
    
    <button type="button" class="sa-btn danger sm" data-ai-act="clearChat" >${ic('trash', 16)}Clear chat history</button>`;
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
        <form class="sa-ai-form" data-ai-form="chat">
          <textarea class="sa-ai-input" name="q" rows="1" placeholder="Ask SmartAttend AI…" maxlength="1000" aria-label="Message SmartAttend AI"></textarea>
          <button type="submit" class="sa-ai-send" ${busy ? 'disabled' : ''} aria-label="Send message">${ic('send', 18)}</button>
        </form>
        <div class="sa-ai-hint">
          <span>Attendance calculations stay local</span>
          <span>${usage.count} cloud call${usage.count === 1 ? '' : 's'} today</span>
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

  async function currentToken() {
    try { return typeof getIdToken === 'function' ? await getIdToken() : ''; } catch { return ''; }
  }

  // Generic preset responses only, kept in memory until the dialog closes.
  const topicCache = new Map();
  async function tryCloud(question) {
    if (isSampleMode && isSampleMode()) return {ok:false,message:'Cloud AI disabled in sample mode.'};
    const topic = cloudTopicFor(question);
    if (!topic) return {ok:false,message:'Personal questions stay on this device. Choose a generic cloud topic in Settings.'};
    if (!prefs.cloudConsent || cloudAI.status !== 'ready') return {ok:false,message:'Cloud pilot is not available for this account.'};
    const idToken = await currentToken();
    if(!idToken) return {ok:false,message:'Sign in to use cloud topics.'};
    const key=topic;
    const hit = topicCache.get(key);
    if(hit && hit.token===idToken && Date.now()-hit.at<300000) return {...hit.result,cached:true};
    const result=await askCloudGemini({apiUrl:effectiveUrl(),topic,idToken,today});
    if(result.ok && topic!=='health') topicCache.set(key,{result,token:idToken,at:Date.now()});
    return result;
  }

  async function handleQuestion(rawQ, { forceCloud = false } = {}) {
    const question = String(rawQ || '').trim();
    if (!question || busy) return;
    statusNote = '';
    if (!forceCloud || cloudTopicFor(question)) {
      messages.push({ role: 'user', text: question, at: Date.now() });
    }
    const ctx = context();

    // Tier 0: Exact local answer (0 API calls) unless user explicitly pressed "Ask Gemini to explain"
    if (!forceCloud) {
      const localRes = answerLocally(question, ctx.local, stateNow(), subsNow(), today);
      if (localRes.handled) {
        if (localRes.action) applyLocalAction(localRes.action);
        messages.push({
          role: 'bot',
          text: localRes.reply,
          projection: localRes.projection,
          source: 'local',
          question,
          suggestions: localRes.suggestions || [],
          at: Date.now(),
        });
        saveMessages(messages);
        render();
        return;
      }
    }

    saveMessages(messages);
    busy = true;
    render();

    // Tier 1: On-Device AI (Chrome Gemini Nano) when selected or in Auto if ready & cloud not forced
    const wantsOnDevice = !sample && !forceCloud && (prefs.mode === 'ondevice' || (prefs.mode === 'auto' && browserAI.status === 'available' && !(cloudTopicFor(question) && cloudAI.status === 'ready' && prefs.cloudConsent)));
    if (wantsOnDevice && browserAI.status === 'available') {
      try {
        const res = await askBrowserAI({ question, context: ctx.cloud });
        if (res.ok && res.reply) {
          messages.push({ role: 'bot', text: res.reply, source: 'ondevice', model: res.model, suggestions: ['Can I skip tomorrow?', 'Lowest subject', 'My tasks'], at: Date.now() });
          saveMessages(messages);
          busy = false;
          render();
          return;
        }
      } catch {
        statusNote = 'On-device AI could not finish within the time limit. Showing a local answer instead.';
      }
    }

    // Tier 2: Cloud Gemini via Cloudflare Worker proxy
    const wantsCloud = forceCloud || (!!cloudTopicFor(question) && (prefs.mode === 'cloud' || prefs.mode === 'auto') && cloudAI.status === 'ready' && prefs.cloudConsent);
    if (wantsCloud) {
      const res = await tryCloud(question);
      if (res.ok && res.reply) {
        messages.push({
          role: 'bot',
          text: res.reply,
          source: 'gemini',
          model: res.model,
          cached: !!res.cached,
          suggestions: ['Can I skip tomorrow?', 'Lowest subject', 'My tasks'],
          at: Date.now(),
        });
        saveMessages(messages);
        busy = false;
        render();
        return;
      }
      statusNote = res.message || 'Cloud Gemini could not respond; showing local summary instead.';
    }

    // Graceful offline / quota-exhausted / unconfigured fallback using exact local summary
    const o = ctx.local.overall;
    const below = ctx.local.subjects.filter((s) => s.belowTarget);
    const fallback = o.conducted > 0
      ? `Here is your exact snapshot right now:\n- Overall: **${o.pct}%** (${o.attended}/${o.conducted}, target ${ctx.local.target}%)\n- ${o.pct >= ctx.local.target - L.EPS ? `Safe to skip **${o.safeToSkip}**` : `Attend next **${o.mustAttend === Infinity ? 'not reachable' : o.mustAttend}** in a row`}\n- Subjects below target: **${below.length}**\n- Pending tasks: **${ctx.local.tasks.pending.length}**\n\nFor open-ended coaching, use Chrome On-Device AI when available, or choose generic topics in Settings if eligible.`
      : 'No attendance records are marked yet. Try asking: `Today\'s classes`, `Add task: Submit assignment due tomorrow`, or choose a generic cloud topic in **Settings** if eligible.';

    messages.push({
      role: 'bot',
      text: fallback,
      source: 'local',
      suggestions: STARTER_CHIPS.slice(0, 4),
      at: Date.now(),
    });
    saveMessages(messages);
    busy = false;
    render();
  }

  async function refreshEngines() {
    // Cloud checks are manual for local users; never wait on a remote backend to chat.
    if(sample)return;
    const browserCheck = detectBrowserAI().then(result=>{browserAI=result;if(tab==='settings'||(tab==='chat'&&prefs.mode!=='local'))render();});
    const mayUseCloud = !sample && (prefs.mode==='cloud'||(prefs.mode==='auto'&&prefs.cloudConsent));
    const cloudCheck = mayUseCloud ? (async()=>{cloudAI=await checkCloudAI(effectiveUrl(),currentToken);render();})() : Promise.resolve();
    await Promise.allSettled([browserCheck,cloudCheck]);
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
    if (act === 'dismissNote') { statusNote = ''; render(); return; }
    if (act === 'cloudTopic') { tab = 'chat'; await handleQuestion(el.dataset.q || '', {forceCloud:true}); return; }
    if (act === 'chip') { await handleQuestion(el.dataset.q || ''); return; }
    if (act === 'escalate') {
      const m = messages[Number(el.dataset.i)];
      if (m && m.question) await handleQuestion(m.question, { forceCloud: true });
      return;
    }
    if (act === 'clearChat') {
      topicCache.clear();
      messages = [];
      saveMessages(messages);
      statusNote = 'Chat history cleared.';
      tab = 'chat';
      render();
      return;
    }
    if (act === 'checkCloud') {
      if(sample)return;
      cloudAI = { status: 'checking', configured: false, model: '', authRequired: false };
      render();
      cloudAI = await checkCloudAI(effectiveUrl(), currentToken);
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
    if (key === 'mode') { prefs.mode = el.value; savePrefs(prefs); render(); refreshEngines(); return; }
    if (key === 'cloudConsent') {
      if (cloudAI.status !== 'ready') return;
      if(!el.checked) topicCache.clear();
      prefs[key] = !!el.checked;
      savePrefs(prefs);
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

  dlg.addEventListener('close', () => { dlg.setAttribute('data-closed',''); themeObs.disconnect(); dlg.remove(); });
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
  if(!sample) refreshEngines();
}
