import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { CHAPTERS, ALL_LESSONS } from './chapters.js';
import { FURIGANA_READINGS, FURIGANA_CONVERSATIONS } from './furigana.js';
import { HIRAGANA, KATAKANA, HIRAGANA_DAKUTEN, HIRAGANA_YOON, KATAKANA_DAKUTEN, KATAKANA_YOON, KANJI, GRAMMAR, VOCAB, DIGIT_KANJI, DIGIT_RO, buildNumber, NUMBERS, NUMBER_GROUPS, CONVERSATIONS, COUNTERS, READINGS } from './data.js';

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
let currentUid = null;
let syncTimer = null;

const $ = s => document.querySelector(s);
const app = $('#app');
const nav = $('#nav');

// Manifest sekarang file statis: manifest.json (ikon di folder assets/).

function applyTheme(mode){
  if(mode === 'light' || mode === 'dark'){
    document.documentElement.setAttribute('data-theme', mode);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}
function getTheme(){
  try{ return localStorage.getItem('nihongo_theme') || 'system'; }catch(e){ return 'system'; }
}
function setTheme(mode){
  try{ localStorage.setItem('nihongo_theme', mode); }catch(e){}
  applyTheme(mode);
}
applyTheme(getTheme());

// ---------- state ----------
function load(k,d){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):d; }catch(e){ return d; } }
function save(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} syncCloud(); }

function syncCloud(){
  if(!currentUid) return;
  const uid = currentUid;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async ()=>{
    try{
      await setDoc(doc(db, 'users', uid), { stats, profile }, { merge:true });
      try{ if(localStorage.getItem('nihongo_dirty_uid') === uid) localStorage.removeItem('nihongo_dirty_uid'); }catch(e){}
    }catch(e){
      // Kemungkinan offline: tandai data lokal lebih baru dari cloud,
      // supaya tidak tertimpa data cloud lama saat online lagi.
      try{ localStorage.setItem('nihongo_dirty_uid', uid); }catch(err){}
      console.error('Gagal sync ke cloud:', e);
    }
  }, 800);
}
window.addEventListener('online', syncCloud);
function normalizeStats(){
  const d = {kanaKnown:{},katakanaKnown:{},vocabKnown:{},kanjiKnown:{},vocabMastered:{},vocabSeen:{},grammarMastered:{},grammarSeen:{},numberKnown:{},conversationKnown:{},dailyXp:{},srs:{},lessonsDone:{},counterKnown:{},dailyLog:{},materialRead:{}};
  for(const k in d){ if(!stats[k]) stats[k] = d[k]; }
  if(stats.todayCount === undefined) stats.todayCount = 0;
  if(stats.bestStreak === undefined) stats.bestStreak = stats.streak || 0;
}
async function loadCloudData(uid){
  currentUid = uid;
  // Ada progres offline yang belum terkirim? Data lokal yang menang:
  // dorong ke cloud, jangan timpa dengan data cloud yang lebih lama.
  let dirtyUid = null;
  try{ dirtyUid = localStorage.getItem('nihongo_dirty_uid'); }catch(e){}
  if(dirtyUid === uid){ syncCloud(); return; }
  if(dirtyUid){ try{ localStorage.removeItem('nihongo_dirty_uid'); }catch(e){} }
  try{
    const snap = await getDoc(doc(db, 'users', uid));
    if(snap.exists()){
      const cloud = snap.data();
      if(cloud.stats){ stats = cloud.stats; normalizeStats(); }
      if(cloud.profile) profile = cloud.profile;
    }
  }catch(e){ console.error('Gagal ambil data dari cloud:', e); }
}
function showLoader(){
  const el = document.getElementById('top-loader');
  if(!el) return;
  el.classList.add('active');
  el.style.width = '0%';
  requestAnimationFrame(()=>{ el.style.width = '75%'; });
}
function hideLoader(){
  const el = document.getElementById('top-loader');
  if(!el) return;
  el.style.width = '100%';
  setTimeout(()=>{
    el.classList.remove('active');
    setTimeout(()=>{ el.style.width = '0%'; }, 300);
  }, 200);
}

async function completeEmailLinkSignIn(){
  if(isSignInWithEmailLink(auth, window.location.href)){
    let email = window.localStorage.getItem('nihongo_login_email');
    if(!email){ email = window.prompt('Masukkan email yang kamu pakai untuk login:'); }
    if(email){
      showLoader();
      try{
        await signInWithEmailLink(auth, email, window.location.href);
        window.localStorage.removeItem('nihongo_login_email');
        window.history.replaceState({}, document.title, window.location.pathname);
      }catch(e){ alert('Login gagal: ' + e.message); }
      finally{ hideLoader(); }
    }
  }
}
window.fbUser = null;
window.fbReady = false;
async function initAuth(){
  showLoader();
  await completeEmailLinkSignIn();
  onAuthStateChanged(auth, async (user)=>{
    window.fbUser = user;
    window.fbReady = true;
    if(user){
      showLoader();
      try{ await loadCloudData(user.uid); }
      finally{ hideLoader(); }
    } else {
      currentUid = null;
    }
    if(tab === 'profile') render();
    hideLoader();
  });
}
window.firebaseSendLoginLink = async function(email){
  showLoader();
  try{
    await sendSignInLinkToEmail(auth, email, { url: window.location.href.split('#')[0], handleCodeInApp: true });
    window.localStorage.setItem('nihongo_login_email', email);
    return { ok:true };
  }catch(e){ return { ok:false, error: e.message }; }
  finally{ hideLoader(); }
};
window.logout = async ()=>{ showLoader(); try{ await signOut(auth); } finally{ hideLoader(); } };

let profile = load('nihongo_profile', null);
let stats = load('nihongo_stats', {xp:0, streak:0, lastDate:null, kanaKnown:{}, katakanaKnown:{}, vocabKnown:{}, kanjiKnown:{}, vocabMastered:{}, vocabSeen:{}, grammarMastered:{}, grammarSeen:{}, todayCount:0, todayDate:null, dailyXp:{}, bestStreak:0, numberKnown:{}, conversationKnown:{}});
if(!stats.katakanaKnown) stats.katakanaKnown = {};
if(!stats.kanjiKnown) stats.kanjiKnown = {};
if(!stats.vocabMastered) stats.vocabMastered = {};
if(!stats.vocabSeen) stats.vocabSeen = {};
if(!stats.grammarMastered) stats.grammarMastered = {};
if(!stats.grammarSeen) stats.grammarSeen = {};
if(!stats.dailyXp) stats.dailyXp = {};
if(!stats.numberKnown) stats.numberKnown = {};
if(!stats.conversationKnown) stats.conversationKnown = {};
if(!stats.srs) stats.srs = {};
if(!stats.lessonsDone) stats.lessonsDone = {};
if(!stats.counterKnown) stats.counterKnown = {};
if(!stats.dailyLog) stats.dailyLog = {};
if(!stats.materialRead) stats.materialRead = {};
if(stats.todayCount === undefined) stats.todayCount = 0;
if(stats.bestStreak === undefined) stats.bestStreak = stats.streak || 0;
let numberSection = 0;
let conversationIndex = 0;
let readingIndex = 0;
let tab = 'quiz'; // menu utama: jalur belajar per bab
let currentLessonId = null;
let materialReturn = 'belajar';
let conversationReturn = 'conversations';
let kanaMode = 'hiragana';
let kanaSection = 'basic';
let vocabLevel = 'N5';

