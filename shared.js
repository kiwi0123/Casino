// Shared by every game: money, save code, stats, achievements, daily bonus,
// top bar and generated background music. One wallet across all games.

let balance = 100;
let inventory = {};
let usedGiftCodes = new Set();
let boughtGiftCodes = new Map();
const newStats = () => ({ spins: 0, totalBet: 0, totalWon: 0, biggestWin: 0, jackpots: 0, sevens: 0, blackjacks: 0, straights: 0, bestFlipStreak: 0 });
let stats = newStats();
let achievements = [];
let lastDaily = null;   // local date string YYYY-MM-DD
let dailyStreak = 0;
let mode = null;        // special save-code mode, see SPECIAL_CODES

// Typed into the "Load a save code" box instead of a real save. Each one switches a
// rigged mode on (your balance and progress are kept). The mode is stored in your save code.
const SPECIAL_CODES = {
  '7777777': { name: '7️⃣ Triple Sevens', desc: 'Slots always land triple 7s.' },
  'paradox': { name: '♾️ Paradox', desc: 'Every result comes out as two contradicting answers, and you are paid for the better one.' },
  'zero':    { name: '🟢 Zero', desc: 'Roulette always lands on 0.' },
  'heads':   { name: '🙂 Heads Only', desc: 'The coin always lands heads.' },
  'cursed':  { name: '💀 Cursed', desc: 'Slots never match, the coin always disagrees with you, roulette never hits your bet.' },
  'normal':  { name: 'Normal', desc: 'Back to fair games.' }
};
const modeIs = m => mode === m;

const shopItems = {
  "Lucky Charm": { base: 50, price: 50 },
  "Super Clover": { base: 100, price: 100 },
  "Jackpot Gem": { base: 200, price: 200 }
};

const ACHIEVEMENTS = [
  { id: 'first_spin', name: '🎰 First Round', desc: 'Play one round of anything', test: () => stats.spins >= 1 },
  { id: 'spins_100', name: '🔁 Regular', desc: 'Play 100 rounds', test: () => stats.spins >= 100 },
  { id: 'spins_1000', name: '🏭 Addict', desc: 'Play 1,000 rounds', test: () => stats.spins >= 1000 },
  { id: 'jackpot', name: '🎉 Jackpot!', desc: 'Hit three of a kind on the slots', test: () => stats.jackpots >= 1 },
  { id: 'sevens', name: '7️⃣ Lucky Sevens', desc: 'Hit triple 7s on the slots', test: () => stats.sevens >= 1 },
  { id: 'big_win', name: '💰 High Roller', desc: 'Win $1,000 in one round', test: () => stats.biggestWin >= 1000 },
  { id: 'rich', name: '🤑 Ten Grand', desc: 'Reach a balance of $10,000', test: () => balance >= 10000 },
  { id: 'collector', name: '🧺 Collector', desc: 'Own all three shop items at once', test: () => Object.keys(shopItems).every(i => (inventory[i] || 0) > 0) },
  { id: 'streak7', name: '📅 Week Streak', desc: 'Claim the daily bonus 7 days in a row', test: () => dailyStreak >= 7 },
  { id: 'natural', name: '🃏 Natural', desc: 'Get a blackjack', test: () => stats.blackjacks >= 1 },
  { id: 'called_it', name: '🎯 Called It', desc: 'Hit a single number on roulette', test: () => stats.straights >= 1 },
  { id: 'hot_streak', name: '🪙 Hot Streak', desc: 'Win 5 coin flips in a row', test: () => stats.bestFlipStreak >= 5 }
];

// ---------- helpers ----------
const money = n => '$' + Number(n).toFixed(2);

// "50" -> 50, "10%" -> 10% of your balance. Returns NaN if invalid.
function parseBet(text) {
  text = String(text).trim();
  if (text.endsWith('%')) {
    const pct = parseFloat(text.slice(0, -1));
    return (isNaN(pct) || pct <= 0) ? NaN : balance * (pct / 100);
  }
  const v = parseFloat(text);
  return (isNaN(v) || v <= 0) ? NaN : v;
}

