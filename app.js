/* =====================================================
   FOREX MEAN REVERSION SCANNER
   Methode: Mean Reversion + Fabio Valentini Confluence
   ===================================================== */

const PAIRS = ['EURUSD','GBPUSD','USDJPY','USDCHF','AUDUSD','USDCAD','NZDUSD','EURGBP'];
const SCAN_INTERVAL_MS = 60000; // scan elke 60 seconden
let API_KEY = localStorage.getItem('twelvedata_api_key') || '';
let signalLog = [];

// ===== API KEY =====
function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) return alert('Voer een geldige API key in.');
  API_KEY = key;
  localStorage.setItem('twelvedata_api_key', key);
  alert('API key opgeslagen! Scanner start nu.');
  startScanner();
}

window.addEventListener('DOMContentLoaded', () => {
  if (API_KEY) document.getElementById('apiKeyInput').value = API_KEY;
  initTradingViewWidgets();
  if (API_KEY) {
    startScanner();
  } else {
    setStatus('⚠️ Voer API key in', false);
  }
});

// ===== TRADINGVIEW WIDGETS =====
function initTradingViewWidgets() {
  PAIRS.forEach(pair => {
    const tvPair = pair.slice(0,3) + pair.slice(3); // bv EURUSD -> EUR/USD voor TV
    const el = document.getElementById('tv-' + pair);
    if (!el) return;
    // Embed via TradingView mini chart widget iframe
    const symbol = pair.slice(0,3) + pair.slice(3); // FX:EURUSD
    el.innerHTML = `
      <iframe
        src="https://s.tradingview.com/widgetembed/?frameElementId=tv-${pair}&symbol=FX%3A${pair}&interval=60&hidesidetoolbar=0&hidetoptoolbar=0&symboledit=0&saveimage=0&toolbarbg=0d1117&theme=dark&style=1&timezone=Etc%2FUTC&withdateranges=0&studies=RSI%40tv-basicstudies%1FBB%40tv-basicstudies&locale=nl_NL"
        allowtransparency="true"
        frameborder="0"
        scrolling="no"
        allowfullscreen
        style="width:100%;height:240px;"
      ></iframe>`;
  });
}

// ===== STATUS =====
function setStatus(text, active = true) {
  document.getElementById('statusText').textContent = text;
  document.getElementById('statusDot').style.background = active ? '#3fb950' : '#f85149';
}

// ===== MANUAL SCAN TRIGGER =====
function triggerManualScan() {
  if (!API_KEY) return alert('Stel eerst een API key in.');
  runScan();
}

// ===== SCANNER START =====
function startScanner() {
  setStatus('Scanning...');
  runScan();
  setInterval(runScan, SCAN_INTERVAL_MS);
}

// ===== MAIN SCAN LOOP =====
async function runScan() {
  setStatus('Ophalen data...');
  const results = await Promise.all(PAIRS.map(pair => analyzePair(pair)));
  results.forEach(applySignal);
  updateBanner(results);
  setStatus(`Laatste scan: ${new Date().toLocaleTimeString('nl-NL')}`);
}

// ===== FETCH CANDLES VIA TWELVE DATA =====
async function fetchCandles(pair, interval = '1h', outputsize = 50) {
  const symbol = pair.slice(0,3) + '/' + pair.slice(3);
  const url = `https://api.twelvedata.com/time_series?symbol=${symbol}&interval=${interval}&outputsize=${outputsize}&apikey=${API_KEY}`;
  try {
    const r = await fetch(url);
    const json = await r.json();
    if (json.status === 'error') { console.warn(pair, json.message); return null; }
    return json.values ? json.values.reverse() : null; // oud -> nieuw
  } catch(e) { console.error('Fetch error', pair, e); return null; }
}

// ===== TECHNISCHE INDICATOREN =====
function closes(candles) { return candles.map(c => parseFloat(c.close)); }

function sma(arr, n) {
  const slice = arr.slice(-n);
  return slice.reduce((a,b) => a+b, 0) / slice.length;
}