function todayStr(){ return new Date().toDateString(); }
function checkStreak(){
  const t = todayStr();
  if(stats.lastDate === t) return;
  const y = new Date(); y.setDate(y.getDate()-1);
  if(stats.lastDate === y.toDateString()) stats.streak += 1; else stats.streak = 1;
  stats.lastDate = t;
  if(stats.streak > (stats.bestStreak||0)) stats.bestStreak = stats.streak;
  save('nihongo_stats', stats);
}
function addXp(n){ stats.xp += n; save('nihongo_stats', stats); }
function recordActivity(xpGain, answers){
  const t = todayStr();
  if(stats.todayDate !== t){ stats.todayDate = t; stats.todayCount = 0; }
  stats.todayCount += 1;
  stats.dailyXp[t] = (stats.dailyXp[t]||0) + xpGain;
  const log = todayLog();
  log.sessions += 1;
  log.answers += (answers || 0);
  save('nihongo_stats', stats);
}
function todayLog(){
  const t = todayStr();
  if(!stats.dailyLog) stats.dailyLog = {};
  if(!stats.dailyLog[t]) stats.dailyLog[t] = {seconds:0, answers:0, sessions:0};
  return stats.dailyLog[t];
}
function dailyTarget(){
  const log = todayLog();
  const targetMin = (profile && profile.time) || 15;
  const doneMin = Math.floor(log.seconds/60);
  return {log, targetMin, doneMin, pct: Math.min(100, Math.round(100*log.seconds/(targetMin*60))), met: log.seconds >= targetMin*60};
}
function dailyCardHtml(){
  const d = dailyTarget();
  const pastReminder = reminder.on && !d.met && new Date() >= reminderTimeToday();
  return `<section class="daily-card" aria-label="Target belajar hari ini">
    <div class="daily-top"><b>Target hari ini</b><span class="muted">${d.doneMin} dari ${d.targetMin} menit</span></div>
    ${barHtml(d.pct)}
    <p class="daily-note ${pastReminder?'warn':''}">${d.met
      ? 'Target hari ini tercapai. Kerja bagus, sampai jumpa besok.'
      : `${d.log.answers} soal dijawab, ${d.log.sessions} sesi kuis hari ini.` + (pastReminder ? ' Sudah lewat jam pengingatmu, yuk belajar sebentar lagi.' : '')}</p>
  </section>`;
}
// catat waktu belajar aktif (halaman terlihat) tiap 15 detik
let tickCount = 0;
setInterval(()=>{
  if(!profile || document.visibilityState !== 'visible') return;
  todayLog().seconds += 15;
  tickCount += 1;
  try{ localStorage.setItem('nihongo_stats', JSON.stringify(stats)); }catch(e){}
  if(tickCount % 8 === 0) syncCloud();
}, 15000);
// ---- pengingat harian ----
let reminder = load('nihongo_reminder', {on:false, time:'19:00', lastNotified:null});
function reminderTimeToday(){
  const [h,m] = String(reminder.time || '19:00').split(':').map(Number);
  const d = new Date(); d.setHours(h||19, m||0, 0, 0); return d;
}
async function checkReminder(){
  if(!profile || !reminder.on) return;
  if(new Date() < reminderTimeToday()) return;
  if(dailyTarget().met) return;
  if(reminder.lastNotified === todayStr()) return;
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  reminder.lastNotified = todayStr();
  save('nihongo_reminder', reminder);
  const title = 'Waktunya belajar Jepang';
  const body = 'Target harianmu belum tercapai. Satu pelajaran pendek saja sudah cukup.';
  try{
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if(reg && reg.showNotification) await reg.showNotification(title, {body, icon:'assets/icon-192.png'});
    else new Notification(title, {body});
  }catch(e){ try{ new Notification(title, {body}); }catch(_){} }
}
setInterval(checkReminder, 60000);
setTimeout(checkReminder, 4000);
// ---- furigana ----
let furiganaOn = load('nihongo_furigana', true) !== false;
function rubyHtml(segments, plain){
  if(!furiganaOn || !segments) return esc(plain);
  return segments.map(([t,r])=> r ? `<ruby>${esc(t)}<rt>${esc(r)}</rt></ruby>` : esc(t)).join('');
}
function furiganaToggleHtml(){
  return `<div class="furi-row"><span class="row-sub">Furigana</span>${seg([{v:'on',label:'Tampil'},{v:'off',label:'Sembunyi'}], furiganaOn?'on':'off', 'data-furi')}</div>`;
}
function wireFuriganaToggle(rerender){
  app.querySelectorAll('[data-furi]').forEach(b=>{
    b.onclick = ()=>{ furiganaOn = b.dataset.furi === 'on'; save('nihongo_furigana', furiganaOn); rerender(); };
  });
}
// ---- urutan goresan (data KanjiVG, CC BY-SA 3.0) ----
let kanaStrokeMode = false;
async function fetchStrokeSvg(ch){
  const code = ch.codePointAt(0).toString(16).padStart(5,'0');
  const urls = [
    `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${code}.svg`,
    `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${code}.svg`,
  ];
  for(const url of urls){
    try{
      const res = await fetch(url);
      if(res.ok) return await res.text();
    }catch(e){}
  }
  return null;
}
function strokePanelHtml(svgText){
  if(!svgText) return '<p class="lead">Data goresan belum bisa dimuat. Periksa koneksi internet, lalu coba lagi.</p>';
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const paths = [...doc.querySelectorAll('path')].map(p=>p.getAttribute('d')).filter(Boolean);
  const nums = [...doc.querySelectorAll('text')].map(t=>({x:t.getAttribute('x'), y:t.getAttribute('y'), n:t.textContent.trim()}));
  if(!paths.length) return '<p class="lead">Data goresan tidak tersedia untuk karakter ini.</p>';
  return `<div class="trace-wrap"><svg class="stroke-svg" viewBox="0 0 109 109" role="img" aria-label="Urutan goresan">
    <line class="grid" x1="54.5" y1="0" x2="54.5" y2="109"/><line class="grid" x1="0" y1="54.5" x2="109" y2="54.5"/>
    ${paths.map(d=>`<path class="sp" d="${d}"/>`).join('')}
    ${nums.map(t=>`<text class="sn" x="${t.x}" y="${t.y}">${esc(t.n)}</text>`).join('')}
  </svg><canvas class="trace-canvas" aria-label="Area latihan menulis, gambar mengikuti contoh goresan"></canvas></div>`;
}
function animateStrokes(root){
  root.querySelectorAll('.stroke-svg').forEach(svg=>{
    [...svg.querySelectorAll('.sp')].forEach((path,i)=>{
      const len = path.getTotalLength();
      path.style.transition = 'none';
      path.style.strokeDasharray = String(len);
      path.style.strokeDashoffset = String(len);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        path.style.transition = `stroke-dashoffset .65s ease ${i*0.75}s`;
        path.style.strokeDashoffset = '0';
      }));
    });
  });
}
function wireTraceCanvas(canvas){
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const size = ()=>{ const r = canvas.getBoundingClientRect();
    if(r.width && canvas.width !== Math.round(r.width*dpr)){
      const prev = canvas.width ? canvas.toDataURL() : null;
      canvas.width = Math.round(r.width*dpr); canvas.height = Math.round(r.height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      if(prev){ const img = new Image(); img.onload = ()=> ctx.drawImage(img,0,0,r.width,r.height); img.src = prev; }
    } };
  size();
  let drawing = false, last = null;
  const pos = e=>{ const r = canvas.getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top}; };
  canvas.addEventListener('pointerdown', e=>{ size(); drawing = true; last = pos(e);
    canvas.setPointerCapture(e.pointerId);
    ctx.strokeStyle = '#433bff'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(last.x,last.y); ctx.lineTo(last.x+.1,last.y+.1); ctx.stroke();
    e.preventDefault(); });
  canvas.addEventListener('pointermove', e=>{ if(!drawing) return; const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last.x,last.y); ctx.lineTo(p.x,p.y); ctx.stroke(); last = p; e.preventDefault(); });
  const stop = ()=>{ drawing = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  return ()=>{ const r = canvas.getBoundingClientRect(); ctx.clearRect(0,0,r.width,r.height); };
}
async function openStroke(text, label, opts){
  opts = opts || {};
  const chars = [...text];
  const store = opts.store && stats[opts.store] ? stats[opts.store] : null;
  if(store && !store[text]){ store[text] = true; save('nihongo_stats', stats); if(opts.onKnown) opts.onKnown(true); }
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-label="Urutan goresan ${esc(text)}">
    <div class="modal-head"><h2>${esc(text)}${label ? ` <span class="tag">${esc(label)}</span>` : ''}</h2>
    <button class="icon-btn" type="button" data-close aria-label="Tutup">✕</button></div>
    <div class="stroke-panels"><p class="lead">Memuat goresan…</p></div>
    <p class="hint trace-hint" hidden>Ikuti contoh goresannya: sentuh dan geser di HP, atau klik dan gerakkan mouse di PC. Nomor merah menunjukkan urutan mulai.</p>
    <div class="btn-row">
      <button class="btn" type="button" data-practice aria-pressed="false">✎ Latihan menulis</button>
      <button class="btn quiet" type="button" data-replay>Putar ulang</button>
      <button class="btn quiet" type="button" data-speak-btn>Dengarkan</button>
    </div>
    <div class="btn-row trace-tools" hidden>
      <button class="btn quiet" type="button" data-clear>Hapus coretan</button>
      <button class="btn quiet" type="button" data-guide aria-pressed="true">Sembunyikan contoh</button>
    </div>
    ${opts.onContinue ? `<div class="btn-row"><button class="btn known-toggle" type="button" data-continue>Lanjut ke berikutnya →</button></div>` : ''}
    <p class="stroke-credit" style="margin-top:14px">Angka merah menunjukkan urutan goresan. Data: KanjiVG (CC BY-SA 3.0), tersimpan di perangkat setelah pertama dibuka.</p>
  </div>`;
  document.body.appendChild(back);
  const close = ()=> back.remove();
  back.querySelector('[data-close]').onclick = close;
  back.onclick = e=>{ if(e.target === back) close(); };
  back.querySelector('[data-speak-btn]').onclick = ()=> speak(text);
  const contBtn = back.querySelector('[data-continue]');
  if(contBtn) contBtn.onclick = ()=>{ close(); opts.onContinue(); };
  const panels = back.querySelector('.stroke-panels');
  const svgs = await Promise.all(chars.map(fetchStrokeSvg));
  panels.innerHTML = svgs.map(s=>`<div class="stroke-panel">${strokePanelHtml(s)}</div>`).join('');
  animateStrokes(panels);
  back.querySelector('[data-replay]').onclick = ()=> animateStrokes(panels);
  let clearFns = null, practicing = false, guideOn = true;
  const practiceBtn = back.querySelector('[data-practice]');
  const tools = back.querySelector('.trace-tools');
  const hint = back.querySelector('.trace-hint');
  practiceBtn.onclick = ()=>{
    practicing = !practicing;
    panels.classList.toggle('practice', practicing);
    tools.hidden = !practicing; hint.hidden = !practicing;
    practiceBtn.textContent = practicing ? 'Selesai latihan' : '✎ Latihan menulis';
    practiceBtn.setAttribute('aria-pressed', String(practicing));
    if(practicing && !clearFns) clearFns = [...panels.querySelectorAll('.trace-canvas')].map(wireTraceCanvas);
  };
  back.querySelector('[data-clear]').onclick = ()=>{ if(clearFns) clearFns.forEach(f=>f()); };
  const guideBtn = back.querySelector('[data-guide]');
  guideBtn.onclick = ()=>{
    guideOn = !guideOn;
    panels.classList.toggle('no-guide', !guideOn);
    guideBtn.textContent = guideOn ? 'Sembunyikan contoh' : 'Tampilkan contoh';
    guideBtn.setAttribute('aria-pressed', String(guideOn));
  };
}
function getWeekData(){
  const days = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  const now = new Date();
  const start = new Date(now); start.setDate(now.getDate() - now.getDay());
  const t = todayStr();
  const out = [];
  for(let i=0;i<7;i++){
    const d = new Date(start); d.setDate(start.getDate()+i);
    const key = d.toDateString();
    out.push({label:days[i], xp: stats.dailyXp[key]||0, isToday: key===t});
  }
  return out;
}
let ttsVoices = [];
let ttsWarnedOnce = false;
function loadTtsVoices(){
  try{ ttsVoices = speechSynthesis.getVoices() || []; }catch(e){ ttsVoices = []; }
}
if('speechSynthesis' in window){
  loadTtsVoices();
  speechSynthesis.onvoiceschanged = loadTtsVoices;
}
let ttsAudio = null;
function speakOnline(text){
  // Cadangan suara online (Google Translate TTS) untuk perangkat tanpa
  // suara Jepang bawaan, misalnya Chrome/Brave di Linux.
  const chunks = [];
  let rest = String(text).trim();
  while(rest.length > 180){
    let cut = Math.max(rest.lastIndexOf('。',180), rest.lastIndexOf('、',180), rest.lastIndexOf(' ',180));
    if(cut < 40) cut = 180; else cut += 1;
    chunks.push(rest.slice(0,cut)); rest = rest.slice(cut);
  }
  if(rest) chunks.push(rest);
  let i = 0;
  const playNext = ()=>{
    if(i >= chunks.length) return;
    const url = 'https://translate.google.com/translate_tts?ie=UTF-8&tl=ja&client=tw-ob&q=' + encodeURIComponent(chunks[i]);
    ttsAudio = new Audio(url);
    ttsAudio.onended = ()=>{ i += 1; playNext(); };
    ttsAudio.onerror = ()=>{ i += 1; playNext(); };
    ttsAudio.play().catch(()=>{});
  };
  playNext();
}
function speak(text){
  try{
    loadTtsVoices();
    const jaVoice = ttsVoices.find(v => v.lang && v.lang.toLowerCase().startsWith('ja'));
    if(!jaVoice){
      // tidak ada suara Jepang di perangkat: pakai suara online
      if(ttsAudio){ try{ ttsAudio.pause(); }catch(e){} }
      if('speechSynthesis' in window) speechSynthesis.cancel();
      speakOnline(text);
      return;
    }
    if(ttsAudio){ try{ ttsAudio.pause(); }catch(e){} }
    const utter = ()=>{
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      u.voice = jaVoice;
      u.rate = 0.92;
      speechSynthesis.speak(u);
    };
    if(speechSynthesis.speaking || speechSynthesis.pending){
      speechSynthesis.cancel();
      setTimeout(utter, 80); // cancel+langsung speak kadang menelan suara di Chrome
    } else utter();
  }catch(e){ speakOnline(text); }
}
let sfxOn = load('nihongo_sfx', true) !== false;
let audioCtx = null;
function playCorrectSound(){
  if(!sfxOn) return;
  try{
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if(audioCtx.state === 'suspended') audioCtx.resume();
    const t0 = audioCtx.currentTime;
    [[1318.5,0],[1760,0.09]].forEach(([freq,delay])=>{
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0+delay);
      gain.gain.exponentialRampToValueAtTime(0.16, t0+delay+0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0+delay+0.32);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0+delay); osc.stop(t0+delay+0.36);
    });
  }catch(e){}
}
function ttsStatusText(){
  loadTtsVoices();
  const jaVoice = ttsVoices.find(v => v.lang && v.lang.toLowerCase().startsWith('ja'));
  if(jaVoice) return 'Suara Jepang perangkat terdeteksi: ' + jaVoice.name + ' (' + jaVoice.lang + '). Suara bekerja juga saat offline.';
  if(!('speechSynthesis' in window)) return 'Browser ini tidak mendukung text-to-speech bawaan, jadi suara memakai layanan online dan butuh internet.';
  return 'Perangkat ini tidak punya suara Bahasa Jepang bawaan (umum di Chrome/Brave Linux), jadi suara memakai layanan online dan butuh internet. Di HP Android/iPhone biasanya suara bawaan tersedia.';
}


// ---------- komponen UI bersama ----------
const SVG = (d, extra='') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICON = {
  chev: `<svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`,
  back: SVG('<path d="m15 6-6 6 6 6"/>'),
  speak: SVG('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a9 9 0 0 1 0 12"/>'),
  check: SVG('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'width="16" height="16"'),
};
const CAT_GLYPH = {'Hiragana':'あ','Katakana':'ア','Kosakata':'語','Kanji':'漢','Angka':'数','Percakapan':'会','Tata Bahasa':'文'};
function barHtml(pct){ return `<div class="bar"><i style="width:${Math.max(0,Math.min(100,pct))}%"></i></div>`; }
function seg(items, current, attr){
  return `<div class="seg" role="group">${items.map(it=>{
    const on = String(it.v) === String(current);
    return `<button type="button" class="${on?'on':''}" ${attr}="${esc(it.v)}" aria-pressed="${on}">${esc(it.label)}</button>`;
  }).join('')}</div>`;
}
function wireSpeak(root){
  (root || app).querySelectorAll('[data-speak]').forEach(b=>{
    b.onclick = e=>{ e.stopPropagation(); speak(b.dataset.speak); };
  });
}
function backButton(label){ return `<button class="back" id="back-btn" type="button">${ICON.back}${label}</button>`; }
function greetingNow(){
  const h = new Date().getHours();
  if(h < 11) return {jp:'おはよう', ro:'Ohayou', id:'Selamat pagi'};
  if(h < 18) return {jp:'こんにちは', ro:'Konnichiwa', id:'Selamat siang'};
  return {jp:'こんばんは', ro:'Konbanwa', id:'Selamat malam'};
}
function kanjiOfTheDay(){
  const d = new Date();
  const dayNum = Math.floor((d.getTime() - d.getTimezoneOffset()*60000) / 86400000);
  return KANJI[dayNum % KANJI.length];
}

// ---------- onboarding ----------
function renderOnboarding(){
  nav.classList.add('hidden');
  const sel = {level:'Beginner', goal:'JLPT', time:15};
  const levels = ['Beginner','N5'].map(v=>({v, label:v}));
  const goals = ['JLPT','Percakapan','Kerja'].map(v=>({v, label:v}));
  const times = [10,15,30].map(v=>({v, label:v+' menit'}));
  app.innerHTML = `
    <section class="page-head">
      <h1 class="jp" style="font-size:3rem;font-weight:700">ようこそ</h1>
      <p class="lead">Belajar bahasa Jepang dari nol sampai JLPT N5, sedikit demi sedikit setiap hari. Tiga pertanyaan singkat dulu.</p>
    </section>
    <section class="section"><h2>Level kamu sekarang</h2><div id="ob-level"></div></section>
    <section class="section"><h2>Tujuan belajar</h2><div id="ob-goal"></div></section>
    <section class="section"><h2>Target harian</h2><div id="ob-time"></div></section>
    <div class="actions"><button class="btn" id="ob-start" type="button">Mulai belajar</button></div>`;
  function mount(id, items, key){
    const box = $(id);
    const draw = ()=>{
      box.innerHTML = seg(items, sel[key], 'data-v');
      box.querySelectorAll('[data-v]').forEach(b=>{
        b.onclick = ()=>{ sel[key] = isNaN(b.dataset.v) ? b.dataset.v : Number(b.dataset.v); draw(); };
      });
    };
    draw();
  }
  mount('#ob-level', levels, 'level');
  mount('#ob-goal', goals, 'goal');
  mount('#ob-time', times, 'time');
  $('#ob-start').onclick = ()=>{
    profile = {...sel};
    save('nihongo_profile', profile);
    checkStreak();
    tab = 'quiz';
    render();
  };
}

// ---------- screens ----------
const LEVEL_XP = 1000;
function levelInfo(xp){
  const level = Math.floor(xp / LEVEL_XP) + 1;
  const cur = xp % LEVEL_XP;
  return {level, cur, need: LEVEL_XP};
}
function weakestCategory(){
  const kanaTotal = HIRAGANA.length + HIRAGANA_DAKUTEN.length + HIRAGANA_YOON.length;
  const kataTotal = KATAKANA.length + KATAKANA_DAKUTEN.length + KATAKANA_YOON.length;
  const cats = [
    {tab:'kana', mode:'hiragana', label:'Hiragana', done:Object.keys(stats.kanaKnown).length, total:kanaTotal},
    {tab:'kana', mode:'katakana', label:'Katakana', done:Object.keys(stats.katakanaKnown).length, total:kataTotal},
    {tab:'vocab', label:'Kosakata', done:Object.keys(stats.vocabMastered).length, total:VOCAB.length},
    {tab:'kanji', label:'Kanji', done:Object.keys(stats.kanjiKnown).length, total:KANJI.length},
    {tab:'numbers', label:'Angka', done:Object.keys(stats.numberKnown).length, total:NUMBERS.length},
    {tab:'conversations', label:'Percakapan', done:Object.keys(stats.conversationKnown).length, total:CONVERSATIONS.length},
    {tab:'grammar', label:'Tata Bahasa', done:Object.keys(stats.grammarMastered).length, total:GRAMMAR.length},
  ];
  cats.forEach(c=>c.ratio = c.done/c.total);
  cats.sort((a,b)=>a.ratio-b.ratio);
  return cats[0];
}
// ---------- spaced repetition (Leitner 5 kotak) ----------
const SRS_DAYS = [1,3,7,14,30];          // jeda setelah benar di kotak 1..5
const SRS_RELEARN_MS = 10*60*1000;       // salah -> diulang lagi 10 menit
const DAY_MS = 86400000;
function srsStore(){ if(!stats.srs) stats.srs = {}; return stats.srs; }
function srsKeyOf(it){
  switch(it.opts){
    case 'vocab': return 'v:'+it.q;
    case 'grammar': return 'g:'+it.q;
    case 'kana': case 'kana-ext': return 'k:'+it.q;
    case 'katakana': case 'katakana-ext': return 'ka:'+it.q;
    case 'number': return 'n:'+it.q;
    case 'kanji': return 'j:'+it.q;
    case 'conversation': return 'c:'+it.q;
    case 'counter': return 'ct:'+it.q;
    case 'reading': return 'rd:'+it.q;
  }
  return null;
}
function itemFromKey(key){
  const i = key.indexOf(':'), p = key.slice(0,i), v = key.slice(i+1);
  if(p==='v'){ const w = VOCAB.find(x=>x.jp===v); return w ? {q:w.jp, a:w.id, opts:'vocab'} : null; }
  if(p==='g'){ const g = GRAMMAR.find(x=>x.pattern===v); return g ? {q:g.pattern, a:g.meaning, opts:'grammar'} : null; }
  if(p==='k'){
    let r = HIRAGANA.find(x=>x[0]===v); if(r) return {q:v, a:r[1], opts:'kana'};
    r = [...HIRAGANA_DAKUTEN, ...HIRAGANA_YOON].find(x=>x[0]===v); return r ? {q:v, a:r[1], opts:'kana-ext'} : null;
  }
  if(p==='ka'){
    let r = KATAKANA.find(x=>x[0]===v); if(r) return {q:v, a:r[1], opts:'katakana'};
    r = [...KATAKANA_DAKUTEN, ...KATAKANA_YOON].find(x=>x[0]===v); return r ? {q:v, a:r[1], opts:'katakana-ext'} : null;
  }
  if(p==='n'){ const n = NUMBERS.find(x=>x.kanji===v); return n ? {q:n.kanji, a:n.ro, opts:'number'} : null; }
  if(p==='j'){ const k = KANJI.find(x=>x.k===v); return k ? {q:k.k, a:k.mean, opts:'kanji'} : null; }
  if(p==='c'){ const l = CONVERSATIONS.flatMap(c=>c.lines).find(x=>x.jp===v); return l ? {q:l.jp, a:l.id, opts:'conversation'} : null; }
  if(p==='ct'){
    for(const c of COUNTERS){ const e = c.examples.find(x=>x[0]===v);
      if(e) return {q:e[0], a:e[1], opts:'counter', sub:`${c.counter} — ${e[2]}`}; }
    return null;
  }
  if(p==='rd'){
    for(const r of READINGS){ const qq = r.questions.find(x=>x.q===v);
      if(qq) return {q:qq.q, a:qq.a, opts:'reading', sub:r.text, wrong:qq.wrong}; }
    return null;
  }
  return null;
}
function srsUpdate(key, ok){
  if(!key) return;
  const store = srsStore(), now = Date.now(), e = store[key];
  if(!ok){ store[key] = {b:0, d:now+SRS_RELEARN_MS, x:(e ? (e.x||0) : 0) + 1}; return; }
  if(e && e.b > 0 && e.d > now) return;   // dijawab sebelum jatuh tempo: tidak naik kotak
  const box = Math.min(5, (e ? e.b : 0) + 1);
  store[key] = {b:box, d:now + SRS_DAYS[box-1]*DAY_MS, x:e ? (e.x||0) : 0};
}
function fmtIn(ms){
  if(ms <= 60000) return 'sebentar lagi';
  const m = Math.round(ms/60000); if(m < 60) return m+' menit lagi';
  const h = Math.round(ms/3600000); if(h < 24) return h+' jam lagi';
  return Math.round(ms/DAY_MS)+' hari lagi';
}
function srsDueKeys(){
  const store = srsStore(), now = Date.now();
  return Object.keys(store).filter(k=> store[k].d <= now && itemFromKey(k));
}
function reviewCount(){ return srsDueKeys().length; }
// pilih soal: yang jatuh tempo dulu, lalu materi baru, lalu yang jadwalnya paling dekat
function pickSRS(items, max){
  const store = srsStore(), now = Date.now();
  const due = [], fresh = [], later = [];
  items.forEach(it=>{
    const k = srsKeyOf(it), e = k ? store[k] : null;
    if(!e) fresh.push(it); else if(e.d <= now) due.push(it); else later.push(it);
  });
  const dueOf = it => store[srsKeyOf(it)].d;
  due.sort((a,b)=>dueOf(a)-dueOf(b));
  later.sort((a,b)=>dueOf(a)-dueOf(b));
  const freshS = shuffleArr(fresh);
  const dueCap = Math.min(due.length, max - Math.min(5, freshS.length));
  const out = due.slice(0, dueCap);
  out.push(...freshS.slice(0, max - out.length));
  out.push(...later.slice(0, max - out.length));
  return shuffleArr(out);
}
function startReviewQuiz(){
  const items = srsDueKeys().map(itemFromKey).filter(Boolean);
  if(items.length === 0){ alert('Belum ada yang jatuh tempo. Lanjut belajar hal baru dulu, ya!'); return; }
  runQuiz(items, 'Ulasan');
}
function renderSrsCard(){
  const store = srsStore(), now = Date.now();
  const keys = Object.keys(store).filter(k=>itemFromKey(k));
  const kanaTotal = HIRAGANA.length + HIRAGANA_DAKUTEN.length + HIRAGANA_YOON.length;
  const kataTotal = KATAKANA.length + KATAKANA_DAKUTEN.length + KATAKANA_YOON.length;
  const total = kanaTotal + kataTotal + VOCAB.length + KANJI.length + NUMBERS.length + GRAMMAR.length + CONVERSATIONS.reduce((s,c)=>s+c.lines.length, 0) + COUNTERS.reduce((s,c)=>s+c.examples.length, 0) + READINGS.reduce((s,r)=>s+r.questions.length, 0);
  const g = {learn:0, know:0, strong:0, master:0};
  let due = 0, next = null;
  keys.forEach(k=>{
    const e = store[k];
    if(e.b <= 1) g.learn++; else if(e.b === 2) g.know++; else if(e.b <= 4) g.strong++; else g.master++;
    if(e.d <= now) due++; else if(next === null || e.d < next) next = e.d;
  });
  const unseen = Math.max(0, total - keys.length);
  const seg4 = (n,c)=> n>0 ? `<i style="width:${100*n/total}%;background:var(${c})"></i>` : '';
  const leg = (label,n,c)=> `<div class="leg"><span class="leg-dot" style="background:var(${c})"></span>${label}<b>${n}</b></div>`;
  const status = due > 0 ? `${due} item jatuh tempo dan siap diulang.` : (next ? `Tidak ada yang jatuh tempo. Ulasan berikutnya ${fmtIn(next-now)}.` : 'Belum ada jadwal. Mulai latihan, nanti materi dijadwalkan otomatis.');
  return `<section class="section">
    <h2>Memori</h2>
    <p class="lead">Tiap materi muncul lagi tepat sebelum kamu lupa. Jedanya makin panjang selama kamu benar: 1, 3, 7, 14, lalu 30 hari. Kalau salah, mulai dari awal.</p>
    <div class="stack">${seg4(g.learn,'--m1')}${seg4(g.know,'--m2')}${seg4(g.strong,'--m3')}${seg4(g.master,'--m4')}</div>
    <div style="border-top:1px solid var(--line);margin-top:12px">
      ${leg('Baru dipelajari', g.learn, '--m1')}${leg('Mulai mengenal', g.know, '--m2')}${leg('Cukup kuat', g.strong, '--m3')}${leg('Hafal', g.master, '--m4')}${leg('Belum dipelajari', unseen, '--line')}
    </div>
    <p class="status">${status}</p>
    ${due > 0 ? '<div class="actions" style="margin-top:14px"><button class="btn" id="srs-review" type="button">Mulai ulasan</button></div>' : ''}
  </section>`;
}
function progressLine(label, done, total){
  const pct = Math.round(100*done/total);
  return `<div class="prog">
    <div class="prog-top"><span class="glyph sm jp">${CAT_GLYPH[label]||''}</span><span class="row-title">${label}</span><span class="meta">${done} dari ${total}</span></div>
    ${barHtml(pct)}
  </div>`;
}

function renderHome(){
  const kanaTotal = HIRAGANA.length + HIRAGANA_DAKUTEN.length + HIRAGANA_YOON.length;
  const kataTotal = KATAKANA.length + KATAKANA_DAKUTEN.length + KATAKANA_YOON.length;
  const kanaDone = Object.keys(stats.kanaKnown).length;
  const kataDone = Object.keys(stats.katakanaKnown).length;
  const vocabDone = Object.keys(stats.vocabMastered).length;
  const kanjiDone = Object.keys(stats.kanjiKnown).length;
  const numberDone = Object.keys(stats.numberKnown).length;
  const convDone = Object.keys(stats.conversationKnown).length;
  const grammarDone = Object.keys(stats.grammarMastered).length;
  const totalDone = kanaDone+kataDone+vocabDone+kanjiDone+numberDone+convDone+grammarDone;
  const totalAll = kanaTotal+kataTotal+VOCAB.length+KANJI.length+NUMBERS.length+CONVERSATIONS.length+GRAMMAR.length;
  const totalPct = Math.round(100*totalDone/totalAll);
  const lvl = levelInfo(stats.xp);
  const curLesson = lessonStates().find(x=>x.state==='current') || null;
  const reviewN = reviewCount();
  const week = getWeekData();
  const maxWeek = Math.max(1, ...week.map(d=>d.xp));
  const g = greetingNow();
  const kd = kanjiOfTheDay();
  const best = Math.max(stats.bestStreak||0, stats.streak);
  const sessionsToday = stats.todayDate===todayStr() ? stats.todayCount : 0;

  app.innerHTML = `
    <section class="page-head">
      <button class="greet" id="greet" type="button" aria-label="Dengarkan sapaan">${g.jp}</button>
      <p class="lead" style="margin-top:6px">${g.ro}. ${g.id}.</p>
      ${dailyCardHtml()}
      <div class="streak">
        <div class="seal sm" aria-hidden="true">${stats.streak}</div>
        <div><span class="row-title">${stats.streak} hari beruntun</span><span class="row-sub">Terbaik ${best} hari, ${sessionsToday} sesi hari ini</span></div>
      </div>
    </section>

    <section class="section">
      <h2>Hari ini</h2>
      <div class="rows">
        <button class="row-item" id="weak-row" type="button">
          <span class="glyph">${curLesson ? curLesson.lesson.glyph : '済'}</span>
          <span class="row-main"><span class="row-title">${curLesson ? 'Lanjutkan: '+esc(curLesson.lesson.title) : 'Semua bab selesai'}</span><span class="row-sub">${curLesson ? 'Bab '+(curLesson.chapterIndex+1)+' · '+esc(curLesson.chapter.title) : 'Uji semuanya di latihan campuran'}</span></span>${ICON.chev}
        </button>
        <button class="row-item" id="review-row" type="button" ${reviewN ? '' : 'disabled'}>
          <span class="glyph">復</span>
          <span class="row-main"><span class="row-title">Ulasan</span><span class="row-sub">${reviewN ? reviewN+' item jatuh tempo' : 'Belum ada yang jatuh tempo'}</span></span>${reviewN ? ICON.chev : ''}
        </button>
      </div>
    </section>

    <section class="section">
      <h2>Level ${lvl.level}</h2>
      <span class="row-sub" style="margin-bottom:10px">${lvl.cur} dari ${lvl.need} XP menuju level ${lvl.level+1}</span>
      ${barHtml(100*lvl.cur/lvl.need)}
    </section>

    <section class="section">
      <h2>Kanji hari ini</h2>
      <div class="kotd">
        <button class="kotd-glyph" id="kotd" type="button" aria-label="Dengarkan ${esc(kd.k)}">${kd.k}</button>
        <div class="kotd-info">
          <div class="kotd-mean">${esc(kd.mean)}</div>
          <span class="row-sub">On: ${esc(kd.on)}</span>
          <span class="row-sub">Kun: ${esc(kd.kun)}</span>
          <span class="row-sub" style="margin-top:8px">${esc(kd.ex)}</span>
        </div>
      </div>
    </section>

    <section class="section">
      <h2>Kemajuan</h2>
      <p class="lead" style="margin:0 0 6px">${totalPct}% dari seluruh materi sudah kamu kuasai.</p>
      <div style="border-top:1px solid var(--line);margin-top:12px">
        ${progressLine('Hiragana', kanaDone, kanaTotal)}
        ${progressLine('Katakana', kataDone, kataTotal)}
        ${progressLine('Kosakata', vocabDone, VOCAB.length)}
        ${progressLine('Kanji', kanjiDone, KANJI.length)}
        ${progressLine('Angka', numberDone, NUMBERS.length)}
        ${progressLine('Percakapan', convDone, CONVERSATIONS.length)}
        ${progressLine('Tata Bahasa', grammarDone, GRAMMAR.length)}
      </div>
    </section>

    <section class="section">
      <h2>Pekan ini</h2>
      <div class="week">
        ${week.map(d=>`<div class="wk ${d.isToday?'today':''}"><div class="wk-track"><i style="height:${d.xp>0 ? Math.max(10, Math.round(100*d.xp/maxWeek)) : 4}%"></i></div><span>${d.label}</span></div>`).join('')}
      </div>
    </section>
    ${window.fbUser ? '' : '<p class="foot">Progres tersimpan di perangkat ini. Masuk lewat tab Progres untuk menyimpannya ke akun.</p>'}
  `;
  $('#greet').onclick = ()=> speak(g.jp);
  $('#kotd').onclick = ()=> speak(kd.k);
  $('#weak-row').onclick = ()=> curLesson ? openLesson(curLesson.lesson.id) : startMixedQuiz();
  if(reviewN) $('#review-row').onclick = startReviewQuiz;
}

function renderBelajar(){
  const kanaTotal = HIRAGANA.length + HIRAGANA_DAKUTEN.length + HIRAGANA_YOON.length;
  const kataTotal = KATAKANA.length + KATAKANA_DAKUTEN.length + KATAKANA_YOON.length;
  const items = [
    {glyph:'あ', title:'Hiragana', sub:'ひらがな', total:kanaTotal, done:Object.keys(stats.kanaKnown).length, tab:'kana', mode:'hiragana', readKey:'hiragana'},
    {glyph:'ア', title:'Katakana', sub:'カタカナ', total:kataTotal, done:Object.keys(stats.katakanaKnown).length, tab:'kana', mode:'katakana', readKey:'katakana'},
    {glyph:'文', title:'Tata Bahasa', sub:'Pola kalimat N5', total:GRAMMAR.length, done:Object.keys(stats.grammarMastered).length, tab:'grammar', readKey:'grammar'},
    {glyph:'語', title:'Kosakata', sub:'Kata sehari-hari N5', total:VOCAB.length, done:Object.keys(stats.vocabMastered).length, tab:'vocab', readKey:'vocab'},
    {glyph:'数', title:'Angka & Kata Bilangan', sub:'1 sampai 100 dan counters', total:NUMBERS.length, done:Object.keys(stats.numberKnown).length, tab:'numbers', readKey:'numbers'},
    {glyph:'会', title:'Percakapan', sub:CONVERSATIONS.length+' situasi', total:CONVERSATIONS.length, done:Object.keys(stats.conversationKnown).length, tab:'conversations', readKey:'conversations'},
    {glyph:'読', title:'Membaca', sub:'Bacaan pendek N5', total:READINGS.length, done:READINGS.filter((r,i)=>stats.lessonsDone && stats.lessonsDone['bacaan-'+i]).length, tab:'reading', readKey:'reading'},
    {glyph:'漢', title:'Kanji', sub:'Kanji dasar N5', total:KANJI.length, done:Object.keys(stats.kanjiKnown).length, tab:'kanji', readKey:'kanji'},
  ];
  const rec = weakestCategory();
  const recIdx = items.findIndex(it => it.tab === rec.tab && it.mode === rec.mode);
  app.innerHTML = `
    <section class="page-head">
      <h1>Belajar</h1>
      <p class="lead">Pustaka materi untuk dibaca kapan saja. Jalur belajar utamanya ada di menu Latihan, tersusun per bab.</p>
    </section>
    <div class="path">
      ${items.map((it,i)=>{
        const pct = Math.round(100*it.done/it.total);
        return `<button class="step" type="button" data-i="${i}">
          <span class="node" style="--p:${pct}"><span class="node-in">${it.glyph}</span></span>
          <span class="row-main"><span class="row-title">${it.title}${i===recIdx ? '<span class="tag on">Lanjutkan</span>' : ''}${stats.materialRead && stats.materialRead[it.readKey] ? '<span class="tag">Sudah dibaca</span>' : ''}</span><span class="row-sub">${it.sub}, ${it.done} dari ${it.total}</span></span>${ICON.chev}
        </button>`;
      }).join('')}
    </div>`;
  app.querySelectorAll('.step').forEach(b=>{
    b.onclick = ()=>{
      const it = items[Number(b.dataset.i)];
      if(it.mode){ kanaMode = it.mode; kanaSection = 'basic'; }
      if(!stats.materialRead) stats.materialRead = {};
      stats.materialRead[it.readKey] = true;
      save('nihongo_stats', stats);
      materialReturn = 'belajar';
      goto(it.tab);
    };
  });
}

function renderNumbers(){
  const [lo,hi] = NUMBER_GROUPS[numberSection];
  const set = NUMBERS.filter(n=>n.num>=lo && n.num<=hi);
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Angka 1-100</h1>
      <p class="lead">Angka 1-10 punya kata sendiri. 11-19 dibentuk dari 十 (juu) ditambah satuan. Puluhan adalah angka ditambah 十, dan 21-99 adalah puluhan ditambah satuan. Contoh: 二十三 (nijuusan) berarti 20 + 3.</p>
    </section>
    <div style="margin-top:22px">${seg(NUMBER_GROUPS.map((g,i)=>({v:i, label:g[0]+'-'+g[1]})), numberSection, 'data-sec')}</div>
    <div class="glyph-grid cols-3" id="number-grid" style="margin-top:16px">
      ${set.map(n=>`<button class="cell ${stats.numberKnown[n.num]?'known':''}" type="button" data-num="${n.num}"><span class="g">${n.kanji}</span><span class="r">${n.num}, ${n.ro}</span></button>`).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan angka</button><button class="btn quiet" id="counters-btn" type="button">Kata bilangan (counters)</button></div>`;
  $('#back-btn').onclick = ()=> goto(materialReturn);
  $('#quiz-btn').onclick = startNumberQuiz;
  $('#counters-btn').onclick = ()=> goto('counters');
  app.querySelectorAll('[data-sec]').forEach(b=>{
    b.onclick = ()=>{ numberSection = Number(b.dataset.sec); renderNumbers(); };
  });
  app.querySelectorAll('.cell').forEach(c=>{
    c.onclick = ()=>{
      const n = NUMBERS.find(x=>x.num===Number(c.dataset.num));
      speak(n.kanji);
      stats.numberKnown[n.num] = true;
      c.classList.add('known');
      save('nihongo_stats', stats);
    };
  });
}

