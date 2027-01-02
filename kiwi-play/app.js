/* Kiwi Play — app shell: boot, home, game bar, pause, done/rest screens, grown-ups area, log, offline. */
(function () {
  'use strict';
  const APP_VERSION = '1.37.0';
  const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const load = (k, d) => { try { const v = localStorage.getItem('jla.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  let lsOK = true;
  const save = (k, v) => { try { localStorage.setItem('jla.' + k, JSON.stringify(v)); } catch (e) { lsOK = false; } backupPut(k, v); };
  // Backup copy of settings and progress in IndexedDB (some browsers clear one kind of storage but not the other)
  const BACKUP_KEYS = ['settings', 'prog', 'usage', 'log', 'resume'];
  function backupDB() { return new Promise((res, rej) => { if (!window.indexedDB) { rej(new Error('none')); return; } const r = indexedDB.open('kiwi-play-backup', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  let backupConn = null, backupQ = Promise.resolve();
  function backupPut(k, v) {
    if (BACKUP_KEYS.indexOf(k) < 0) return;
    const val = JSON.stringify(v);
    backupQ = backupQ.then(() => (backupConn || (backupConn = backupDB())).then((db) => new Promise((res) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(val, k); tx.oncomplete = res; tx.onerror = res; tx.onabort = res; }))).catch(() => {});
  }
  function backupGetAll() { return backupDB().then((db) => new Promise((res) => { const out = {}; const tx = db.transaction('kv', 'readonly'), st = tx.objectStore('kv'); BACKUP_KEYS.forEach((k) => { const q = st.get(k); q.onsuccess = () => { if (q.result) { try { out[k] = JSON.parse(q.result); } catch (e) { /* skip */ } } }; }); tx.oncomplete = () => res(out); tx.onerror = () => res(out); })).catch(() => ({})); }
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Used when lessons.json can't be loaded (first run with no connection, or opened from a file).
  const FALLBACK_LESSONS = {
    version: 'built-in', focus: ['Name writing: J-a-y-d-e-n', 'Counting real things', 'Rhymes', 'Naming feelings'],
    traceLetters: ['U', 'H'], traceNumbers: ['8', '9'], spyLetters: ['U', 'H'], spyNumbers: ['8', '9'], countThings: ['apple', 'acorn', 'leaf'], colorPictures: ['pumpkin', 'apple'],
    rhymes: [{ word: 'cat', answer: 'hat', others: ['sun', 'cup'] }, { word: 'car', answer: 'star', others: ['ball', 'tree'] }],
    feelings: [{ who: 'Sam', scene: 'icecream', text: 'Oh no! Sam’s ice cream fell down.', answer: 'sad', help: 'A hug could help.' }]
  };

  const DEF_SETTINGS = { perSet: 3, dailyMin: 15, countMax: 10, sound: true, voiceName: '', voiceStyle: 'calm', voicePack: 'turns', extra: { date: '', mins: 0 } };
  let settings = Object.assign({}, DEF_SETTINGS, load('settings', {}));
  let lessons = load('lessons', null) || FALLBACK_LESSONS;
  let usage = load('usage', { date: today(), secs: 0 });
  let prog = load('prog', {});
  let screen = 'boot';
  let restoredFromBackup = false;
  backupGetAll().then((b) => {
    let mainHas = false; try { mainHas = !!localStorage.getItem('jla.settings'); } catch (e) { mainHas = false; }
    if (!mainHas && b.settings) {
      settings = Object.assign({}, DEF_SETTINGS, b.settings); if (b.prog) prog = b.prog; if (b.usage) usage = b.usage;
      ['settings', 'prog', 'usage', 'log', 'resume'].forEach((k) => { if (b[k] !== undefined) { try { localStorage.setItem('jla.' + k, JSON.stringify(b[k])); } catch (e) { /* blocked */ } } });
      restoredFromBackup = true;
      if (screen === 'boot') boot(); else if (screen === 'home') home();
    }
  });
  // A touch this wide is a palm or the side of a hand, not a fingertip.
  window.isPalm = (e) => e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) > 60;
  const isPalm = window.isPalm;
  const kidName = () => String(settings.childName || '').trim();
  const hiName = () => kidName() ? 'Hi, ' + esc(kidName()) + '!' : 'Hi!';
  const initial = () => kidName() ? esc(kidName().charAt(0).toUpperCase()) : '\u2605';
  const stage = document.getElementById('stage');

  /* ---------- screen fit: everything is laid out at 1280 x 800 and scaled ---------- */
  // Fit the 1280x800 layout to the screen. Toolbars and the tablet's navigation bar pop in and out,
  // which briefly shrinks the window's height; re-fitting on every one of those makes the whole app jump.
  // So: the scale only changes when the width changes (rotation, split screen) or the height grows.
  // A brief height drop just lets the bar cover the bottom edge for a moment.
  let fitW = 0, fitH = 0, fitT = null;
  function fit(force) {
    const w = window.innerWidth, h = window.innerHeight;
    if (!force && w === fitW && h <= fitH) return;
    if (w !== fitW) fitH = h; else fitH = Math.max(fitH, h);
    fitW = w;
    const s = Math.min(w / 1280, fitH / 800);
    stage.style.transform = 'scale(' + s + ')';
    stage.style.left = Math.max(0, (w - 1280 * s) / 2) + 'px';
    stage.style.top = Math.max(0, (fitH - 800 * s) / 2) + 'px';
  }
  window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => fit(false), 150); });
  window.addEventListener('orientationchange', () => { fitW = 0; setTimeout(() => fit(true), 300); });
  fit(true);
  // Ask for full screen (hides the toolbars) on taps, until the browser grants it
  // Asking on every tap is hard on some tablet browsers, so stop once it's granted or refused twice.
  let fullTries = 0;
  function goFull() {
    try {
      const d = document.documentElement;
      if (window.KiwiApp || document.fullscreenElement || !d.requestFullscreen || window.matchMedia('(display-mode: fullscreen)').matches || fullTries >= 2) { document.removeEventListener('pointerup', goFull); return; }
      fullTries++;
      d.requestFullscreen({ navigationUI: 'hide' }).then(() => document.removeEventListener('pointerup', goFull)).catch(() => {});
    } catch (e) { document.removeEventListener('pointerup', goFull); }
  }
  document.addEventListener('pointerup', goFull, { passive: true });

  /* ---------- voice ---------- */
  let voice = null;
  // Voice choice. A grown-up can pick any installed English voice in Grown-ups; otherwise the most natural-sounding
  // English voice is chosen automatically (neural/enhanced voices first, voices that work offline preferred).
  const VOICE_STYLES = { calm: { rate: 0.9, pitch: 1.0, label: 'Calm' }, cheerful: { rate: 0.96, pitch: 1.12, label: 'Cheerful' }, slow: { rate: 0.8, pitch: 1.02, label: 'Slow' } };
  function englishVoices() { try { return speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)); } catch (e) { return []; } }
  function voiceScore(v) {
    let s = 0; const n = v.name;
    if (/en[-_]US/i.test(v.lang)) s += 4; else if (/en[-_](GB|AU|CA|IE|NZ)/i.test(v.lang)) s += 2;
    if (/natural|neural|enhanced|premium|wavenet|studio|journey|online/i.test(n)) s += 6;
    if (/ivy|joanna|kendra|salli|kimberly|samantha|ava|allison|aria|jenny|google us english/i.test(n)) s += 3;
    if (/female/i.test(n)) s += 1;
    if (v.localService) s += 2; // keeps working offline
    if (/compact|espeak|robot|novelty|whisper|bad news|good news|bahh|bells|boing|bubbles|cellos|zarvox|trinoids|albert|jester|organ|superstar|wobble|hysterical|deranged|princess/i.test(n)) s -= 20; // joke voices
    if (/^(fred|junior|kathy|ralph|agnes|bruce|vicki|victoria)$/i.test(n.trim())) s -= 6; // older, robotic-sounding voices
    return s;
  }
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    const vs = englishVoices();
    voice = (settings.voiceName && vs.find((v) => v.name === settings.voiceName)) || vs.slice().sort((x, y) => voiceScore(y) - voiceScore(x))[0] || null;
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

  // Speech text tidied for a friendlier read: short sentences spoken one at a time with a natural pause between them.
  function speechChunks(t) {
    const clean = String(t).replace(/—/g, ', ').replace(/…/g, '. ').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
    return (clean.match(/[^.!?]+[.!?]*/g) || []).map((s) => s.trim()).filter(Boolean);
  }
  function utter(text, style) {
    const st = VOICE_STYLES[style || settings.voiceStyle] || VOICE_STYLES.calm;
    let v = voice;
    // Online-only voices go silent on a plane: fall back to the best voice stored on the tablet while offline.
    if (v && !v.localService && !navigator.onLine) v = englishVoices().filter((x) => x.localService).sort((x, y) => voiceScore(y) - voiceScore(x))[0] || v;
    const u = new SpeechSynthesisUtterance(text); u.rate = st.rate; u.pitch = st.pitch; u.volume = 1; if (v) { u.voice = v; u.lang = v.lang; }
    return u;
  }
  /* ---------- recorded voice ----------
     Every sentence the app says was recorded with two warm Google voices: A "Sulafat" and F "Puck". They take turns
     round by round (one voice for a whole screen). Recordings play from the tablet's offline store, so they work on a
     plane and in browsers with no voice of their own. Anything not recorded (e.g. a line with his name, which stays
     off the public site) falls back to the tablet's own voice. Grown-ups can pick A only, F only, or the tablet voice. */
  const VPACK_DIR = 'voice/v1/', VPACK_CACHE = 'kiwi-voice';
  const VOICE_PACKS = { turns: 'Take turns', a: 'Sulafat (warm)', f: 'Puck (upbeat)', device: 'Tablet voice' };
  let vpack = null, vpackLoading = null, packVoice = Math.random() < 0.5 ? 'a' : 'f', vToken = 0, vpackSaved = 0, vpackTotal = 0;
  const vAudio = new Audio(); vAudio.preload = 'auto';
  const clipKey = (s) => String(s).replace(/—/g, ', ').replace(/…/g, '. ').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
  function loadVoicePack() {
    if (vpackLoading) return vpackLoading;
    vpackLoading = fetch(VPACK_DIR + 'manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => { vpack = m && m.clips ? m : null; if (vpack) setTimeout(saveVoicePack, 5000); return vpack; }).catch(() => null);
    return vpackLoading;
  }
  const voicePackSetting = () => settings.voicePack || 'turns';
  const recordedMode = () => voicePackSetting() !== 'device' && !!vpack;
  function nextRoundVoice() { if (voicePackSetting() === 'turns') packVoice = packVoice === 'a' ? 'f' : 'a'; }
  const currentPackVoice = () => { const p = voicePackSetting(); return p === 'a' || p === 'f' ? p : packVoice; };
  function clipsFor(chunk) {
    const c = vpack.clips, k = clipKey(chunk);
    if (c[k]) return [c[k]];
    const nm = kidName();
    if (nm && k.indexOf(nm) >= 0) { const k2 = clipKey(k.split(nm).join('').replace(/\s*,\s*([.!?])/g, '$1').replace(/\s+([.!?,])/g, '$1')); if (c[k2]) return [c[k2]]; }
    const parts = k.split(/,\s*/); // lists, e.g. "Look for a sock, a shell, and the letter U."
    if (parts.length > 1) { const ids = parts.map((p) => c[clipKey(p)]); if (ids.every(Boolean)) return ids; }
    return null;
  }
  function stopClips() { vToken++; try { vAudio.pause(); } catch (e) {} }
  function runItems(items, token) {
    if (token !== vToken || !items.length) return;
    const it = items.shift(); let done = false;
    const next = () => { if (done) return; done = true; setTimeout(() => runItems(items, token), 150); };
    if (it.id) {
      vAudio.onended = next; vAudio.onerror = next;
      vAudio.src = VPACK_DIR + currentPackVoice() + '/' + it.id + '.mp3';
      try { const p = vAudio.play(); if (p && p.catch) p.catch(next); } catch (e) { next(); }
    } else if ('speechSynthesis' in window) {
      try { if (!voice) pickVoice(); const u = utter(it.text); u.onend = u.onerror = next; speechSynthesis.speak(u); } catch (e) { next(); }
    } else next();
  }
  async function saveVoicePack() {
    if (!vpack || !('caches' in window) || !navigator.onLine) return;
    try {
      const c = await caches.open(VPACK_CACHE), ids = Array.from(new Set(Object.values(vpack.clips))), urls = [];
      ['a', 'f'].forEach((v) => ids.forEach((id) => urls.push(new URL(VPACK_DIR + v + '/' + id + '.mp3', location.href).href)));
      vpackTotal = urls.length; vpackSaved = 0;
      for (let i = 0; i < urls.length; i += 6) {
        if (!navigator.onLine) break;
        await Promise.all(urls.slice(i, i + 6).map(async (u) => { try { if (await c.match(u)) { vpackSaved++; return; } const r = await fetch(u); if (r.ok) { await c.put(u, r); vpackSaved++; } } catch (e) {} }));
      }
    } catch (e) {}
  }
  loadVoicePack();

  function speak(t) {
    if (!settings.sound || !t) return;
    // Android speech engines can fall over when speech is cancelled and restarted many times in a row, so quick taps
    // only cancel once and the last thing asked for is spoken after a short pause.
    speakText = t; clearTimeout(speakT); stopClips();
    const tts = 'speechSynthesis' in window;
    try { if (tts && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); } catch (e) {}
    speakT = setTimeout(() => {
      const chunks = speechChunks(speakText);
      if (recordedMode()) {
        const items = [];
        chunks.forEach((ch) => { const ids = clipsFor(ch); if (ids) ids.forEach((id) => items.push({ id })); else items.push({ text: ch }); });
        if (items.some((x) => x.id)) { runItems(items, ++vToken); return; }
      }
      if (!tts) return;
      try {
        if (!voice) pickVoice();
        chunks.forEach((c) => { const u = utter(c); speakU = u; u.onend = u.onerror = () => { if (speakU === u) speakU = null; }; speechSynthesis.speak(u); });
      } catch (e) { /* no voice on this device */ }
    }, 180);
  }
  let speakT = null, speakText = '', speakU = null;


  /* ---------- crash recorder ----------
     While a game is open the app notes where he is. If the tablet's browser kills the page, that note is still there
     on the next start, so Grown-ups can show where it happened. Leaving normally (switching apps, closing) clears it. */
  function markAlive(where) { try { localStorage.setItem('jla.alive', JSON.stringify({ t: Date.now(), where, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null })); } catch (e) {} }
  function markClean() { try { localStorage.removeItem('jla.alive'); } catch (e) {} }
  window.addEventListener('pagehide', markClean);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') markClean(); });
  (function checkLastRun() {
    try {
      const a = JSON.parse(localStorage.getItem('jla.alive') || 'null'); markClean();
      if (a && Date.now() - a.t < 864e5) { const c = load('crashes', []); c.push({ t: a.t, where: a.where, heap: a.heap }); save('crashes', c.slice(-10)); }
    } catch (e) {}
  })();
  window.addEventListener('error', (e) => { try { const c = load('errs', []); c.push({ t: Date.now(), m: String(e.message || e).slice(0, 160), w: screen }); save('errs', c.slice(-10)); } catch (x) {} });

  /* ---------- time limit ---------- */
  function limitSecs() { return (settings.dailyMin + (settings.extra && settings.extra.date === today() ? settings.extra.mins : 0)) * 60; }
  function rollDay() { if (usage.date !== today()) { usage = { date: today(), secs: 0 }; save('usage', usage); } }
  function overLimit() { rollDay(); return usage.secs >= limitSecs(); }
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !(screen === 'game' || screen === 'home' || screen === 'story' || screen === 'shelf' || screen === 'listen' || screen === 'art' || screen === 'draw')) return;
    rollDay(); usage.secs++; if (usage.secs % 5 === 0) save('usage', usage);
  }, 1000);
  document.addEventListener('visibilitychange', () => { save('usage', usage); if (document.visibilityState !== 'visible' && 'speechSynthesis' in window) speechSynthesis.cancel(); });

  /* ---------- log ---------- */
  // Work log: kept in memory and capped, so each tap doesn't re-read and re-write a huge list on the tablet.
  let logCache = null;
  function log(entry) { if (!logCache) logCache = load('log', []); logCache.push(entry); if (logCache.length > 800) logCache = logCache.slice(-800); save('log', logCache); }

  /* ---------- lessons (lesson pack) ---------- */
  function fetchLessons(force) {
    return fetch('lessons.json', { cache: force ? 'no-store' : 'default' }).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then((j) => { const changed = j.version !== lessons.version; lessons = j; save('lessons', j); return changed; });
  }

  /* ---------- screens ---------- */
  function show(name, el) { screen = name; stage.innerHTML = ''; stage.appendChild(el); clearTimeout(speakT); stopClips(); try { if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); } catch (e) {} }

  function boot() {
    const el = $('<div class="screen boot"><div class="avatar big">' + initial() + '</div><h1>' + hiName() + '</h1><button class="kid-btn go huge" id="start" aria-label="Play">' + ART.icon.play + '</button></div>');
    show('boot', el);
    el.querySelector('#start').addEventListener('click', () => {
      try { if (document.documentElement.requestFullscreen && !document.fullscreenElement && !window.matchMedia('(display-mode: fullscreen)').matches) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not allowed */ }
      if (overLimit()) rest(); else { home(); speak(hiName() + ' Pick a picture, or tap the star.'); }
    });
  }

  function areaArt(a) {
    if (a.id === 'letters') return '<div class="tile-art" style="background:' + a.tint + '"><img class="tile-img" src="art/tiles/letters.png" alt=""></div>';
    if (a.id === 'numbers') return '<div class="tile-art" style="background:' + a.tint + '"><img class="tile-img" src="art/tiles/numbers.png" alt=""></div>';
    if (a.id === 'words') return '<div class="tile-art" style="background:' + a.tint + '">' + ART.pic('cat') + '</div>';
    if (a.id === 'puzzles') return '<div class="tile-art" style="background:' + a.tint + '"><img class="tile-img" src="art/tiles/puzzles.png" alt=""></div>';
    if (a.id === 'stories') return '<div class="tile-art" style="background:' + a.tint + '">' + ART.pic('book') + '</div>';
    if (a.id === 'make') return '<div class="tile-art" style="background:' + a.tint + '"><img class="tile-img" src="art/tiles/make.png" alt=""></div>';
    return '<div class="tile-art" style="background:' + a.tint + '">' + ART.face('happy') + '</div>';
  }

  function home() {
    if (overLimit()) { rest(); return; }
    const resume = load('resume', null);
    const el = $('<div class="screen home">' +
      '<div class="home-top"><div class="hello"><div class="avatar">' + initial() + '</div><h1>' + hiName() + '</h1></div>' + grownLockHtml() + '</div>' +
      '<div class="home-row">' + (resume ? '<button class="kid-btn go" id="keep" aria-label="Keep going">' + ART.icon.play + '</button>' : '') + '<button class="kid-btn sun" id="today" aria-label="Today’s games">' + ART.icon.star + '</button></div>' +
      '<div class="tiles"></div></div>');
    const tiles = el.querySelector('.tiles');
    AREAS.forEach((a) => {
      const b = $('<button class="tile">' + areaArt(a) + '<span class="tile-name">' + a.name + '</span></button>');
      b.addEventListener('click', () => (a.id === 'stories' ? shelf() : a.id === 'make' ? artMenu() : areaMenu(a.id)));
      tiles.appendChild(b);
    });
    el.querySelector('#today').addEventListener('click', () => startSet('today'));
    if (resume) el.querySelector('#keep').addEventListener('click', () => runSet(resume));
    wireLock(el);
    show('home', el);
  }

  // Sets no longer stop after a few games: the list grows as he plays, until he goes back or the daily limit is reached.
  function moreGames(areaId, only, k) {
    if (only) return Array(k).fill(only);
    if (areaId === 'today') {
      const order = shuffle(AREAS.filter((a) => a.games.length)); const out = [];
      for (let i = 0; out.length < k; i++) { const a = order[i % order.length]; out.push(a.games[Math.floor(Math.random() * a.games.length)]); }
      return out;
    }
    const a = AREAS.find((x) => x.id === areaId) || AREAS[0];
    const out = []; let pool = [];
    while (out.length < k) { if (!pool.length) pool = shuffle(a.games); out.push(pool.pop()); }
    return out;
  }
  function startSet(areaId, only) { runSet({ area: areaId, only: only || null, list: moreGames(areaId, only, 3), i: 0, results: [] }); }

  // Where the house button on a game goes: up one level.
  function upFrom(set) {
    if (set.area === 'make') return artMenu();
    if (set.area && set.area !== 'today' && AREAS.some((a) => a.id === set.area)) return areaMenu(set.area);
    return home();
  }

  // Picture cards for each game, so he can choose instead of getting a random one.
  const GI = (() => {
    const T = (txt, size, extra) => '<text x="50" y="' + (size > 50 ? 72 : 64) + '" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="' + size + '" ' + (extra || 'fill="#2F6F6A"') + '>' + txt + '</text>';
    const dotted = (txt) => T(txt, 72, 'fill="none" stroke="#2F6F6A" stroke-width="3" stroke-dasharray="5 5"') + '<circle cx="30" cy="22" r="7" fill="#F2C46B"/>';
    const glass = (inner) => '<circle cx="44" cy="44" r="28" fill="#fff" stroke="#2B3B39" stroke-width="5"/>' + inner + '<path d="M64 64 L84 84" stroke="#2B3B39" stroke-width="9" stroke-linecap="round"/>';
    // Looks like the tracing screen: a wide grey letter with a dashed path down the middle and the yellow start dot.
    const traceIcon = (d, x, y) => '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#C9D5D1" stroke-width="16">' + d + '</g><g stroke="#2F6F6A" stroke-width="3.5" stroke-dasharray="5 6">' + d + '</g></g><circle cx="' + x + '" cy="' + y + '" r="8" fill="#F2C46B" stroke="#fff" stroke-width="2"/>';
    const s = (body) => '<svg viewBox="0 0 100 100" aria-hidden="true">' + body + '</svg>';
    return {
      // My name: a child's face over a dotted writing line ("this is me, writing my name").
      myname: s('<circle cx="50" cy="30" r="17" fill="#E9BE96" stroke="#2B3B39" stroke-width="3"/><path d="M33 27 C34 10 66 10 67 27 C60 20 42 20 33 27 Z" fill="#5B4636" stroke="#2B3B39" stroke-width="3" stroke-linejoin="round"/><circle cx="44" cy="31" r="2.4" fill="#2B3B39"/><circle cx="56" cy="31" r="2.4" fill="#2B3B39"/><path d="M44 38 Q50 43 56 38" fill="none" stroke="#2B3B39" stroke-width="2.5" stroke-linecap="round"/>' +
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#C9D5D1" stroke-width="7"><path d="M14 60 H28 M21 60 V80 M38 80 L45 60 L52 80 M41 72 H49 M62 60 L69 70 L76 60 M69 70 V80"/></g><g stroke="#2F6F6A" stroke-width="2.2" stroke-dasharray="2.5 3.5"><path d="M14 60 H28 M21 60 V80 M38 80 L45 60 L52 80 M41 72 H49 M62 60 L69 70 L76 60 M69 70 V80"/></g></g>' +
        '<path d="M10 88 H90" stroke="#2B3B39" stroke-width="3" stroke-linecap="round"/><circle cx="21" cy="60" r="4.5" fill="#F2C46B"/>'),
      trace: s(traceIcon('<path d="M28 84 L50 16 L72 84 M36 60 H64"/>', 28, 84)),
      traceNum: s(traceIcon('<circle cx="50" cy="32" r="16"/><circle cx="50" cy="66" r="19"/>', 50, 16)),
      spy: s(glass('<text x="44" y="57" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="36" fill="#2F6F6A">A</text>')),
      spyNum: s(glass('<text x="44" y="57" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="36" fill="#2F6F6A">8</text>')),
      count: s([[28, 34], [50, 34], [72, 34], [28, 62], [50, 62], [72, 62]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="9" fill="#E08A3C" stroke="#2B3B39" stroke-width="3"/>').join('')),
      color: s('<path d="M20 80 L70 30 L80 40 L30 90 Z" fill="#C9473A" stroke="#2B3B39" stroke-width="4" stroke-linejoin="round"/><path d="M70 30 L78 16 L88 26 L80 40 Z" fill="#F2D27E" stroke="#2B3B39" stroke-width="4" stroke-linejoin="round"/><text x="34" y="44" font-family="Andika, sans-serif" font-weight="700" font-size="30" fill="#2F6F6A">1</text>'),
      hidden: s('<rect x="10" y="14" width="80" height="62" rx="8" fill="#DCEBE8" stroke="#2B3B39" stroke-width="4"/><path d="M10 60 C35 50 60 66 90 56 V76 H10 Z" fill="#A9C77A" stroke="#2B3B39" stroke-width="3"/>' + glass('').replace(/44/g, '58').replace('r="28"', 'r="20"').replace('fill="#fff"', 'fill="#fff" fill-opacity="0.7"').replace('M64 64 L84 84', 'M72 72 L88 88')),
      jigsaw: s('<path d="M14 14 H46 V24 C40 22 36 26 36 30 C36 34 40 38 46 36 V46 H36 C38 40 34 36 30 36 C26 36 22 40 24 46 H14 Z" fill="#F2D27E" stroke="#2B3B39" stroke-width="4" stroke-linejoin="round"/><path d="M50 14 H86 V46 H76 C78 40 74 36 70 36 C66 36 62 40 64 46 H50 V36 C56 38 60 34 60 30 C60 26 56 22 50 24 Z" fill="#9CC6E4" stroke="#2B3B39" stroke-width="4" stroke-linejoin="round"/><path d="M14 50 H24 C22 56 26 60 30 60 C34 60 38 56 36 50 H46 V86 H14 Z" fill="#B7CF8E" stroke="#2B3B39" stroke-width="4" stroke-linejoin="round"/><path d="M50 50 H64 C62 56 66 60 70 60 C74 60 78 56 76 50 H86 V86 H50 Z" fill="#E89AC7" stroke="#2B3B39" stroke-width="4" stroke-linejoin="round" transform="translate(6 6)"/>'),
      diff: s('<rect x="6" y="26" width="40" height="48" rx="6" fill="#DCEBE8" stroke="#2B3B39" stroke-width="4"/><rect x="54" y="26" width="40" height="48" rx="6" fill="#DCEBE8" stroke="#2B3B39" stroke-width="4"/><circle cx="26" cy="50" r="9" fill="#C9473A"/><circle cx="74" cy="50" r="9" fill="#4A6FA5"/>')
    };
  })();

  function areaMenu(areaId) {
    if (overLimit()) { rest(); return; }
    const area = AREAS.find((a) => a.id === areaId); if (!area) { home(); return; }
    const el = $('<div class="screen art-menu area-menu"><div class="bar"><button class="round-btn" id="home" aria-label="Home">' + ART.icon.home + '</button><div></div><div style="width:88px"></div></div>' +
      '<div class="art-choices" style="grid-template-columns:repeat(' + area.games.length + ', minmax(0, 1fr))"></div></div>');
    const box = el.querySelector('.art-choices');
    area.games.forEach((g) => {
      const b = $('<button class="art-choice" style="background:#fff" aria-label="' + esc(GAMES[g].title) + '"><div class="ac-art" style="background:' + area.tint + '">' + (GI[g] || '') + '</div></button>');
      b.addEventListener('click', () => startSet(areaId, g)); box.appendChild(b);
    });
    el.querySelector('#home').addEventListener('click', home);
    show('area', el);
    speak('Pick a game.');
  }

  function runSet(set) {
    nextRoundVoice();
    save('resume', set);
    markAlive('playing ' + (GAMES[set.list[set.i]] ? GAMES[set.list[set.i]].title : set.list[set.i]) + ', round ' + (set.results.length + 1));
    const id = set.list[set.i];
    const game = GAMES[id];
    const el = $('<div class="screen game">' +
      '<div class="bar"><button class="round-btn" id="pause" aria-label="Back">' + ART.icon.home + '</button>' +
      '<div class="dots">' + set.results.slice(-8).map(() => '<i class="done"></i>').join('') + '<i class="now"></i></div>' +
      '<div class="bar-r"><button class="round-btn yellow" id="again" aria-label="Hear it again">' + ART.icon.speaker + '</button><button class="round-btn next faded" id="next" aria-label="Next">' + ART.icon.next + '</button></div></div>' +
      '<div class="game-root"></div><div class="msgline" aria-live="polite"></div></div>');
    show('game', el);
    const root = el.querySelector('.game-root'), line = el.querySelector('.msgline'), next = el.querySelector('#next');
    let lastSay = '', won = false, tries = 0, detail = null; const t0 = Date.now();
    const myProg = prog[id] || (prog[id] = {});
    const ctx = {
      root, lessons: Object.assign({}, lessons, { name: kidName(), nameLetters: kidName().toUpperCase().split('').filter((c) => /[A-Z]/.test(c)) }), settings, prog: myProg,
      saveProg: () => save('prog', prog),
      saveArt: (svgEl) => saveSvgToGallery(svgEl),
      speak,
      say: (t) => { lastSay = t; line.textContent = t; speak(t); },
      msg: (t) => { line.textContent = t; speak(t); },
      miss: () => { tries++; },
      win: (d) => {
        if (won) return; won = true; detail = d || null;
        next.classList.remove('faded'); next.classList.add('ready');
        const t = ctx.winText || 'You did it!'; line.textContent = t; speak(t + ' Tap the arrow.');
      }
    };
    try { game.render(ctx); } catch (e) { line.textContent = 'Oops, this game had a problem. Tap the arrow.'; console.error(e); }
    el.querySelector('#again').addEventListener('click', () => speak(lastSay));
    el.querySelector('#pause').addEventListener('click', () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); upFrom(set); });
    next.addEventListener('click', () => {
      const secs = Math.round((Date.now() - t0) / 1000);
      log({ t: Date.now(), g: id, title: game.title, r: won ? 'done' : 'skipped', tries, secs, d: detail ? Object.values(detail).join(' ') : '' });
      set.results.push({ g: id, ok: won }); if (set.results.length > 20) set.results = set.results.slice(-20);
      set.i++;
      if (set.i >= set.list.length) { set.list = set.list.slice(-3).concat(moreGames(set.area, set.only, 3)); set.i = set.list.length - 3; }
      if (overLimit()) { save('resume', null); rest(); }
      else runSet(set);
    });
  }

  function pauseCard(gameEl) {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    const ov = $('<div class="overlay"><div class="pause-card"><div class="pause-sign">' + ART.icon.pause + '</div><div class="kid-row"><button class="kid-btn go big" id="keep" aria-label="Keep playing">' + ART.icon.play + '</button><button class="kid-btn plain big" id="home" aria-label="Go home">' + ART.icon.home + '</button></div></div></div>');
    gameEl.appendChild(ov);
    ov.querySelector('#keep').addEventListener('click', () => ov.remove());
    ov.querySelector('#home').addEventListener('click', () => home());
    speak('Green button to keep playing. House to go home.');
  }

  function done(set) {
    const wins = set.results.filter((r) => r.ok);
    const canMore = !overLimit();
    const el = $('<div class="screen done"><div class="done-icon">' + ART.icon.check + '</div><h1>All done for now' + (kidName() ? ', ' + esc(kidName()) : '') + '!</h1>' +
      '<div class="done-list">' + set.results.map((r) => { const a = AREAS.find((x) => x.id === GAMES[r.g].area); return '<div class="done-item' + (r.ok ? '' : ' skip') + '">' + areaArt(a) + (r.ok ? '<span class="done-check">' + ART.icon.check + '</span>' : '') + '</div>'; }).join('') + '</div>' +
      '<div class="done-btns">' + (canMore ? '<button class="kid-btn go big" id="more" aria-label="Play more">' + ART.icon.play + '</button>' : '') + '<button class="kid-btn plain big" id="ok" aria-label="Home">' + ART.icon.home + '</button></div></div>');
    show('done', el);
    el.querySelector('#ok').addEventListener('click', () => (overLimit() ? rest() : home()));
    if (canMore) el.querySelector('#more').addEventListener('click', () => startSet(set.area));
    speak('All done! ' + (wins.length ? 'Go show a grown-up what you learned. ' : '') + (canMore ? 'Green button to play more. House to go home.' : 'Tap the house.'));
  }

  function rest() {
    const el = $('<div class="screen rest">' + grownLockHtml() + '<div class="done-icon">' + ART.icon.moon + '</div><h1>Rest time!</h1><p>Great playing today. See you tomorrow.</p></div>');
    wireLock(el);
    show('rest', el);
    speak('Rest time! Great playing today. See you tomorrow.');
  }


  /* ---------- Stories: read-aloud picture books (all stored on the tablet) ---------- */
  let stories = load('stories', null);
  function fetchStories(force) {
    return fetch('stories.json', { cache: force ? 'no-store' : 'default' }).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then((j) => { const changed = !stories || j.version !== stories.version; stories = j; save('stories', j); return changed; });
  }
  const nm = (t) => String(t).replace(/\{name\}/g, kidName() || 'me');
  const BG = { field: ['#DCE8EE', '#C9D7A8'], inside: ['#F3EBDD', '#D9C7A8'], night: ['#2F3B5C', '#4D5E4A'] };
  function placePic(k, x, y, s) { return ART.pic(k).replace('<svg ', '<svg x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" '); }
  function sceneSvg(pg) {
    const bg = BG[pg.bg] || BG.field;
    let h = '<svg class="scene" viewBox="0 0 160 90" role="img" aria-label="Story picture"><rect width="160" height="90" fill="' + bg[0] + '"/><rect y="68" width="160" height="22" fill="' + bg[1] + '"/>';
    if (pg.count) {
      const k = pg.count[0], n = pg.count[1], per = 5, s = 20;
      for (let i = 0; i < n; i++) { const row = Math.floor(i / per), inRow = Math.min(per, n - row * per), col = i % per; const x = 80 - (inRow * 26) / 2 + col * 26 + 3, y = (n > per ? 18 : 32) + row * 28; h += placePic(k, x, y, s); }
    }
    (pg.items || []).forEach((it) => { h += placePic(it[0], it[1], it[2], it[3]); });
    return h + '</svg>';
  }

  function shelf() {
    if (overLimit()) { rest(); return; }
    const list = (stories && stories.stories) || [];
    const el = $('<div class="screen shelf"><div class="bar"><button class="round-btn" id="home" aria-label="Home">' + ART.icon.home + '</button><div class="shelf-title">' + ART.pic('book') + '</div><div style="width:96px"></div></div><div class="shelf-grid"></div></div>');
    const grid = el.querySelector('.shelf-grid');
    if (!list.length) grid.appendChild($('<div class="muted" style="font-size:28px">Stories will appear after the app connects to Wi-Fi once.</div>'));
    list.forEach((st) => {
      const b = $('<button class="cover" style="background:' + (st.tint || '#fff') + '" aria-label="' + esc(nm(st.title)) + '"><div class="cover-art">' + ART.pic(st.cover) + '</div><div class="cover-title">' + esc(nm(st.title)) + '</div></button>');
      b.addEventListener('click', () => playStory(st));
      grid.appendChild(b);
    });
    // Audio books: ones bundled with the app (stories.json "audiobooks") plus ones added on this tablet
    allAudio().then((books) => {
      books.forEach((bk) => {
        const b = $('<button class="cover audio" style="background:' + (bk.tint || '#E6E3F0') + '" aria-label="' + esc(bk.title) + '"><div class="cover-art">' + coverHtml(bk) + '</div><span class="cover-badge">' + ART.icon.headphones + '</span><div class="cover-title">' + esc(bk.title) + '</div></button>');
        b.addEventListener('click', () => listen(bk));
        grid.appendChild(b);
      });
    });
    el.querySelector('#home').addEventListener('click', home);
    show('shelf', el);
    speak('Pick a story!');
  }

  /* ---------- Audio books: stored on the tablet (IndexedDB), play offline ---------- */
  function idb() {
    return new Promise((res, rej) => { if (!window.indexedDB) { rej(new Error('no indexedDB')); return; } const r = indexedDB.open('jla-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  function idbDo(mode, fn) { return idb().then((db) => new Promise((res, rej) => { const tx = db.transaction('books', mode), st = tx.objectStore('books'); const q = fn(st); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); })); }
  const localAudio = () => idbDo('readonly', (st) => st.getAll()).then((a) => (a || []).sort((x, y) => x.added - y.added)).catch(() => []);
  function allAudio() { const bundled = ((stories && stories.audiobooks) || []).map((b) => Object.assign({ bundled: true }, b)); return localAudio().then((loc) => bundled.concat(loc)); }
  const COVER_PICS = ['moon', 'star', 'book', 'turtle', 'rabbit', 'hen', 'tree', 'sun', 'bee', 'fish'];
  const urls = [];
  const blobUrl = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
  function coverHtml(bk) {
    if (bk.coverBlob) return '<img class="cover-img" alt="" src="' + blobUrl(bk.coverBlob) + '">';
    if (bk.cover && /\./.test(bk.cover)) return '<img class="cover-img" alt="" src="' + esc(bk.cover) + '">';
    let h = 0; for (const ch of String(bk.title)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return ART.pic(bk.coverPic || COVER_PICS[h % COVER_PICS.length]);
  }
  // Ask the offline copy to also keep bundled audio files (they can be large, so this happens in the background)
  function cacheBundledAudio() {
    if (!('caches' in window) || !stories || !stories.audiobooks) return;
    const files = []; stories.audiobooks.forEach((b) => { if (b.src) files.push(b.src); if (b.cover && /\./.test(b.cover)) files.push(b.cover); });
    caches.keys().then((ks) => { const k = ks.filter((x) => x.indexOf('jla-') === 0).pop(); if (!k) return; caches.open(k).then((c) => files.forEach((f) => c.match(f).then((hit) => { if (!hit) c.add(f).catch(() => {}); }))); }).catch(() => {});
  }

  function listen(bk) {
    const src = bk.audioBlob ? blobUrl(bk.audioBlob) : bk.src;
    const audio = new Audio(src); audio.preload = 'auto';
    const t0 = Date.now(); let ended = false;
    const el = $('<div class="screen listen">' +
      '<div class="bar"><button class="round-btn" id="home" aria-label="Home">' + ART.icon.home + '</button><div></div><button class="round-btn" id="shelf" aria-label="All stories">' + ART.pic('book') + '</button></div>' +
      '<div class="listen-body"><div class="listen-cover card">' + coverHtml(bk) + '</div>' +
      '<div class="listen-ctl"><button class="kid-btn go big" id="pp" aria-label="Play or pause"></button><button class="kid-btn plain" id="restart" aria-label="Start again">' + ART.icon.restart + '</button></div></div>' +
      '<div class="timeline" id="tl" aria-label="Story timeline"><div class="tl-fill"></div><div class="tl-knob"></div></div></div>');
    show('listen', el);
    const pp = el.querySelector('#pp'), tl = el.querySelector('#tl'), fill = el.querySelector('.tl-fill'), knob = el.querySelector('.tl-knob');
    const setPP = () => { pp.innerHTML = audio.paused ? ART.icon.play : ART.icon.pause; pp.classList.toggle('sun', !audio.paused); pp.classList.toggle('go', audio.paused); };
    const draw = () => { const f = audio.duration ? Math.min(1, audio.currentTime / audio.duration) : 0; fill.style.width = (f * 100) + '%'; knob.style.left = (f * 100) + '%'; };
    audio.addEventListener('timeupdate', draw); audio.addEventListener('play', setPP); audio.addEventListener('pause', setPP);
    audio.addEventListener('ended', () => { ended = true; setPP(); speak('The end!'); });
    audio.addEventListener('error', () => { el.querySelector('.listen-cover').insertAdjacentHTML('beforeend', '<div class="muted listen-err">This audio file can\u2019t be played on this tablet.</div>'); });
    pp.addEventListener('click', () => { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); });
    el.querySelector('#restart').addEventListener('click', () => { audio.currentTime = 0; audio.play().catch(() => {}); });
    let drag = false;
    const seek = (e) => { const r = tl.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); if (audio.duration) { audio.currentTime = f * audio.duration; draw(); } };
    tl.addEventListener('pointerdown', (e) => { drag = true; tl.setPointerCapture(e.pointerId); seek(e); });
    tl.addEventListener('pointermove', (e) => { if (drag) seek(e); });
    tl.addEventListener('pointerup', () => { drag = false; }); tl.addEventListener('pointercancel', () => { drag = false; });
    const leave = (next) => () => { audio.pause(); log({ t: Date.now(), g: 'listen', title: 'Listened: ' + bk.title, r: ended ? 'done' : 'stopped', tries: 0, secs: Math.round((Date.now() - t0) / 1000), d: '' }); urls.splice(0).forEach((u) => URL.revokeObjectURL(u)); if (overLimit()) rest(); else next(); };
    el.querySelector('#home').addEventListener('click', leave(home));
    el.querySelector('#shelf').addEventListener('click', leave(shelf));
    setPP(); audio.play().catch(() => {}); // starts right away; if the tablet blocks it, he taps the big green play
  }

  // Grown-ups page: add an MP3 (and an optional cover photo) from this tablet, or remove one
  function audioManager(note) {
    const el = $('<div class="screen grown">' +
      '<div class="g-top"><div><h1>Audio books</h1><div class="sub">Saved on this tablet; they play with no internet. They appear on the Stories shelf with a headphones badge.</div></div><button class="g-btn primary" id="back">Back to Grown-ups</button></div>' +
      (note ? '<div class="g-note">' + esc(note) + '</div>' : '') +
      '<div class="g-grid"><section class="g-card"><h2>Add an audio book</h2>' +
      '<label class="g-field">1. Audio file (MP3 or M4A)<input type="file" id="f-audio" accept="audio/*,.mp3,.m4a"></label>' +
      '<label class="g-field">2. Title<input type="text" id="f-title" placeholder="e.g. Bear Snores On, read by Mom"></label>' +
      '<label class="g-field">3. Cover picture (optional: a photo of the book cover)<input type="file" id="f-cover" accept="image/*"></label>' +
      '<div class="g-btns"><button class="g-btn primary" id="save">Save to this tablet</button></div>' +
      '<div class="sub">Tip: to get an MP3 onto the tablet, email it to yourself and download the attachment, save it from Google Drive or Amazon Photos, or copy it over with a USB cable.</div></section>' +
      '<section class="g-card"><h2>On this tablet</h2><div id="a-list" class="a-list"><div class="muted">Loading\u2026</div></div><div class="sub" id="a-space"></div></section></div></div>');
    show('grown', el);
    el.querySelector('#back').addEventListener('click', () => grownups());
    const listEl = el.querySelector('#a-list');
    localAudio().then((books) => {
      listEl.innerHTML = books.length ? '' : '<div class="muted">None yet.</div>';
      books.forEach((bk) => {
        const row = $('<div class="a-row"><div class="a-cov">' + coverHtml(bk) + '</div><div class="a-t">' + esc(bk.title) + '<div class="muted">' + (bk.audioBlob ? Math.round(bk.audioBlob.size / 1e5) / 10 + ' MB' : '') + '</div></div><button class="g-btn">Remove</button></div>');
        const del = row.querySelector('button');
        del.addEventListener('click', () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Tap again to remove'; del.classList.add('warn'); return; } idbDo('readwrite', (st) => st.delete(bk.id)).then(() => audioManager('Removed \u201c' + bk.title + '\u201d.')); });
        listEl.appendChild(row);
      });
    });
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { el.querySelector('#a-space').textContent = 'Space used by the app: ' + Math.round((e.usage || 0) / 1e6) + ' MB of about ' + Math.round((e.quota || 0) / 1e9) + ' GB available.'; }).catch(() => {});
    el.querySelector('#save').addEventListener('click', () => {
      const fa = el.querySelector('#f-audio').files[0], fc = el.querySelector('#f-cover').files[0];
      let title = el.querySelector('#f-title').value.trim();
      if (!fa) { audioManager('Pick an audio file first.'); return; }
      if (!title) title = fa.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      const bk = { id: 'a' + Date.now(), title, audioBlob: fa, coverBlob: fc || null, added: Date.now() };
      idbDo('readwrite', (st) => st.put(bk)).then(() => audioManager('Saved \u201c' + title + '\u201d. It\u2019s on the Stories shelf now.')).catch((e) => audioManager('Couldn\u2019t save it (' + (e && e.name === 'QuotaExceededError' ? 'the tablet is out of space' : 'storage error') + ').'));
    });
  }


  function playStory(st) {
    const pages = st.pages.concat([{ end: true }]);
    let i = 0, playing = true, timer = null, guard = null, reachedEnd = false; const t0 = Date.now();
    const el = $('<div class="screen story">' +
      '<div class="bar"><button class="round-btn" id="home" aria-label="Home">' + ART.icon.home + '</button><div class="dots"></div>' +
      '<div class="bar-r"><button class="round-btn" id="shelf" aria-label="All stories">' + ART.pic('book') + '</button><button class="round-btn next" id="pp" aria-label="Play or pause"></button></div></div>' +
      '<div class="story-body"><div class="card story-stage"></div><div class="story-side"><button class="kid-btn go big" id="fwd" aria-label="Next page">' + ART.icon.next + '</button><button class="kid-btn plain" id="back" aria-label="Page back">' + ART.icon.next + '</button></div></div>' +
      '<div class="story-text" aria-live="polite"></div></div>');
    show('story', el);
    const stage = el.querySelector('.story-stage'), textEl = el.querySelector('.story-text'), dots = el.querySelector('.dots'), pp = el.querySelector('#pp');
    const stopTalk = () => { clearTimeout(timer); clearTimeout(guard); if ('speechSynthesis' in window) speechSynthesis.cancel(); };
    function setPP() { pp.innerHTML = playing ? ART.icon.pause : ART.icon.play; pp.classList.toggle('paused', !playing); }
    function finish() {
      reachedEnd = true; stopTalk(); playing = false; setPP();
      stage.innerHTML = '<div class="the-end"><div class="end-check">' + ART.icon.check + '</div><div class="kid-row"><button class="kid-btn go big" id="again" aria-label="Read it again">' + ART.icon.restart + '</button><button class="kid-btn sun big" id="more" aria-label="Pick another story">' + ART.pic('book') + '</button></div></div>';
      textEl.textContent = 'The End';
      stage.querySelector('#again').addEventListener('click', () => { i = 0; playing = true; setPP(); render(); });
      stage.querySelector('#more').addEventListener('click', leave(shelf));
      speak('The end! Read it again, or pick another story.');
    }
    function render() {
      stopTalk();
      dots.innerHTML = st.pages.map((_, k) => '<i class="' + (k < i ? 'done' : k === i ? 'now' : '') + '"></i>').join('');
      if (pages[i].end) { finish(); return; }
      const pg = pages[i], text = nm(pg.text);
      stage.innerHTML = sceneSvg(pg);
      const words = text.split(' ');
      textEl.innerHTML = words.map((w) => '<span>' + esc(w) + '</span>').join(' ');
      el.querySelector('#back').style.visibility = i === 0 ? 'hidden' : 'visible';
      if (playing) read(text, words.length);
    }
    function read(text, nWords) {
      const spans = textEl.querySelectorAll('span');
      const advance = () => { clearTimeout(guard); if (!playing) return; timer = setTimeout(() => { i++; render(); }, 1400); };
      const est = 1200 + nWords * 420;
      if (!settings.sound || !('speechSynthesis' in window) || !speechSynthesis.getVoices().length) { guard = setTimeout(advance, est); return; }
      try {
        const u = new SpeechSynthesisUtterance(text.replace(/[“”"]/g, ''));
        u.rate = 0.85; u.pitch = 1.05; if (voice) u.voice = voice;
        const starts = []; let pos = 0; text.split(' ').forEach((w) => { starts.push(pos); pos += w.length + 1; });
        u.onboundary = (e) => { if (e.name && e.name !== 'word') return; let k = 0; while (k + 1 < starts.length && starts[k + 1] <= e.charIndex) k++; spans.forEach((s, j) => s.classList.toggle('on', j === k)); };
        u.onend = () => { spans.forEach((s) => s.classList.remove('on')); advance(); };
        speechSynthesis.speak(u);
        guard = setTimeout(advance, est * 1.7); // in case the voice never reports that it finished
      } catch (e) { guard = setTimeout(advance, est); }
    }
    function leave(next) { return () => { stopTalk(); log({ t: Date.now(), g: 'story', title: 'Story: ' + nm(st.title), r: reachedEnd ? 'done' : 'stopped', tries: 0, secs: Math.round((Date.now() - t0) / 1000), d: reachedEnd ? '' : 'page ' + (i + 1) }); if (overLimit()) rest(); else next(); }; }
    pp.addEventListener('click', () => { if (reachedEnd) return; playing = !playing; setPP(); if (playing) render(); else stopTalk(); });
    el.querySelector('#fwd').addEventListener('click', () => { if (i < pages.length - 1) { i++; render(); } });
    el.querySelector('#back').addEventListener('click', () => { if (i > 0) { i--; render(); } });
    el.querySelector('#home').addEventListener('click', leave(home));
    el.querySelector('#shelf').addEventListener('click', leave(shelf));
    setPP(); render();
  }

  /* ---------- does this browser keep saved data? (grown-ups) ---------- */
  function storageStatus() {
    let ok = true; try { localStorage.setItem('jla.__t', '1'); ok = localStorage.getItem('jla.__t') === '1'; localStorage.removeItem('jla.__t'); } catch (e) { ok = false; }
    const pers = navigator.storage && navigator.storage.persisted ? navigator.storage.persisted().catch(() => null) : Promise.resolve(null);
    return pers.then((kept) => {
      if (!ok || !lsOK) return { ok: false, text: 'Saving is blocked in this browser: settings, drawings and the log won\u2019t be kept. Allow cookies / site data for this site.' };
      if (restoredFromBackup) return { ok: false, text: 'Settings were wiped by the browser and restored from the backup copy. Allow cookies / site data so this stops happening.' };
      return { ok: true, text: 'Saving works \u2713' + (kept ? ' (kept permanently)' : ' (the browser may clear it if storage runs low)') };
    });
  }

  /* ---------- offline check (grown-ups) ---------- */
  const OFFLINE_FILES = ['index.html', 'style.css', 'art.js', 'cbn.js', 'games.js', 'pages.js', 'app.js', 'lessons.json', 'stories.json', 'art/pages/firetruck.png', 'art/pages/dumptruck.png', 'art/pages/starhero.png', 'art/pages/garbage.png', 'art/pages/mixer.png', 'art/pages/tractor.png', 'art/pages/digger.png', 'art/pages/tow.png', 'art/tiles/make.png', 'art/tiles/letters.png', 'art/tiles/numbers.png', 'art/tiles/puzzles.png', 'art/pages/whale.png', 'art/pages/space.png', 'art/scenes/park.jpg', 'art/pages/octopus.png', 'art/pages/seaturtle.png', 'art/pages/basketball.png', 'art/pages/baseball.png', 'art/pages/racecar.png', 'art/scenes/farm.jpg', 'art/scenes/beach.jpg', 'art/pages/crab.png', 'art/pages/jet.png', 'art/pages/schoolbus.png', 'art/pages/icecream.png', 'art/pages/police.png', 'art/scenes/town.jpg', 'art/scenes/space.jpg', 'art/pages/pickup.png', 'art/pages/monster.png', 'art/pages/hearthero.png', 'art/pages/flyhero.png', 'art/pages/herodog.png', 'art/pages/robothero.png', 'art/pages/herocity.png'];
  function offlineStatus() {
    if (!('caches' in window) || !navigator.serviceWorker) return Promise.resolve(null);
    return caches.keys().then((ks) => { const k = ks.filter((x) => x.indexOf('jla-') === 0).pop(); if (!k) return { ok: false, have: 0 }; return caches.open(k).then((c) => Promise.all(OFFLINE_FILES.map((f) => c.match(f, { ignoreSearch: true })))).then((r) => ({ ok: r.every(Boolean), have: r.filter(Boolean).length })); }).catch(() => null);
  }

  /* ---------- Art: free drawing, color a picture, color by number/letter, one shared gallery ---------- */
  const DI = {
    gallery: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    eraser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M3 16l9-9 7 7-6 6H7z" fill="#F4C9D2"/><path d="M8 11l7 7"/><path d="M7 20h13" stroke-linecap="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5"/><path d="M4 18v2h16v-2"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    crayon: '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="10" y="14" width="80" height="72" rx="8" fill="#FFFFFF" stroke="#C9D5D1" stroke-width="4"/><path d="M22 66 C34 34 46 72 58 40 S76 52 80 30" fill="none" stroke="#C9473A" stroke-width="7" stroke-linecap="round"/><path d="M60 78 L88 50 L94 56 L66 84 Z" fill="#4A6FA5"/><path d="M60 78 L54 88 L66 84 Z" fill="#E9C99A"/></svg>',
    outline: '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="10" y="14" width="80" height="72" rx="8" fill="#FFFFFF" stroke="#C9D5D1" stroke-width="4"/><g fill="none" stroke="#2B3B39" stroke-width="3"><ellipse cx="40" cy="55" rx="14" ry="20"/><ellipse cx="60" cy="55" rx="14" ry="20"/><ellipse cx="50" cy="55" rx="12" ry="22"/><path d="M50 33 C52 28 55 26 58 25"/></g><path d="M38 50 C42 46 46 60 50 54" stroke="#E08A3C" stroke-width="6" fill="none" stroke-linecap="round"/></svg>',
    bynum: '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="10" y="14" width="80" height="72" rx="8" fill="#FFFFFF" stroke="#C9D5D1" stroke-width="4"/><circle cx="34" cy="40" r="13" fill="#E08A3C"/><circle cx="66" cy="40" r="13" fill="#7E9A4F"/><circle cx="50" cy="66" r="13" fill="#4A6FA5"/><g font-family="Andika, sans-serif" font-weight="700" font-size="15" fill="#fff" text-anchor="middle"><text x="34" y="45">1</text><text x="66" y="45">2</text><text x="50" y="71">3</text></g></svg>'
  };
  const DCOLORS = ['#1F3B39', '#C9473A', '#E08A3C', '#F2C94C', '#6FAE4A', '#2F8F83', '#4A6FA5', '#8A6FB0', '#E89AC7', '#8A5A33'];
  const DSIZES = [10, 24, 48];
  const DW = 1600, DH = 1120;
  const OS = 'fill="none" stroke="#2B3B39" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"';
  const DTPL = {
    pumpkin: '<path ' + OS + ' d="M790 320 C800 250 840 220 880 210"/><path ' + OS + ' d="M830 260 C900 200 980 230 990 260 C930 290 870 290 830 260 Z"/><ellipse ' + OS + ' cx="620" cy="650" rx="230" ry="300"/><ellipse ' + OS + ' cx="980" cy="650" rx="230" ry="300"/><ellipse ' + OS + ' cx="800" cy="650" rx="190" ry="320"/>',
    house: '<path ' + OS + ' d="M420 520 L800 200 L1180 520"/><rect ' + OS + ' x="480" y="510" width="640" height="460"/><rect ' + OS + ' x="730" y="720" width="140" height="250"/><rect ' + OS + ' x="540" y="600" width="130" height="120"/><rect ' + OS + ' x="930" y="600" width="130" height="120"/><circle ' + OS + ' cx="1350" cy="220" r="100"/><path ' + OS + ' d="M100 975 H1500"/>',
    fish: '<path ' + OS + ' d="M300 560 C480 300 900 300 1080 560 C900 820 480 820 300 560 Z"/><path ' + OS + ' d="M1080 560 L1340 380 V740 Z"/><circle ' + OS + ' cx="500" cy="520" r="34"/><path ' + OS + ' d="M700 400 C740 480 740 640 700 720"/><circle ' + OS + ' cx="260" cy="300" r="40"/><circle ' + OS + ' cx="200" cy="180" r="26"/><path ' + OS + ' d="M100 1000 C300 940 500 1060 700 1000 S1100 940 1500 1000"/>',
    star: '<path ' + OS + ' d="M800 120 L910 430 L1240 440 L980 640 L1070 960 L800 770 L530 960 L620 640 L360 440 L690 430 Z"/><path ' + OS + ' d="M250 160 L280 245 L370 248 L300 300 L325 385 L250 335 L175 385 L200 300 L130 248 L220 245 Z"/><path ' + OS + ' d="M1350 700 L1380 785 L1470 788 L1400 840 L1425 925 L1350 875 L1275 925 L1300 840 L1230 788 L1320 785 Z"/>',
    car: '<path ' + OS + ' d="M240 720 L340 520 C360 480 400 460 440 460 H1020 C1070 460 1110 480 1140 520 L1280 680 H1340 C1370 680 1390 700 1390 730 V820 H220 V760 Z"/><path ' + OS + ' d="M420 540 H700 V680 H360 Z M760 540 H1000 L1120 680 H760 Z"/><circle ' + OS + ' cx="460" cy="840" r="110"/><circle ' + OS + ' cx="1110" cy="840" r="110"/><path ' + OS + ' d="M80 980 H1520"/>',
    turkey: '<ellipse ' + OS + ' cx="560" cy="420" rx="90" ry="220" transform="rotate(-50 560 420)"/><ellipse ' + OS + ' cx="700" cy="320" rx="90" ry="220" transform="rotate(-20 700 320)"/><ellipse ' + OS + ' cx="900" cy="320" rx="90" ry="220" transform="rotate(20 900 320)"/><ellipse ' + OS + ' cx="1040" cy="420" rx="90" ry="220" transform="rotate(50 1040 420)"/><ellipse ' + OS + ' cx="800" cy="740" rx="230" ry="250"/><circle ' + OS + ' cx="800" cy="450" r="130"/><path ' + OS + ' d="M765 470 L835 470 L800 540 Z"/><circle cx="755" cy="420" r="18" fill="#2B3B39"/><circle cx="845" cy="420" r="18" fill="#2B3B39"/><path ' + OS + ' d="M720 985 V1060 M880 985 V1060 M680 1060 H760 M840 1060 H920"/>'
  };
  // All coloring pages: trucks and superheroes from pages.js, plus the original set
  const PG = (window.PAGES || { trucks: {}, heroes: {} });
  const PAGE_GROUPS = { trucks: PG.trucks || {}, heroes: PG.heroes || {}, more: DTPL };
  // AI-drawn coloring pages (Hugging Face, Qwen-Image), black outlines on a see-through background. They replace the
  // hand-drawn page of the same name; the outline sits on top while he colors and is merged in when the picture saves.
  const AI_PAGES = {
    firetruck: { src: 'art/pages/firetruck.png', w: 1100, h: 777 },
    dumptruck: { src: 'art/pages/dumptruck.png', w: 1092, h: 696 },
    starhero: { src: 'art/pages/starhero.png', w: 643, h: 762 },
    garbage: { src: 'art/pages/garbage.png', w: 1200, h: 682 },
    mixer: { src: 'art/pages/mixer.png', w: 1200, h: 797 },
    tractor: { src: 'art/pages/tractor.png', w: 1200, h: 984 },
    digger: { src: 'art/pages/digger.png', w: 1200, h: 952 },
    tow: { src: 'art/pages/tow.png', w: 1200, h: 828 },
    whale: { src: 'art/pages/whale.png', w: 1200, h: 760 },
    space: { src: 'art/pages/space.png', w: 1200, h: 779 },
    octopus: { src: 'art/pages/octopus.png', w: 1200, h: 1107 },
    seaturtle: { src: 'art/pages/seaturtle.png', w: 1200, h: 576 },
    basketball: { src: 'art/pages/basketball.png', w: 1200, h: 793 },
    baseball: { src: 'art/pages/baseball.png', w: 1200, h: 779 },
    racecar: { src: 'art/pages/racecar.png', w: 1200, h: 595 },
    crab: { src: 'art/pages/crab.png', w: 1200, h: 763 },
    jet: { src: 'art/pages/jet.png', w: 1200, h: 770 },
    schoolbus: { src: 'art/pages/schoolbus.png', w: 1200, h: 690 },
    icecream: { src: 'art/pages/icecream.png', w: 1200, h: 879 },
    police: { src: 'art/pages/police.png', w: 1200, h: 715 },
    pickup: { src: 'art/pages/pickup.png', w: 1200, h: 606 },
    monster: { src: 'art/pages/monster.png', w: 1200, h: 1068 },
    hearthero: { src: 'art/pages/hearthero.png', w: 1200, h: 1744 },
    flyhero: { src: 'art/pages/flyhero.png', w: 1200, h: 731 },
    herodog: { src: 'art/pages/herodog.png', w: 1200, h: 1300 },
    robothero: { src: 'art/pages/robothero.png', w: 1200, h: 1399 },
    herocity: { src: 'art/pages/herocity.png', w: 1200, h: 778 }
  };
  const aiRect = (p) => { const s = Math.min(DW * 0.94 / p.w, DH * 0.94 / p.h), w = p.w * s, h = p.h * s; return [(DW - w) / 2, (DH - h) / 2, w, h]; };
  Object.keys(AI_PAGES).forEach((k) => {
    const p = AI_PAGES[k], r = aiRect(p), img = '<image href="' + p.src + '" x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '"/>';
    ['trucks', 'heroes'].forEach((g) => { if (PAGE_GROUPS[g][k] !== undefined) PAGE_GROUPS[g][k] = img; });
  });
  const ALL_TPL = Object.assign({}, DTPL, PG.trucks || {}, PG.heroes || {}, PG.mix || {});
  Object.keys(AI_PAGES).forEach((k) => { const p = AI_PAGES[k], r = aiRect(p); ALL_TPL[k] = '<image href="' + p.src + '" x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '"/>'; });
  const tplSvg = (k, cls) => '<svg viewBox="0 0 ' + DW + ' ' + DH + '" class="' + (cls || 'dr-outline') + '" aria-hidden="true">' + (ALL_TPL[k] || '') + '</svg>';
  function artDB() { return new Promise((res, rej) => { if (!window.indexedDB) { rej(new Error('no indexedDB')); return; } const r = indexedDB.open('kiwi-play-drawing', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  function artOp(mode, fn) { return artDB().then((d) => new Promise((res, rej) => { const tx = d.transaction('pics', mode); const q = fn(tx.objectStore('pics')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); })); }
  const allArt = () => artOp('readonly', (s) => s.getAll()).then((a) => (a || []).sort((x, y) => y.updated - x.updated)).catch(() => []);
  const artUrls = []; const artUrl = (b) => { const u = URL.createObjectURL(b); artUrls.push(u); return u; };
  const freeArtUrls = () => artUrls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  // A finished color-by-number picture goes into the same gallery (as a picture he can keep coloring)
  function saveSvgToGallery(svgEl) {
    try {
      const clone = svgEl.cloneNode(true); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', DW); clone.setAttribute('height', DH); clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const im = new Image();
      im.onload = () => { const c = document.createElement('canvas'); c.width = DW; c.height = DH; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, DW, DH); x.drawImage(im, 0, 0, DW, DH); c.toBlob((b) => { if (b) artOp('readwrite', (s) => s.put({ id: 'p' + Date.now(), template: null, png: b, updated: Date.now(), kind: 'bynumber' })).catch(() => {}); }, 'image/png'); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
    } catch (e) { /* the picture just isn't saved */ }
  }

  function artMenu() {
    if (overLimit()) { rest(); return; }
    freeArtUrls();
    const el = $('<div class="screen art-menu"><div class="bar"><button class="round-btn" id="home" aria-label="Home">' + ART.icon.home + '</button><div></div><button class="round-btn" id="gal" aria-label="My pictures">' + DI.gallery + '</button></div>' +
      '<div class="art-choices"><button class="art-choice" id="free" aria-label="Draw">' + DI.crayon + '</button><button class="art-choice" id="outline" aria-label="Color a picture">' + DI.outline + '</button><button class="art-choice" id="bynum" aria-label="Color by number">' + DI.bynum + '</button></div></div>');
    show('art', el);
    el.querySelector('#home').addEventListener('click', home);
    el.querySelector('#gal').addEventListener('click', () => artGallery());
    el.querySelector('#free').addEventListener('click', () => studio(null));
    el.querySelector('#outline').addEventListener('click', () => tplPicker(el));
    el.querySelector('#bynum').addEventListener('click', () => startSet('make', 'color'));
    speak('Draw, color a picture, or color by number?');
  }

  let dColor = DCOLORS[1], dSize = DSIZES[1], dErase = false;
  function studio(pic) {
    freeArtUrls();
    const cur = pic || { id: 'p' + Date.now(), template: null, png: null, updated: Date.now() };
    // house top-left and pictures top-right, in the same spots as every other screen (parent, Dec 31)
    const el = $('<div class="screen dr"><div class="bar"><button class="round-btn" id="home" aria-label="Back">' + ART.icon.home + '</button><div></div><button class="round-btn" id="gal" aria-label="My pictures">' + DI.gallery + '</button></div><div class="dr-body">' +
      '<div class="dr-paperbox"><div class="dr-paper"><canvas width="' + DW + '" height="' + DH + '"></canvas>' + (cur.template ? tplSvg(cur.template) : '') + '</div></div>' +
      '<div class="dr-tools">' +
      '<div class="dr-colors"></div>' +
      '<div class="dr-row"><div class="dr-sizes"></div><button class="kid-btn go" id="new" aria-label="New page">' + DI.plus + '</button></div>' +
      '<div class="dr-row"><button class="kid-btn plain" id="eraser" aria-label="Eraser">' + DI.eraser + '</button><button class="kid-btn plain" id="undo" aria-label="Undo">' + DI.undo + '</button></div></div></div></div>');
    show('draw', el);
    const cv = el.querySelector('canvas'), cx = cv.getContext('2d');
    let base = null; const strokes = []; let live = null, dirty = false, saveT = null;
    function paint(s) {
      cx.strokeStyle = s.erase ? '#FFFFFF' : s.color; cx.fillStyle = cx.strokeStyle; cx.lineWidth = s.size; cx.lineCap = 'round'; cx.lineJoin = 'round';
      const p = s.pts;
      if (p.length === 1) { cx.beginPath(); cx.arc(p[0][0], p[0][1], s.size / 2, 0, Math.PI * 2); cx.fill(); return; }
      cx.beginPath(); cx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) cx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      cx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); cx.stroke();
    }
    function redraw() { cx.fillStyle = '#FFFFFF'; cx.fillRect(0, 0, DW, DH); if (base) cx.drawImage(base, 0, 0, DW, DH); strokes.forEach(paint); }
    if (cur.png) { const im = new Image(); im.onload = () => { base = im; redraw(); }; im.src = artUrl(cur.png); } else redraw();
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * DW / r.width, (e.clientY - r.top) * DH / r.height]; };
    cv.addEventListener('pointerdown', (e) => {
      if (isPalm(e)) return;
      if (live) {
        // A resting hand often lands first. If the first touch has barely moved and the new one is higher up, the new one is the finger.
        if (live.pts.length < 8 && pt(e)[1] < live.pts[0][1] - 40) { live = null; redraw(); } else return;
      }
      try { cv.setPointerCapture(e.pointerId); } catch (err) {} live = { id: e.pointerId, color: dColor, size: dErase ? dSize * 2 : dSize, erase: dErase, pts: [pt(e)] }; paint(live);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!live || e.pointerId !== live.id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; const start = live.pts.length - 1;
      evs.forEach((ev) => live.pts.push(pt(ev)));
      const p = live.pts; cx.strokeStyle = live.erase ? '#FFFFFF' : live.color; cx.lineWidth = live.size; cx.lineCap = 'round'; cx.lineJoin = 'round';
      cx.beginPath(); cx.moveTo(p[start][0], p[start][1]); for (let i = start + 1; i < p.length; i++) cx.lineTo(p[i][0], p[i][1]); cx.stroke();
    });
    const end = (e) => { if (!live || e.pointerId !== live.id) return; strokes.push(live); live = null; redraw(); dirty = true; clearTimeout(saveT); saveT = setTimeout(saveNow, 800); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    function saveNow() {
      if (!dirty) return Promise.resolve(); dirty = false;
      return new Promise((res) => {
        const out = document.createElement('canvas'); out.width = DW; out.height = DH; const o = out.getContext('2d'); o.drawImage(cv, 0, 0);
        const finish = () => out.toBlob((b) => { cur.png = b; cur.updated = Date.now(); artOp('readwrite', (s) => s.put(cur)).then(res, res); }, 'image/png');
        if (!cur.template) { finish(); return; }
        const ai = AI_PAGES[cur.template];
        const im = new Image(); im.onload = () => { if (ai) { const r = aiRect(ai); o.drawImage(im, r[0], r[1], r[2], r[3]); } else o.drawImage(im, 0, 0, DW, DH); finish(); }; im.onerror = finish;
        im.src = ai ? ai.src : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + DW + ' ' + DH + '">' + (ALL_TPL[cur.template] || '') + '</svg>');
      });
    }
    const colorsEl = el.querySelector('.dr-colors'), sizesEl = el.querySelector('.dr-sizes'), er = el.querySelector('#eraser');
    const refresh = () => { colorsEl.querySelectorAll('.dr-color').forEach((b) => b.classList.toggle('on', !dErase && b.dataset.c === dColor));  er.classList.toggle('on', dErase); };
    DCOLORS.forEach((c) => { const b = $('<button class="dr-color" aria-label="Color" data-c="' + c + '" style="background:' + c + '"></button>'); b.addEventListener('click', () => { dColor = c; dErase = false; refresh(); }); colorsEl.appendChild(b); });
    // One brush button: each tap steps small → medium → big, and the dot shows the size (saves room for the paper).
    const sizeBtn = $('<button class="dr-size on" aria-label="Brush size"><i></i></button>');
    const showSize = () => { const d = dSize * 0.55 + 6; sizeBtn.dataset.s = dSize; sizeBtn.querySelector('i').style.cssText = 'width:' + d + 'px;height:' + d + 'px'; };
    sizeBtn.addEventListener('click', () => { dSize = DSIZES[(DSIZES.indexOf(dSize) + 1) % DSIZES.length]; showSize(); refresh(); });
    showSize(); sizesEl.appendChild(sizeBtn);
    er.addEventListener('click', () => { dErase = !dErase; refresh(); });
    el.querySelector('#undo').addEventListener('click', () => { if (strokes.length) { strokes.pop(); redraw(); dirty = true; clearTimeout(saveT); saveT = setTimeout(saveNow, 800); } });
    const leave = (next) => () => { clearTimeout(saveT); document.onvisibilitychange = null; saveNow().then(() => { log({ t: Date.now(), g: 'draw', title: cur.png || strokes.length ? 'Drawing' : 'Drawing (empty)', r: 'done', tries: 0, secs: 0, d: '' }); next(); }); };
    el.querySelector('#home').addEventListener('click', leave(artMenu));
    el.querySelector('#gal').addEventListener('click', leave(artGallery));
    el.querySelector('#new').addEventListener('click', () => { clearTimeout(saveT); saveNow().then(() => tplPicker(el)); });
    document.onvisibilitychange = () => { if (document.visibilityState !== 'visible') { clearTimeout(saveT); saveNow(); } };
    refresh();
  }

  let pickerTab = 'trucks';
  function tplPicker(el) {
    const ov = $('<div class="overlay"><div class="dr-picker2"><div class="dr-tabs"></div><div class="dr-pgrid"></div></div></div>');
    const tabs = ov.querySelector('.dr-tabs'), grid = ov.querySelector('.dr-pgrid');
    const fill = () => {
      grid.innerHTML = '';
      const blank = $('<button class="dr-tpl blank" aria-label="Blank page"></button>'); blank.addEventListener('click', () => studio(null)); grid.appendChild(blank);
      // one mixed grid (no tabs), shuffled each time, so new pictures turn up in different spots
      const keys = Object.keys(ALL_TPL).filter((k) => ALL_TPL[k]); for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
      keys.forEach((k) => { const b = $('<button class="dr-tpl" aria-label="' + k + ' to color">' + tplSvg(k, 'dr-tpl-svg') + '</button>'); b.addEventListener('click', () => studio({ id: 'p' + Date.now(), template: k, png: null, updated: Date.now() })); grid.appendChild(b); });
      tabs.querySelectorAll('button[data-t]').forEach((t) => t.classList.toggle('on', t.dataset.t === pickerTab));
      grid.scrollTop = 0;
    };
    [].forEach((t) => {
      const icon = { trucks: 'firetruck', heroes: 'starhero', more: 'pumpkin' }[t];
      const b = $('<button class="dr-tab" data-t="' + t + '" aria-label="' + t + '">' + tplSvg(icon, 'dr-tab-svg') + '</button>');
      b.addEventListener('click', () => { pickerTab = t; fill(); }); tabs.appendChild(b);
    });
    const close = $('<button class="dr-tab close" aria-label="Close">' + DI.x + '</button>'); close.addEventListener('click', () => ov.remove()); tabs.appendChild(close);
    fill();
    el.appendChild(ov);
  }

  function artGallery() {
    freeArtUrls();
    const el = $('<div class="screen dr-gal"><div class="bar"><button class="round-btn" id="home" aria-label="Back">' + ART.icon.home + '</button>' +
      '<div class="dr-row" style="gap:16px"><button class="round-btn dr-hold" id="trash" aria-label="Grown-ups: press and hold to delete pictures"><span class="dr-fill"></span>' + DI.trash + '</button><button class="round-btn" id="save" aria-label="Grown-ups: save all pictures" style="display:none">' + DI.save + '</button><button class="round-btn next" id="new" aria-label="New page">' + DI.plus + '</button></div></div><div class="dr-grid"></div></div>');
    show('art', el);
    const grid = el.querySelector('.dr-grid');
    allArt().then((pics) => {
      pics = pics.filter((p) => p.png);
      if (!pics.length) { const e0 = $('<div class="dr-empty"><button class="kid-btn go huge" aria-label="Start drawing">' + DI.plus + '</button></div>'); e0.querySelector('button').addEventListener('click', () => studio(null)); grid.appendChild(e0); }
      pics.forEach((p) => {
        const t = $('<div class="dr-thumb" role="button" aria-label="Open picture"><img alt="" src="' + artUrl(p.png) + '"><button class="dr-x" aria-label="Delete picture">' + DI.x + '</button></div>');
        t.addEventListener('click', () => { if (!el.classList.contains('del-mode')) studio(p); });
        t.querySelector('.dr-x').addEventListener('click', (e) => { e.stopPropagation(); artOp('readwrite', (s) => s.delete(p.id)).then(() => t.remove()); });
        grid.appendChild(t);
      });
    });
    el.querySelector('#home').addEventListener('click', artMenu);
    el.querySelector('#new').addEventListener('click', () => tplPicker(el));
    const tr = el.querySelector('#trash'); let tm = null, justEntered = false;
    tr.addEventListener('pointerdown', () => { if (el.classList.contains('del-mode')) return; tr.classList.add('holding'); tm = setTimeout(() => { tm = null; justEntered = true; tr.classList.remove('holding'); el.classList.add('del-mode'); tr.innerHTML = DI.check; tr.classList.add('next'); el.querySelector('#save').style.display = 'flex'; }, 2000); });
    const stop = () => { clearTimeout(tm); tr.classList.remove('holding'); };
    tr.addEventListener('pointerup', stop); tr.addEventListener('pointerleave', stop); tr.addEventListener('pointercancel', stop);
    tr.addEventListener('click', () => { if (justEntered) { justEntered = false; return; } if (el.classList.contains('del-mode')) artGallery(); });
    el.querySelector('#save').addEventListener('click', () => allArt().then((pics) => {
      const files = pics.filter((p) => p.png).map((p, i) => new File([p.png], 'kiwi-play-picture-' + new Date(p.updated).toISOString().slice(0, 10) + '-' + (i + 1) + '.png', { type: 'image/png' }));
      if (!files.length) return;
      try { if (navigator.canShare && navigator.canShare({ files })) { navigator.share({ files, title: 'My pictures' }).catch(() => {}); return; } } catch (e) { /* fall back to downloads */ }
      files.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }, i * 300));
    }));
  }

  /* ---------- grown-ups lock: press and hold 3 seconds ---------- */
  function grownLockHtml() { return '<button class="lock" aria-label="Grown-ups: press and hold"><span class="lock-ring"></span>' + ART.icon.lock + '<span class="lock-txt">Grown-ups</span></button>'; }
  function wireLock(el) {
    const b = el.querySelector('.lock'); if (!b) return;
    let timer = null;
    const start = (e) => { e.preventDefault(); b.classList.add('holding'); timer = setTimeout(() => { b.classList.remove('holding'); grownups(); }, 3000); };
    const stop = () => { clearTimeout(timer); b.classList.remove('holding'); };
    b.addEventListener('pointerdown', start); b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function fmtTime(ms) { const d = new Date(ms); return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }

  function grownups(note) {
    rollDay();
    const L = load('log', []);
    const usedMin = Math.floor(usage.secs / 60), limMin = Math.round(limitSecs() / 60);
    const stepper = (key, label, min, max, step, unit) => '<div class="set-row"><span>' + label + '</span><div class="stepper" data-k="' + key + '" data-min="' + min + '" data-max="' + max + '" data-step="' + step + '"><button aria-label="Less">−</button><b>' + settings[key] + (unit || '') + '</b><button aria-label="More">+</button></div></div>';
    const el = $('<div class="screen grown">' +
      '<div class="g-top"><div><h1>Grown-ups</h1><div class="sub">Lesson pack: ' + esc(lessons.version) + ' · app ' + APP_VERSION + (window.KiwiApp ? ' (Android app)' : '') + ' · ' + (navigator.onLine ? 'online' : 'offline') + ' · <span id="offl">checking offline copy…</span><br><span id="savechk">checking saving…</span>' + crashLine() + '</div></div><div class="g-btns" style="margin:0"><button class="g-btn" id="hardref">Load newest version</button><button class="g-btn primary" id="back">Back to the kid screen</button></div></div>' +
      (note ? '<div class="g-note">' + esc(note) + '</div>' : '') +
      '<div class="g-grid">' +
      '<section class="g-card"><h2>Today</h2><div class="big-stat">' + usedMin + ' <small>of ' + limMin + ' min</small></div><div class="g-btns"><button class="g-btn" id="plus">+15 min today</button><button class="g-btn" id="resetday">Reset today’s time</button></div>' +
      '<h2>This week</h2><ul class="focus">' + (lessons.focus || []).map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul></section>' +
      (window.KiwiApp ? '' : '<section class="g-card"><h2>Kiwi Play as an Android app</h2><div class="muted" style="font-size:15px;line-height:1.45">Full screen, no browser bars, tablet voice built in. Tap to download, then open the file to install. (Allow apps from unknown sources for this browser first.)</div><div class="g-btns"><a class="g-btn primary" href="https://github.com/huanghomehq/huanghomehq.github.io/releases/download/kiwi-play-apk/kiwi-play.apk">Get the Android app</a></div></section>') +
      '<section class="g-card"><h2>Gemini Live (for grown-ups)</h2><div class="muted" style="font-size:15px;line-height:1.45">Opens Google’s own Gemini, signed in to <b>your</b> Google account. Tap the Live button there to talk. Needs Wi-Fi. <b>If Kiwi Play is pinned, unpin it first</b> (pinning stops other apps from opening). When you’re done, come back and pin Kiwi Play again.</div>' +
      '<div class="g-btns"><button class="g-btn primary" id="gemini">' + (navigator.onLine ? 'Open Gemini' : 'Needs Wi-Fi') + '</button></div></section>' +
      '<section class="g-card"><h2>Play one game</h2><div class="g-games">' + Object.keys(GAMES).filter((k) => AREAS.some((a) => a.games.indexOf(k) >= 0)).map((k) => '<button class="g-btn" data-g="' + k + '">' + esc(GAMES[k].title) + '</button>').join('') + '</div>' +
      '<h2>Settings</h2>' + stepper('dailyMin', 'Daily limit', 5, 60, 5, ' min') + stepper('countMax', 'Count up to', 3, 20, 1) +
      '<div class="set-row"><span>Child’s name (stays on this tablet)</span><input id="kidname" class="g-input" type="text" maxlength="20" value="' + esc(kidName()) + '" placeholder="Name"></div>' +
      '<div class="set-row"><span>Voice</span><button class="g-btn" id="voice">' + (settings.sound ? 'On' : 'Off') + '</button><button class="g-btn" id="vtest">Test voice</button></div><div class="muted" id="vres" style="font-size:14px;margin-top:6px"></div>' +
      '<div class="set-row" style="margin-top:10px"><span>Recorded voice</span><span id="vpacks"></span></div><div class="muted" id="vpackstat" style="font-size:14px;margin-top:4px"></div>' +
      '<div class="set-row" style="margin-top:10px"><span>Speaking style <span class="muted" style="font-size:13px">(tablet voice)</span></span><span id="vstyles"></span></div>' +
      '<div style="margin-top:8px"><div class="muted" style="font-size:14px">Which voice? Tap one to hear it. The tablet only offers the voices installed on it.</div><div id="vlist" class="vlist"></div></div></section>' +
      '<section class="g-card wide"><div class="g-head"><h2>' + (kidName() ? esc(kidName()) + '’s work' : 'Work log') + '</h2><div class="g-btns"><button class="g-btn" id="export">Send / save log</button><button class="g-btn" id="update">Check for new lessons</button><button class="g-btn" id="clear">Clear log</button></div></div>' +
      '<div class="log"><table><thead><tr><th>When</th><th>Game</th><th>How it went</th><th>Wrong tries</th><th>Time</th></tr></thead><tbody>' +
      (L.length ? L.slice(-60).reverse().map((e) => '<tr><td>' + fmtTime(e.t) + '</td><td>' + esc(e.title) + (e.d ? ' <span class="muted">(' + esc(e.d) + ')</span>' : '') + '</td><td>' + (e.r === 'done' ? 'Finished' : e.r === 'stopped' ? 'Stopped early' : 'Skipped') + '</td><td>' + e.tries + '</td><td>' + (e.secs < 60 ? e.secs + ' s' : Math.round(e.secs / 60) + ' min') + '</td></tr>').join('') : '<tr><td colspan="5" class="muted">Nothing yet.</td></tr>') +
      '</tbody></table></div></section></div></div>');
    show('grown', el);
    storageStatus().then((t) => { const o = el.querySelector('#savechk'); if (o) { o.textContent = t.text; o.className = t.ok ? 'ok' : 'warn-txt'; } });
    offlineStatus().then((s) => { const o = el.querySelector('#offl'); if (!o) return; o.textContent = !s ? 'offline copy: not available in this browser' : s.ok ? 'Ready for offline \u2713 (everything saved on this tablet)' : 'Not fully saved yet (' + s.have + '/' + OFFLINE_FILES.length + '). Open the app once on Wi-Fi.'; o.className = s && s.ok ? 'ok' : 'warn-txt'; });
    el.querySelector('#back').addEventListener('click', () => (overLimit() ? rest() : home()));
    const am = el.querySelector('#audiomgr'); if (am) am.addEventListener('click', () => audioManager()); // Audio books page hidden with Stories
    el.querySelector('#plus').addEventListener('click', () => { const ex = settings.extra && settings.extra.date === today() ? settings.extra.mins : 0; settings.extra = { date: today(), mins: ex + 15 }; save('settings', settings); grownups('Added 15 minutes for today.'); });
    el.querySelector('#resetday').addEventListener('click', () => { usage = { date: today(), secs: 0 }; save('usage', usage); grownups('Today’s time reset.'); });
    el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => startSet(GAMES[b.dataset.g].area, b.dataset.g)));
    el.querySelectorAll('.stepper').forEach((s) => {
      const k = s.dataset.k, mn = +s.dataset.min, mx = +s.dataset.max, st = +s.dataset.step;
      const [minus, plus] = s.querySelectorAll('button');
      const set = (v) => { settings[k] = Math.max(mn, Math.min(mx, v)); save('settings', settings); s.querySelector('b').textContent = settings[k] + (k === 'dailyMin' ? ' min' : ''); };
      minus.addEventListener('click', () => set(settings[k] - st)); plus.addEventListener('click', () => set(settings[k] + st));
    });
    const kn = el.querySelector('#kidname'); const saveName = () => { settings.childName = kn.value.trim(); save('settings', settings); }; kn.addEventListener('input', saveName); kn.addEventListener('change', saveName); kn.addEventListener('blur', saveName);
    el.querySelector('#voice').addEventListener('click', (e) => { settings.sound = !settings.sound; save('settings', settings); e.target.textContent = settings.sound ? 'On' : 'Off'; });
    el.querySelector('#vtest').addEventListener('click', () => voiceTest(el.querySelector('#vres')));
    voicePicker(el);
    // Recorded voice: take turns (default), one voice, or the tablet's own voice.
    const packsEl = el.querySelector('#vpacks'), packStat = el.querySelector('#vpackstat');
    const drawPacks = () => {
      packsEl.innerHTML = Object.keys(VOICE_PACKS).map((k) => '<button class="g-btn' + (voicePackSetting() === k ? ' primary' : '') + '" data-p="' + k + '">' + VOICE_PACKS[k] + '</button>').join(' ');
      packsEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        settings.voicePack = b.dataset.p; save('settings', settings); drawPacks();
        if (b.dataset.p === 'a' || b.dataset.p === 'f') packVoice = b.dataset.p;
        speak("Hi! Let's trace the letter U together. Start on the yellow dot.");
      }));
      packStat.textContent = !vpack ? 'Recorded voice not downloaded yet (needs Wi-Fi once).' :
        (vpackTotal ? 'Saved for offline: ' + vpackSaved + ' of ' + vpackTotal + ' recordings' + (vpackSaved >= vpackTotal ? ' ✓' : ' (keep the app open on Wi-Fi to finish)') : 'Saving recordings for offline…');
    };
    drawPacks();
    const packTick = setInterval(() => { if (!document.body.contains(packStat)) { clearInterval(packTick); return; } drawPacks(); }, 3000);
    loadVoicePack().then(drawPacks);
    el.querySelector('#export').addEventListener('click', exportLog);
    el.querySelector('#update').addEventListener('click', () => {
      if (!navigator.onLine) { grownups('You’re offline. Connect to Wi-Fi and try again.'); return; }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
      Promise.all([fetchLessons(true), fetchStories(true).catch(() => false)]).then(([a, b]) => grownups(a || b ? 'New lessons or stories loaded.' : 'Already up to date.')).catch(() => grownups('Couldn’t reach the lessons. Try again on Wi-Fi.'));
    });
    el.querySelector('#hardref').addEventListener('click', (e) => hardRefresh(e.target));
    // Grown-ups only (this screen sits behind the 3-second lock). Kiwi Play itself never talks to Gemini:
    // this just opens Google's Gemini site, where the grown-up uses their own account.
    const gem = el.querySelector('#gemini');
    if (!navigator.onLine) gem.disabled = true;
    gem.addEventListener('click', () => {
      if (!navigator.onLine) { gem.textContent = 'Needs Wi-Fi'; return; }
      const url = 'https://gemini.google.com/app';
      if (window.KiwiApp) location.href = url;          // the Android app hands this to the tablet's browser
      else window.open(url, '_blank', 'noopener');      // in Silk: a new tab, Kiwi Play stays in its own tab
    });
    const clr = el.querySelector('#clear');
    clr.addEventListener('click', () => { if (clr.dataset.sure) { logCache = []; save('log', []); grownups('Log cleared.'); } else { clr.dataset.sure = '1'; clr.textContent = 'Tap again to clear'; clr.classList.add('warn'); } });
  }


  /* Grown-ups "Load newest version": pulls every file fresh from the website (skipping all caches), swaps it into the
     tablet's offline copy, updates the offline helper, then restarts the app in place. If any file fails to download,
     nothing is changed, so the working offline copy is never half-replaced. Settings, log and drawings are untouched. */
  const SITE_FILES = ['./', 'index.html', 'style.css', 'art.js', 'cbn.js', 'games.js', 'pages.js', 'app.js', 'lessons.json', 'stories.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'art/pages/firetruck.png', 'art/pages/dumptruck.png', 'art/pages/starhero.png', 'art/pages/garbage.png', 'art/pages/mixer.png', 'art/pages/tractor.png', 'art/pages/digger.png', 'art/pages/tow.png', 'art/tiles/make.png', 'art/tiles/letters.png', 'art/tiles/numbers.png', 'art/tiles/puzzles.png', 'art/pages/whale.png', 'art/pages/space.png', 'art/scenes/park.jpg', 'art/pages/octopus.png', 'art/pages/seaturtle.png', 'art/pages/basketball.png', 'art/pages/baseball.png', 'art/pages/racecar.png', 'art/scenes/farm.jpg', 'art/scenes/beach.jpg', 'art/pages/crab.png', 'art/pages/jet.png', 'art/pages/schoolbus.png', 'art/pages/icecream.png', 'art/pages/police.png', 'art/scenes/town.jpg', 'art/scenes/space.jpg', 'art/pages/pickup.png', 'art/pages/monster.png', 'art/pages/hearthero.png', 'art/pages/flyhero.png', 'art/pages/herodog.png', 'art/pages/robothero.png', 'art/pages/herocity.png'];
  async function hardRefresh(btn) {
    const status = (t) => { btn.textContent = t; };
    if (!navigator.onLine) { status('Offline — connect to Wi-Fi'); return; }
    btn.disabled = true; status('Downloading…');
    try {
      const stamp = Date.now();
      const got = await Promise.all(SITE_FILES.map((f) => fetch(f + (f.indexOf('?') < 0 ? '?fresh=' : '&fresh=') + stamp, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(f); return [f, r]; })));
      const appTxt = await got.find(([f]) => f === 'app.js')[1].clone().text();
      const newVer = (appTxt.match(/APP_VERSION = '([^']+)'/) || [])[1] || '?';
      status('Installing ' + newVer + '…');
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update().catch(() => {});
          const w = reg.installing || reg.waiting;
          if (w) await new Promise((res) => { const t = setTimeout(res, 10000); w.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); res(); } }); });
        }
      }
      if ('caches' in window) {
        const keys = (await caches.keys()).filter((k) => k.indexOf('jla-') === 0);
        for (const k of keys) { const c = await caches.open(k); await Promise.all(got.map(([f, r]) => c.put(f, r.clone()))); }
      }
      status(newVer === APP_VERSION ? 'Already newest (' + newVer + ') — reloading…' : 'Updated to ' + newVer + ' — reloading…');
      setTimeout(() => location.reload(), 1200);
    } catch (err) {
      btn.disabled = false; status('Couldn’t download — try again');
    }
  }

  function crashLine() {
    const c = load('crashes', []), e = load('errs', []);
    if (!c.length && !e.length) return '';
    const last = c[c.length - 1];
    return '<br><span class="warn-txt">' + (last ? 'App closed unexpectedly ' + c.length + '× — last ' + fmtTime(last.t) + ', ' + esc(last.where) + (last.heap ? ' (' + last.heap + ' MB)' : '') : '') + (e.length ? (last ? ' · ' : '') + 'Last error: ' + esc(e[e.length - 1].m) : '') + '</span>';
  }



  /* Grown-ups voice picker: every English voice on this tablet, best-sounding first. Tapping one plays a sample and
     keeps it. Speaking style (calm / cheerful / slow) sets speed and pitch. */
  const VOICE_SAMPLE = "Hi! Let's trace the letter U together. Start on the yellow dot.";
  function voicePicker(el) {
    const list = el.querySelector('#vlist'), styles = el.querySelector('#vstyles');
    if (!('speechSynthesis' in window)) { list.textContent = 'This browser has no voices.'; return; }
    const sample = () => { clearTimeout(speakT); try { speechSynthesis.cancel(); } catch (e) {} speechChunks(VOICE_SAMPLE).forEach((c) => speechSynthesis.speak(utter(c))); };
    const drawStyles = () => {
      styles.innerHTML = Object.keys(VOICE_STYLES).map((k) => '<button class="g-btn' + (settings.voiceStyle === k ? ' primary' : '') + '" data-s="' + k + '">' + VOICE_STYLES[k].label + '</button>').join(' ');
      styles.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { settings.voiceStyle = b.dataset.s; save('settings', settings); drawStyles(); sample(); }));
    };
    const drawList = () => {
      pickVoice();
      const vs = englishVoices().filter((v) => voiceScore(v) > -10 || (voice && v.name === voice.name)).sort((x, y) => voiceScore(y) - voiceScore(x));
      if (!vs.length) { list.innerHTML = '<span class="muted">No voices yet — the tablet may still be loading them.</span>'; return; }
      list.innerHTML = vs.map((v, i) => '<button class="g-btn vbtn' + (voice && v.name === voice.name ? ' primary' : '') + '" data-i="' + i + '">' + esc(v.name.replace(/^(Microsoft|Google|Apple)\s+/i, '')) + ' <span class="muted">' + esc(v.lang) + (v.localService ? '' : ' · needs internet') + '</span></button>').join('');
      list.querySelectorAll('.vbtn').forEach((b) => b.addEventListener('click', () => { settings.voiceName = vs[+b.dataset.i].name; save('settings', settings); drawList(); sample(); }));
    };
    drawStyles(); drawList();
    if (!englishVoices().length) setTimeout(drawList, 1500);
  }

  /* Grown-ups "Test voice": speaks a sentence and reports what this browser actually did, so speech can be checked on the tablet. */
  function voiceTest(out) {
    const show = (t) => { out.textContent = t; };
    if (recordedMode() && clipsFor('Hi! The voice is working.')) {
      if (!settings.sound) { show('Voice is turned Off above, so the games stay silent.'); return; }
      speak('Hi! The voice is working.');
      show('✓ Playing the recorded voice: ' + (currentPackVoice() === 'a' ? 'Sulafat' : 'Puck') + (voicePackSetting() === 'turns' ? ' (the voices take turns each round)' : '') + '. If you hear nothing, turn up the volume.');
      return;
    }
    if (!('speechSynthesis' in window)) { show('✗ This browser has no speech support, so instructions will only be shown as text.'); return; }
    const vs = speechSynthesis.getVoices(); pickVoice();
    const info = vs.length + ' voice' + (vs.length === 1 ? '' : 's') + ' found' + (voice ? ', using "' + voice.name + '" (' + voice.lang + ')' : vs.length ? ', none in English' : ' (the tablet may still be loading them; try again in a few seconds)');
    if (!settings.sound) show('Voice is turned Off above, so the games stay silent. ' + info + '.');
    else show('Speaking… ' + info + '.');
    clearTimeout(speakT);
    try { speechSynthesis.cancel(); } catch (e) {}
    let started = false;
    const u = utter('Hi! The voice is working.');
    const timer = setTimeout(() => { if (!started) show('✗ Nothing played after 6 seconds. ' + info + '. Check the tablet volume and that a text-to-speech engine is installed (Settings → Accessibility → Text-to-speech).'); }, 6000);
    u.onstart = () => { started = true; show('Speaking… ' + info + '.'); };
    u.onend = () => { clearTimeout(timer); show('✓ Voice works. ' + info + '. (If you heard nothing, turn up the media volume.)'); };
    u.onerror = (e) => { clearTimeout(timer); show('✗ Speech error: ' + (e.error || 'unknown') + '. ' + info + '.'); };
    try { speechSynthesis.speak(u); } catch (e) { clearTimeout(timer); show('✗ Speech failed: ' + e.message); }
  }

  function exportLog() {
    const L = load('log', []);
    const rows = [['date', 'time', 'game', 'result', 'wrong_tries', 'seconds', 'detail']].concat(L.map((e) => { const d = new Date(e.t); return [d.toLocaleDateString('en-CA'), d.toTimeString().slice(0, 5), e.title, e.r, e.tries, e.secs, e.d]; }));
    const csv = rows.map((r) => r.map((v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\n');
    const name = 'kiwi-play-log-' + today() + '.csv';
    try {
      const file = new File([csv], name, { type: 'text/csv' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Kiwi Play log' }).catch(() => {}); return; }
    } catch (e) { /* fall through to download */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- start ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  fetchStories(false).then(cacheBundledAudio).catch(() => {});
  fetchLessons(false).catch(() => {}).finally(() => { if (screen === 'boot') boot(); });
  boot();
})();