// Call after every finished round. `payout` is the total returned to the player.
function recordRound(bet, payout) {
  stats.spins++;
  stats.totalBet += bet;
  stats.totalWon += payout;
  if (payout > 0) stats.biggestWin = Math.max(stats.biggestWin, payout);
  updateBalance();
  checkAchievements();
  saveGame();
}

// ---------- save / load ----------
function encodeSave() {
  return btoa(JSON.stringify({
    balance, inventory, stats, achievements, lastDaily, dailyStreak, mode,
    boughtGiftCodes: Array.from(boughtGiftCodes.entries()),
    usedGiftCodes: Array.from(usedGiftCodes)
  }));
}

function applySave(code) {
  const data = JSON.parse(atob(code));
  if (!("balance" in data) || !("inventory" in data) || !("usedGiftCodes" in data) || !("boughtGiftCodes" in data)) {
    throw new Error("Invalid save data structure");
  }
  balance = data.balance;
  inventory = data.inventory;
  usedGiftCodes = new Set(data.usedGiftCodes);
  boughtGiftCodes = new Map(data.boughtGiftCodes);
  // Newer fields: older save codes won't have them, so fall back to defaults.
  stats = Object.assign(newStats(), data.stats || {});
  achievements = Array.isArray(data.achievements) ? data.achievements : [];
  lastDaily = data.lastDaily || null;
  dailyStreak = data.dailyStreak || 0;
  mode = (data.mode in SPECIAL_CODES && data.mode !== 'normal') ? data.mode : null;
}

function saveGame() {
  const code = encodeSave();
  try { localStorage.setItem("casinoSave", code); } catch (e) {}
  const box = document.getElementById('saveCodeBox');
  if (box) box.value = code;
}

function resetGame() {
  balance = 100; inventory = {}; usedGiftCodes = new Set(); boughtGiftCodes = new Map();
  stats = newStats(); achievements = []; lastDaily = null; dailyStreak = 0; mode = null;
}

function updateBalance() {
  const b = document.getElementById('balance');
  if (b) b.innerText = `Balance: ${money(balance)}`;
  const t = document.getElementById('topBalance');
  if (t) t.innerText = money(balance);
}