function startNumberQuiz(){
  runQuiz(NUMBERS.map(n=>({q:n.kanji, a:n.ro, opts:'number'})), 'Angka');
}

function renderCounters(){
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Kata bilangan</h1>
      <p class="lead">Di bahasa Jepang, menghitung benda memakai kata bilangan khusus sesuai jenis bendanya. Ini yang paling sering dipakai di level N5.</p>
    </section>
    ${COUNTERS.map(c=>`
      <section class="section" style="margin-top:28px">
        <h2>${esc(c.counter)} <span class="row-sub">— ${esc(c.use)}</span></h2>
        <div class="rows" style="margin-top:12px">
          ${c.examples.map(([jp,ro,id])=>`
            <div class="kv"><span class="jp" style="color:var(--sumi)">${esc(jp)}</span>
            <span style="text-align:right">${esc(ro)} <span class="muted">· ${esc(id)}</span>
            <button class="icon-btn" type="button" data-speak="${esc(jp)}" aria-label="Dengarkan ${esc(jp)}">${ICON.speak}</button></span></div>`).join('')}
        </div>
      </section>`).join('')}
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan kata bilangan</button></div>`;
  $('#back-btn').onclick = ()=> goto(materialReturn);
  $('#quiz-btn').onclick = ()=>{
    const items = COUNTERS.flatMap(c=>c.examples.map(([jp,ro,id])=>
      ({q:jp, a:ro, opts:'counter', sub:`${c.counter} — ${id}`})));
    runQuiz(items, 'Kata bilangan');
  };
  wireSpeak();
}

function renderReading(){
  const order = READINGS.map((r,i)=>i)
    .sort((a,b)=> (a===readingIndex ? -1 : b===readingIndex ? 1 : a-b));
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Membaca</h1>
      <p class="lead">Bacaan pendek level N5. Baca teks Jepangnya dulu, dengarkan suaranya, lalu kerjakan pertanyaannya.</p>
      ${furiganaToggleHtml()}
    </section>
    ${order.map(i=>{
      const r = READINGS[i];
      const done = stats.lessonsDone && stats.lessonsDone['bacaan-'+i];
      return `
      <article class="gram" id="reading-${i}">
        <div class="gram-head"><span class="gram-pat">${esc(r.title)}</span>${done ? '<span class="tag on">Selesai</span>' : ''}</div>
        <p class="reading-text jp">${rubyHtml(FURIGANA_READINGS[i], r.text)}</p>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn quiet" type="button" data-speak="${esc(r.text)}">Dengarkan</button>
          <button class="btn quiet" type="button" data-toggle="${i}">Romaji & terjemahan</button>
        </div>
        <div class="note hidden" id="reading-detail-${i}">
          <span class="row-sub">${esc(r.ro)}</span>
          <span class="row-sub">${esc(r.id)}</span>
        </div>
        <div class="actions" style="margin-top:14px">
          <button class="btn" type="button" data-reading-quiz="${i}">Jawab pertanyaan</button>
        </div>
      </article>`;
    }).join('')}`;
  $('#back-btn').onclick = ()=> goto(materialReturn);
  wireSpeak();
  wireFuriganaToggle(renderReading);
  app.querySelectorAll('[data-toggle]').forEach(b=>{
    b.onclick = ()=> $('#reading-detail-'+b.dataset.toggle).classList.toggle('hidden');
  });
  app.querySelectorAll('[data-reading-quiz]').forEach(b=>{
    b.onclick = ()=>{
      const i = Number(b.dataset.readingQuiz), r = READINGS[i];
      const start = ()=> runQuiz(
        r.questions.map(qq=>({q:qq.q, a:qq.a, opts:'reading', sub:r.text, wrong:qq.wrong})),
        'Bacaan: '+r.title,
        { lessonId:'bacaan-'+i, onRestart:start });
      start();
    };
  });
}

