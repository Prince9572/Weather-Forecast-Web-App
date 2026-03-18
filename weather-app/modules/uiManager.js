/**
 * uiManager.js — All DOM rendering and canvas icon drawing
 */

// ─── Weather → theme mappings ──────────────────────
const WEATHER_THEME = {
  Clear:       'sunny',
  Sunny:       'sunny',
  Rain:        'rain',
  Drizzle:     'rain',
  Thunderstorm:'storm',
  Snow:        'snow',
  Clouds:      'cloudy',
  Mist:        'cloudy',
  Haze:        'cloudy',
  Fog:         'cloudy',
};

const WEATHER_EMOJI = {
  Clear:       '☀',
  Sunny:       '☀',
  Rain:        '🌧',
  Drizzle:     '🌦',
  Thunderstorm:'⛈',
  Snow:        '❄',
  Clouds:      '☁',
  Mist:        '🌫',
  Fog:         '🌫',
  Haze:        '🌁',
};

const WIND_DIRS = ['N','NE','E','SE','S','SW','W','NW'];

// ─── Apply weather theme ───────────────────────────
export function applyWeatherTheme(condition, isNight) {
  let theme = isNight ? 'night' : (WEATHER_THEME[condition] || 'clear');
  document.documentElement.setAttribute('data-weather', theme);
}

// ─── Hero card ─────────────────────────────────────
export function renderHero(data) {
  qs('#heroCity').textContent     = data.city;
  qs('#heroCountry').textContent  = data.country ? `, ${data.country}` : '';
  qs('#heroTemp').textContent     = data.temp;
  qs('#heroCondition').textContent= data.description;
  qs('#heroFeels').textContent    = `${data.feelsLike}°`;
  qs('#heroHigh').textContent     = `H:${data.tempHigh}°`;
  qs('#heroLow').textContent      = `L:${data.tempLow}°`;
  qs('#heroSunrise').textContent  = data.sunrise;
  qs('#heroSunset').textContent   = data.sunset;

  drawWeatherCanvas(data.condition, data.isNight);

  hideSkeleton();
}

// ─── Stats cards ──────────────────────────────────
export function renderStats(data) {
  qs('#statHumidityVal').textContent  = `${data.humidity}%`;
  qs('#humidityBar').style.width      = `${data.humidity}%`;

  const wspeed = data.units === 'metric' ? `${data.windSpeed} km/h` : `${data.windSpeed} mph`;
  qs('#statWindVal').textContent      = wspeed;
  const dirIdx  = Math.round(data.windDeg / 45) % 8;
  qs('#windDir').textContent          = WIND_DIRS[dirIdx];
  qs('#windDir').style.transform      = `rotate(${data.windDeg}deg)`;

  qs('#statPressureVal').textContent  = `${data.pressure} hPa`;
  qs('#statVisibilityVal').textContent= `${data.visibility} km`;

  // UV
  qs('#statUVVal').textContent = data.uvIndex;
  const uvPct = (data.uvIndex / 11) * 100;
  qs('#uvFill').style.left    = `calc(${Math.min(uvPct, 95)}% - 5px)`;
  qs('#uvLabel').textContent  = uvCategory(data.uvIndex);

  // AQI
  qs('#statAQIVal').textContent = data.aqi ?? '—';
  const aqiEl = qs('#aqiLabel');
  aqiEl.textContent   = data.aqiLabel;
  aqiEl.style.background = data.aqi ? data.aqiColor + '22' : 'transparent';
  aqiEl.style.color      = data.aqi ? data.aqiColor : 'var(--text-tertiary)';
}

function uvCategory(uv) {
  if (uv <= 2)  return 'Low';
  if (uv <= 5)  return 'Moderate';
  if (uv <= 7)  return 'High';
  if (uv <= 10) return 'Very High';
  return 'Extreme';
}

// ─── Hourly ───────────────────────────────────────
export function renderHourly(data) {
  const wrap = qs('#hourlyScroll');
  wrap.innerHTML = '';
  data.hourly.forEach((h, i) => {
    const div = el('div', 'hourly-item' + (i === 0 ? ' current' : ''), `
      <span class="hourly-time">${i === 0 ? 'Now' : h.time}</span>
      <span class="hourly-icon">${WEATHER_EMOJI[h.condition] || '🌡'}</span>
      <span class="hourly-temp">${h.temp}°</span>
      <span class="hourly-rain">💧 ${h.rain}%</span>
    `);
    div.setAttribute('role','listitem');
    div.setAttribute('aria-label', `${i===0?'Now':h.time}: ${h.temp}°, ${h.condition}, ${h.rain}% rain`);
    wrap.appendChild(div);
  });
}

