/**
 * weatherAPI.js — OpenWeatherMap API integration
 * Handles all network requests with caching and error handling
 */

// ──────────────────────────────────────────────────
// CONFIG
// Replace YOUR_API_KEY with your OpenWeatherMap key
// Get free key at: https://openweathermap.org/api
// ──────────────────────────────────────────────────
const API_KEY  = 'd094df3facb87d650b0088fd7af5c42c';
const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const GEO_URL  = 'https://api.openweathermap.org/geo/1.0';
const AQI_URL  = 'https://api.openweathermap.org/data/2.5/air_pollution';
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

/** In-memory request cache */
const cache = new Map();

async function cachedFetch(url) {
  if (cache.has(url)) {
    const { data, ts } = cache.get(url);
    if (Date.now() - ts < CACHE_TTL) return data;
  }
  const res = await fetch(url);
  if (!res.ok) {
    if (res.status === 401) throw new Error('Invalid API key. Get a free key at openweathermap.org');
    if (res.status === 404) throw new Error('City not found. Please try another search.');
    if (res.status === 429) throw new Error('Too many requests. Please wait a moment.');
    throw new Error(`Weather service error (${res.status})`);
  }
  const data = await res.json();
  cache.set(url, { data, ts: Date.now() });
  return data;
}

/** Current weather + one-call (hourly/daily) by coords */
export async function fetchByCoords(lat, lon, units = 'metric') {
  const [current, onecall, aqi] = await Promise.all([
    cachedFetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&units=${units}&appid=${API_KEY}`),
    cachedFetch(`${BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=${units}&cnt=40&appid=${API_KEY}`),
    cachedFetch(`${AQI_URL}?lat=${lat}&lon=${lon}&appid=${API_KEY}`).catch(() => null),
  ]);
  return normalise(current, onecall, aqi, units);
}

/** Current weather by city name */
export async function fetchByCity(city, units = 'metric') {
  const current = await cachedFetch(`${BASE_URL}/weather?q=${encodeURIComponent(city)}&units=${units}&appid=${API_KEY}`);
  return fetchByCoords(current.coord.lat, current.coord.lon, units);
}

/** Geocoding — search suggestions */
export async function geocodeSuggestions(query) {
  if (!query || query.length < 2) return [];
  const data = await cachedFetch(`${GEO_URL}/direct?q=${encodeURIComponent(query)}&limit=5&appid=${API_KEY}`)
    .catch(() => []);
  return data.map(d => ({
    name:    d.name,
    country: d.country,
    state:   d.state || '',
    lat:     d.lat,
    lon:     d.lon,
    label:   [d.name, d.state, d.country].filter(Boolean).join(', '),
  }));
}

/** Invalidate cache for a city (force refresh) */
export function bustCache() { cache.clear(); }

// ──────────────────────────────────────────────────
// DATA NORMALISATION
// Maps raw OWM responses to a unified shape
// ──────────────────────────────────────────────────
function normalise(current, forecast, aqi, units) {
  const tz   = current.timezone; // seconds offset
  const now  = Date.now();

  // Sunrise / sunset in local city time
  const sunrise = localTime(current.sys.sunrise, tz);
  const sunset  = localTime(current.sys.sunset, tz);

  // Is it currently night?
  const localNow = new Date((now / 1000 + tz) * 1000);
  const isNight  = localNow.getUTCHours() < 6 || localNow.getUTCHours() >= 20;

  // Build hourly (next 24h from 3-hourly data)
  const hourly = forecast.list.slice(0, 8).map(h => ({
    time:      localTime(h.dt, tz),
    temp:      Math.round(h.main.temp),
    condition: h.weather[0].main,
    icon:      h.weather[0].icon,
    rain:      Math.round((h.pop || 0) * 100),
  }));

  // Build 7-day daily (group by day)
  const daily = buildDaily(forecast.list, tz, units);

  // UV index — OWM free tier doesn't expose UV in /weather
  // so we derive an estimate from cloud cover & time of day
  const uvEst = estimateUV(current.clouds.all, localNow.getUTCHours(), current.coord.lat);

  // AQI
  const aqiData = aqi?.list?.[0]?.main?.aqi ?? null;
  const aqiLabel = ['Good','Fair','Moderate','Poor','Very Poor'][aqiData - 1] ?? '—';
  const aqiColor = ['#00e400','#ffff00','#ff7e00','#ff0000','#8f3f97'][aqiData - 1] ?? '#888';

  return {
    city:       current.name,
    country:    current.sys.country,
    lat:        current.coord.lat,
    lon:        current.coord.lon,
    temp:       Math.round(current.main.temp),
    feelsLike:  Math.round(current.main.feels_like),
    tempHigh:   Math.round(current.main.temp_max),
    tempLow:    Math.round(current.main.temp_min),
    condition:  current.weather[0].main,
    description:current.weather[0].description,
    icon:       current.weather[0].icon,
    humidity:   current.main.humidity,
    windSpeed:  Math.round(current.wind.speed * (units === 'metric' ? 3.6 : 1)), // m/s → km/h
    windDeg:    current.wind.deg || 0,
    pressure:   current.main.pressure,
    visibility: Math.round((current.visibility || 0) / 1000),
    clouds:     current.clouds.all,
    sunrise,
    sunset,
    isNight,
    uvIndex:    uvEst,
    aqi:        aqiData,
    aqiLabel,
    aqiColor,
    hourly,
    daily,
    units,
    updatedAt:  now,
  };
}

function localTime(unix, tzOffset) {
  const d = new Date((unix + tzOffset) * 1000);
  const h = d.getUTCHours().toString().padStart(2,'0');
  const m = d.getUTCMinutes().toString().padStart(2,'0');
  return `${h}:${m}`;
}

function buildDaily(list, tz, units) {
  const days = {};
  list.forEach(item => {
    const d = new Date((item.dt + tz) * 1000);
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
    if (!days[key]) {
      days[key] = { temps: [], pops: [], conditions: [], icons: [], dt: item.dt };
    }
    days[key].temps.push(item.main.temp);
    days[key].pops.push((item.pop || 0) * 100);
    days[key].conditions.push(item.weather[0].main);
    days[key].icons.push(item.weather[0].icon);
  });
  const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  return Object.values(days).slice(0, 7).map(d => {
    const date = new Date((d.dt + tz) * 1000);
    return {
      day:       DAY_NAMES[date.getUTCDay()],
      date:      `${date.getUTCDate()}/${date.getUTCMonth()+1}`,
      high:      Math.round(Math.max(...d.temps)),
      low:       Math.round(Math.min(...d.temps)),
      rain:      Math.round(Math.max(...d.pops)),
      condition: mode(d.conditions),
      icon:      d.icons[Math.floor(d.icons.length / 2)],
    };
  });
}

function mode(arr) {
  return arr.sort((a,b) => arr.filter(v=>v===a).length - arr.filter(v=>v===b).length).pop();
}

function estimateUV(clouds, hour, lat) {
  if (hour < 6 || hour > 20) return 0;
  const solar = Math.max(0, 1 - Math.abs(hour - 13) / 7);
  const latFactor = Math.cos(lat * Math.PI / 180);
  const cloudFactor = 1 - (clouds / 100) * 0.75;
  return Math.round(solar * latFactor * 11 * cloudFactor);
}