function renderConversations(){
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Percakapan</h1>
      <p class="lead">Dialog untuk situasi sehari-hari. Dengarkan tiap kalimat, lalu tandai kalau sudah paham.</p>
    </section>
    <div class="rows" style="margin-top:22px">
      ${CONVERSATIONS.map((c,i)=>`
        <button class="row-item" type="button" data-idx="${i}">
          <span class="row-main"><span class="row-title">${esc(c.title)}</span><span class="row-sub">${c.lines.length} baris dialog</span></span>
          <span class="meta">${stats.conversationKnown[i] ? 'Selesai' : ''}</span>${ICON.chev}
        </button>`).join('')}
    </div>`;
  $('#back-btn').onclick = ()=> goto(materialReturn);
  app.querySelectorAll('[data-idx]').forEach(b=>{
    b.onclick = ()=>{ conversationIndex = Number(b.dataset.idx); conversationReturn = 'conversations'; goto('conversation-detail'); };
  });
}

function renderConversationDetail(){
  const c = CONVERSATIONS[conversationIndex];
  const done = !!stats.conversationKnown[conversationIndex];
  app.innerHTML = `
    ${backButton(conversationReturn==='lesson' ? 'Pelajaran' : 'Percakapan')}
    <section class="page-head"><h1>${esc(c.title)}</h1>${furiganaToggleHtml()}</section>
    <div class="chat">
      ${c.lines.map((l,li)=>`
        <div class="bubble ${l.sp.toLowerCase()}">
          <div class="b-jp"><span>${rubyHtml(FURIGANA_CONVERSATIONS[conversationIndex] && FURIGANA_CONVERSATIONS[conversationIndex][li], l.jp)}</span><button class="icon-btn" type="button" data-speak="${esc(l.jp)}" aria-label="Dengarkan">${ICON.speak}</button></div>
          <span class="row-sub">${esc(l.ro)}</span>
          <span class="row-sub" style="color:var(--sumi)">${esc(l.id)}</span>
        </div>`).join('')}
    </div>
    <div class="actions"><button class="btn ${done?'quiet':''}" id="conv-done" type="button">${done ? 'Sudah selesai dipelajari' : 'Tandai selesai dipelajari'}</button></div>`;
  $('#back-btn').onclick = ()=> goto(conversationReturn);
  wireSpeak();
  wireFuriganaToggle(renderConversationDetail);
  $('#conv-done').onclick = ()=>{
    stats.conversationKnown[conversationIndex] = true;
    save('nihongo_stats', stats);
    renderConversationDetail();
  };
}

function startConversationQuiz(){
  const allLines = CONVERSATIONS.flatMap(c=>c.lines);
  const items = allLines.map(l=>({q:l.jp, a:l.id, opts:'conversation'}));
  runQuiz(items, 'Percakapan');
}

function renderKana(){
  const isHira = kanaMode === 'hiragana';
  const known = isHira ? stats.kanaKnown : stats.katakanaKnown;
  const sets = isHira
    ? {basic:HIRAGANA, dakuten:HIRAGANA_DAKUTEN, yoon:HIRAGANA_YOON}
    : {basic:KATAKANA, dakuten:KATAKANA_DAKUTEN, yoon:KATAKANA_YOON};
  const totalCount = sets.basic.length + sets.dakuten.length + sets.yoon.length;
  const set = sets[kanaSection];
  const label = {basic:'huruf dasar', dakuten:'dakuten', yoon:'kombinasi'}[kanaSection];
  const hints = {
    basic: sets.basic.length + ' huruf dasar.',
    dakuten: isHira ? 'Huruf bersuara dan setengah bersuara, seperti が, ざ, ば, dan ぱ.' : 'Huruf bersuara dan setengah bersuara, seperti ガ, ザ, バ, dan パ.',
    yoon: isHira ? 'Gabungan huruf kecil, seperti きゃ, しゅ, dan ちょ.' : 'Gabungan huruf kecil, seperti キャ, シュ, dan チョ.',
  };
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>${isHira ? 'Hiragana' : 'Katakana'}</h1>
      <p class="lead">${totalCount} karakter. Ketuk untuk mendengar dan menandai sudah hafal. Nyalakan mode goresan untuk melihat urutan menulis, berlatih menjiplak goresannya, dan hurufnya otomatis ditandai hafal.</p>
      <button class="mode-chip ${kanaStrokeMode?'on':''}" id="stroke-mode" type="button" aria-pressed="${kanaStrokeMode}">✎ Mode urutan goresan ${kanaStrokeMode?'aktif':'mati'}</button>
    </section>
    <div style="margin-top:22px">
      ${seg([{v:'hiragana',label:'Hiragana'},{v:'katakana',label:'Katakana'}], kanaMode, 'data-mode')}
      ${seg([{v:'basic',label:'Dasar'},{v:'dakuten',label:'Dakuten'},{v:'yoon',label:'Kombinasi'}], kanaSection, 'data-sec')}
    </div>
    <p class="hint">${hints[kanaSection]}</p>
    <div class="glyph-grid" id="kana-grid">
      ${set.map(([jp,ro])=>`<button class="cell ${known[jp]?'known':''}" type="button" data-jp="${esc(jp)}"><span class="g">${jp}</span><span class="r">${ro}</span></button>`).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan ${label}</button></div>`;
  $('#back-btn').onclick = ()=> goto(materialReturn);
  $('#quiz-btn').onclick = startKanaQuiz;
  app.querySelectorAll('[data-mode]').forEach(b=>{
    b.onclick = ()=>{ kanaMode = b.dataset.mode; kanaSection = 'basic'; renderKana(); };
  });
  app.querySelectorAll('[data-sec]').forEach(b=>{
    b.onclick = ()=>{ kanaSection = b.dataset.sec; renderKana(); };
  });
  $('#stroke-mode').onclick = ()=>{ kanaStrokeMode = !kanaStrokeMode; renderKana(); };
  app.querySelectorAll('.cell').forEach(c=>{
    c.onclick = ()=>{
      if(kanaStrokeMode){
        const sequence = [...sets.basic, ...sets.dakuten, ...sets.yoon].map(([jp])=>jp);
        const openAt = idx=>{
          const jp = sequence[idx];
          openStroke(jp, null, {store: isHira ? 'kanaKnown' : 'katakanaKnown',
            onKnown: on=>{ const cell = app.querySelector(`.cell[data-jp="${CSS.escape(jp)}"]`);
              if(cell) cell.classList.toggle('known', on); },
            onContinue: idx + 1 < sequence.length ? ()=> openAt(idx + 1) : null});
        };
        openAt(sequence.indexOf(c.dataset.jp));
        return;
      }
      speak(c.dataset.jp);
      known[c.dataset.jp] = true;
      c.classList.add('known');
      save('nihongo_stats', stats);
    };
  });
}