// ---------- toasts, achievements, stats ----------
function showToast(text) {
  const area = document.getElementById('toast-area');
  if (!area) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerText = text;
  area.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function checkAchievements() {
  ACHIEVEMENTS.forEach(a => {
    if (!achievements.includes(a.id) && a.test()) {
      achievements.push(a.id);
      showToast(`🏆 Achievement unlocked: ${a.name}`);
    }
  });
}

function showStats() {
  const rtp = stats.totalBet > 0 ? (stats.totalWon / stats.totalBet * 100).toFixed(1) + '%' : '-';
  const rows = [
    ['Rounds played', stats.spins], ['Total bet', money(stats.totalBet)], ['Total won', money(stats.totalWon)],
    ['Return', rtp], ['Biggest win', money(stats.biggestWin)], ['Slot jackpots', stats.jackpots],
    ['Triple 7s', stats.sevens], ['Blackjacks', stats.blackjacks], ['Roulette numbers hit', stats.straights],
    ['Best flip streak', stats.bestFlipStreak], ['Daily streak', dailyStreak + ' day(s)']
  ];
  let html = rows.map(r => `<div class="stat-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  html += `<h3>Achievements (${achievements.length}/${ACHIEVEMENTS.length})</h3>`;
  html += ACHIEVEMENTS.map(a => {
    const got = achievements.includes(a.id);
    return `<div class="ach ${got ? '' : 'locked'}">${got ? a.name : '🔒 ???'} <small>- ${a.desc}</small></div>`;
  }).join('');
  document.getElementById('statsBody').innerHTML = html;
  document.getElementById('statsPopup').style.display = 'flex';
}

// ---------- daily bonus ----------
function localDateString(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayDiff(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

// $200 on day 1, +$100 per consecutive day, capped at $1,100 (day 10+).
function claimDaily() {
  const today = localDateString(new Date());
  if (lastDaily === today) { showToast('📅 Already claimed today. Come back tomorrow!'); return; }
  dailyStreak = (lastDaily && dayDiff(lastDaily, today) === 1) ? dailyStreak + 1 : 1;
  lastDaily = today;
  const reward = 200 + 100 * Math.min(dailyStreak - 1, 9);
  balance += reward;
  updateBalance();
  showToast(`📅 Day ${dailyStreak} streak! +$${reward}`);
  checkAchievements();
  saveGame();
}

// ---------- music (generated with Web Audio, so there are no files or licenses) ----------
const Music = {
  ctx: null, master: null, filter: null, on: false, timer: null, nextBar: 0, barIdx: 0,
  BAR: 3.6,
  CHORDS: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], // Cmaj7 Am7 Fmaj7 G7
  hz: m => 440 * Math.pow(2, (m - 69) / 12),

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.14;
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1700;
    this.filter.connect(this.master);
    this.master.connect(this.ctx.destination);
  },

  tone(type, freq, start, dur, peak, attack, dest) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(dest || this.filter);
    o.start(start); o.stop(start + dur + 0.05);
  },

  playBar(i, t) {
    const chord = this.CHORDS[i % this.CHORDS.length];
    chord.forEach(m => this.tone('triangle', this.hz(m), t, this.BAR + 0.8, 0.12, 0.9));
    this.tone('sine', this.hz(chord[0] - 24), t, this.BAR / 2, 0.45, 0.02);
    this.tone('sine', this.hz(chord[0] - 24), t + this.BAR / 2, this.BAR / 2, 0.35, 0.02);
    const step = this.BAR / 8;
    for (let k = 0; k < 8; k++) {
      if (Math.random() < 0.65) {
        const m = chord[Math.floor(Math.random() * chord.length)] + 12 * (Math.random() < 0.4 ? 1 : 0);
        this.tone('triangle', this.hz(m), t + k * step, 0.7, 0.22, 0.01);
      }
    }
  },

  tick() {
    while (this.nextBar < this.ctx.currentTime + 2) {
      this.playBar(this.barIdx++, this.nextBar);
      this.nextBar += this.BAR;
    }
  },

  start() {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.on = true;
    this.nextBar = this.ctx.currentTime + 0.1;
    this.tick();
    this.timer = setInterval(() => this.tick(), 500);
    this.save();
  },

  stop() {
    this.on = false;
    clearInterval(this.timer);
    if (this.ctx) this.ctx.suspend();
    this.save();
  },

  toggle() { this.on ? this.stop() : this.start(); this.label(); },
  save() { try { localStorage.setItem('casinoMusic', this.on ? '1' : '0'); } catch (e) {} },
  label() { const b = document.getElementById('musicBtn'); if (b) b.innerText = this.on ? '🔊 Music: ON' : '🔇 Music: OFF'; }
};

function playClickSound() {
  if (!Music.on || !Music.ctx) return;
  Music.tone('square', 880, Music.ctx.currentTime, 0.06, 0.15, 0.005, Music.master);
}

// ---------- top bar + popups ----------
function buildUI() {
  const home = document.body.dataset.home || './';
  const isHome = document.body.dataset.page === 'home';
  const bar = document.createElement('div');
  bar.id = 'topbar';
  bar.innerHTML =
    (isHome ? '' : `<a href="${home}">🏠 Home</a>`) +
    `<span id="topBalance"></span>
     <button onclick="claimDaily(); playClickSound()">📅 Daily</button>
     <button onclick="showStats(); playClickSound()">🏆 Stats</button>
     <button onclick="showSave(); playClickSound()">💾 Save</button>
     <button id="musicBtn" onclick="Music.toggle()">🔇 Music: OFF</button>`;
  document.body.prepend(bar);

  const extra = document.createElement('div');
  extra.innerHTML =
    `<div id="toast-area"></div>
     <div id="statsPopup" class="popup-container" style="display:none;">
       <div class="popup-content"><h2>🏆 Stats &amp; Achievements</h2><div id="statsBody"></div>
       <button onclick="document.getElementById('statsPopup').style.display='none'">Close</button></div>
     </div>
     <div id="savePopup" class="popup-container" style="display:none;">
       <div class="popup-content"><h2>💾 Save code</h2>
         <p>Works for every game here. Keep it somewhere safe.</p>
         <textarea id="saveCodeBox" readonly></textarea><br>
         <button onclick="copySaveCode()">Copy</button>
         <h3>Load a save code</h3>
         <input type="text" id="loadCodeInput" placeholder="Paste save code"><br>
         <button onclick="loadFromInput()">Load</button>
         <button class="danger" onclick="startNewFromUI()">New game</button>
         <button onclick="document.getElementById('savePopup').style.display='none'">Close</button>
         <p id="saveMsg"></p>
       </div>
     </div>`;
  document.body.append(...extra.children);
}

function showSave() {
  document.getElementById('saveCodeBox').value = encodeSave();
  document.getElementById('saveMsg').innerText = '';
  document.getElementById('savePopup').style.display = 'flex';
}

function copySaveCode() {
  const code = document.getElementById('saveCodeBox').value;
  navigator.clipboard.writeText(code)
    .then(() => { document.getElementById('saveMsg').innerText = '✅ Copied!'; })
    .catch(() => { document.getElementById('saveMsg').innerText = '❌ Could not copy, select the text and copy it manually.'; });
}

function loadFromInput() {
  const code = document.getElementById('loadCodeInput').value.trim();
  const special = SPECIAL_CODES[code.toLowerCase()];
  if (special) {
    const key = code.toLowerCase();
    mode = key === 'normal' ? null : key;
    saveGame();
    document.getElementById('saveMsg').innerText = `✨ ${special.name}: ${special.desc}`;
    document.getElementById('loadCodeInput').value = '';
    showToast(`${special.name} on`);
    return;
  }
  try {
    if (!code) throw new Error('Paste a save code first');
    applySave(code);
    saveGame();
    location.reload();
  } catch (e) {
    document.getElementById('saveMsg').innerText = `❌ Error loading game: ${e.message}`;
  }
}

function startNewFromUI() {
  if (!confirm('Start a new game? This erases your current progress (copy your save code first!).')) return;
  resetGame();
  saveGame();
  location.reload();
}

// ---------- start up ----------
const readyFns = [];
let casinoReady = false;
function onCasinoReady(fn) { casinoReady ? fn() : readyFns.push(fn); }

try {
  const saved = localStorage.getItem("casinoSave");
  if (saved) applySave(saved);
} catch (e) { console.warn('Could not load saved game, starting fresh.', e); resetGame(); }

document.addEventListener('DOMContentLoaded', () => {
  buildUI();
  updateBalance();
  saveGame();
  casinoReady = true;
  readyFns.forEach(fn => fn());
  let wantMusic = false;
  try { wantMusic = localStorage.getItem('casinoMusic') === '1'; } catch (e) {}
  if (wantMusic) {
    // Browsers only allow audio after a click or key press, so start on the first one.
    const go = e => {
      // If the first click is the Music button itself, let the button handle it.
      if (e.target && e.target.closest && e.target.closest('#musicBtn')) return;
      if (!Music.on) { Music.start(); Music.label(); }
    };
    document.addEventListener('pointerdown', go, { once: true });
    document.addEventListener('keydown', go, { once: true });
  }
});

if ('serviceWorker' in navigator) {
  // sw.js lives at the site root; data-home on <body> points back to it.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register((document.body.dataset.home || './') + 'sw.js')
      .catch(err => console.warn('Service worker failed:', err));
  });
}