function stddev(arr, n) {
  const s = arr.slice(-n);
  const mean = s.reduce((a,b) => a+b, 0) / s.length;
  return Math.sqrt(s.reduce((a,b) => a + Math.pow(b-mean,2), 0) / s.length);
}

function rsi(arr, period = 14) {
  const d = arr.slice(-(period+1));
  let gains = 0, losses = 0;
  for (let i = 1; i < d.length; i++) {
    const diff = d[i] - d[i-1];
    if (diff > 0) gains += diff; else losses -= diff;
  }
  const rs = (gains / period) / (losses / period || 0.0001);
  return 100 - 100 / (1 + rs);
}

function bollingerPosition(arr, n = 20, k = 2) {
  const close = arr[arr.length - 1];
  const mid = sma(arr, n);
  const sd = stddev(arr, n);
  const upper = mid + k * sd;
  const lower = mid - k * sd;
  if (sd === 0) return { pos: 'mid', pct: 0.5 };
  const pct = (close - lower) / (upper - lower);
  if (pct < 0.15) return { pos: 'below_lower', pct };
  if (pct > 0.85) return { pos: 'above_upper', pct };
  return { pos: 'mid', pct };
}

function zScore(arr, n = 20) {
  const close = arr[arr.length-1];
  const mean = sma(arr, n);
  const sd = stddev(arr, n);
  return sd === 0 ? 0 : (close - mean) / sd;
}

function emaArray(arr, period) {
  const k = 2 / (period + 1);
  let ema = arr[0];
  for (let i = 1; i < arr.length; i++) ema = arr[i] * k + ema * (1-k);
  return ema;
}

// ===== FABIO VALENTINI CONFLUENCE LOGICA =====
// Regels:
// 1) HTF trend (H4): EMA21 vs EMA50 richting
// 2) LTF (H1): prijs bij supply/demand extremes (BB + Z-score)
// 3) RSI oversold (<35) / overbought (>65) als bevestiging
// 4) Confluence score: som van bevestigde condities (min 3 van 4 voor signaal)

async function analyzePair(pair) {
  // Haal H1 candles (50 stuks)
  const h1 = await fetchCandles(pair, '1h', 60);
  // Haal H4 candles voor HTF trend
  const h4 = await fetchCandles(pair, '4h', 30);

  const result = { pair, signal: null, rsi: null, zScore: null, bb: null, htfTrend: null, score: 0, tags: [] };

  if (!h1 || h1.length < 30) return result;

  const cl = closes(h1);
  const rsiVal = rsi(cl, 14);
  const zsc = zScore(cl, 20);
  const bb = bollingerPosition(cl, 20, 2);
  result.rsi = rsiVal.toFixed(1);
  result.zScore = zsc.toFixed(2);
  result.bb = bb.pos;

  // HTF trend
  let htfTrend = 'neutraal';
  if (h4 && h4.length >= 50) {
    const h4cl = closes(h4);
    const ema21 = emaArray(h4cl, 21);
    const ema50 = emaArray(h4cl, 50);
    htfTrend = ema21 > ema50 ? 'bull' : 'bear';
  }
  result.htfTrend = htfTrend;

  // ===== LONG CONFLUENCE (Mean Reversion BUY) =====
  // Fabio: prijs is te ver gedaald, keert terug omhoog in bullish HTF omgeving
  let longScore = 0;
  if (rsiVal < 35)             { longScore++; result.tags.push({label:'RSI OB', side:'bullish'}); }
  if (zsc < -1.5)              { longScore++; result.tags.push({label:`Z ${zsc.toFixed(1)}`, side:'bullish'}); }
  if (bb.pos === 'below_lower'){ longScore++; result.tags.push({label:'BB Low', side:'bullish'}); }
  if (htfTrend === 'bull')     { longScore++; result.tags.push({label:'HTF Bull', side:'bullish'}); }

  // ===== SHORT CONFLUENCE (Mean Reversion SELL) =====
  let shortScore = 0;
  if (rsiVal > 65)              { shortScore++; result.tags.push({label:'RSI OS', side:'bearish'}); }
  if (zsc > 1.5)                { shortScore++; result.tags.push({label:`Z +${zsc.toFixed(1)}`, side:'bearish'}); }
  if (bb.pos === 'above_upper') { shortScore++; result.tags.push({label:'BB High', side:'bearish'}); }
  if (htfTrend === 'bear')      { shortScore++; result.tags.push({label:'HTF Bear', side:'bearish'}); }

  // Minimaal 3 van 4 confluences nodig
  if (longScore >= 3)  { result.signal = 'LONG';  result.score = longScore; }
  else if (shortScore >= 3) { result.signal = 'SHORT'; result.score = shortScore; }

  return result;
}