function startKanaQuiz(){
  const isHira = kanaMode === 'hiragana';
  const sets = isHira
    ? {basic:HIRAGANA, dakuten:HIRAGANA_DAKUTEN, yoon:HIRAGANA_YOON}
    : {basic:KATAKANA, dakuten:KATAKANA_DAKUTEN, yoon:KATAKANA_YOON};
  const set = sets[kanaSection];
  const kind = kanaSection === 'basic' ? (isHira ? 'kana' : 'katakana') : (isHira ? 'kana-ext' : 'katakana-ext');
  const title = (isHira ? 'Hiragana' : 'Katakana') + ' - ' + ({basic:'Dasar', dakuten:'Dakuten', yoon:'Kombinasi'}[kanaSection]);
  runQuiz(set.map(([jp,ro])=>({q:jp, a:ro, opts:kind})), title);
}

function renderKanji(){
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Kanji</h1>
      <p class="lead">${KANJI.length} kanji dasar. Ini baru sebagian dari sekitar 100 kanji N5, dan akan terus ditambah.</p>
    </section>
    <div class="rows" style="margin-top:22px">
      ${KANJI.map(item=>`
        <div class="krow">
          <button class="kglyph" type="button" data-speak="${esc(item.k)}" aria-label="Dengarkan ${esc(item.k)}">${item.k}</button>
          <div class="row-main">
            <span class="row-title">${esc(item.mean)}</span>
            <span class="row-sub">On: ${esc(item.on)}. Kun: ${esc(item.kun)}</span>
            <span class="row-sub">${esc(item.ex)}</span>
          </div>
          <button class="icon-btn" type="button" data-stroke="${esc(item.k)}" aria-label="Urutan goresan ${esc(item.k)}" title="Urutan goresan">✎</button>
          <button class="check ${stats.kanjiKnown[item.k]?'on':''}" type="button" data-k="${esc(item.k)}" aria-label="Tandai hafal" aria-pressed="${!!stats.kanjiKnown[item.k]}">${ICON.check}</button>
        </div>`).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan kanji</button></div>`;
  $('#back-btn').onclick = ()=> goto(materialReturn);
  $('#quiz-btn').onclick = startKanjiQuiz;
  wireSpeak();
  app.querySelectorAll('[data-stroke]').forEach(b=>{
    b.onclick = ()=>{
      const sequence = KANJI.map(item=>item.k);
      const openAt = idx=>{
        const k = sequence[idx];
        openStroke(k, null, {store:'kanjiKnown',
          onKnown: on=>{ const chk = app.querySelector(`.check[data-k="${CSS.escape(k)}"]`);
            if(chk){ chk.classList.toggle('on', on); chk.setAttribute('aria-pressed', String(on)); } },
          onContinue: idx + 1 < sequence.length ? ()=> openAt(idx + 1) : null});
      };
      openAt(sequence.indexOf(b.dataset.stroke));
    };
  });
  app.querySelectorAll('.check').forEach(b=>{
    b.onclick = ()=>{
      const k = b.dataset.k;
      if(stats.kanjiKnown[k]){ delete stats.kanjiKnown[k]; } else { stats.kanjiKnown[k] = true; }
      b.classList.toggle('on', !!stats.kanjiKnown[k]);
      b.setAttribute('aria-pressed', String(!!stats.kanjiKnown[k]));
      save('nihongo_stats', stats);
    };
  });
}

function startKanjiQuiz(){ runQuiz(KANJI.map(item=>({q:item.k, a:item.mean, opts:'kanji'})), 'Kanji'); }

function renderGrammar(){
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Tata bahasa</h1>
      <p class="lead">${GRAMMAR.length} pola kalimat N5, lengkap dengan kegunaan dan contoh.</p>
    </section>
    <input class="input" type="search" id="grammar-search" placeholder="Cari pola, arti, atau contoh" aria-label="Cari tata bahasa">
    <p class="hint" id="grammar-count"></p>
    <div style="border-top:1px solid var(--line);margin-top:6px" id="grammar-list"></div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan tata bahasa</button></div>`;
  const drawGrammar = (q)=>{
    const needle = (q||'').trim().toLowerCase();
    const list = needle ? GRAMMAR.filter(g=> [g.pattern,g.meaning,g.explain,g.ex.jp,g.ex.ro,g.ex.id].some(x=>x.toLowerCase().includes(needle))) : GRAMMAR;
    $('#grammar-count').textContent = needle ? `${list.length} pola cocok dengan "${q.trim()}".` : '';
    $('#grammar-list').innerHTML = list.length ? list.map(g=>`
        <article class="gram">
          <div class="gram-head"><span class="gram-pat">${esc(g.pattern)}</span><span class="tag">${esc(g.lvl)}</span></div>
          <span class="row-title">${esc(g.meaning)}</span>
          <span class="row-sub">${esc(g.explain)}</span>
          <div class="note">
            <div class="note-jp"><span>${esc(g.ex.jp)}</span><button class="icon-btn" type="button" data-speak="${esc(g.ex.jp)}" aria-label="Dengarkan contoh">${ICON.speak}</button></div>
            <span class="row-sub">${esc(g.ex.ro)}</span>
            <span class="row-sub">${esc(g.ex.id)}</span>
          </div>
        </article>`).join('') : '<p class="lead" style="padding:18px 0">Tidak ada pola yang cocok. Coba kata kunci lain.</p>';
    wireSpeak();
  };
  drawGrammar('');
  $('#grammar-search').addEventListener('input', e=> drawGrammar(e.target.value));
  $('#back-btn').onclick = ()=> goto(materialReturn);
  $('#quiz-btn').onclick = startGrammarQuiz;
}

function startGrammarQuiz(){
  runQuiz(GRAMMAR.map(g=>({q:g.pattern, a:g.meaning, opts:'grammar'})), 'Grammar');
}

function renderVocab(){
  const filtered = VOCAB;
  const store = srsStore(), now = Date.now();
  app.innerHTML = `
    ${backButton(materialReturn==='lesson' ? 'Pelajaran' : 'Belajar')}
    <section class="page-head">
      <h1>Kosakata</h1>
      <p class="lead">${filtered.length} kata N5. Ketuk kata untuk melihat detail.</p>
    </section>
    <input class="input" type="search" id="vocab-search" placeholder="Cari kata: Jepang, romaji, arti, atau kategori" aria-label="Cari kosakata">
    <p class="hint" id="vocab-count"></p>
    <div class="rows" id="vocab-list"></div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan kosakata N5</button></div>`;
  const drawVocab = (q)=>{
    const needle = (q||'').trim().toLowerCase();
    const list = needle
      ? filtered.filter(w=> [w.jp,w.ro,w.id,w.cat].some(x=>x.toLowerCase().includes(needle)))
      : filtered;
    $('#vocab-count').textContent = needle
      ? `${list.length} kata cocok dengan "${q.trim()}".`
      : 'Titik di kanan menunjukkan kekuatan hafalan: kosong berarti belum dicoba, garis berarti sedang dipelajari, penuh berarti sudah kuat.';
    $('#vocab-list').innerHTML = list.length ? list.map(w=>{
        const e = store['v:'+w.jp];
        const state = !e ? '' : (e.b >= 3 ? 'strong' : 'try');
        const sched = e ? ' Ulang berikutnya: ' + (e.d <= now ? 'sekarang' : fmtIn(e.d-now)) + '.' : '';
        return `<div class="vrow">
          <button class="vmain" type="button" aria-expanded="false">
            <span class="vjp">${esc(w.jp)}</span>
            <span class="vsub">${esc(w.ro)}, ${esc(w.id)}</span>
          </button>
          <span class="dot ${state}" aria-hidden="true"></span>
          <button class="icon-btn" type="button" data-speak="${esc(w.jp)}" aria-label="Dengarkan ${esc(w.jp)}">${ICON.speak}</button>
          <div class="vdetail hidden">Kategori ${esc(w.cat)}, level ${esc(w.lvl)}.${sched}</div>
        </div>`;
      }).join('') : '<p class="lead" style="padding:18px 0">Tidak ada kata yang cocok. Coba kata kunci lain.</p>';
    wireSpeak();
    app.querySelectorAll('.vmain').forEach(b=>{
      b.onclick = ()=>{
        const d = b.parentElement.querySelector('.vdetail');
        const open = d.classList.toggle('hidden') === false;
        b.setAttribute('aria-expanded', String(open));
      };
    });
  };
  drawVocab('');
  $('#vocab-search').addEventListener('input', e=> drawVocab(e.target.value));
  $('#back-btn').onclick = ()=> goto(materialReturn);
  $('#quiz-btn').onclick = ()=> startVocabQuiz();
}

function shuffleArr(a){ return a.slice().sort(()=>Math.random()-0.5); }

function startVocabQuiz(){
  runQuiz(VOCAB.map(w=>({q:w.jp, a:w.id, opts:'vocab'})), 'Kosakata N5');
}

// ---------- jalur belajar per bab (menu utama) ----------
function lessonMastered(lesson){
  const store = stats[lesson.mastery.store] || {};
  return lesson.mastery.keys.filter(k=>store[k]).length;
}
function lessonDone(lesson){
  if(stats.lessonsDone && stats.lessonsDone[lesson.id]) return true;
  // Progres lama tetap dihitung: materi yang sudah >=80% dikuasai = selesai.
  return lesson.mastery.keys.length > 0
    && lessonMastered(lesson) / lesson.mastery.keys.length >= 0.8;
}
function lessonStates(){
  let prevDone = true;
  return ALL_LESSONS.map(entry=>{
    const done = lessonDone(entry.lesson);
    const unlocked = prevDone || done;
    const state = done ? 'done' : (unlocked ? 'current' : 'locked');
    prevDone = done;
    return {...entry, done, unlocked, state};
  });
}
function openLesson(id){
  currentLessonId = id;
  goto('lesson');
}
function openMaterial(lesson){
  const m = lesson.material;
  if(m.kanaMode){ kanaMode = m.kanaMode; kanaSection = m.kanaSection || 'basic'; }
  if(m.vocabLevel) vocabLevel = m.vocabLevel;
  if(m.numberSection !== undefined) numberSection = m.numberSection;
  if(m.readingIndex !== undefined) readingIndex = m.readingIndex;
  if(m.conversationIndex !== undefined){
    conversationIndex = m.conversationIndex;
    conversationReturn = 'lesson';
  }
  materialReturn = 'lesson';
  goto(m.tab);
}
function startLessonQuiz(entry){
  const title = `Bab ${entry.chapterIndex+1} · ${entry.lesson.title}`;
  runQuiz(entry.lesson.items.map(it=>({...it})), title, {
    lessonId: entry.lesson.id,
    onRestart: ()=> startLessonQuiz(entry),
  });
}

function renderQuizHub(){
  const states = lessonStates();
  const doneCount = states.filter(s=>s.done).length;
  const pct = Math.round(100*doneCount/states.length);
  const current = states.find(s=>s.state==='current') || null;
  const reviewN = reviewCount();
  const lvl = levelInfo(stats.xp);
  const offsets = [0, 64, 96, 64, 0, -64, -96, -64];
  const lockSvg = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const checkSvg = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

  const hero = current ? `
    <section class="continue-card" style="--ch:${current.chapter.color}">
      <span class="continue-kicker">Lanjutkan belajar</span>
      <h2>Bab ${current.chapterIndex+1} · ${esc(current.lesson.title)}</h2>
      <p>${esc(current.lesson.sub)}</p>
      <button class="btn continue-btn" id="continue-btn" type="button">Mulai pelajaran</button>
    </section>` : `
    <section class="continue-card" style="--ch:var(--ai)">
      <span class="continue-kicker">Semua bab selesai</span>
      <h2>Hebat, jalur belajar tuntas</h2>
      <p>Ulangi pelajaran mana pun, atau uji semuanya di latihan campuran.</p>
      <button class="btn continue-btn" id="continue-btn" type="button">Latihan campuran</button>
    </section>`;

  const chaptersHtml = CHAPTERS.map((chapter, ci)=>{
    const mine = states.filter(s=>s.chapterIndex===ci);
    const chDone = mine.filter(s=>s.done).length;
    const chPct = Math.round(100*chDone/mine.length);
    return `
    <section class="chapter" style="--ch:${chapter.color}">
      <div class="chapter-head">
        <div class="chapter-head-main">
          <span class="chapter-kicker">Bab ${ci+1}</span>
          <h2>${esc(chapter.title)}</h2>
          <p>${esc(chapter.sub)}</p>
        </div>
        <span class="chapter-glyph" aria-hidden="true">${chapter.glyph}</span>
        <div class="chapter-progress">
          <span>${chDone} dari ${mine.length} pelajaran</span>
          <div class="chapter-bar"><i style="width:${chPct}%"></i></div>
        </div>
      </div>
      <div class="lesson-path">
        ${mine.map((s, li)=>{
          const mastered = lessonMastered(s.lesson);
          const total = s.lesson.mastery.keys.length;
          const nodeInner = s.state==='done' ? checkSvg : (s.state==='locked' ? lockSvg : `<span class="lesson-glyph">${s.lesson.glyph}</span>`);
          const labelSub = s.state==='locked' ? 'Terkunci'
            : s.state==='done' ? 'Selesai'
            : `${mastered} dari ${total} materi dikuasai`;
          return `
          <div class="lesson-row">
            <div class="lesson-node-wrap" style="--off:${offsets[li % offsets.length]}px">
              ${s.state==='current' ? '<span class="start-bubble">Mulai</span>' : ''}
              <button class="lesson-node ${s.state}" type="button" data-lesson="${s.lesson.id}"
                aria-label="${esc(s.lesson.title)}${s.state==='locked' ? ' (terkunci)' : ''}">
                ${nodeInner}
              </button>
              <span class="lesson-label">${esc(s.lesson.title)}</span>
              <span class="lesson-label-sub">${labelSub}</span>
            </div>
          </div>`;
        }).join('')}
      </div>
    </section>`;
  }).join('');

  app.innerHTML = `
    <section class="page-head">
      <h1>Latihan</h1>
      <p class="lead">Jalur belajarmu per bab, dari hiragana sampai kanji. Selesaikan satu pelajaran untuk membuka berikutnya.</p>
      <div class="stat-chips">
        <span class="stat-chip"><b>${stats.streak}</b> hari beruntun</span>
        <span class="stat-chip"><b>${stats.xp}</b> XP · level ${lvl.level}</span>
        <span class="stat-chip"><b>${doneCount}/${states.length}</b> pelajaran</span>
      </div>
      <div style="margin-top:14px">${barHtml(pct)}</div>
    </section>
    ${dailyCardHtml()}
    ${stats.placementDone ? '' : `<div class="rows" style="margin-top:18px"><button class="row-item" id="hub-placement" type="button">
      <span class="glyph">測</span>
      <span class="row-main"><span class="row-title">Sudah bisa sebagian?</span><span class="row-sub">Ikuti tes penempatan singkat untuk melewati bab yang sudah kamu kuasai</span></span>${ICON.chev}
    </button></div>`}
    ${hero}
    ${reviewN ? `
    <div class="rows" style="margin-top:18px">
      <button class="row-item" id="hub-review" type="button">
        <span class="glyph">復</span>
        <span class="row-main"><span class="row-title">Ulasan jatuh tempo</span><span class="row-sub">${reviewN} materi siap diulang sebelum kamu lupa</span></span>${ICON.chev}
      </button>
    </div>` : ''}
    ${chaptersHtml}
    <section class="section">
      <h2>Latihan bebas</h2>
      <div class="rows">
        <button class="row-item" id="hub-review2" type="button" ${reviewN ? '' : 'disabled'}>
          <span class="glyph">復</span>
          <span class="row-main"><span class="row-title">Ulasan</span><span class="row-sub">${reviewN ? reviewN+' item jatuh tempo' : 'Belum ada yang jatuh tempo'}</span></span>${reviewN ? ICON.chev : ''}
        </button>
        <button class="row-item" id="hub-mixed" type="button">
          <span class="glyph">混</span>
          <span class="row-main"><span class="row-title">Campuran</span><span class="row-sub">Semua materi sekaligus, tanpa urutan bab</span></span>${ICON.chev}
        </button>
        <button class="row-item" id="hub-listening" type="button">
          <span class="glyph">聞</span>
          <span class="row-main"><span class="row-title">Mendengarkan</span><span class="row-sub">Dengarkan kata dan kalimat, pilih artinya</span></span>${ICON.chev}
        </button>
        <button class="row-item" id="hub-minitest" type="button">
          <span class="glyph">試</span>
          <span class="row-main"><span class="row-title">Mini test N5</span><span class="row-sub">30 soal campuran seperti ujian: kata, grammar, kanji, angka</span></span>${ICON.chev}
        </button>
      </div>
    </section>`;

  $('#continue-btn').onclick = ()=> current ? openLesson(current.lesson.id) : startMixedQuiz();
  if(reviewN) $('#hub-review').onclick = startReviewQuiz;
  const hubPlacement = $('#hub-placement'); if(hubPlacement) hubPlacement.onclick = startPlacementTest;
  if(reviewN) $('#hub-review2').onclick = startReviewQuiz;
  $('#hub-mixed').onclick = startMixedQuiz;
  $('#hub-listening').onclick = startListeningQuiz;
  $('#hub-minitest').onclick = startMiniTest;
  app.querySelectorAll('[data-lesson]').forEach(b=>{
    b.onclick = ()=> openLesson(b.dataset.lesson);
  });
}

function renderLesson(){
  const states = lessonStates();
  const entry = states.find(s=>s.lesson.id===currentLessonId)
    || states.find(s=>s.state==='current') || states[0];
  const { chapter, lesson } = entry;
  const idx = states.indexOf(entry);
  const prev = idx > 0 ? states[idx-1] : null;
  const mastered = lessonMastered(lesson);
  const total = lesson.mastery.keys.length;
  const status = entry.state==='done' ? 'Selesai'
    : entry.state==='locked' ? 'Terkunci' : 'Sedang dipelajari';
  const preview = lesson.items.slice(0, 14);
  const rest = lesson.items.length - preview.length;

  app.innerHTML = `
    ${backButton('Latihan')}
    <section class="chapter-head lesson-banner" style="--ch:${chapter.color}">
      <div class="chapter-head-main">
        <span class="chapter-kicker">Bab ${entry.chapterIndex+1} · ${esc(chapter.title)}</span>
        <h2>${esc(lesson.title)}</h2>
        <p>${esc(lesson.sub)}</p>
      </div>
      <span class="chapter-glyph" aria-hidden="true">${lesson.glyph}</span>
    </section>
    <div class="stat-chips" style="margin-top:18px">
      <span class="stat-chip">${status}</span>
      <span class="stat-chip"><b>${Math.min(20, lesson.items.length)}</b> soal kuis</span>
      <span class="stat-chip"><b>${mastered}/${total}</b> materi dikuasai</span>
    </div>
    <section class="section" style="margin-top:28px">
      <h2>Materi pelajaran ini</h2>
      <div class="preview-chips">
        ${preview.map(it=>`<span class="preview-chip jp">${esc(it.q)}</span>`).join('')}
        ${rest > 0 ? `<span class="preview-chip muted">+${rest} lagi</span>` : ''}
      </div>
      <p class="hint">Kuis berisi pilihan ganda dan ketik jawaban. Skor minimal 60% untuk menyelesaikan pelajaran dan membuka pelajaran berikutnya.</p>
    </section>
    ${entry.state==='locked' && prev ? `<p class="lead">Pelajaran ini terbuka setelah kamu menyelesaikan <b>${esc(prev.lesson.title)}</b>. Materinya tetap bisa kamu intip lewat tombol di bawah.</p>` : ''}
    <div class="actions">
      <button class="btn" id="lesson-quiz" type="button" ${entry.state==='locked' ? 'disabled' : ''}>${entry.state==='done' ? 'Ulangi kuis' : 'Mulai kuis'}</button>
      <button class="btn quiet" id="lesson-material" type="button">Pelajari materi dulu</button>
    </div>`;
  $('#back-btn').onclick = ()=> goto('quiz');
  if(entry.state !== 'locked') $('#lesson-quiz').onclick = ()=> startLessonQuiz(entry);
  $('#lesson-material').onclick = ()=> openMaterial(lesson);
}

function mixedPool(){
  return [
    ...HIRAGANA.map(([jp,ro])=>({q:jp,a:ro,opts:'kana'})),
    ...KATAKANA.map(([jp,ro])=>({q:jp,a:ro,opts:'katakana'})),
    ...HIRAGANA_DAKUTEN.map(([jp,ro])=>({q:jp,a:ro,opts:'kana-ext'})),
    ...HIRAGANA_YOON.map(([jp,ro])=>({q:jp,a:ro,opts:'kana-ext'})),
    ...KATAKANA_DAKUTEN.map(([jp,ro])=>({q:jp,a:ro,opts:'katakana-ext'})),
    ...KATAKANA_YOON.map(([jp,ro])=>({q:jp,a:ro,opts:'katakana-ext'})),
    ...VOCAB.map(w=>({q:w.jp,a:w.id,opts:'vocab',key:w.jp,track:'vocab'})),
    ...KANJI.map(item=>({q:item.k,a:item.mean,opts:'kanji'})),
    ...NUMBERS.map(n=>({q:n.kanji,a:n.ro,opts:'number'})),
    ...CONVERSATIONS.flatMap(c=>c.lines.map(l=>({q:l.jp,a:l.id,opts:'conversation'}))),
    ...GRAMMAR.map(g=>({q:g.pattern,a:g.meaning,opts:'grammar',key:g.pattern,track:'grammar'})),
    ...COUNTERS.flatMap(c=>c.examples.map(([jp,ro,id])=>({q:jp,a:ro,opts:'counter',sub:`${c.counter} — ${id}`}))),
    ...READINGS.flatMap(r=>r.questions.map(qq=>({q:qq.q,a:qq.a,opts:'reading',sub:r.text,wrong:qq.wrong}))),
  ];
}
function startPlacementTest(){
  const sample = (arr,n)=> shuffleCopy(arr.slice()).slice(0,n);
  const items = [
    ...sample([...HIRAGANA,...HIRAGANA_DAKUTEN],4).map(([jp,ro])=>({q:jp,a:ro,opts:'kana',section:0})),
    ...sample([...KATAKANA,...KATAKANA_DAKUTEN],3).map(([jp,ro])=>({q:jp,a:ro,opts:'katakana',section:1})),
    ...sample(GRAMMAR,4).map(g=>({q:g.pattern,a:g.meaning,opts:'grammar',section:2})),
    ...sample(VOCAB,5).map(w=>({q:w.jp,a:w.id,opts:'vocab',section:3})),
    ...sample(NUMBERS,2).map(n=>({q:n.kanji,a:n.ro,opts:'number',section:4})),
    ...sample(COUNTERS.flatMap(c=>c.examples),1).map(([jp,ro])=>({q:jp,a:ro,opts:'counter',section:4})),
    ...sample(CONVERSATIONS.flatMap(c=>c.lines),2).map(l=>({q:l.jp,a:l.id,opts:'conversation',section:5})),
    ...sample(READINGS.flatMap(r=>r.questions.map(qq=>({q:qq.q,a:qq.a,opts:'reading',wrong:qq.wrong}))),2).map(it=>({...it,section:6})),
    ...sample(KANJI,3).map(k=>({q:k.k,a:k.mean,opts:'kanji',section:7})),
  ];
  app.innerHTML = `<section class="page-head"><h1>Tes penempatan</h1>
    <p class="lead">${items.length} soal singkat dari semua bab. Hasilnya menentukan bab mana yang bisa kamu lewati. Tidak ada XP dan tidak memengaruhi ulasan, jadi jawab sejujurnya.</p></section>
    <div class="actions"><button class="btn" id="placement-start" type="button">Mulai tes</button>
    <button class="btn quiet" id="placement-cancel" type="button">Batal</button></div>`;
  $('#placement-cancel').onclick = ()=> goto('quiz');
  $('#placement-start').onclick = ()=> runQuiz(items, 'Tes penempatan', {max:items.length, noSrs:true,
    onFinish: ({results})=> showPlacementResult(results)});
}
function showPlacementResult(results){
  const sections = CHAPTERS.map((ch,ci)=>{
    const mine = results.filter(r=>r.item.section===ci);
    const ok = mine.filter(r=>r.ok).length;
    return {ci, title:ch.title, ok, total:mine.length, pass: mine.length>0 && ok/mine.length >= 0.6};
  });
  let unlockUntil = 0;
  while(unlockUntil < sections.length && sections[unlockUntil].pass) unlockUntil++;
  const apply = ()=>{
    if(!stats.lessonsDone) stats.lessonsDone = {};
    CHAPTERS.forEach((ch,ci)=>{
      if(ci < unlockUntil) ch.lessons.forEach(l=>{ stats.lessonsDone[l.id] = Date.now(); });
    });
    results.filter(r=>r.ok).forEach(({item})=>{
      if(item.opts==='kana') stats.kanaKnown[item.q] = true;
      else if(item.opts==='katakana') stats.katakanaKnown[item.q] = true;
      else if(item.opts==='vocab') stats.vocabMastered[item.q] = true;
      else if(item.opts==='grammar') stats.grammarMastered[item.q] = true;
      else if(item.opts==='kanji') stats.kanjiKnown[item.q] = true;
    });
    stats.placementDone = Date.now();
    save('nihongo_stats', stats);
    goto('quiz');
  };
  app.innerHTML = `<section class="result"><div class="seal stamp" aria-hidden="true">測</div>
    <h1>Hasil tes penempatan</h1>
    <p class="lead">${unlockUntil===0 ? 'Kamu mulai dari Bab 1. Itu awal yang bagus, fondasinya jadi kuat.'
      : unlockUntil>=CHAPTERS.length ? 'Semua bab lulus. Kamu bisa mengulang pelajaran mana pun atau lanjut ke latihan campuran.'
      : `Kamu bisa melewati ${unlockUntil} bab pertama dan mulai dari Bab ${unlockUntil+1} · ${esc(CHAPTERS[unlockUntil].title)}.`}</p></section>
    <div class="rows" style="margin-top:18px">
      ${sections.map(sec=>`<div class="kv"><span>Bab ${sec.ci+1} · ${esc(sec.title)}</span><b>${sec.ok}/${sec.total} ${sec.pass?'✓':''}</b></div>`).join('')}
    </div>
    <div class="actions">
      <button class="btn" id="placement-apply" type="button">${unlockUntil===0 ? 'Mulai dari Bab 1' : 'Terapkan hasil ini'}</button>
      <button class="btn quiet" id="placement-skip" type="button">Tidak, mulai dari awal saja</button>
    </div>`;
  $('#placement-apply').onclick = apply;
  $('#placement-skip').onclick = ()=>{ stats.placementDone = Date.now(); save('nihongo_stats', stats); goto('quiz'); };
}
function startMixedQuiz(){
  runQuiz(mixedPool(), 'Campuran');
}
function startListeningQuiz(){
  const items = [
    ...VOCAB.map(w=>({q:w.jp,a:w.id,opts:'vocab',listen:true})),
    ...CONVERSATIONS.flatMap(c=>c.lines.map(l=>({q:l.jp,a:l.id,opts:'conversation',listen:true}))),
  ];
  runQuiz(items, 'Mendengarkan');
}
function startMiniTest(){
  const byKind = {};
  mixedPool().forEach(it=>{ (byKind[it.opts] = byKind[it.opts] || []).push(it); });
  const take = (kind,n)=> shuffleArr(byKind[kind]||[]).slice(0,n);
  const items = shuffleArr([
    ...take('vocab',8), ...take('grammar',5), ...take('kanji',5),
    ...take('kana',2), ...take('katakana',2), ...take('number',3),
    ...take('counter',3), ...take('conversation',2),
  ]);
  runQuiz(items, 'Mini test N5', { max:30 });
}


// ---------- mode jawaban: pilihan ganda / ketik ----------
const TYPEABLE = ['kana','kana-ext','katakana','katakana-ext','number','vocab','counter'];

function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function shuffleCopy(a){ return a.slice().sort(()=>Math.random()-0.5); }

// samakan variasi penulisan romaji (si/shi, ti/chi, tu/tsu, hu/fu, zi/ji, sya/sha, ō/ou, nn/n)
function canonRomaji(s){
  s = String(s).toLowerCase()
    .replace(/ā/g,'aa').replace(/ī/g,'ii').replace(/ū/g,'uu').replace(/ē/g,'ee').replace(/ō/g,'oo')
    .replace(/[^a-z]/g,'');
  return s
    .replace(/sy/g,'sh').replace(/ty/g,'ch').replace(/zy/g,'j').replace(/jy/g,'j')
    .replace(/si/g,'shi').replace(/ti/g,'chi').replace(/tu/g,'tsu')
    .replace(/(^|[^sc])hu/g,'$1fu')
    .replace(/zi/g,'ji').replace(/di/g,'ji').replace(/du/g,'zu')
    .replace(/nn/g,'n');
}
function collapseVowels(s){ return s.replace(/ou/g,'o').replace(/([aiueo])\1+/g,'$1'); }
// 'exact' | 'near' (beda panjang vokal saja) | 'wrong' | 'empty'
function checkTyped(input, expectedList, lenient){
  const ci = canonRomaji(input);
  if(!ci) return 'empty';
  const cands = expectedList.map(canonRomaji);
  if(cands.includes(ci)) return 'exact';
  if(lenient){
    const li = collapseVowels(ci);
    if(cands.some(c=>collapseVowels(c)===li)) return 'near';
  }
  return 'wrong';
}

// penjelasan yang muncul setelah menjawab
function explainFor(it){
  const o = it.opts;
  if(o==='kana'||o==='kana-ext') return `「${esc(it.q)}」adalah hiragana yang dibaca <b>${esc(it.a)}</b>.`;
  if(o==='katakana'||o==='katakana-ext') return `「${esc(it.q)}」adalah katakana yang dibaca <b>${esc(it.a)}</b>.`;
  if(o==='vocab'){
    const w = VOCAB.find(x=>x.jp===it.q);
    if(w) return `<b>${esc(w.jp)}</b> (${esc(w.ro)}) berarti <b>${esc(w.id)}</b>.<br><span class="muted">Kategori: ${esc(w.cat)} • ${esc(w.lvl)}</span>`;
  }
  if(o==='kanji'){
    const k = KANJI.find(x=>x.k===it.q);
    if(k) return `<b>${esc(k.k)}</b> berarti <b>${esc(k.mean)}</b>.<br>On'yomi: ${esc(k.on)} • Kun'yomi: ${esc(k.kun)}<br><span class="muted">Contoh: ${esc(k.ex)}</span>`;
  }
  if(o==='grammar'){
    const g = GRAMMAR.find(x=>x.pattern===it.q);
    if(g) return `<b>${esc(g.pattern)}</b> — ${esc(g.meaning)}.<br>${esc(g.explain)}<br><span class="muted">Contoh: ${esc(g.ex.jp)}<br>${esc(g.ex.ro)} — ${esc(g.ex.id)}</span>`;
  }
  if(o==='number'){
    const n = NUMBERS.find(x=>x.kanji===it.q);
    if(n){
      let note = '';
      if(n.num>=11 && n.num<=19) note = `10 (juu) + ${n.num-10} (${DIGIT_RO[n.num-10]})`;
      else if(n.num>=20 && n.num<100){
        const t = Math.floor(n.num/10), u = n.num%10;
        note = `${t} (${DIGIT_RO[t]}) × 10 (juu)` + (u ? ` + ${u} (${DIGIT_RO[u]})` : '');
      }
      return `<b>${esc(n.kanji)}</b> = ${n.num}, dibaca <b>${esc(n.ro)}</b>.${note?`<br><span class="muted">Pola: ${note}</span>`:''}`;
    }
  }
  if(o==='counter'){
    for(const c of COUNTERS){ const e = c.examples.find(x=>x[0]===it.q);
      if(e) return `<b>${esc(e[0])}</b> dibaca <b>${esc(e[1])}</b>, artinya ${esc(e[2])}.<br><span class="muted">Kata bilangan ${esc(c.counter)} untuk ${esc(c.use)}.</span>`; }
  }
  if(o==='reading'){
    const r = READINGS.find(x=>x.questions.some(qq=>qq.q===it.q));
    if(r) return `<span class="muted">${esc(r.ro)}</span><br>${esc(r.id)}`;
  }
  if(o==='conversation'){
    const line = CONVERSATIONS.flatMap(c=>c.lines).find(l=>l.jp===it.q);
    if(line) return `${esc(line.jp)}<br><span class="muted">${esc(line.ro)}</span><br>Artinya: <b>${esc(line.id)}</b>`;
  }
  return '';
}

function runQuiz(items, title, opts = {}){
  items = pickSRS(items, opts.max || 20);
  items.forEach(it=>{ it._type = !it.listen && TYPEABLE.includes(it.opts) && Math.random() < 0.5; });  // ketik/pilihan acak per soal
  let idx=0, correct=0, xpTotal=0;
  const missed = [];
  const results = [];
  function pool(kind){
    if(kind==='kana') return HIRAGANA.map(h=>h[1]);
    if(kind==='katakana') return KATAKANA.map(h=>h[1]);
    if(kind==='kana-ext') return [...HIRAGANA_DAKUTEN, ...HIRAGANA_YOON].map(h=>h[1]);
    if(kind==='katakana-ext') return [...KATAKANA_DAKUTEN, ...KATAKANA_YOON].map(h=>h[1]);
    if(kind==='kanji') return KANJI.map(k=>k.mean);
    if(kind==='grammar') return GRAMMAR.map(g=>g.meaning);
    if(kind==='number') return NUMBERS.map(n=>n.ro);
    if(kind==='conversation') return CONVERSATIONS.flatMap(c=>c.lines.map(l=>l.id));
    if(kind==='counter') return COUNTERS.flatMap(c=>c.examples.map(e=>e[1]));
    if(kind==='reading') return READINGS.flatMap(r=>r.questions.map(qq=>qq.a));
    return VOCAB.map(v=>v.id);
  }

  function finish(){
    const ratio = correct/items.length;
    let lessonNote = '';
    if(opts.lessonId){
      if(ratio >= 0.6){
        if(!stats.lessonsDone) stats.lessonsDone = {};
        const firstTime = !stats.lessonsDone[opts.lessonId];
        stats.lessonsDone[opts.lessonId] = Date.now();
        lessonNote = firstTime
          ? 'Pelajaran selesai. Pelajaran berikutnya sudah terbuka di jalur belajar.'
          : 'Pelajaran ini sudah pernah kamu selesaikan. Kerja bagus mengulanginya.';
      } else {
        lessonNote = 'Skor minimal 60% untuk menyelesaikan pelajaran ini. Coba lagi, kamu pasti bisa.';
      }
    }
    if(opts.onFinish){ opts.onFinish({correct, total:items.length, missed, results}); return; }
    addXp(xpTotal); checkStreak(); recordActivity(xpTotal, items.length);
    const missedHtml = missed.length ? `
      <section class="section">
        <h2>Perlu diulang</h2>
        <div class="rows" style="margin-top:12px">
          ${missed.slice(0,12).map(m=>`<div class="kv"><span class="jp" style="color:var(--sumi)">${esc(m.q)}</span><b style="text-align:right">${esc(m.a)}</b></div>`).join('')}
        </div>
      </section>` : '';
    app.innerHTML = `
      <section class="result">
        <div class="seal stamp" aria-hidden="true">済</div>
        <h1>${ratio>=0.8 ? 'Bagus sekali' : ratio>=0.5 ? 'Selesai' : 'Selesai, terus berlatih'}</h1>
        <p class="lead">${correct} dari ${items.length} benar. Kamu mendapat ${xpTotal} XP.</p>
        ${lessonNote ? `<p class="lead">${lessonNote}</p>` : ''}
      </section>
      ${missedHtml}
      <div class="actions"><button class="btn" id="again-btn" type="button">${opts.lessonId ? 'Ulangi pelajaran' : 'Latihan lagi'}</button><button class="btn quiet" id="home-btn" type="button">${opts.lessonId ? 'Kembali ke jalur belajar' : 'Kembali ke beranda'}</button></div>`;
    $('#again-btn').onclick = ()=> opts.onRestart ? opts.onRestart() : goto('quiz');
    $('#home-btn').onclick = ()=> goto(opts.lessonId ? 'quiz' : 'home');
  }

  function draw(){
    if(idx >= items.length){ finish(); return; }
    const it = items[idx];
    const typed = !!it._type;
    const isLast = idx === items.length-1;
    let promptText = it.q;
    let expected = [it.a];
    let hint = '';
    if(typed){
      if(it.opts==='vocab'){
        promptText = it.a;
        const w0 = VOCAB.find(x=>x.jp===it.q);
        expected = VOCAB.filter(x=>x.id===it.a).map(x=>x.ro);
        if(w0 && !expected.includes(w0.ro)) expected.push(w0.ro);
        hint = 'Tulis kata Jepangnya dalam romaji';
      } else {
        hint = 'Ketik cara bacanya dalam romaji';
      }
    }
    const idPrompt = typed && it.opts==='vocab';
    const fs = promptText.length>12 ? '1.15' : promptText.length>6 ? '1.7' : '3.4';
    const promptHtml = it.listen
      ? `<div class="prompt"><button class="listen-btn" id="listen-btn" type="button" aria-label="Putar suara">${ICON.speak}</button><p class="row-sub">Dengarkan, lalu pilih artinya. Ketuk untuk memutar lagi.</p></div>`
      : `${it.opts==='reading' && it.sub ? `<div class="reading-box jp">${esc(it.sub)}</div>` : ''}
      <div class="prompt"><div class="${idPrompt?'prompt-id':'jp'}" style="font-size:${fs}rem">${esc(promptText)}</div>${hint?`<p class="row-sub">${hint}</p>`:''}${it.opts==='counter' && it.sub ? `<p class="row-sub">${esc(it.sub)}</p>`:''}</div>`;
    app.innerHTML = `
      <div class="quiz-head"><span class="row-sub">${esc(title)}</span><span class="row-sub">${idx+1} dari ${items.length}</span></div>
      ${barHtml(100*idx/items.length)}
      ${promptHtml}
      <div id="answer-area"></div>
      <div id="fb-area"></div>`;
    if(it.listen){
      const lb = $('#listen-btn');
      if(lb) lb.onclick = ()=> speak(it.q);
      speak(it.q);
    }
    let locked = false;

    function afterAnswer(ok, note){
      results.push({item:it, ok});
      if(ok){ correct++; xpTotal += typed ? 8 : 5; playCorrectSound(); }
      const answerShow = typed ? expected.join(' / ') : it.a;
      if(!ok) missed.push({q: promptText, a: answerShow});
      const sk = opts.noSrs ? null : srsKeyOf(it);
      if(sk) srsUpdate(sk, ok);
      if(it.opts==='vocab'){ stats.vocabSeen[it.q] = true; if(ok) stats.vocabMastered[it.q] = true; }
      else if(it.opts==='grammar'){ stats.grammarSeen[it.q] = true; if(ok) stats.grammarMastered[it.q] = true; }
      else if(it.opts==='counter' && ok){ if(!stats.counterKnown) stats.counterKnown = {}; stats.counterKnown[it.q] = true; }
      save('nihongo_stats', stats);
      const ent = sk ? srsStore()[sk] : null;
      const sched = ent ? `Ulang berikutnya: ${fmtIn(ent.d - Date.now())}` : '';
      const exp = explainFor(it);
      const fb = $('#fb-area');
      fb.innerHTML = `<div class="fb ${ok?'ok':'bad'}" role="status">
        <p class="fb-title">${ok ? 'Benar' : 'Belum tepat'}</p>
        ${!ok ? `<p>Jawaban yang benar: <b>${esc(answerShow)}</b></p>` : ''}
        ${note ? `<p>${note}</p>` : ''}
        ${exp ? `<div class="exp">${exp}</div>` : ''}
        ${sched ? `<p class="row-sub" style="margin-top:10px">${sched}</p>` : ''}
        <button class="btn" id="next-btn" type="button">${isLast ? 'Lihat hasil' : 'Lanjut'}</button>
      </div>`;
      const nb = $('#next-btn');
      nb.onclick = ()=>{ idx++; draw(); };
      nb.focus({preventScroll:true});
      fb.scrollIntoView({behavior:'smooth', block:'nearest'});
    }

    if(typed){
      $('#answer-area').innerHTML = `
        <input id="type-input" class="type-input" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Ketik jawaban" aria-label="Jawaban">
        <div class="btn-row"><button class="btn quiet" id="type-skip" type="button">Tidak tahu</button><button class="btn" id="type-submit" type="button">Periksa</button></div>`;
      const inp = $('#type-input');
      const submit = (skip)=>{
        if(locked) return;
        let res = 'wrong';
        if(!skip){
          res = checkTyped(inp.value, expected, it.opts==='vocab' || it.opts==='number');
          if(res==='empty'){ inp.focus(); return; }
        }
        locked = true;
        inp.disabled = true; $('#type-submit').disabled = true; $('#type-skip').disabled = true;
        const ok = (res==='exact' || res==='near');
        inp.classList.add(ok?'ok':'bad');
        inp.classList.add(ok?'pop':'shake');
        afterAnswer(ok, res==='near' ? `Hampir persis. Penulisan bakunya <b>${esc(expected[0])}</b> (perhatikan vokal panjang).` : '');
      };
      $('#type-submit').onclick = ()=> submit(false);
      $('#type-skip').onclick = ()=> submit(true);
      inp.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); submit(false); } });
      inp.focus();
    } else {
      const wrongPool = it.wrong ? it.wrong.slice()
        : [...new Set(pool(it.opts).filter(x=>x!==it.a))];
      const opts = shuffleCopy([it.a, ...shuffleCopy(wrongPool).slice(0,3)]);
      const area = $('#answer-area');
      area.innerHTML = opts.map((o,i)=>`<button class="opt opt-in" type="button" data-i="${i}" style="--i:${i}"><span class="opt-label">${esc(o)}</span><span class="opt-mark" aria-hidden="true"></span></button>`).join('');
      const btns = area.querySelectorAll('.opt');
      btns.forEach(b=>{
        b.onclick = ()=>{
          if(locked) return;
          locked = true;
          const ok = opts[Number(b.dataset.i)] === it.a;
          b.classList.add('picked');
          btns.forEach(x=>{
            x.disabled = true;
            const isAnswer = opts[Number(x.dataset.i)]===it.a;
            if(isAnswer){ x.classList.add('correct'); x.querySelector('.opt-mark').textContent = '✓'; }
            else if(x !== b) x.classList.add('dim');
          });
          if(ok){ b.classList.add('pop'); }
          else { b.classList.add('wrong','shake'); b.querySelector('.opt-mark').textContent = '✕'; }
          afterAnswer(ok, '');
        };
      });
    }
  }
  draw();
}