// ─── Temperature chart ────────────────────────────
let tempChartInst = null;
export function renderTempChart(data) {
  const ctx = qs('#tempChart');
  if (!ctx || typeof window.Chart === 'undefined') return;
  const labels = data.hourly.map((h,i) => i===0?'Now':h.time);
  const temps  = data.hourly.map(h => h.temp);

  if (tempChartInst) tempChartInst.destroy();
  tempChartInst = new window.Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: temps,
        fill: true,
        tension: 0.4,
        borderColor: '#6c8ef5',
        backgroundColor: 'rgba(108,142,245,0.15)',
        pointBackgroundColor: '#6c8ef5',
        pointRadius: 3,
        pointHoverRadius: 6,
        borderWidth: 2,
      }]
    },
    options: chartOptions(data.units === 'metric' ? '°C' : '°F'),
  });
}

function chartOptions(unit) {
  const gridColor = 'rgba(255,255,255,0.05)';
  const textColor = 'rgba(255,255,255,0.4)';
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: { mode:'index', intersect:false } },
    scales: {
      x: { grid:{ color:gridColor }, ticks:{ color:textColor, font:{size:10} } },
      y: { grid:{ color:gridColor }, ticks:{ color:textColor, font:{size:10}, callback:v=>`${v}${unit}` } },
    },
    interaction: { mode:'nearest', axis:'x', intersect:false },
  };
}

// ─── 7-day forecast ───────────────────────────────
export function renderForecast(data) {
  const list = qs('#forecastList');
  list.innerHTML = '';
  data.daily.forEach((d, i) => {
    const item = el('div','forecast-item',`
      <span class="forecast-day">${i===0?'Today':d.day}<br><small style="color:var(--text-tertiary);font-size:.7rem">${d.date}</small></span>
      <span class="forecast-icon">${WEATHER_EMOJI[d.condition] || '🌡'}</span>
      <span class="forecast-cond">${d.condition}</span>
      <span class="forecast-rain">💧 ${d.rain}%</span>
      <div class="forecast-temps">
        <span class="fc-hi">${d.high}°</span>
        <span class="fc-lo">${d.low}°</span>
      </div>
    `);
    item.style.animationDelay = `${i*0.05}s`;
    item.setAttribute('role','listitem');
    list.appendChild(item);
  });

  renderRainChart(data);
}

let rainChartInst = null;
function renderRainChart(data) {
  const ctx = qs('#rainChart');
  if (!ctx || typeof window.Chart === 'undefined') return;
  const labels = data.daily.map((d,i) => i===0?'Today':d.day);
  const rains  = data.daily.map(d => d.rain);

  if (rainChartInst) rainChartInst.destroy();
  rainChartInst = new window.Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: rains,
        backgroundColor: 'rgba(79,172,254,0.5)',
        borderColor: '#4facfe',
        borderWidth: 2,
        borderRadius: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend:{ display:false } },
      scales: {
        x: { grid:{ color:'rgba(255,255,255,0.05)' }, ticks:{ color:'rgba(255,255,255,0.4)', font:{size:11} } },
        y: { min:0, max:100, grid:{ color:'rgba(255,255,255,0.05)' }, ticks:{ color:'rgba(255,255,255,0.4)', font:{size:11}, callback:v=>`${v}%` } },
      },
    }
  });
}

// ─── Weather map ──────────────────────────────────
export function updateMap(lat, lon, apiKey, layer = 'temp_new') {
  const placeholder = qs('#mapPlaceholder');
  const iframe = qs('#weatherMap');
  if (placeholder) placeholder.hidden = true;
  // OWM tile layer embedded via static map (no iframe for tile server)
  // We use a workaround with OWM's weather maps as a linked resource
  const zoom  = 8;
  const url   = `https://openweathermap.org/weathermap?basemap=map&cities=true&layer=${layer}&lat=${lat}&lon=${lon}&zoom=${zoom}`;
  if (iframe) iframe.src = url;
}

// ─── Map layer buttons ────────────────────────────
export function bindMapLayers(cb) {
  qsa('.layer-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      qsa('.layer-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      cb(btn.dataset.layer);
    });
  });
}