// ===== UI UPDATE =====
function applySignal(data) {
  const { pair, signal, rsi, zScore, bb, htfTrend, score, tags } = data;
  const card  = document.getElementById('card-' + pair);
  const badge = document.getElementById('badge-' + pair);
  const indEl = document.getElementById('ind-' + pair);

  // Reset classes
  card.classList.remove('signal-long','signal-short');
  badge.classList.remove('long','short');
  badge.textContent = '–';

  // Tags renderen
  if (indEl) {
    indEl.innerHTML = '';
    if (rsi)    indEl.innerHTML += `<span class="ind-tag neutral">RSI ${rsi}</span>`;
    if (zScore) indEl.innerHTML += `<span class="ind-tag neutral">Z ${zScore}</span>`;
    if (bb)     indEl.innerHTML += `<span class="ind-tag neutral">${bb}</span>`;
    if (htfTrend) indEl.innerHTML += `<span class="ind-tag ${htfTrend==='bull'?'bullish':htfTrend==='bear'?'bearish':'neutral'}">${htfTrend.toUpperCase()}</span>`;
    tags.forEach(t => {
      indEl.innerHTML += `<span class="ind-tag ${t.side}">${t.label}</span>`;
    });
  }

  if (signal === 'LONG') {
    card.classList.add('signal-long');
    badge.classList.add('long');
    badge.textContent = '🟢 LONG';
    addLog(data);
  } else if (signal === 'SHORT') {
    card.classList.add('signal-short');
    badge.classList.add('short');
    badge.textContent = '🔴 SHORT';
    addLog(data);
  }
}

function updateBanner(results) {
  const banner = document.getElementById('signalBanner');
  const longs  = results.filter(r => r.signal === 'LONG').map(r => r.pair);
  const shorts = results.filter(r => r.signal === 'SHORT').map(r => r.pair);
  banner.className = 'signal-banner';
  if (longs.length > 0 || shorts.length > 0) {
    let txt = '';
    if (longs.length)  txt += `🟢 LONG KANSEN: ${longs.join(', ')}  `;
    if (shorts.length) txt += `🔴 SHORT KANSEN: ${shorts.join(', ')}`;
    banner.textContent = txt;
    banner.classList.add(longs.length >= shorts.length ? 'long-banner' : 'short-banner');
  } else {
    banner.classList.add('hidden');
  }
}

function addLog(data) {
  const { pair, signal, rsi, zScore, bb, htfTrend, score } = data;
  const time = new Date().toLocaleTimeString('nl-NL');
  const cls  = signal === 'LONG' ? 'log-long' : 'log-short';
  const bar  = `<span class="confluence-bar" style="width:${score*18}px"></span>${score}/4`;
  const row  = `<tr>
    <td>${time}</td>
    <td><strong>${pair.slice(0,3)}/${pair.slice(3)}</strong></td>
    <td class="${cls}">${signal}</td>
    <td>${rsi}</td>
    <td>${zScore}</td>
    <td>${bb}</td>
    <td>${htfTrend}</td>
    <td>${bar}</td>
  </tr>`;
  document.getElementById('logBody').insertAdjacentHTML('afterbegin', row);
  // Max 50 log entries bewaren
  const tbody = document.getElementById('logBody');
  while (tbody.children.length > 50) tbody.removeChild(tbody.lastChild);
}