function renderLoginCard(){
  if(!window.fbReady) return `<p class="row-sub"><span class="spinner"></span>Memeriksa status akun</p>`;
  if(window.fbUser){
    return `<div class="kv"><span>Masuk sebagai</span><b style="word-break:break-all;text-align:right">${esc(window.fbUser.email)}</b></div>
      <p class="hint">Progres kamu tersimpan di akun ini dan bisa dibuka di perangkat lain.</p>
      <button class="btn quiet" id="logout-btn" type="button">Keluar</button>`;
  }
  return `<p class="lead" style="margin:0">Masuk dengan email agar progres tersimpan di akun dan bisa dibuka di perangkat lain. Tanpa masuk, progres tetap tersimpan di perangkat ini.</p>
    <input class="input" type="email" id="login-email" placeholder="Alamat email" autocomplete="email" inputmode="email">
    <button class="btn" id="login-send" type="button">Kirim tautan masuk</button>
    <p class="hint" id="login-msg" role="status"></p>`;
}

function renderProfile(){
  const curTheme = getTheme();
  const lvl = levelInfo(stats.xp);
  const best = Math.max(stats.bestStreak||0, stats.streak);
  app.innerHTML = `
    <section class="page-head"><h1>Progres</h1></section>
    <div class="rows" style="margin-top:22px">
      <div class="kv"><span>Streak saat ini</span><b>${stats.streak} hari</b></div>
      <div class="kv"><span>Streak terbaik</span><b>${best} hari</b></div>
      <div class="kv"><span>Total XP</span><b>${stats.xp}, level ${lvl.level}</b></div>
      <div class="kv"><span>Level belajar</span><b>${esc(profile.level)}</b></div>
      <div class="kv"><span>Tujuan</span><b>${esc(profile.goal)}</b></div>
    </div>
    <div id="srs-card"></div>
    <section class="section"><h2>Akun</h2><div id="login-card"></div></section>
    <section class="section"><h2>Tampilan</h2>${seg([{v:'system',label:'Sistem'},{v:'light',label:'Terang'},{v:'dark',label:'Gelap'}], curTheme, 'data-theme-opt')}</section>
    <section class="section"><h2>Target harian</h2>
      ${seg([5,10,15,30].map(t=>({v:t,label:t+' menit'})), profile.time, 'data-t')}
      ${dailyCardHtml()}
      <div class="reminder-row">
        <span class="row-sub">Pengingat</span>
        ${seg([{v:'on',label:'Aktif'},{v:'off',label:'Mati'}], reminder.on?'on':'off', 'data-reminder')}
      </div>
      <div class="reminder-row">
        <label class="row-sub" for="reminder-time">Jam pengingat</label>
        <input class="input" type="time" id="reminder-time" value="${esc(reminder.time || '19:00')}">
        <button class="btn quiet" id="reminder-perm" type="button" style="width:auto;padding:12px 16px">Izinkan notifikasi</button>
      </div>
      <p class="hint" id="reminder-note"></p>
    </section>
    <section class="section"><h2>Suara</h2>
      <p class="hint" id="tts-status"></p>
      <button class="btn quiet" id="tts-test" type="button">Tes suara: こんにちは</button>
      <div class="furi-row"><span class="row-sub">Bunyi jawaban benar</span>${seg([{v:'on',label:'Bunyi'},{v:'off',label:'Diam'}], sfxOn?'on':'off', 'data-sfx')}</div>
    </section>
    <section class="section"><h2>Furigana</h2>
      <p class="hint">Bacaan kana kecil di atas kanji pada bacaan dan percakapan.</p>
      ${seg([{v:'on',label:'Tampil'},{v:'off',label:'Sembunyi'}], furiganaOn?'on':'off', 'data-furi-set')}
    </section>
    <section class="section"><h2>Tes penempatan</h2>
      <p class="hint">Ulangi tes untuk melewati bab yang sudah kamu kuasai.</p>
      <button class="btn quiet" id="placement-btn" type="button">Ikuti tes penempatan</button>
    </section>
    <section class="section"><h2>Data</h2><button class="btn quiet danger" id="reset-btn" type="button">Hapus semua progres</button></section>`;
  document.querySelectorAll('[data-theme-opt]').forEach(b=>{
    b.onclick = ()=>{ setTheme(b.dataset.themeOpt); renderProfile(); };
  });
  $('#login-card').innerHTML = renderLoginCard();
  $('#srs-card').innerHTML = renderSrsCard();
  const srsBtn = $('#srs-review'); if(srsBtn) srsBtn.onclick = startReviewQuiz;
  if(window.fbUser){
    $('#logout-btn').onclick = async ()=>{ await window.logout(); renderProfile(); };
  } else if(window.fbReady){
    $('#login-send').onclick = async ()=>{
      const email = $('#login-email').value.trim();
      if(!email){ $('#login-email').focus(); return; }
      const btn = $('#login-send');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>Mengirim tautan';
      const res = await window.firebaseSendLoginLink(email);
      if(res.ok){ $('#login-msg').textContent = 'Tautan masuk sudah dikirim. Buka email kamu (cek juga folder spam), lalu ketuk tautannya.'; }
      else { $('#login-msg').textContent = 'Gagal mengirim: ' + res.error; btn.disabled = false; }
      btn.innerHTML = 'Kirim tautan masuk';
    };
  }
  document.querySelectorAll('[data-t]').forEach(b=>{
    b.onclick = ()=>{ profile.time = Number(b.dataset.t); save('nihongo_profile', profile); renderProfile(); };
  });
  const ttsStatus = $('#tts-status');
  if(ttsStatus) ttsStatus.textContent = ttsStatusText();
  const ttsTest = $('#tts-test');
  if(ttsTest) ttsTest.onclick = ()=> speak('こんにちは。日本語を勉強しましょう。');
  document.querySelectorAll('[data-sfx]').forEach(b=>{
    b.onclick = ()=>{ sfxOn = b.dataset.sfx === 'on'; save('nihongo_sfx', sfxOn); if(sfxOn) playCorrectSound(); renderProfile(); };
  });
  document.querySelectorAll('[data-furi-set]').forEach(b=>{
    b.onclick = ()=>{ furiganaOn = b.dataset.furiSet === 'on'; save('nihongo_furigana', furiganaOn); renderProfile(); };
  });
  const remNote = $('#reminder-note');
  const permState = !('Notification' in window) ? 'Browser ini tidak mendukung notifikasi.'
    : Notification.permission === 'granted' ? 'Notifikasi sudah diizinkan. Pengingat tampil sekali sehari kalau target belum tercapai, saat aplikasi dibuka atau berjalan di latar.'
    : Notification.permission === 'denied' ? 'Notifikasi diblokir di pengaturan browser. Pengingat tetap tampil sebagai peringatan di kartu target.'
    : 'Ketuk "Izinkan notifikasi" supaya pengingat bisa tampil. Tanpa izin, peringatan hanya tampil di kartu target.';
  if(remNote) remNote.textContent = permState;
  document.querySelectorAll('[data-reminder]').forEach(b=>{
    b.onclick = async ()=>{
      reminder.on = b.dataset.reminder === 'on';
      save('nihongo_reminder', reminder);
      if(reminder.on && 'Notification' in window && Notification.permission === 'default'){
        try{ await Notification.requestPermission(); }catch(e){}
      }
      renderProfile();
    };
  });
  const remTime = $('#reminder-time');
  if(remTime) remTime.onchange = ()=>{ reminder.time = remTime.value || '19:00'; reminder.lastNotified = null; save('nihongo_reminder', reminder); };
  const remPerm = $('#reminder-perm');
  if(remPerm) remPerm.onclick = async ()=>{
    if('Notification' in window && Notification.permission === 'default'){
      try{ await Notification.requestPermission(); }catch(e){}
    }
    renderProfile();
  };
  const placementBtn = $('#placement-btn');
  if(placementBtn) placementBtn.onclick = startPlacementTest;
  $('#reset-btn').onclick = ()=>{
    if(confirm('Hapus semua progres di browser ini?')){
      localStorage.removeItem('nihongo_stats');
      localStorage.removeItem('nihongo_profile');
      profile=null; stats={xp:0,streak:0,lastDate:null,kanaKnown:{},katakanaKnown:{},vocabKnown:{},kanjiKnown:{},vocabMastered:{},vocabSeen:{},grammarMastered:{},grammarSeen:{},todayCount:0,todayDate:null,dailyXp:{},bestStreak:0,numberKnown:{},conversationKnown:{},srs:{},lessonsDone:{},counterKnown:{},dailyLog:{},materialRead:{}};
      render();
    }
  };
}