// ─── Favourites ───────────────────────────────────
export function renderFavourites(favs, onSelect, onRemove) {
  const grid = qs('#favGrid');
  const empty = qs('#favEmpty');
  grid.innerHTML = '';
  if (!favs.length) {
    if (empty) { empty.hidden = false; grid.appendChild(empty); }
    return;
  }
  if (empty) empty.hidden = true;
  favs.forEach(f => {
    const card = el('div','fav-card',`
      <span class="fav-city">${f.city}</span>
      <span class="fav-temp">${f.temp}°</span>
      <span class="fav-cond">${f.condition}</span>
      <button class="fav-remove" aria-label="Remove ${f.city} from favorites">✕</button>
    `);
    card.querySelector('.fav-remove').addEventListener('click', e => { e.stopPropagation(); onRemove(f.city); });
    card.addEventListener('click', () => onSelect(f.city));
    grid.appendChild(card);
  });
}

// ─── History chips ────────────────────────────────
export function renderHistory(history, onSelect, onRemove) {
  const wrap = qs('#historyList');
  wrap.innerHTML = '';
  if (!history.length) {
    wrap.innerHTML = '<span style="color:var(--text-tertiary);font-size:.85rem">No recent searches</span>';
    return;
  }
  history.forEach(city => {
    const chip = el('button','history-chip',`
      <span>${city}</span>
      <span class="chip-remove" role="button" aria-label="Remove ${city}">✕</span>
    `);
    chip.querySelector('.chip-remove').addEventListener('click', e => { e.stopPropagation(); onRemove(city); });
    chip.addEventListener('click', () => onSelect(city));
    wrap.appendChild(chip);
  });
}

// ─── Alerts ───────────────────────────────────────
export function renderAlerts(alerts) {
  const list  = qs('#alertsList');
  const badge = qs('#alertBadge');
  list.innerHTML = '';
  if (!alerts || !alerts.length) {
    list.innerHTML = `
      <div class="no-alerts">
        <span>✓</span>
        <p>No active weather alerts for this area</p>
      </div>`;
    badge.hidden = true;
    return;
  }
  badge.hidden = false;
  badge.textContent = alerts.length;
  alerts.forEach(a => {
    list.appendChild(el('div','alert-item',`
      <div class="alert-title">⚠ ${a.event}</div>
      <div class="alert-desc">${a.description?.slice(0,200)}…</div>
      <div class="alert-time">From ${fmtUnix(a.start)} to ${fmtUnix(a.end)}</div>
    `));
  });
}

function fmtUnix(ts) {
  return new Date(ts * 1000).toLocaleString('en', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
}

// ─── Fav icon state ───────────────────────────────
export function setFavIcon(isFav) {
  qs('#favIcon').textContent = isFav ? '♥' : '♡';
  qs('#favCurrentBtn').classList.toggle('active', isFav);
}

// ─── Skeleton show/hide ───────────────────────────
export function showSkeleton() {
  qs('#heroSkeleton').hidden = false;
  qs('#heroContent').hidden  = true;
}
function hideSkeleton() {
  qs('#heroSkeleton').hidden = true;
  qs('#heroContent').hidden  = false;
}

// ─── Toast notifications ──────────────────────────
let toastTimer = null;
export function showToast(msg, type = 'error') {
  const toast = qs('#toast');
  qs('#toastMsg').textContent = msg;
  qs('#toastIcon').textContent = type === 'error' ? '⚠' : '✓';
  toast.className = `toast ${type}`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dismissToast(), 4500);
}
export function dismissToast() {
  const toast = qs('#toast');
  toast.classList.add('toast--exit');
  setTimeout(() => { toast.hidden = true; toast.classList.remove('toast--exit'); }, 280);
}

