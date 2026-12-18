import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { HIRAGANA, KATAKANA, HIRAGANA_DAKUTEN, HIRAGANA_YOON, KATAKANA_DAKUTEN, KATAKANA_YOON, KANJI, GRAMMAR, VOCAB, DIGIT_KANJI, DIGIT_RO, buildNumber, NUMBERS, NUMBER_GROUPS, CONVERSATIONS } from './data.js';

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
  const d = {kanaKnown:{},katakanaKnown:{},vocabKnown:{},kanjiKnown:{},vocabMastered:{},vocabSeen:{},grammarMastered:{},grammarSeen:{},numberKnown:{},conversationKnown:{},dailyXp:{},srs:{}};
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
if(stats.todayCount === undefined) stats.todayCount = 0;
if(stats.bestStreak === undefined) stats.bestStreak = stats.streak || 0;
let numberSection = 0;
let conversationIndex = 0;
let tab = 'home';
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
function recordActivity(xpGain){
  const t = todayStr();
  if(stats.todayDate !== t){ stats.todayDate = t; stats.todayCount = 0; }
  stats.todayCount += 1;
  stats.dailyXp[t] = (stats.dailyXp[t]||0) + xpGain;
  save('nihongo_stats', stats);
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
function speak(text){
  try{
    if(!('speechSynthesis' in window)){
      if(!ttsWarnedOnce){ ttsWarnedOnce = true; alert('Browser ini tidak mendukung text-to-speech. Coba pakai Chrome terbaru.'); }
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    const jaVoice = ttsVoices.find(v => v.lang && v.lang.toLowerCase().startsWith('ja'));
    if(jaVoice) u.voice = jaVoice;
    else if(ttsVoices.length && !ttsWarnedOnce){
      ttsWarnedOnce = true;
      alert('HP kamu belum punya suara Bahasa Jepang untuk text-to-speech. Coba install/aktifkan "Google Text-to-Speech" + paket bahasa Jepang lewat Setelan HP > Sistem > Bahasa & Input > Text-to-speech.');
    }
    speechSynthesis.speak(u);
  }catch(e){}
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
  const levels = ['Beginner','N5','N4'].map(v=>({v, label:v}));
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
    tab = 'home';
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
  const total = kanaTotal + kataTotal + VOCAB.length + KANJI.length + NUMBERS.length + GRAMMAR.length + CONVERSATIONS.reduce((s,c)=>s+c.lines.length, 0);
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
  const weak = weakestCategory();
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
      <div class="streak">
        <div class="seal sm" aria-hidden="true">${stats.streak}</div>
        <div><span class="row-title">${stats.streak} hari beruntun</span><span class="row-sub">Terbaik ${best} hari, ${sessionsToday} sesi hari ini</span></div>
      </div>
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
      <h2>Hari ini</h2>
      <div class="rows">
        <button class="row-item" id="weak-row" type="button">
          <span class="glyph">${CAT_GLYPH[weak.label]||''}</span>
          <span class="row-main"><span class="row-title">Lanjutkan ${weak.label}</span><span class="row-sub">${weak.done} dari ${weak.total} selesai</span></span>${ICON.chev}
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
  $('#weak-row').onclick = ()=>{
    if(weak.mode){ kanaMode = weak.mode; kanaSection = 'basic'; }
    goto(weak.tab);
  };
  if(reviewN) $('#review-row').onclick = startReviewQuiz;
}

function renderBelajar(){
  const kanaTotal = HIRAGANA.length + HIRAGANA_DAKUTEN.length + HIRAGANA_YOON.length;
  const kataTotal = KATAKANA.length + KATAKANA_DAKUTEN.length + KATAKANA_YOON.length;
  const items = [
    {glyph:'あ', title:'Hiragana', sub:'ひらがな', total:kanaTotal, done:Object.keys(stats.kanaKnown).length, tab:'kana', mode:'hiragana'},
    {glyph:'ア', title:'Katakana', sub:'カタカナ', total:kataTotal, done:Object.keys(stats.katakanaKnown).length, tab:'kana', mode:'katakana'},
    {glyph:'語', title:'Kosakata', sub:'N5 dan N4', total:VOCAB.length, done:Object.keys(stats.vocabMastered).length, tab:'vocab'},
    {glyph:'漢', title:'Kanji', sub:'漢字', total:KANJI.length, done:Object.keys(stats.kanjiKnown).length, tab:'kanji'},
    {glyph:'数', title:'Angka', sub:'1 sampai 100', total:NUMBERS.length, done:Object.keys(stats.numberKnown).length, tab:'numbers'},
    {glyph:'会', title:'Percakapan', sub:CONVERSATIONS.length+' situasi', total:CONVERSATIONS.length, done:Object.keys(stats.conversationKnown).length, tab:'conversations'},
    {glyph:'文', title:'Tata Bahasa', sub:'Pola N5 dan N4', total:GRAMMAR.length, done:Object.keys(stats.grammarMastered).length, tab:'grammar'},
  ];
  const rec = weakestCategory();
  const recIdx = items.findIndex(it => it.tab === rec.tab && it.mode === rec.mode);
  app.innerHTML = `
    <section class="page-head">
      <h1>Belajar</h1>
      <p class="lead">Mulai dari mana saja. Urutan di bawah hanya saran, dan yang paling perlu perhatian ditandai.</p>
    </section>
    <div class="path">
      ${items.map((it,i)=>{
        const pct = Math.round(100*it.done/it.total);
        return `<button class="step" type="button" data-i="${i}">
          <span class="node" style="--p:${pct}"><span class="node-in">${it.glyph}</span></span>
          <span class="row-main"><span class="row-title">${it.title}${i===recIdx ? '<span class="tag on">Lanjutkan</span>' : ''}</span><span class="row-sub">${it.sub}, ${it.done} dari ${it.total}</span></span>${ICON.chev}
        </button>`;
      }).join('')}
    </div>`;
  app.querySelectorAll('.step').forEach(b=>{
    b.onclick = ()=>{
      const it = items[Number(b.dataset.i)];
      if(it.mode){ kanaMode = it.mode; kanaSection = 'basic'; }
      goto(it.tab);
    };
  });
}

function renderNumbers(){
  const [lo,hi] = NUMBER_GROUPS[numberSection];
  const set = NUMBERS.filter(n=>n.num>=lo && n.num<=hi);
  app.innerHTML = `
    ${backButton('Belajar')}
    <section class="page-head">
      <h1>Angka 1-100</h1>
      <p class="lead">Angka 1-10 punya kata sendiri. 11-19 dibentuk dari 十 (juu) ditambah satuan. Puluhan adalah angka ditambah 十, dan 21-99 adalah puluhan ditambah satuan. Contoh: 二十三 (nijuusan) berarti 20 + 3.</p>
    </section>
    <div style="margin-top:22px">${seg(NUMBER_GROUPS.map((g,i)=>({v:i, label:g[0]+'-'+g[1]})), numberSection, 'data-sec')}</div>
    <div class="glyph-grid cols-3" id="number-grid" style="margin-top:16px">
      ${set.map(n=>`<button class="cell ${stats.numberKnown[n.num]?'known':''}" type="button" data-num="${n.num}"><span class="g">${n.kanji}</span><span class="r">${n.num}, ${n.ro}</span></button>`).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan angka</button></div>`;
  $('#back-btn').onclick = ()=> goto('belajar');
  $('#quiz-btn').onclick = startNumberQuiz;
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

function renderConversations(){
  app.innerHTML = `
    ${backButton('Belajar')}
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
  $('#back-btn').onclick = ()=> goto('belajar');
  app.querySelectorAll('[data-idx]').forEach(b=>{
    b.onclick = ()=>{ conversationIndex = Number(b.dataset.idx); goto('conversation-detail'); };
  });
}

function renderConversationDetail(){
  const c = CONVERSATIONS[conversationIndex];
  const done = !!stats.conversationKnown[conversationIndex];
  app.innerHTML = `
    ${backButton('Percakapan')}
    <section class="page-head"><h1>${esc(c.title)}</h1></section>
    <div class="chat">
      ${c.lines.map(l=>`
        <div class="bubble ${l.sp.toLowerCase()}">
          <div class="b-jp"><span>${esc(l.jp)}</span><button class="icon-btn" type="button" data-speak="${esc(l.jp)}" aria-label="Dengarkan">${ICON.speak}</button></div>
          <span class="row-sub">${esc(l.ro)}</span>
          <span class="row-sub" style="color:var(--sumi)">${esc(l.id)}</span>
        </div>`).join('')}
    </div>
    <div class="actions"><button class="btn ${done?'quiet':''}" id="conv-done" type="button">${done ? 'Sudah selesai dipelajari' : 'Tandai selesai dipelajari'}</button></div>`;
  $('#back-btn').onclick = ()=> goto('conversations');
  wireSpeak();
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
    ${backButton('Belajar')}
    <section class="page-head">
      <h1>${isHira ? 'Hiragana' : 'Katakana'}</h1>
      <p class="lead">${totalCount} karakter. Ketuk untuk mendengar dan menandai sudah hafal.</p>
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
  $('#back-btn').onclick = ()=> goto('belajar');
  $('#quiz-btn').onclick = startKanaQuiz;
  app.querySelectorAll('[data-mode]').forEach(b=>{
    b.onclick = ()=>{ kanaMode = b.dataset.mode; kanaSection = 'basic'; renderKana(); };
  });
  app.querySelectorAll('[data-sec]').forEach(b=>{
    b.onclick = ()=>{ kanaSection = b.dataset.sec; renderKana(); };
  });
  app.querySelectorAll('.cell').forEach(c=>{
    c.onclick = ()=>{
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
    ${backButton('Belajar')}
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
          <button class="check ${stats.kanjiKnown[item.k]?'on':''}" type="button" data-k="${esc(item.k)}" aria-label="Tandai hafal" aria-pressed="${!!stats.kanjiKnown[item.k]}">${ICON.check}</button>
        </div>`).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan kanji</button></div>`;
  $('#back-btn').onclick = ()=> goto('belajar');
  $('#quiz-btn').onclick = startKanjiQuiz;
  wireSpeak();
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
    ${backButton('Belajar')}
    <section class="page-head">
      <h1>Tata bahasa</h1>
      <p class="lead">${GRAMMAR.length} pola kalimat N5 dan N4, lengkap dengan kegunaan dan contoh.</p>
    </section>
    <div style="border-top:1px solid var(--line);margin-top:22px">
      ${GRAMMAR.map(g=>`
        <article class="gram">
          <div class="gram-head"><span class="gram-pat">${esc(g.pattern)}</span><span class="tag">${esc(g.lvl)}</span></div>
          <span class="row-title">${esc(g.meaning)}</span>
          <span class="row-sub">${esc(g.explain)}</span>
          <div class="note">
            <div class="note-jp"><span>${esc(g.ex.jp)}</span><button class="icon-btn" type="button" data-speak="${esc(g.ex.jp)}" aria-label="Dengarkan contoh">${ICON.speak}</button></div>
            <span class="row-sub">${esc(g.ex.ro)}</span>
            <span class="row-sub">${esc(g.ex.id)}</span>
          </div>
        </article>`).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan tata bahasa</button></div>`;
  $('#back-btn').onclick = ()=> goto('belajar');
  $('#quiz-btn').onclick = startGrammarQuiz;
  wireSpeak();
}

function startGrammarQuiz(){
  runQuiz(GRAMMAR.map(g=>({q:g.pattern, a:g.meaning, opts:'grammar'})), 'Grammar');
}

function renderVocab(){
  const filtered = vocabLevel === 'all' ? VOCAB : VOCAB.filter(w=>w.lvl===vocabLevel);
  const store = srsStore(), now = Date.now();
  app.innerHTML = `
    ${backButton('Belajar')}
    <section class="page-head">
      <h1>Kosakata</h1>
      <p class="lead">${filtered.length} kata ${vocabLevel==='all' ? 'N5 dan N4' : vocabLevel}. Ketuk kata untuk melihat detail.</p>
    </section>
    <div style="margin-top:22px">${seg([{v:'N5',label:'N5'},{v:'N4',label:'N4'},{v:'all',label:'Semua'}], vocabLevel, 'data-lvl')}</div>
    <p class="hint">Titik di kanan menunjukkan kekuatan hafalan: kosong berarti belum dicoba, garis berarti sedang dipelajari, penuh berarti sudah kuat.</p>
    <div class="rows" id="vocab-list">
      ${filtered.map(w=>{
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
      }).join('')}
    </div>
    <div class="actions"><button class="btn" id="quiz-btn" type="button">Latihan kosakata ${vocabLevel==='all' ? '' : vocabLevel}</button></div>`;
  $('#back-btn').onclick = ()=> goto('belajar');
  $('#quiz-btn').onclick = ()=> startVocabQuiz(vocabLevel);
  app.querySelectorAll('[data-lvl]').forEach(b=>{
    b.onclick = ()=>{ vocabLevel = b.dataset.lvl; renderVocab(); };
  });
  wireSpeak();
  app.querySelectorAll('.vmain').forEach(b=>{
    b.onclick = ()=>{
      const d = b.parentElement.querySelector('.vdetail');
      const open = d.classList.toggle('hidden') === false;
      b.setAttribute('aria-expanded', String(open));
    };
  });
}

function shuffleArr(a){ return a.slice().sort(()=>Math.random()-0.5); }

function startVocabQuiz(level){
  level = level || 'all';
  const set = level === 'all' ? VOCAB : VOCAB.filter(w=>w.lvl===level);
  runQuiz(set.map(w=>({q:w.jp, a:w.id, opts:'vocab'})), 'Kosakata ' + (level==='all'?'Semua':level));
}

function renderQuizHub(){
  const reviewN = reviewCount();
  const n5Count = VOCAB.filter(w=>w.lvl==='N5').length;
  const n4Count = VOCAB.filter(w=>w.lvl==='N4').length;
  const kanaTotal = HIRAGANA.length + HIRAGANA_DAKUTEN.length + HIRAGANA_YOON.length;
  const kataTotal = KATAKANA.length + KATAKANA_DAKUTEN.length + KATAKANA_YOON.length;
  const vN5 = Object.keys(stats.vocabMastered).filter(jp=>VOCAB.find(w=>w.jp===jp&&w.lvl==='N5')).length;
  const vN4 = Object.keys(stats.vocabMastered).filter(jp=>VOCAB.find(w=>w.jp===jp&&w.lvl==='N4')).length;

  const cards = [
    {id:'ulasan', glyph:'復', title:'Ulasan', desc: reviewN ? 'Materi yang sudah waktunya diulang' : 'Belum ada yang jatuh tempo', meta: reviewN ? reviewN+' jatuh tempo' : '', disabled: reviewN===0, action:()=>startReviewQuiz()},
    {id:'hiragana', glyph:'あ', title:'Hiragana', desc:'Cara baca huruf hiragana', meta:Object.keys(stats.kanaKnown).length+'/'+kanaTotal, done:Object.keys(stats.kanaKnown).length, total:kanaTotal, action:()=>{ kanaMode='hiragana'; kanaSection='basic'; startKanaQuiz(); }},
    {id:'katakana', glyph:'ア', title:'Katakana', desc:'Cara baca huruf katakana', meta:Object.keys(stats.katakanaKnown).length+'/'+kataTotal, done:Object.keys(stats.katakanaKnown).length, total:kataTotal, action:()=>{ kanaMode='katakana'; kanaSection='basic'; startKanaQuiz(); }},
    {id:'angka', glyph:'数', title:'Angka', desc:'Cara baca angka 1 sampai 100', meta:Object.keys(stats.numberKnown).length+'/'+NUMBERS.length, done:Object.keys(stats.numberKnown).length, total:NUMBERS.length, action:()=>startNumberQuiz()},
    {id:'percakapan', glyph:'会', title:'Percakapan', desc:'Arti kalimat dari dialog', meta:Object.keys(stats.conversationKnown).length+'/'+CONVERSATIONS.length, done:Object.keys(stats.conversationKnown).length, total:CONVERSATIONS.length, action:()=>startConversationQuiz()},
    {id:'vocab-n5', glyph:'語', title:'Kosakata N5', desc:'Kosakata dasar level N5', meta:vN5+'/'+n5Count, done:vN5, total:n5Count, action:()=>startVocabQuiz('N5')},
    {id:'vocab-n4', glyph:'語', title:'Kosakata N4', desc:'Kosakata lanjutan level N4', meta:vN4+'/'+n4Count, done:vN4, total:n4Count, action:()=>startVocabQuiz('N4')},
    {id:'vocab-all', glyph:'語', title:'Kosakata semua', desc:'Gabungan N5 dan N4', meta:Object.keys(stats.vocabMastered).length+'/'+VOCAB.length, action:()=>startVocabQuiz('all')},
    {id:'kanji', glyph:'漢', title:'Kanji', desc:'Arti kanji dasar', meta:Object.keys(stats.kanjiKnown).length+'/'+KANJI.length, done:Object.keys(stats.kanjiKnown).length, total:KANJI.length, action:()=>startKanjiQuiz()},
    {id:'grammar', glyph:'文', title:'Tata bahasa', desc:'Kegunaan pola kalimat', meta:Object.keys(stats.grammarMastered).length+'/'+GRAMMAR.length, done:Object.keys(stats.grammarMastered).length, total:GRAMMAR.length, action:()=>startGrammarQuiz()},
    {id:'campuran', glyph:'混', title:'Campuran', desc:'Semua materi sekaligus', meta:'', action:()=>startMixedQuiz()},
  ];
  const trackable = cards.filter(c=>c.total);
  const doneCount = trackable.filter(c=>c.done >= c.total).length;
  const pct = Math.round(100*doneCount/trackable.length);

  app.innerHTML = `
    <section class="page-head">
      <h1>Latihan</h1>
      <p class="lead">Soal diacak, sebagian pilihan ganda dan sebagian ketik jawaban. Materi yang sudah jatuh tempo muncul lebih dulu.</p>
    </section>
    <section class="section" style="margin-top:24px">
      <span class="row-sub" style="margin-bottom:10px">${doneCount} dari ${trackable.length} kategori sudah selesai</span>
      ${barHtml(pct)}
    </section>
    <div class="rows" style="margin-top:24px">
      ${cards.map((c,i)=>`
        <button class="row-item" type="button" data-idx="${i}" ${c.disabled?'disabled':''}>
          <span class="glyph">${c.glyph}</span>
          <span class="row-main"><span class="row-title">${c.title}</span><span class="row-sub">${c.desc}</span></span>
          <span class="meta">${c.meta}</span>${c.disabled ? '' : ICON.chev}
        </button>`).join('')}
    </div>`;
  app.querySelectorAll('[data-idx]').forEach(b=>{
    if(b.disabled) return;
    b.onclick = ()=> cards[Number(b.dataset.idx)].action();
  });
}

function startMixedQuiz(){
  const pool = [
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
  ];
  runQuiz(pool, 'Campuran');
}


// ---------- mode jawaban: pilihan ganda / ketik ----------
const TYPEABLE = ['kana','kana-ext','katakana','katakana-ext','number','vocab'];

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
  if(o==='conversation'){
    const line = CONVERSATIONS.flatMap(c=>c.lines).find(l=>l.jp===it.q);
    if(line) return `${esc(line.jp)}<br><span class="muted">${esc(line.ro)}</span><br>Artinya: <b>${esc(line.id)}</b>`;
  }
  return '';
}

function runQuiz(items, title){
  items = pickSRS(items, 20);
  items.forEach(it=>{ it._type = TYPEABLE.includes(it.opts) && Math.random() < 0.5; });  // ketik/pilihan acak per soal
  let idx=0, correct=0, xpTotal=0;
  const missed = [];
  function pool(kind){
    if(kind==='kana') return HIRAGANA.map(h=>h[1]);
    if(kind==='katakana') return KATAKANA.map(h=>h[1]);
    if(kind==='kana-ext') return [...HIRAGANA_DAKUTEN, ...HIRAGANA_YOON].map(h=>h[1]);
    if(kind==='katakana-ext') return [...KATAKANA_DAKUTEN, ...KATAKANA_YOON].map(h=>h[1]);
    if(kind==='kanji') return KANJI.map(k=>k.mean);
    if(kind==='grammar') return GRAMMAR.map(g=>g.meaning);
    if(kind==='number') return NUMBERS.map(n=>n.ro);
    if(kind==='conversation') return CONVERSATIONS.flatMap(c=>c.lines.map(l=>l.id));
    return VOCAB.map(v=>v.id);
  }

  function finish(){
    addXp(xpTotal); checkStreak(); recordActivity(xpTotal);
    const ratio = correct/items.length;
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
      </section>
      ${missedHtml}
      <div class="actions"><button class="btn" id="again-btn" type="button">Latihan lagi</button><button class="btn quiet" id="home-btn" type="button">Kembali ke beranda</button></div>`;
    $('#again-btn').onclick = ()=> goto('quiz');
    $('#home-btn').onclick = ()=> goto('home');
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
    app.innerHTML = `
      <div class="quiz-head"><span class="row-sub">${esc(title)}</span><span class="row-sub">${idx+1} dari ${items.length}</span></div>
      ${barHtml(100*idx/items.length)}
      <div class="prompt"><div class="${idPrompt?'prompt-id':'jp'}" style="font-size:${fs}rem">${esc(promptText)}</div>${hint?`<p class="row-sub">${hint}</p>`:''}</div>
      <div id="answer-area"></div>
      <div id="fb-area"></div>`;
    let locked = false;

    function afterAnswer(ok, note){
      if(ok){ correct++; xpTotal += typed ? 8 : 5; }
      const answerShow = typed ? expected.join(' / ') : it.a;
      if(!ok) missed.push({q: promptText, a: answerShow});
      const sk = srsKeyOf(it);
      srsUpdate(sk, ok);
      if(it.opts==='vocab'){ stats.vocabSeen[it.q] = true; if(ok) stats.vocabMastered[it.q] = true; }
      else if(it.opts==='grammar'){ stats.grammarSeen[it.q] = true; if(ok) stats.grammarMastered[it.q] = true; }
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
      const wrongPool = [...new Set(pool(it.opts).filter(x=>x!==it.a))];
      const opts = shuffleCopy([it.a, ...shuffleCopy(wrongPool).slice(0,3)]);
      const area = $('#answer-area');
      area.innerHTML = opts.map((o,i)=>`<button class="opt" type="button" data-i="${i}">${esc(o)}</button>`).join('');
      const btns = area.querySelectorAll('.opt');
      btns.forEach(b=>{
        b.onclick = ()=>{
          if(locked) return;
          locked = true;
          const ok = opts[Number(b.dataset.i)] === it.a;
          if(ok){ b.classList.add('correct','pop'); }
          else {
            b.classList.add('wrong','shake');
            btns.forEach(x=>{ if(opts[Number(x.dataset.i)]===it.a) x.classList.add('correct'); });
          }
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
    <section class="section"><h2>Target harian</h2>${seg([10,15,30].map(t=>({v:t,label:t+' menit'})), profile.time, 'data-t')}</section>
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
  $('#reset-btn').onclick = ()=>{
    if(confirm('Hapus semua progres di browser ini?')){
      localStorage.removeItem('nihongo_stats');
      localStorage.removeItem('nihongo_profile');
      profile=null; stats={xp:0,streak:0,lastDate:null,kanaKnown:{},katakanaKnown:{},vocabKnown:{},kanjiKnown:{},vocabMastered:{},vocabSeen:{},grammarMastered:{},grammarSeen:{},todayCount:0,todayDate:null,dailyXp:{},bestStreak:0,numberKnown:{},conversationKnown:{},srs:{}};
      render();
    }
  };
}

function goto(t){ tab=t; render(); }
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
  const belajarGroup = ['kana','vocab','kanji','grammar','numbers','conversations','conversation-detail','belajar'];
  const activeTab = belajarGroup.includes(tab) ? 'belajar' : tab;
  nav.querySelectorAll('button').forEach(b=> b.classList.toggle('active', b.dataset.tab===activeTab));
  if(tab==='home') renderHome();
  else if(tab==='belajar') renderBelajar();
  else if(tab==='kana') renderKana();
  else if(tab==='vocab') renderVocab();
  else if(tab==='kanji') renderKanji();
  else if(tab==='grammar') renderGrammar();
  else if(tab==='numbers') renderNumbers();
  else if(tab==='conversations') renderConversations();
  else if(tab==='conversation-detail') renderConversationDetail();
  else if(tab==='quiz') renderQuizHub();
  else if(tab==='profile') renderProfile();
}

nav.querySelectorAll('button').forEach(b=> b.onclick = ()=> goto(b.dataset.tab));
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