function goto(t){ tab=t; render(); window.scrollTo(0,0); }
window.goto = goto;
window.startKanaQuiz = startKanaQuiz;
window.startVocabQuiz = startVocabQuiz;
window.startKanjiQuiz = startKanjiQuiz;
window.startGrammarQuiz = startGrammarQuiz;
window.startNumberQuiz = startNumberQuiz;
window.startConversationQuiz = startConversationQuiz;
window.startMixedQuiz = startMixedQuiz;
window.startReviewQuiz = startReviewQuiz;

function render(){
  if(!profile){ renderOnboarding(); return; }
  nav.classList.remove('hidden');
  const belajarGroup = ['kana','vocab','kanji','grammar','numbers','counters','reading','conversations','belajar'];
  let activeTab = tab;
  if(tab === 'lesson') activeTab = 'quiz';
  else if(tab === 'conversation-detail') activeTab = conversationReturn === 'lesson' ? 'quiz' : 'belajar';
  else if(belajarGroup.includes(tab)) activeTab = materialReturn === 'lesson' ? 'quiz' : 'belajar';
  nav.querySelectorAll('button').forEach(b=> b.classList.toggle('active', b.dataset.tab===activeTab));
  if(tab==='home') renderHome();
  else if(tab==='belajar') renderBelajar();
  else if(tab==='kana') renderKana();
  else if(tab==='vocab') renderVocab();
  else if(tab==='kanji') renderKanji();
  else if(tab==='grammar') renderGrammar();
  else if(tab==='numbers') renderNumbers();
  else if(tab==='counters') renderCounters();
  else if(tab==='reading') renderReading();
  else if(tab==='conversations') renderConversations();
  else if(tab==='conversation-detail') renderConversationDetail();
  else if(tab==='quiz') renderQuizHub();
  else if(tab==='lesson') renderLesson();
  else if(tab==='profile') renderProfile();
}