// ─── Clock ────────────────────────────────────────
export function startClock() {
  function tick() {
    const now = new Date();
    qs('#clockTime').textContent = now.toLocaleTimeString('en', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
    qs('#clockDate').textContent = now.toLocaleDateString('en', { weekday:'short', month:'short', day:'numeric' });
  }
  tick();
  setInterval(tick, 1000);
}

// ─── Panel switching ──────────────────────────────
export function switchPanel(name) {
  qsa('.panel').forEach(p => {
    const isTarget = p.id === `panel-${name}`;
    p.hidden = !isTarget;
    if (isTarget) p.classList.add('panel--active');
    else p.classList.remove('panel--active');
  });
  qsa('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
}

// ─── Suggestions dropdown ────────────────────────
export function renderSuggestions(items, onSelect) {
  const ul = qs('#suggestions');
  ul.innerHTML = '';
  if (!items.length) { ul.hidden = true; return; }
  items.forEach(item => {
    const li = document.createElement('li');
    li.className = 'suggestion-item';
    li.setAttribute('role','option');
    li.innerHTML = `<span class="sug-icon">⊕</span>${item.label}`;
    li.addEventListener('mousedown', e => { e.preventDefault(); onSelect(item); });
    ul.appendChild(li);
  });
  ul.hidden = false;
}
export function hideSuggestions() {
  qs('#suggestions').hidden = true;
}

// ─── Loader ───────────────────────────────────────
export function hideLoader() {
  const loader = qs('#loader');
  loader.classList.add('hidden');
  setTimeout(() => { loader.remove(); }, 600);
}

// ─── Canvas icon drawing ──────────────────────────
function drawWeatherCanvas(condition, isNight) {
  const canvas = qs('#weatherCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const cx = W / 2, cy = H / 2;
  const t = Date.now() / 1000;

  if (condition === 'Clear' || condition === 'Sunny') {
    if (isNight) drawMoon(ctx, cx, cy, 44);
    else drawSun(ctx, cx, cy, 44);
  } else if (condition === 'Clouds') {
    drawCloud(ctx, cx, cy + 10, 50, 30, 0.9);
    if (!isNight) drawSun(ctx, cx - 30, cy - 20, 22, 0.5);
  } else if (condition === 'Rain' || condition === 'Drizzle') {
    drawCloud(ctx, cx, cy - 10, 55, 32, 1);
    drawRain(ctx, cx, cy, 6);
  } else if (condition === 'Thunderstorm') {
    drawCloud(ctx, cx, cy - 10, 55, 32, 1, '#4a4a6a');
    drawLightning(ctx, cx, cy + 20);
  } else if (condition === 'Snow') {
    drawCloud(ctx, cx, cy - 10, 50, 30, 0.8);
    drawSnow(ctx, cx, cy, 6);
  } else {
    drawCloud(ctx, cx, cy, 50, 30, 0.8);
  }
}

function drawSun(ctx, cx, cy, r, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  // Glow
  const grd = ctx.createRadialGradient(cx, cy, r*0.4, cx, cy, r*1.8);
  grd.addColorStop(0, 'rgba(255,200,50,0.4)');
  grd.addColorStop(1, 'rgba(255,150,0,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(cx, cy, r*1.8, 0, Math.PI*2); ctx.fill();
  // Core
  ctx.fillStyle = '#ffc832';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill();
  // Rays
  ctx.strokeStyle = '#ffc832';
  ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i/8)*Math.PI*2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a)*(r+8), cy + Math.sin(a)*(r+8));
    ctx.lineTo(cx + Math.cos(a)*(r+18), cy + Math.sin(a)*(r+18));
    ctx.stroke();
  }
  ctx.restore();
}

function drawMoon(ctx, cx, cy, r) {
  ctx.save();
  const grd = ctx.createRadialGradient(cx, cy, r*0.3, cx, cy, r*1.5);
  grd.addColorStop(0, 'rgba(180,200,255,0.3)');
  grd.addColorStop(1, 'rgba(100,130,255,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(cx, cy, r*1.5, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = '#c8d8ff';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = 'rgba(30,30,80,0.9)';
  ctx.beginPath(); ctx.arc(cx - r*0.25, cy - r*0.1, r*0.85, 0, Math.PI*2); ctx.fill();
  ctx.restore();
}

function drawCloud(ctx, cx, cy, rw, rh, alpha = 1, color = '#8899bb') {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - rw*0.35, cy + rh*0.15, rw*0.6, rh*0.75, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + rw*0.35, cy + rh*0.1, rw*0.55, rh*0.7, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.restore();
}

function drawRain(ctx, cx, cy, drops) {
  ctx.save();
  ctx.strokeStyle = '#4facfe';
  ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.globalAlpha = 0.8;
  for (let i = 0; i < drops; i++) {
    const x = cx - 40 + (i * 14);
    const y = cy + 28 + (i % 2)*8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + 10);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLightning(ctx, cx, cy) {
  ctx.save();
  ctx.fillStyle = '#ffe060';
  ctx.shadowColor = '#ffe060';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - 8, cy + 18);
  ctx.lineTo(cx + 2, cy + 18);
  ctx.lineTo(cx - 6, cy + 36);
  ctx.lineTo(cx + 16, cy + 12);
  ctx.lineTo(cx + 4, cy + 12);
  ctx.lineTo(cx + 14, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSnow(ctx, cx, cy, flakes) {
  ctx.save();
  ctx.fillStyle = '#d0e8ff';
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < flakes; i++) {
    const x = cx - 35 + (i*14);
    const y = cy + 26 + (i%2)*10;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}

// ─── Micro-helpers ───────────────────────────────
function qs(sel, scope = document) { return scope.querySelector(sel); }
function qsa(sel, scope = document) { return [...scope.querySelectorAll(sel)]; }
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

export { qs, qsa };
