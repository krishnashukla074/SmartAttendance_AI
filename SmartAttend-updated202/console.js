import { pct, safeToSkip, mustAttend, fmtPct, EPS } from './logic.js';

const glyphs = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  stealth:'<path d="M3 3l18 18M9 5.5q1.5-.5 3-.5c6 0 10 7 10 7s-.8 1.8-3 4M6 7C3 9 2 12 2 12s4 7 10 7q3 0 5-1.5M9.5 10a3 3 0 0 0 4.5 4"/>',
  pulse:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  ok:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  bad:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  skip:'<path d="m4 5 10 7-10 7zM19 5v14"/>',
  expand:'<path d="M14 4h6v6m0-6-6 6M4 14v6h6m-6 0 6-6"/>',
  up:'<path d="M12 20V4m-7 7 7-7 7 7"/>',
  arrow:'<path d="M6 18 18 6M7 6h11v11"/>',
  dots:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>',
  tick:'<path d="m5 12 5 5L20 7"/>',
  code:'<path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>',
  db:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
  layers:'<path d="m12 3 10 5-10 5-10-5zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3M9 9h6v6H9z"/>',
  graph:'<path d="M5 20v-6m7 6V4m7 16V9"/>',
  network:'<rect x="9" y="3" width="6" height="6" rx="1"/><path d="M12 9v4M5 16v-3h14v3"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/>',
  pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0"/><circle cx="12" cy="10" r="2.5"/>',
};
export const icon = (name,size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${glyphs[name]}</svg>`;
export const brand = `<svg class="sa-sigil" viewBox="0 0 38 38" aria-hidden="true"><defs><linearGradient id="violet" x2=".65" y2="1"><stop stop-color="#e2d6ff"/><stop offset=".45" stop-color="#b599ff"/><stop offset="1" stop-color="#7941f8"/></linearGradient></defs><path fill="url(#violet)" d="M12 2H37L30 10H15L12 14H29L35 21L24 36H0L7 28H21L24 24H8L2 16Z"/></svg>SmartAttend`;
export const buddy = `<svg class="sa-buddy" viewBox="0 0 40 36" aria-hidden="true" shape-rendering="crispEdges"><path fill="#9260fc" d="M9 7h22v4h4v5h4v10h-4v4h-5v3H10v-3H5v-4H1V16h4v-5h4z"/><path fill="#c8acff" d="M18 3h4v5h9v3h4v13h-3v4h-4v2H12v-2H8v-4H5V11h4V8h9z"/><path fill="#f4ebff" d="M17 1h6v4h-6zM10 9h17v2H10z"/><path fill="#251646" d="M11 14h18v2h2v8h-2v2H11v-2H9v-8h2z"/><path class="sa-eyes" fill="#bdfbff" d="M13 17h4v6h-4zm10 0h4v6h-4z"/></svg>`;
export const scene = '<div class="ops-art" aria-hidden="true"><i></i><i></i><i></i></div>';
export function intel(t, target) {
  const p = pct(t.attended,t.conducted);
  const safe = p !== null && p + EPS >= target;
  const count = safe ? safeToSkip(t.attended,t.conducted,target/100) : mustAttend(t.attended,t.conducted,target/100);
  const fact = (symbol,number,label) => `<div>${icon(symbol,19)}<strong>${number}</strong>${label}</div>`;
  return `<section class="ops-hero sa-hero" aria-label="Overall attendance">${scene}
    <div class="ops-data">
      <div class="ops-kicker">${icon('pulse',21)} Overall attendance</div>
      <div class="ops-score"><strong>${fmtPct(p)}<small>%</small></strong>${p===null?'':`<span class="${safe?'good':'low'}">${icon(safe?'tick':'pulse',15)}${safe?'On track':'Below target'}</span>`}</div>
      <div class="ops-gauge" style="--level:${p??0}%;--goal:${target}%"><div><i></i></div></div>
      <div class="ops-scale"><span>${t.attended} of ${t.conducted} classes</span><span>${icon('target',15)} Target ${target}%</span></div>
      <div class="ops-facts">${fact('ok',t.attended,'Attended')}${fact('bad',t.missed,'Missed')}${fact('skip',p===null?'–':Number.isFinite(count)?count:'∞',safe||p===null?'Safe skips':'To recover')}</div>
    </div></section>`;
}

export function insight(rows,target,escape) {
  const weakest = rows.filter(r=>r.p!==null).sort((a,b)=>a.p-b.p)[0];
  if(!weakest) return 'Mark your first class to see how many you can miss and still hit your target.';
  const {s,t,p}=weakest;
  const name = '<b>'+escape(s.name)+'</b>';
  if(p+EPS<target){
    const need = mustAttend(t.attended,t.conducted,target/100);
    return name+' is at <b>'+fmtPct(p)+'%</b>. '+(need===1?'Attend the next class to reach '+target+'%.':Number.isFinite(need)?'Attend the next <b>'+need+'</b> in a row to reach '+target+'%.':'A perfect record is no longer possible this term.');
  }
  const skips=safeToSkip(t.attended,t.conducted,target/100);
  return skips===0 ? 'Watch '+name+' at <b>'+fmtPct(p)+'%</b>. Missing one class would put you below '+target+'%.' :
    'Your lowest subject is '+name+' at <b>'+fmtPct(p)+'%</b>. You can miss <b>'+skips+'</b> more '+(skips===1?'class':'classes')+' there and stay at or above '+target+'%.';
}
export function coPilot(note) {
  return `<section class="ops-card ops-ai">
    <div class="ops-title">${buddy}<h2>SmartAttend AI</h2><span class="ops-dot">Local</span>
    <button data-act="aiOpen" aria-label="Expand assistant" title="Expand assistant">${icon('expand',19)}</button></div>
    <div class="ops-insight">${note}</div>
    <div class="ops-prompts">${[['skip','Can I skip tomorrow?'],['graph','What if I miss 2 classes?'],['layers','Give me a study plan']].map(([glyph,q])=>`<button data-act="aiOpen" data-q="${q}">${icon(glyph,16)}${q}${icon('arrow',15)}</button>`).join('')}</div>
    <form data-form="ask"><input maxlength="1000" name="question" required aria-label="Ask SmartAttend AI" placeholder="Ask anything about your classes…" autocomplete="off"><button type="submit" aria-label="Send question">${icon('up',20)}</button></form></section>`;
}

// A visual cover for shared screens. The underlying browser profile is still accessible.
export function installCover(root) {
  const cover = document.createElement('dialog');
  cover.className='ops-cover';
  cover.innerHTML='<time></time><button title="Return to dashboard (Esc)" aria-label="Return to dashboard">'+icon('expand',22)+'</button>';
  document.body.append(cover);
  let title, timer;
  const refresh = () => { cover.querySelector('time').textContent = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}); };
  function hide() {
    if (cover.open) return;
    title=document.title;
    document.title='Clock';
    refresh();
    timer=setInterval(refresh,1000);
    cover.showModal();
  }
  cover.addEventListener('close',()=>{ clearInterval(timer); document.title=title; });
  cover.querySelector('button').onclick=()=>cover.close();
  root.addEventListener('click',e=>{ if(e.target.closest('[data-act="cover"]')) hide(); });
  document.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()!=='h'||e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.isComposing||e.target.closest('input,textarea,select,[contenteditable]')) return;
    if(cover.open) cover.close(); else hide();
  });
}