nav.querySelectorAll('button').forEach(b=> b.onclick = ()=> goto(b.dataset.tab));
document.addEventListener('keydown', e=>{
  const tag = (e.target && e.target.tagName) || '';
  if(tag==='INPUT' || tag==='TEXTAREA' || tag==='SELECT') return;
  if(['1','2','3','4'].includes(e.key)){
    const btns = app.querySelectorAll('#answer-area .opt');
    const b = btns[Number(e.key)-1];
    if(b && !b.disabled){ e.preventDefault(); b.click(); }
  } else if(e.key==='Enter'){
    const nb = document.querySelector('#next-btn');
    if(nb){ e.preventDefault(); nb.click(); }
  }
});
render();
initAuth();

// ---------- service worker (offline) ----------
if('serviceWorker' in navigator){
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', ()=>{
    if(refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  window.addEventListener('load', async ()=>{
    try{
      const reg = await navigator.serviceWorker.register('./sw.js');
      const offerUpdate = (worker)=>{
        if(!worker || !navigator.serviceWorker.controller) return;
        const toast = document.createElement('button');
        toast.textContent = 'Versi baru tersedia — ketuk untuk muat ulang';
        toast.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);'
          + 'bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:100;'
          + 'padding:12px 18px;border:0;border-radius:99px;background:var(--ai);'
          + 'color:var(--on-ai);font:600 .9rem var(--sans);'
          + 'box-shadow:0 8px 24px rgba(15,13,38,.25);white-space:nowrap';
        toast.onclick = ()=>{ toast.remove(); worker.postMessage({ type:'SKIP_WAITING' }); };
        document.body.appendChild(toast);
      };
      if(reg.waiting) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', ()=>{
        const worker = reg.installing;
        if(!worker) return;
        worker.addEventListener('statechange', ()=>{
          if(worker.state === 'installed') offerUpdate(worker);
        });
      });
    }catch(e){ console.error('Gagal mendaftarkan service worker:', e); }
  });
}
