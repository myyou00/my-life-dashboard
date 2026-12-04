/* 내 삶 대시보드 — app.js
 * 날씨·미세먼지(Open-Meteo), 뉴스(Google News RSS), 보조금24(data.go.kr),
 * 기상청 단기예보 / 에어코리아(선택), OpenAI · Google Gemini 비서.
 * 모든 키는 브라우저 localStorage에만 저장됩니다.
 */
'use strict';

(function () {
  // ---------------------------------------------------------------- 상수
  const VERSION = '1.1.3';
  const TZ = 'Asia/Seoul';
  const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
  const OPEN_METEO_AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
  const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
  const GOV24 = 'https://api.odcloud.kr/api/gov24/v3/serviceList';
  const KMA_FCST = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst';
  const AIRKOREA = 'https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getMsrstnAcctoRltmMesureDnsty';
  const OPENAI = 'https://api.openai.com/v1/chat/completions';
  const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
  // Gemini 기본 모델 — Google이 모델을 내리면 이 값과 PROVIDERS.gemini.models만 고치면 됩니다.
  const GEMINI_PREFERRED = 'gemini-3.8-flash';
  // 2026-12 Google이 신규 API 키에 제공을 중단한 모델. 예전 설정이 남아 있으면 한 번 옮깁니다.
  const GEMINI_LEGACY_MODELS = ['gemini-2.0-flash', 'gemini-2.5-flash'];
  let geminiMovedFrom = ''; // 예전 설정을 자동으로 옮겼을 때만 채워집니다(시작할 때 안내용)

  const K = {
    settings: 'mld:settings',
    openai: 'mld:openaiKey',
    gemini: 'mld:geminiKey',
    data: 'mld:dataKey',
    chat: 'mld:chat',
    cacheWeather: 'mld:cache:weather',
    cacheAir: 'mld:cache:air',
    cacheNews: 'mld:cache:news',
    notified: 'mld:notified',
    topic: 'mld:newsTopic'
  };

  const DEFAULTS = {
    place: { name: '인덕원 (안양)', lat: 37.3997, lon: 126.9766 },
    provider: 'openai',
    model: 'gpt-4o-mini',
    geminiModel: GEMINI_PREFERRED,
    includeContext: true,
    thresholds: { pm25: 36, pm10: 81, diurnal: 10, pop: 60 },
    keywords: ['육아', '주거', '청년'],
    airStation: ''
  };

  // 비서 제공자별 설정 — 모델 목록과 키 안내를 한 곳에서 관리합니다.
  const PROVIDERS = {
    openai: {
      id: 'openai',
      label: 'OpenAI',
      key: 'openai',
      modelField: 'model',
      missingKeyToast: '먼저 OpenAI API 키를 저장해 주세요',
      modelPlaceholder: '예: gpt-4.1-mini',
      models: [
        { value: 'gpt-4o-mini', label: 'gpt-4o-mini · 빠르고 저렴' },
        { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini · 균형' },
        { value: 'gpt-4.1', label: 'gpt-4.1 · 고성능' },
        { value: 'gpt-4o', label: 'gpt-4o' }
      ]
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      key: 'gemini',
      modelField: 'geminiModel',
      missingKeyToast: '먼저 Gemini API 키를 저장해 주세요',
      modelPlaceholder: '예: gemini-3.8-flash',
      models: [
        { value: 'gemini-3.8-flash', label: 'gemini-3.8-flash · 기본' },
        { value: 'gemini-3.5-flash', label: 'gemini-3.5-flash · 이전 모델' },
        { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash · 신규 키는 사용 불가' }
      ]
    }
  };

  // Google 뉴스 RSS. news.google.com 주소는 rss2json 쪽 캐시가 하루 넘게 늦을 때가 있어
  // news.google.co.kr을 먼저 쓰고, 실패하면 .com으로 물러섭니다(alt).
  const NEWS_TOPICS = [
    {
      id: 'main', label: '주요',
      url: 'https://news.google.co.kr/rss?hl=ko&gl=KR&ceid=KR:ko',
      alt: 'https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko'
    },
    {
      id: 'biz', label: '경제',
      url: 'https://news.google.co.kr/rss/headlines/section/topic/BUSINESS?hl=ko&gl=KR&ceid=KR:ko',
      alt: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=ko&gl=KR&ceid=KR:ko'
    },
    {
      id: 'tech', label: '기술',
      url: 'https://news.google.co.kr/rss/headlines/section/topic/TECHNOLOGY?hl=ko&gl=KR&ceid=KR:ko',
      alt: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=ko&gl=KR&ceid=KR:ko'
    },
    {
      id: 'world', label: '세계',
      url: 'https://news.google.co.kr/rss/headlines/section/topic/WORLD?hl=ko&gl=KR&ceid=KR:ko',
      alt: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=ko&gl=KR&ceid=KR:ko'
    },
    {
      id: 'sports', label: '스포츠',
      url: 'https://news.google.co.kr/rss/headlines/section/topic/SPORTS?hl=ko&gl=KR&ceid=KR:ko',
      alt: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=ko&gl=KR&ceid=KR:ko'
    }
  ];

  const WMO = {
    0: ['맑음', '☀️'], 1: ['대체로 맑음', '🌤️'], 2: ['구름 조금', '⛅'], 3: ['흐림', '☁️'],
    45: ['안개', '🌫️'], 48: ['짙은 안개', '🌫️'],
    51: ['약한 이슬비', '🌦️'], 53: ['이슬비', '🌦️'], 55: ['진한 이슬비', '🌦️'],
    56: ['어는 이슬비', '🌧️'], 57: ['어는 이슬비', '🌧️'],
    61: ['약한 비', '🌧️'], 63: ['비', '🌧️'], 65: ['강한 비', '🌧️'],
    66: ['어는 비', '🌧️'], 67: ['어는 비', '🌧️'],
    71: ['약한 눈', '🌨️'], 73: ['눈', '🌨️'], 75: ['폭설', '❄️'], 77: ['눈알갱이', '🌨️'],
    80: ['약한 소나기', '🌦️'], 81: ['소나기', '🌦️'], 82: ['강한 소나기', '⛈️'],
    85: ['소낙눈', '🌨️'], 86: ['강한 소낙눈', '❄️'],
    95: ['뇌우', '⛈️'], 96: ['뇌우·우박', '⛈️'], 99: ['뇌우·우박', '⛈️']
  };

  const SAMPLE_BENEFITS = [
    {
      '서비스명': '(예시) 청년 주거비 지원',
      '소관기관명': '○○시', '서비스분야': '주거·자립', '지원유형': '현금',
      '지원대상': '만 19~34세 무주택 청년',
      '지원내용': '월세 일부를 매월 지원',
      '신청기한': '상시', '상세조회URL': 'https://www.gov.kr'
    },
    {
      '서비스명': '(예시) 영유아 보육료 지원',
      '소관기관명': '○○시', '서비스분야': '보육·교육', '지원유형': '현금',
      '지원대상': '만 0~5세 영유아를 둔 가구',
      '지원내용': '보육료·유치원비 감면',
      '신청기한': '상시', '상세조회URL': 'https://www.gov.kr'
    }
  ];

  // ---------------------------------------------------------------- 상태
  const state = {
    settings: null,
    tab: 'home',
    weather: null,
    air: null,
    weatherTs: 0,
    airTs: 0,
    news: { topic: 'main', items: [], ts: 0, loading: false, error: '' },
    benefits: { items: [], page: 1, total: 0, loading: false, sample: true, loaded: false, keyword: '', category: '', localFilter: false },
    chat: [],
    deferredPrompt: null
  };

  // ---------------------------------------------------------------- 도우미
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, '0');

  function storageGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function storageDel(key) {
    try { localStorage.removeItem(key); } catch (e) { /* 무시 */ }
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function toast(message) {
    const box = $('#toast');
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { box.hidden = true; }, 2600);
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function timeAgo(ts) {
    if (!ts) return '';
    const diff = Math.max(0, Date.now() - ts);
    const m = Math.floor(diff / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    const h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }

  function clockText(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function nowKorean() {
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        dateStyle: 'full', timeStyle: 'short', timeZone: TZ
      }).format(new Date());
    } catch (e) { return new Date().toString(); }
  }

  function wmo(code) {
    return WMO[Number(code)] || ['–', '🌥️'];
  }

  // ---------------------------------------------------------------- 저장
  function loadSettings() {
    const saved = storageGet(K.settings, {}) || {};
    const s = {
      place: Object.assign({}, DEFAULTS.place, saved.place || {}),
      provider: saved.provider === 'gemini' ? 'gemini' : DEFAULTS.provider,
      model: typeof saved.model === 'string' && saved.model ? saved.model : DEFAULTS.model,
      geminiModel: typeof saved.geminiModel === 'string' && saved.geminiModel ? saved.geminiModel : DEFAULTS.geminiModel,
      geminiModelMigrated: saved.geminiModelMigrated === true,
      includeContext: saved.includeContext !== false,
      thresholds: Object.assign({}, DEFAULTS.thresholds, saved.thresholds || {}),
      keywords: Array.isArray(saved.keywords) ? saved.keywords : DEFAULTS.keywords.slice(),
      airStation: typeof saved.airStation === 'string' ? saved.airStation : DEFAULTS.airStation
    };
    // 예전에 저장한 gemini-2.5-flash·gemini-2.0-flash는 지금 키로 호출하면 404가 납니다.
    // 한 번만 최신 모델로 옮기고, 이후에 직접 고른 모델은 그대로 둡니다.
    if (GEMINI_LEGACY_MODELS.indexOf(s.geminiModel) !== -1 && !s.geminiModelMigrated) {
      s.geminiModel = GEMINI_PREFERRED;
      s.geminiModelMigrated = true;
      storageSet(K.settings, s);
      geminiMovedFrom = saved.geminiModel;
    }
    return s;
  }
  function saveSettings() {
    storageSet(K.settings, state.settings);
  }

  // ---------------------------------------------------------------- 네트워크
  function fetchJSON(url, options, timeoutMs) {
    const opts = options || {};
    const limit = timeoutMs || 18000;
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, limit);
    return fetch(url, Object.assign({}, opts, { signal: controller.signal }))
      .then(function (res) {
        return res.text().then(function (text) {
          let data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
          if (!res.ok) {
            const msg = (data && (data.msg || data.message || (data.error && data.error.message))) ||
              ('요청이 실패했어요 (HTTP ' + res.status + ')');
            const err = new Error(msg);
            err.status = res.status;
            err.data = data;
            if (data && data.code !== undefined && !isNaN(Number(data.code))) err.code = Number(data.code);
            throw err;
          }
          return data;
        });
      })
      .finally(function () { clearTimeout(timer); });
  }

  function svcParam(key) {
    const v = String(key || '').trim();
    if (!v) return '';
    return /%[0-9A-Fa-f]{2}/.test(v) ? v : encodeURIComponent(v);
  }

  // ---------------------------------------------------------------- 위치/격자
  function latLonToGrid(lat, lon) {
    const RE = 6371.00877, GRID = 5.0;
    const SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136;
    const DEGRAD = Math.PI / 180.0;
    const re = RE / GRID;
    const slat1 = SLAT1 * DEGRAD, slat2 = SLAT2 * DEGRAD;
    const olon = OLON * DEGRAD, olat = OLAT * DEGRAD;
    let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
    sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
    let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
    sf = Math.pow(sf, sn) * Math.cos(slat1) / sn;
    let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
    ro = re * sf / Math.pow(ro, sn);
    let ra = Math.tan(Math.PI * 0.25 + lat * DEGRAD * 0.5);
    ra = re * sf / Math.pow(ra, sn);
    let theta = lon * DEGRAD - olon;
    if (theta > Math.PI) theta -= 2.0 * Math.PI;
    if (theta < -Math.PI) theta += 2.0 * Math.PI;
    theta *= sn;
    return {
      nx: Math.floor(ra * Math.sin(theta) + XO + 0.5),
      ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5)
    };
  }

  async function searchPlace(query) {
    const url = GEOCODE + '?name=' + encodeURIComponent(query) + '&count=6&language=ko&format=json';
    const data = await fetchJSON(url);
    return Array.isArray(data && data.results) ? data.results : [];
  }

  // ---------------------------------------------------------------- 날씨
  async function loadWeather() {
    const place = state.settings.place;
    $('#w-place').textContent = place.name;
    try {
      const params = new URLSearchParams({
        latitude: String(place.lat),
        longitude: String(place.lon),
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
        hourly: 'temperature_2m,precipitation_probability,weather_code',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        timezone: TZ,
        forecast_days: '7'
      });
      const data = await fetchJSON(OPEN_METEO + '?' + params.toString());
      state.weather = data;
      state.weatherTs = Date.now();
      storageSet(K.cacheWeather, { ts: state.weatherTs, data: data, place: place });
      renderWeather(data);
      return true;
    } catch (err) {
      state.weather = null;
      const cached = storageGet(K.cacheWeather, null);
      if (cached && cached.data) {
        state.weather = cached.data;
        state.weatherTs = cached.ts || 0;
        renderWeather(cached.data);
        $('#w-updated').textContent = '연결 실패 · 저장된 데이터 (' + timeAgo(cached.ts) + ')';
        return false;
      }
      $('#w-desc').textContent = '날씨를 불러오지 못했어요';
      $('#w-updated').textContent = err && err.message ? err.message : '네트워크를 확인해 주세요';
      return false;
    }
  }

  function renderWeather(data) {
    if (!data || !data.current) return;
    const cur = data.current;
    const info = wmo(cur.weather_code);
    $('#w-emoji').textContent = info[1];
    $('#w-temp').textContent = Math.round(num(cur.temperature_2m) || 0);
    $('#w-desc').textContent = info[0] + (num(cur.precipitation) > 0 ? ' · 강수 ' + cur.precipitation + 'mm' : '');
    $('#w-feels').textContent = num(cur.apparent_temperature) !== null ? Math.round(cur.apparent_temperature) + '°' : '–';
    $('#w-humid').textContent = num(cur.relative_humidity_2m) !== null ? Math.round(cur.relative_humidity_2m) + '%' : '–';
    $('#w-wind').textContent = num(cur.wind_speed_10m) !== null ? Math.round(cur.wind_speed_10m) + 'm/s' : '–';
    $('#w-updated').textContent = '기준 ' + clockText(cur.time) + ' · Open-Meteo';

    const daily = data.daily;
    if (daily && daily.time && daily.time.length) {
      const lo = Math.round(num(daily.temperature_2m_min[0]) || 0);
      const hi = Math.round(num(daily.temperature_2m_max[0]) || 0);
      $('#w-range').textContent = lo + '° / ' + hi + '°';
    }

    // 시간별
    const hourlyBox = $('#w-hourly');
    hourlyBox.textContent = '';
    if (data.hourly && data.hourly.time) {
      const nowKey = String(cur.time || '').slice(0, 13);
      let start = data.hourly.time.findIndex(function (t) { return String(t).slice(0, 13) === nowKey; });
      if (start < 0) start = 0;
      const end = Math.min(start + 12, data.hourly.time.length);
      for (let i = start; i < end; i++) {
        const cell = el('div', 'hour-cell' + (i === start ? ' now' : ''));
        cell.appendChild(el('span', 'h-time', i === start ? '지금' : clockText(data.hourly.time[i])));
        cell.appendChild(el('span', 'h-emoji', wmo(data.hourly.weather_code ? data.hourly.weather_code[i] : 0)[1]));
        cell.appendChild(el('span', 'h-temp', Math.round(num(data.hourly.temperature_2m[i]) || 0) + '°'));
        const pop = num(data.hourly.precipitation_probability ? data.hourly.precipitation_probability[i] : null);
        if (pop !== null && pop > 0) cell.appendChild(el('span', 'h-pop', pop + '%'));
        hourlyBox.appendChild(cell);
      }
    }

    // 주간
    const dailyBox = $('#w-daily');
    dailyBox.textContent = '';
    if (daily && daily.time) {
      const week = ['일', '월', '화', '수', '목', '금', '토'];
      let minAll = Infinity, maxAll = -Infinity;
      for (let i = 0; i < daily.time.length; i++) {
        const a = num(daily.temperature_2m_min[i]), b = num(daily.temperature_2m_max[i]);
        if (a !== null) minAll = Math.min(minAll, a);
        if (b !== null) maxAll = Math.max(maxAll, b);
      }
      const span = (maxAll - minAll) || 1;
      for (let i = 0; i < daily.time.length; i++) {
        const row = el('li');
        const d = new Date(daily.time[i] + 'T00:00:00');
        const label = i === 0 ? '오늘' : (i === 1 ? '내일' : week[d.getDay()] + '요일');
        row.appendChild(el('span', 'd-day' + (i === 0 ? ' today' : ''), label));
        row.appendChild(el('span', 'd-emoji', wmo(daily.weather_code ? daily.weather_code[i] : 0)[1]));
        const bar = el('span', 'd-bar');
        const fill = el('i');
        const lo = num(daily.temperature_2m_min[i]) || minAll;
        const hi = num(daily.temperature_2m_max[i]) || maxAll;
        fill.style.left = Math.max(0, ((lo - minAll) / span) * 100).toFixed(1) + '%';
        fill.style.width = Math.max(6, ((hi - lo) / span) * 100).toFixed(1) + '%';
        bar.appendChild(fill);
        row.appendChild(bar);
        const temps = el('span', 'd-temp');
        temps.appendChild(el('b', null, Math.round(hi) + '°'));
        temps.appendChild(document.createTextNode(' / ' + Math.round(lo) + '°'));
        row.appendChild(temps);
        dailyBox.appendChild(row);
      }
    }
  }

  // ---------------------------------------------------------------- 미세먼지
  function pm25Grade(v) {
    if (v === null || v === undefined || isNaN(v)) return { label: '–', cls: 'g-normal', level: 0 };
    if (v <= 15) return { label: '좋음', cls: 'g-good', level: 1 };
    if (v <= 35) return { label: '보통', cls: 'g-normal', level: 2 };
    if (v <= 75) return { label: '나쁨', cls: 'g-bad', level: 3 };
    return { label: '매우나쁨', cls: 'g-verybad', level: 4 };
  }
  function pm10Grade(v) {
    if (v === null || v === undefined || isNaN(v)) return { label: '–', cls: 'g-normal', level: 0 };
    if (v <= 30) return { label: '좋음', cls: 'g-good', level: 1 };
    if (v <= 80) return { label: '보통', cls: 'g-normal', level: 2 };
    if (v <= 150) return { label: '나쁨', cls: 'g-bad', level: 3 };
    return { label: '매우나쁨', cls: 'g-verybad', level: 4 };
  }

  async function loadAir() {
    const place = state.settings.place;
    try {
      const params = new URLSearchParams({
        latitude: String(place.lat),
        longitude: String(place.lon),
        current: 'pm10,pm2_5,us_aqi,european_aqi',
        hourly: 'pm2_5,pm10',
        timezone: TZ,
        forecast_days: '2'
      });
      const data = await fetchJSON(OPEN_METEO_AIR + '?' + params.toString());
      state.air = data;
      state.airTs = Date.now();
      storageSet(K.cacheAir, { ts: state.airTs, data: data });
      renderAir(data);
      return true;
    } catch (err) {
      const cached = storageGet(K.cacheAir, null);
      if (cached && cached.data) {
        state.air = cached.data;
        state.airTs = cached.ts || 0;
        renderAir(cached.data);
        $('#air-updated').textContent = '연결 실패 · 저장된 데이터 (' + timeAgo(cached.ts) + ')';
        return false;
      }
      state.air = null;
      $('#air-updated').textContent = '미세먼지를 불러오지 못했어요';
      return false;
    }
  }

  function renderAir(data) {
    if (!data || !data.current) return;
    const cur = data.current;
    const v25 = num(cur.pm2_5), v10 = num(cur.pm10);
    const g25 = pm25Grade(v25), g10 = pm10Grade(v10);

    $('#air-pm25').textContent = v25 === null ? '–' : Math.round(v25);
    $('#air-pm10').textContent = v10 === null ? '–' : Math.round(v10);

    const chip25 = $('#air-pm25-grade');
    chip25.textContent = g25.label;
    chip25.className = 'grade-chip ' + g25.cls;
    const chip10 = $('#air-pm10-grade');
    chip10.textContent = g10.label;
    chip10.className = 'grade-chip ' + g10.cls;

    const worst = g25.level >= g10.level ? g25 : g10;
    const badge = $('#air-grade');
    badge.textContent = worst.level ? worst.label : '–';
    badge.className = 'grade-badge ' + worst.cls;

    $('#air-updated').textContent = '기준 ' + clockText(cur.time) + ' · Open-Meteo(모델)';
    $('#air-trend').textContent = trendText(data);
  }

  function trendInfo(data) {
    if (!data || !data.hourly || !data.hourly.time) return null;
    const nowKey = String((data.current && data.current.time) || '').slice(0, 13);
    let i = data.hourly.time.findIndex(function (t) { return String(t).slice(0, 13) === nowKey; });
    if (i < 0) i = 0;
    const series = data.hourly.pm2_5 || [];
    const window6 = series.slice(i, i + 7).map(num).filter(function (v) { return v !== null; });
    const window12 = series.slice(i, i + 13).map(num).filter(function (v) { return v !== null; });
    if (window6.length < 3) return null;
    const avg = window6.reduce(function (a, b) { return a + b; }, 0) / window6.length;
    const peak = window12.length ? Math.max.apply(null, window12) : Math.max.apply(null, window6);
    const now = num(data.current && data.current.pm2_5);
    let rising = false;
    if (now !== null && now !== undefined) rising = avg > now * 1.2;
    return { avg: avg, peak: peak, rising: rising, now: now };
  }

  function trendText(data) {
    const info = trendInfo(data);
    if (!info) return '추세를 계산할 데이터가 부족해요';
    const arrow = info.rising ? '↗ 상승' : (info.peak < info.avg * 0.9 ? '↘ 하락' : '→ 비슷');
    return '앞으로 6시간 평균 ' + Math.round(info.avg) + '㎍/㎥ · 최고 ' +
      Math.round(info.peak) + '㎍/㎥ · ' + arrow;
  }

  // ---------------------------------------------------------------- 기상청 단기예보
  function kmaBase() {
    const slots = [2, 5, 8, 11, 14, 17, 20, 23];
    const now = new Date();
    for (let i = slots.length - 1; i >= 0; i--) {
      const cand = new Date(now.getTime());
      cand.setHours(slots[i], 12, 0, 0);
      if (cand.getTime() <= now.getTime()) {
        return { date: cand, time: pad2(slots[i]) + '00' };
      }
    }
    const prev = new Date(now.getTime());
    prev.setDate(prev.getDate() - 1);
    return { date: prev, time: '2300' };
  }

  async function loadKMA() {
    const key = storageGet(K.data, null);
    const card = $('#kma-card');
    if (!key) { card.hidden = true; return; }
    card.hidden = false;
    $('#kma-title').textContent = '불러오는 중…';
    const body = $('#kma-body');
    body.textContent = '';

    const place = state.settings.place;
    const grid = latLonToGrid(place.lat, place.lon);
    const base = kmaBase();
    const baseDate = '' + base.date.getFullYear() + pad2(base.date.getMonth() + 1) + pad2(base.date.getDate());
    const url = KMA_FCST + '?serviceKey=' + svcParam(key) +
      '&pageNo=1&numOfRows=1000&dataType=JSON' +
      '&base_date=' + baseDate + '&base_time=' + base.time +
      '&nx=' + grid.nx + '&ny=' + grid.ny;

    try {
      const data = await fetchJSON(url);
      const res = data && data.response;
      if (!res || !res.header || res.header.resultCode !== '00') {
        throw new Error((res && res.header && res.header.resultMsg) || '기상청 응답 오류');
      }
      const items = (res.body && res.body.items && res.body.items.item) || [];
      const parsed = { tmn: null, tmx: null, slots: [], popMax: 0, sky: '' };
      const skyMap = { 1: '맑음', 3: '구름많음', 4: '흐림' };
      const ptyMap = { 0: '', 1: '비', 2: '비/눈', 3: '눈', 4: '소나기' };
      const buckets = {};
      items.forEach(function (it) {
        const cat = it.category, val = it.fcstValue;
        if (cat === 'TMN') parsed.tmn = num(val);
        if (cat === 'TMX') parsed.tmx = num(val);
        if (cat === 'TMP' || cat === 'POP' || cat === 'SKY' || cat === 'PTY') {
          const key2 = it.fcstDate + it.fcstTime;
          if (!buckets[key2]) buckets[key2] = { date: it.fcstDate, time: it.fcstTime };
          buckets[key2][cat] = val;
        }
      });
      const keys = Object.keys(buckets).sort();
      keys.slice(0, 8).forEach(function (k2) {
        const b = buckets[k2];
        const pop = num(b.POP);
        if (pop !== null && b.date === baseDate) parsed.popMax = Math.max(parsed.popMax, pop);
        if (parsed.slots.length < 5) parsed.slots.push(b);
      });
      if (buckets[keys[0]] && buckets[keys[0]].SKY) parsed.sky = skyMap[buckets[keys[0]].SKY] || '';
      if (buckets[keys[0]] && buckets[keys[0]].PTY && ptyMap[buckets[keys[0]].PTY]) parsed.sky = ptyMap[buckets[keys[0]].PTY];

      $('#kma-title').textContent = '발표 ' + baseDate.slice(4, 6) + '/' + baseDate.slice(6, 8) + ' ' +
        base.time.slice(0, 2) + ':' + base.time.slice(2) + ' · 격자 ' + grid.nx + ',' + grid.ny;

      const row = el('div', 'kv-row');
      const cell = function (label, value) {
        const box = el('div', 'kv');
        box.appendChild(el('span', null, label));
        box.appendChild(el('b', null, value));
        return box;
      };
      row.appendChild(cell('최저', parsed.tmn !== null ? Math.round(parsed.tmn) + '°' : '–'));
      row.appendChild(cell('최고', parsed.tmx !== null ? Math.round(parsed.tmx) + '°' : '–'));
      row.appendChild(cell('강수확률', parsed.popMax ? parsed.popMax + '%' : '0%'));
      row.appendChild(cell('하늘', parsed.sky || '–'));
      body.appendChild(row);

      if (parsed.slots.length) {
        const strip = el('div', 'hourly');
        parsed.slots.forEach(function (s) {
          const c = el('div', 'hour-cell');
          c.appendChild(el('span', 'h-time', s.time.slice(0, 2) + '시'));
          c.appendChild(el('span', 'h-emoji', wmo(s.PTY && Number(s.PTY) > 0 ? 61 : Number(s.SKY) === 4 ? 3 : Number(s.SKY) === 3 ? 2 : 0)[1]));
          c.appendChild(el('span', 'h-temp', (num(s.TMP) !== null ? Math.round(num(s.TMP)) + '°' : '–')));
          if (num(s.POP)) c.appendChild(el('span', 'h-pop', Math.round(num(s.POP)) + '%'));
          strip.appendChild(c);
        });
        body.appendChild(strip);
      }
    } catch (err) {
      const msg = err && err.message ? err.message : '기상청 예보를 불러오지 못했어요';
      $('#kma-title').textContent = '불러오기 실패';
      body.appendChild(el('p', 'muted tiny', msg));
      body.appendChild(el('p', 'muted tiny', 'data.go.kr에서 「기상청_단기예보 조회서비스」 활용신청이 승인됐는지 확인해 주세요.'));
    }
  }

  // ---------------------------------------------------------------- 에어코리아
  async function loadKrAir() {
    const key = storageGet(K.data, null);
    const station = (state.settings.airStation || '').trim();
    const card = $('#kr-air-card');
    if (!key || !station) { card.hidden = true; return; }
    card.hidden = false;
    $('#kr-air-title').textContent = station + ' · 불러오는 중…';
    const body = $('#kr-air-body');
    body.textContent = '';

    const url = AIRKOREA + '?serviceKey=' + svcParam(key) +
      '&returnType=json&numOfRows=1&pageNo=1&stationName=' + encodeURIComponent(station) + '&dataTerm=DAILY&ver=1.4';
    try {
      const data = await fetchJSON(url);
      const res = data && data.response;
      if (!res || !res.header || res.header.resultCode !== '00') {
        throw new Error((res && res.header && res.header.resultMsg) || '에어코리아 응답 오류');
      }
      const item = res.body && res.body.items && res.body.items[0];
      if (!item) throw new Error('측정소 자료가 없어요. 측정소 이름을 확인해 주세요.');
      const v10 = num(item.pm10Value), v25 = num(item.pm25Value);
      const g10 = pm10Grade(v10), g25 = pm25Grade(v25);
      $('#kr-air-title').textContent = station + ' · ' + (item.dataTime || '');

      const row = el('div', 'kv-row');
      const cell = function (label, value, cls) {
        const box = el('div', 'kv');
        box.appendChild(el('span', null, label));
        const b = el('b', null, value);
        if (cls) b.className = cls;
        box.appendChild(b);
        return box;
      };
      row.appendChild(cell('PM10', v10 !== null ? Math.round(v10) + ' (' + g10.label + ')' : '–', g10.cls));
      row.appendChild(cell('PM2.5', v25 !== null ? Math.round(v25) + ' (' + g25.label + ')' : '–', g25.cls));
      row.appendChild(cell('통합대기', item.khaiValue ? item.khaiValue + ' (' + (item.khaiGrade || '–') + ')' : '–'));
      row.appendChild(cell('측정소', station));
      body.appendChild(row);
    } catch (err) {
      $('#kr-air-title').textContent = station + ' · 불러오기 실패';
      body.appendChild(el('p', 'muted tiny', (err && err.message) || '에어코리아 자료를 불러오지 못했어요'));
      body.appendChild(el('p', 'muted tiny', '「한국환경공단_에어코리아 대기질」 활용신청 승인과 측정소 이름을 확인해 주세요.'));
    }
  }

  // ---------------------------------------------------------------- 뉴스
  function cleanTitle(raw) {
    const title = String(raw || '').replace(/\s+/g, ' ').trim();
    const idx = title.lastIndexOf(' - ');
    if (idx > 0) return { title: title.slice(0, idx).trim(), source: title.slice(idx + 3).trim() };
    return { title: title, source: '' };
  }

  function parseRssXml(xmlText, limit) {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const nodes = Array.prototype.slice.call(doc.querySelectorAll('item')).slice(0, limit || 20);
    return nodes.map(function (n) {
      const get = function (tag) {
        const found = n.getElementsByTagName(tag)[0];
        return found ? found.textContent : '';
      };
      const meta = cleanTitle(get('title'));
      return {
        title: meta.title,
        source: meta.source || get('source'),
        link: get('link'),
        pub: get('pubDate')
      };
    }).filter(function (i) { return i.title; });
  }

  // 공개 프록시 — 앞에서부터 시도합니다. 'json'은 allorigins의 {contents: "<xml>"} 응답 형식입니다.
  const RSS_PROXIES = [
    { kind: 'json', url: 'https://api.allorigins.win/get?url=' },
    { kind: 'text', url: 'https://api.allorigins.win/raw?url=' },
    { kind: 'text', url: 'https://api.codetabs.com/v1/proxy?quest=' }
  ];
  // 이보다 오래된 기사만 있으면 다른 경로도 확인합니다.
  const NEWS_FRESH_MS = 3 * 60 * 60 * 1000;
  // 공개 프록시는 느리거나 죽어 있을 때가 있어, 확인에 쓰는 시간을 묶어 둡니다.
  const NEWS_PROXY_BUDGET_MS = 9000;

  function newsNewestTs(items) {
    let newest = 0;
    (items || []).forEach(function (it) {
      const d = parseDate(it.pub);
      if (d && d.getTime() > newest) newest = d.getTime();
    });
    return newest;
  }

  function fetchNewsRss2Json(feedUrl) {
    const url = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(feedUrl) + '&count=20';
    return fetchJSON(url, null, 15000).then(function (data) {
      if (!data || data.status !== 'ok' || !Array.isArray(data.items) || !data.items.length) {
        throw new Error((data && data.message) || 'rss2json 응답이 비어 있어요');
      }
      return data.items.map(function (it) {
        const meta = cleanTitle(it.title);
        return {
          title: meta.title,
          source: meta.source || (it.author || ''),
          link: it.link,
          pub: pubDateUtc(it.pubDate)
        };
      });
    });
  }

  function fetchNewsProxy(proxy, feedUrl) {
    return fetchJSON(proxy.url + encodeURIComponent(feedUrl), null, 7000).then(function (data) {
      const xml = proxy.kind === 'json'
        ? String((data && data.contents) || '')
        : String((data && data.raw) || '');
      const items = parseRssXml(xml, 20);
      if (!items.length) throw new Error('프록시 응답이 비어 있어요');
      return items;
    });
  }

  async function fetchNews(topicId) {
    const topic = NEWS_TOPICS.find(function (t) { return t.id === topicId; }) || NEWS_TOPICS[0];
    let best = null;
    let firstError = null;
    const keep = function (items) {
      if (!items || !items.length) return false;
      if (!best || newsNewestTs(items) > newsNewestTs(best)) best = items;
      return true;
    };
    const attempt = function (job) {
      return job.then(keep, function (err) {
        if (!firstError) firstError = err;
        return false;
      });
    };

    // rss2json이 빠르게 답하고, Google 뉴스 내용이 하루 이상 늦게 갱신될 때가 있습니다.
    // 그래서 rss2json이 실패하거나 오래된 기사뿐일 때만 공개 프록시를 확인합니다.
    await attempt(fetchNewsRss2Json(topic.url));
    if (!best && topic.alt) await attempt(fetchNewsRss2Json(topic.alt));
    const staleBefore = Date.now() - NEWS_FRESH_MS;
    const deadline = Date.now() + NEWS_PROXY_BUDGET_MS;
    for (let i = 0; i < RSS_PROXIES.length && (!best || newsNewestTs(best) < staleBefore); i++) {
      if (Date.now() >= deadline) break;
      await attempt(fetchNewsProxy(RSS_PROXIES[i], topic.url));
    }
    if (best) return best;
    throw firstError || new Error('뉴스를 불러오지 못했어요');
  }

  function renderNewsTopics() {
    const box = $('#news-topics');
    box.textContent = '';
    NEWS_TOPICS.forEach(function (t) {
      const btn = el('button', 'chip', t.label);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.news.topic === t.id));
      btn.addEventListener('click', function () {
        if (state.news.topic === t.id && state.news.items.length) return;
        state.news.topic = t.id;
        storageSet(K.topic, t.id);
        renderNewsTopics();
        loadNews();
      });
      box.appendChild(btn);
    });
  }

  async function loadNews() {
    if (state.news.loading) return;
    state.news.loading = true;
    state.news.error = '';
    const list = $('#news-list');
    list.textContent = '';
    for (let i = 0; i < 3; i++) list.appendChild(el('div', 'skeleton'));

    try {
      const items = await fetchNews(state.news.topic);
      state.news.items = items;
      state.news.ts = Date.now();
      const cache = storageGet(K.cacheNews, {}) || {};
      cache[state.news.topic] = { ts: state.news.ts, items: items };
      storageSet(K.cacheNews, cache);
      renderNews();
    } catch (err) {
      const cache = storageGet(K.cacheNews, {}) || {};
      const saved = cache[state.news.topic];
      if (saved && saved.items && saved.items.length) {
        state.news.items = saved.items;
        state.news.ts = saved.ts;
        renderNews();
        $('#news-updated').textContent = '연결 실패 · 저장된 뉴스 (' + timeAgo(saved.ts) + ')';
      } else {
        list.textContent = '';
        const box = el('div', 'empty');
        box.appendChild(el('p', null, '뉴스를 불러오지 못했어요.'));
        box.appendChild(el('p', 'tiny', (err && err.message) || '네트워크를 확인하고 새로고침해 주세요.'));
        list.appendChild(box);
        $('#news-updated').textContent = '';
      }
    } finally {
      state.news.loading = false;
    }
  }

  // rss2json은 시간대를 떼고 'YYYY-MM-DD HH:mm:ss'로 줍니다. Google 뉴스 RSS는 GMT 기준이라
  // 그대로 두면 기사 시각이 9시간 이르게 나옵니다. 이 형식이면 UTC로 못 박아 둡니다.
  function pubDateUtc(text) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(raw)) return raw.replace(' ', 'T') + 'Z';
    return raw;
  }

  function parseDate(text) {
    if (!text) return null;
    const d = new Date(String(text).trim());
    return isNaN(d.getTime()) ? null : d;
  }

  function renderNews() {
    const list = $('#news-list');
    list.textContent = '';
    const items = state.news.items || [];
    if (!items.length) {
      list.appendChild(el('div', 'empty', '표시할 뉴스가 없어요.'));
      return;
    }
    items.forEach(function (it) {
      const a = el('a', 'news-item');
      a.href = it.link || '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.appendChild(el('span', 'n-title', it.title));
      const metaBits = [];
      if (it.source) metaBits.push(it.source);
      if (it.pub) {
        const d = parseDate(it.pub);
        if (d) {
          metaBits.push(new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d));
        }
      }
      a.appendChild(el('span', 'n-meta', metaBits.join(' · ')));
      list.appendChild(a);
    });
    $('#news-updated').textContent = '업데이트 ' + timeAgo(state.news.ts) +
      (newsNewestTs(items) ? ' · 최신 기사 ' + timeAgo(newsNewestTs(items)) : '') + ' · Google 뉴스';
  }

  // ---------------------------------------------------------------- 지원사업
  function cond(name, value) {
    return '&cond%5B' + encodeURIComponent(name) + '%5D=' + encodeURIComponent(value);
  }

  async function requestBenefits(opts) {
    const key = storageGet(K.data, null);
    if (!key) {
      const err = new Error('NO_KEY');
      err.noKey = true;
      throw err;
    }
    const perPage = opts.perPage || 100;
    const build = function (useConds) {
      let url = GOV24 + '?page=' + (opts.page || 1) + '&perPage=' + perPage +
        '&returnType=JSON&serviceKey=' + svcParam(key);
      if (useConds && opts.keyword) url += cond('서비스명::LIKE', opts.keyword);
      if (useConds && opts.category) url += cond('서비스분야::LIKE', opts.category);
      return url;
    };
    const parse = function (data) {
      if (!data || typeof data !== 'object') throw new Error('응답을 해석하지 못했어요');
      if (data.code !== undefined && Number(data.code) < 0) {
        const err = new Error(String(data.msg || '인증키를 확인해 주세요'));
        err.code = Number(data.code);
        throw err;
      }
      const items = Array.isArray(data.data) ? data.data : [];
      const total = Number(data.totalCount || data.matchCount || items.length) || items.length;
      return { items: items, total: total };
    };

    try {
      const data = await fetchJSON(build(true), null, 22000);
      return Object.assign(parse(data), { serverFilter: true });
    } catch (e) {
      const authFailed = e.status === 401 || e.status === 403 || e.code === -401 || e.code === -4;
      if (authFailed) throw e;
      if (!opts.keyword && !opts.category) throw e;
      const data = await fetchJSON(build(false), null, 22000);
      return Object.assign(parse(data), { serverFilter: false });
    }
  }

  function benefitKeys() {
    return state.settings.keywords.map(function (k) { return String(k).trim(); }).filter(Boolean);
  }

  function benefitMatchesKeyword(item) {
    const keys = benefitKeys();
    if (!keys.length) return false;
    const hay = [item['서비스명'], item['지원대상'], item['서비스목적요약'], item['지원내용'], item['서비스분야']]
      .join(' ');
    return keys.some(function (k) { return hay.indexOf(k) !== -1; });
  }

  function benefitCard(item, isSample) {
    const card = el('article', 'benefit-item');
    const top = el('div', 'b-top');
    if (isSample) top.appendChild(el('span', 'sample-flag', '예시'));
    if (item['서비스분야']) top.appendChild(el('span', 'tag', item['서비스분야']));
    if (item['지원유형']) top.appendChild(el('span', 'tag', item['지원유형']));
    if (item['소관기관명']) top.appendChild(el('span', 'tag', item['소관기관명']));
    card.appendChild(top);
    card.appendChild(el('h3', 'b-title', item['서비스명'] || '(이름 없음)'));

    const desc = item['지원내용'] || item['서비스목적요약'] || '';
    if (desc) card.appendChild(el('p', 'b-desc', String(desc).slice(0, 200)));

    const metaBits = [];
    if (item['지원대상']) metaBits.push('대상: ' + String(item['지원대상']).slice(0, 80));
    if (item['신청기한']) metaBits.push('기한: ' + String(item['신청기한']).slice(0, 40));
    if (metaBits.length) card.appendChild(el('p', 'b-desc', metaBits.join(' · ')));

    const link = item['상세조회URL'] || item['온라인신청사이트URL'];
    if (link) {
      const a = el('a', 'b-link', '자세히 보기 →');
      a.href = link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      card.appendChild(a);
    }
    return card;
  }

  function renderBenefits() {
    const list = $('#benefit-list');
    const more = $('#benefit-more');
    const countLabel = $('#benefit-count');
    list.textContent = '';

    if (state.benefits.sample) {
      SAMPLE_BENEFITS.forEach(function (item) { list.appendChild(benefitCard(item, true)); });
      countLabel.textContent = '예시 2건 · 인증키를 넣으면 실제 지원사업이 표시됩니다';
      more.hidden = true;
      return;
    }

    let items = state.benefits.items.slice();
    const kw = state.benefits.keyword.trim();
    const cat = state.benefits.category;
    const onlyKeywords = $('#benefit-keyword-only').checked;

    if (state.benefits.localFilter) {
      if (kw) {
        items = items.filter(function (it) {
          const hay = [it['서비스명'], it['지원대상'], it['서비스목적요약'], it['지원내용'], it['소관기관명']].join(' ');
          return hay.indexOf(kw) !== -1;
        });
      }
      if (cat) items = items.filter(function (it) { return String(it['서비스분야'] || '').indexOf(cat) !== -1; });
    }
    if (onlyKeywords) items = items.filter(benefitMatchesKeyword);

    if (!items.length) {
      const box = el('div', 'empty');
      box.appendChild(el('p', null, '조건에 맞는 지원사업이 없어요.'));
      box.appendChild(el('p', 'tiny', '검색어를 줄이거나, 더 보기로 목록을 더 불러와 보세요.'));
      list.appendChild(box);
    } else {
      items.forEach(function (it) { list.appendChild(benefitCard(it, false)); });
    }

    countLabel.textContent = state.benefits.total
      ? '불러온 ' + state.benefits.items.length + '건 / 전체 ' + state.benefits.total.toLocaleString('ko-KR') + '건'
      : items.length + '건';
    more.hidden = state.benefits.items.length === 0 || state.benefits.items.length >= state.benefits.total;
  }

  function renderBenefitCats() {
    const box = $('#benefit-cats');
    box.textContent = '';
    const cats = [];
    state.benefits.items.forEach(function (it) {
      const f = String(it['서비스분야'] || '').split(/[,·]/)[0].trim();
      if (f && cats.indexOf(f) === -1 && cats.length < 8) cats.push(f);
    });
    if (state.benefits.sample) { box.textContent = ''; return; }
    const all = el('button', 'chip', '전체');
    all.type = 'button';
    all.setAttribute('aria-selected', String(!state.benefits.category));
    all.addEventListener('click', function () {
      state.benefits.category = '';
      renderBenefitCats();
      renderBenefits();
    });
    box.appendChild(all);
    cats.forEach(function (c) {
      const btn = el('button', 'chip', c);
      btn.type = 'button';
      btn.setAttribute('aria-selected', String(state.benefits.category === c));
      btn.addEventListener('click', function () {
        state.benefits.category = state.benefits.category === c ? '' : c;
        renderBenefitCats();
        renderBenefits();
      });
      box.appendChild(btn);
    });
  }

  function benefitsError(err) {
    const list = $('#benefit-list');
    list.textContent = '';
    const box = el('div', 'empty');
    let msg = (err && err.message) || '지원사업을 불러오지 못했어요';
    if (err && err.status === 401) msg = '인증키가 올바르지 않아요 (' + msg + ')';
    box.appendChild(el('p', null, msg));
    if (err && err.code === -4) box.appendChild(el('p', 'tiny', 'data.go.kr 마이페이지의 「일반 인증키(Encoding)」인지 확인해 주세요.'));
    if (err && err.code === -401) box.appendChild(el('p', 'tiny', '설정 → API 키에 data.go.kr 인증키를 저장해 주세요.'));
    box.appendChild(el('p', 'tiny', '「행정안전부_대한민국 공공서비스(혜택) 정보」 활용신청이 승인됐는지도 확인해 주세요.'));
    list.appendChild(box);
    $('#benefit-count').textContent = '';
  }

  async function loadBenefits(opts) {
    const options = opts || {};
    const key = storageGet(K.data, null);

    if (!key) {
      state.benefits.sample = true;
      state.benefits.loaded = true;
      $('#benefit-key-notice').hidden = false;
      renderBenefitCats();
      renderBenefits();
      return;
    }
    $('#benefit-key-notice').hidden = true;
    if (state.benefits.loading) return;
    state.benefits.loading = true;

    const page = options.more ? state.benefits.page + 1 : 1;
    const list = $('#benefit-list');
    if (!options.more) {
      list.textContent = '';
      for (let i = 0; i < 3; i++) list.appendChild(el('div', 'skeleton'));
    }
    const btn = $('#benefit-more');
    if (options.more) btn.textContent = '불러오는 중…';

    try {
      const result = await requestBenefits({
        page: page,
        keyword: options.more ? '' : state.benefits.keyword.trim(),
        category: options.more ? '' : state.benefits.category,
        perPage: 100
      });
      state.benefits.sample = false;
      state.benefits.localFilter = !!(state.benefits.keyword.trim() || state.benefits.category);
      if (options.more) {
        const seen = {};
        const merged = state.benefits.items.concat(result.items).filter(function (it) {
          const id = it['서비스ID'] || it['서비스명'];
          if (seen[id]) return false;
          seen[id] = true;
          return true;
        });
        state.benefits.items = merged;
        state.benefits.page = page;
      } else {
        state.benefits.items = result.items;
        state.benefits.page = 1;
        state.benefits.total = result.total;
      }
      state.benefits.loaded = true;
      if (result.total) state.benefits.total = result.total;
      renderBenefitCats();
      renderBenefits();
      if (state.benefits.localFilter && state.benefits.keyword) {
        toast('서버 검색이 안 돼 불러온 목록에서 찾았어요');
      }
    } catch (err) {
      if (err && err.noKey) {
        state.benefits.sample = true;
        $('#benefit-key-notice').hidden = false;
        renderBenefits();
      } else {
        benefitsError(err);
      }
    } finally {
      state.benefits.loading = false;
      btn.textContent = '더 보기';
    }
  }

  // ---------------------------------------------------------------- 알림
  function computeAlerts() {
    const out = [];
    const th = state.settings.thresholds;
    const air = state.air && state.air.current;
    if (air) {
      const v25 = num(air.pm2_5), v10 = num(air.pm10);
      if (v25 !== null && v25 >= th.pm25) {
        out.push({
          key: 'pm25', level: v25 >= 75 ? 'verybad' : 'bad', icon: '😷',
          title: '초미세먼지 ' + pm25Grade(v25).label,
          detail: '현재 ' + Math.round(v25) + '㎍/㎥ · 기준 ' + th.pm25 + '㎍/㎥'
        });
      }
      if (v10 !== null && v10 >= th.pm10) {
        out.push({
          key: 'pm10', level: v10 >= 150 ? 'verybad' : 'bad', icon: '😷',
          title: '미세먼지 ' + pm10Grade(v10).label,
          detail: '현재 ' + Math.round(v10) + '㎍/㎥ · 기준 ' + th.pm10 + '㎍/㎥'
        });
      }
      const info = trendInfo(state.air);
      if (info && info.rising && info.peak >= th.pm25 * 0.8) {
        out.push({
          key: 'pm25-trend', level: 'info', icon: '📈',
          title: '초미세먼지 상승 추세',
          detail: '앞으로 12시간 안에 ' + Math.round(info.peak) + '㎍/㎥까지 오를 수 있어요'
        });
      }
    }

    const daily = state.weather && state.weather.daily;
    if (daily && daily.time && daily.time.length) {
      const lo = num(daily.temperature_2m_min[0]);
      const hi = num(daily.temperature_2m_max[0]);
      if (lo !== null && hi !== null && (hi - lo) >= th.diurnal) {
        out.push({
          key: 'diurnal', level: 'info', icon: '🌡️',
          title: '일교차 큼',
          detail: '오늘 ' + Math.round(lo) + '° → ' + Math.round(hi) + '° · ' + Math.round(hi - lo) + '℃ 차이'
        });
      }
      const pop = num(daily.precipitation_probability_max && daily.precipitation_probability_max[0]);
      if (pop !== null && pop >= th.pop) {
        out.push({
          key: 'rain', level: 'bad', icon: '☔',
          title: '비 소식',
          detail: '오늘 강수확률 최대 ' + Math.round(pop) + '% · 우산을 챙기세요'
        });
      }
    }

    const matches = state.benefits.sample ? [] : state.benefits.items.filter(benefitMatchesKeyword);
    if (matches.length) {
      out.push({
        key: 'benefits', level: 'info', icon: '🎁',
        title: '관심 키워드 지원사업 ' + matches.length + '건',
        detail: matches.slice(0, 3).map(function (m) { return m['서비스명']; }).join(' · ')
      });
    }
    return out;
  }

  function renderAlerts() {
    const alerts = computeAlerts();
    const banner = $('#home-alerts');
    const listEl = $('#home-alert-list');
    banner.textContent = '';
    listEl.textContent = '';

    if (!alerts.length) {
      banner.hidden = true;
      listEl.appendChild(el('li', 'muted', '지금은 기준을 넘는 항목이 없어요.'));
      $('#alert-dot').hidden = true;
      return;
    }
    banner.hidden = false;
    alerts.slice(0, 3).forEach(function (a) {
      const box = el('div', 'alert-banner lv-' + a.level);
      box.appendChild(el('span', 'a-icon', a.icon));
      const body = el('div');
      body.appendChild(el('div', 'a-title', a.title));
      body.appendChild(el('div', 'a-detail', a.detail));
      box.appendChild(body);
      banner.appendChild(box);
    });
    alerts.forEach(function (a) {
      const li = el('li');
      li.appendChild(el('span', null, a.icon));
      const body = el('div');
      body.appendChild(el('div', null, a.title));
      body.appendChild(el('div', 'a-detail', a.detail));
      li.appendChild(body);
      listEl.appendChild(li);
    });
    $('#alert-dot').hidden = false;
  }

  async function notifyVia(title, options) {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          return true;
        }
      }
    } catch (e) { /* 서비스워커 알림 실패 → 아래로 */ }
    try {
      new Notification(title, options);
      return true;
    } catch (e) { return false; }
  }

  // 하루 한 번 중복 방지용 날짜 키 — 기기 시간대와 무관하게 한국 날짜로 셉니다.
  function kstDayKey(date) {
    const t = (date || new Date()).getTime() + 9 * 60 * 60 * 1000;
    return new Date(t).toISOString().slice(0, 10);
  }

  async function maybeNotify() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const alerts = computeAlerts().filter(function (a) { return a.level !== 'info'; });
    if (!alerts.length) return;
    const today = kstDayKey();
    const seen = storageGet(K.notified, {}) || {};
    const fresh = alerts.filter(function (a) { return seen[a.key] !== today; });
    if (!fresh.length) return;
    fresh.forEach(function (a) { seen[a.key] = today; });
    storageSet(K.notified, seen);
    await notifyVia('내 삶 대시보드 · ' + fresh[0].title, {
      body: fresh.map(function (a) { return a.title + ' — ' + a.detail; }).join('\n'),
      icon: 'icons/icon-192.png',
      tag: 'mld-' + fresh[0].key
    });
  }

  // ---------------------------------------------------------------- 홈 새로고침
  let homeLoading = false;
  async function refreshHome(showToast) {
    if (homeLoading) return;
    homeLoading = true;
    $('#w-desc').textContent = '불러오는 중…';
    try {
      const results = await Promise.all([loadWeather(), loadAir()]);
      await Promise.all([loadKMA(), loadKrAir()]);
      renderAlerts();
      if (results[0] && results[1]) {
        maybeNotify();
        if (showToast) toast('최신 데이터로 갱신했어요');
      } else if (showToast) {
        toast('일부 데이터를 불러오지 못했어요');
      }
    } finally {
      homeLoading = false;
    }
  }

  // ---------------------------------------------------------------- AI 비서
  const QUICK_CHIPS = [
    '오늘 날씨·미세먼지 브리핑',
    '내게 맞는 지원사업 추려줘',
    '오늘 주요 뉴스 3줄 요약',
    '이번 주 옷차림·외출 준비 팁',
    '관심 키워드 지원사업 신청 일정 정리'
  ];

  // ---------------------------------------------------------------- 비서 제공자
  function activeProvider() {
    return state.settings && state.settings.provider === 'gemini' ? 'gemini' : 'openai';
  }
  function providerInfo() {
    return PROVIDERS[activeProvider()];
  }
  function providerKeyName(provider) {
    return (provider || activeProvider()) === 'gemini' ? K.gemini : K.openai;
  }
  function activeKey() {
    return storageGet(providerKeyName(activeProvider()), null);
  }
  function savedModel() {
    return activeProvider() === 'gemini' ? state.settings.geminiModel : state.settings.model;
  }
  function saveModel(value) {
    if (activeProvider() === 'gemini') state.settings.geminiModel = value;
    else state.settings.model = value;
    saveSettings();
  }

  // ---------------------------------------------------------------- Gemini 모델 자동 선택
  // 응답의 모델 이름은 'models/gemini-3.8-flash' 형태입니다.
  function geminiModelName(m) {
    return String((m && (m.name || m.baseModelId)) || '').replace(/^models\//, '');
  }

  // GET /v1beta/models 응답에서 generateContent를 지원하는 모델만 추립니다.
  function geminiGenerateModels(data) {
    const list = data && Array.isArray(data.models) ? data.models : [];
    const out = [];
    list.forEach(function (m) {
      const methods = m && m.supportedGenerationMethods;
      if (Array.isArray(methods) && methods.indexOf('generateContent') !== -1) {
        const name = geminiModelName(m);
        if (name && out.indexOf(name) === -1) out.push(name);
      }
    });
    return out;
  }

  function geminiVersion(name) {
    const hit = /^gemini-(\d+(?:\.\d+)?)/.exec(String(name || ''));
    return hit ? Number(hit[1]) : 0;
  }

  // 쓸 수 있는 모델 중 최신 Flash를 고릅니다(gemini-3.8-flash 우선).
  function pickGeminiModel(available) {
    const list = Array.isArray(available) ? available : [];
    if (!list.length) return '';
    if (list.indexOf(GEMINI_PREFERRED) !== -1) return GEMINI_PREFERRED;
    const flash = list.filter(function (name) {
      return /flash/.test(name) && name.indexOf('image') === -1 && name.indexOf('tts') === -1 && name.indexOf('live') === -1;
    });
    const pool = flash.length ? flash : list.slice();
    let best = '';
    pool.forEach(function (name) {
      if (!best || geminiVersion(name) > geminiVersion(best)) best = name;
    });
    return best;
  }

  // 모델을 바꾸고 화면·저장소에 반영합니다. 바꿨으면 새 이름을 돌려줍니다.
  function switchGeminiModel(name, message) {
    const next = String(name || '').replace(/^models\//, '');
    if (!next || next === state.settings.geminiModel) return '';
    state.settings.geminiModel = next;
    state.settings.geminiModelMigrated = true;
    saveSettings();
    renderModelSelect();
    if (message) toast(message.replace('{model}', next));
    return next;
  }

  // 지금 고른 모델을 쓸 수 없으면 최신 Flash로 바꿉니다. {model}은 토스트에 넣을 새 모델 이름입니다.
  function ensureGeminiModel(available, message) {
    const list = Array.isArray(available) ? available : [];
    if (!list.length) return '';
    const current = state.settings.geminiModel || '';
    if (current && list.indexOf(current) !== -1) return '';
    return switchGeminiModel(pickGeminiModel(list), message);
  }

  // 404 문구에서 Google이 알려 준 대체 모델("... use models/gemini-3.8-flash ...")을 읽습니다.
  function geminiSuggestedModel(err) {
    const data = err && err.data;
    const msg = String((data && data.error && data.error.message) || (err && err.message) || '');
    const hit = /use\s+models\/([A-Za-z0-9][A-Za-z0-9.\-_]*)/i.exec(msg);
    return hit ? hit[1] : '';
  }

  function renderModelSelect() {
    const sel = $('#ai-model');
    if (!sel) return;
    const info = providerInfo();
    const current = savedModel() || '';
    sel.textContent = '';
    let matched = false;
    info.models.forEach(function (m) {
      const opt = el('option', null, m.label);
      opt.value = m.value;
      if (m.value === current) matched = true;
      sel.appendChild(opt);
    });
    const custom = el('option', null, '직접 입력…');
    custom.value = '__custom';
    sel.appendChild(custom);
    sel.value = matched ? current : '__custom';

    const wrap = $('#ai-model-custom-wrap');
    const input = $('#ai-model-custom');
    if (input) input.placeholder = info.modelPlaceholder;
    if (wrap) wrap.hidden = sel.value !== '__custom';
    if (input) input.value = sel.value === '__custom' && !matched ? current : '';
  }

  function setProvider(name) {
    const next = name === 'gemini' ? 'gemini' : 'openai';
    if (state.settings.provider === next) return;
    state.settings.provider = next;
    saveSettings();
    renderModelSelect();
    updateKeyStates();
    toast(next === 'gemini' ? 'Google Gemini로 바꿨어요 (무료 한도 있음)' : 'OpenAI로 바꿨어요');
  }

  // ---------------------------------------------------------------- 대시보드 요약
  function buildDashboardSummary() {
    const lines = [];
    const out = function (s) { lines.push(s); };
    const place = state.settings.place;
    const week = ['일', '월', '화', '수', '목', '금', '토'];
    const num0 = function (v) { const n = num(v); return n === null ? 0 : n; };

    out('# 내 삶 대시보드 요약');
    out('- 만든 시각: ' + nowKorean());
    out('- 지역: ' + place.name + ' (' + Number(place.lat).toFixed(3) + ', ' + Number(place.lon).toFixed(3) + ')');
    out('');

    // 1. 날씨·예보
    out('## 1. 날씨·예보');
    const w = state.weather;
    const cur = w && w.current;
    if (cur) {
      const info = wmo(cur.weather_code);
      out('- 지금: ' + Math.round(num0(cur.temperature_2m)) + '°C ' + info[1] + ' ' + info[0] +
        ' · 체감 ' + Math.round(num0(cur.apparent_temperature)) + '°C' +
        ' · 습도 ' + Math.round(num0(cur.relative_humidity_2m)) + '%' +
        ' · 바람 ' + Math.round(num0(cur.wind_speed_10m)) + 'm/s');
      if (num0(cur.precipitation) > 0) out('- 강수: ' + cur.precipitation + 'mm');
    } else {
      out('- 지금 날씨를 불러오지 못했습니다.');
    }
    const daily = w && w.daily;
    if (daily && daily.time && daily.time.length) {
      out('- 오늘 기온: 최저 ' + Math.round(num0(daily.temperature_2m_min[0])) + '° / 최고 ' +
        Math.round(num0(daily.temperature_2m_max[0])) + '°');
      out('');
      out('### 주간 예보');
      const days = Math.min(5, daily.time.length);
      for (let i = 0; i < days; i++) {
        const d = new Date(daily.time[i] + 'T00:00:00');
        const label = i === 0 ? '오늘' : (i === 1 ? '내일' : week[d.getDay()] + '요일');
        const pop = daily.precipitation_probability_max ? num0(daily.precipitation_probability_max[i]) : 0;
        out('- ' + label + ' (' + daily.time[i] + '): ' + Math.round(num0(daily.temperature_2m_min[i])) + '~' +
          Math.round(num0(daily.temperature_2m_max[i])) + '° ' + wmo(daily.weather_code ? daily.weather_code[i] : 0)[0] +
          ', 강수 ' + Math.round(pop) + '%');
      }
      const hourly = w.hourly;
      if (hourly && hourly.time) {
        const nowKey = String((cur && cur.time) || '').slice(0, 13);
        let start = hourly.time.findIndex(function (t) { return String(t).slice(0, 13) === nowKey; });
        if (start < 0) start = 0;
        const bits = [];
        const end = Math.min(start + 6, hourly.time.length);
        for (let i = start + 1; i < end; i++) {
          const pop = hourly.precipitation_probability ? num0(hourly.precipitation_probability[i]) : 0;
          bits.push(clockText(hourly.time[i]) + ' ' + Math.round(num0(hourly.temperature_2m[i])) + '°' +
            (pop > 0 ? '(' + Math.round(pop) + '%)' : ''));
        }
        if (bits.length) out('- 앞으로 6시간: ' + bits.join(' · '));
      }
    } else {
      out('- 예보를 불러오지 못했습니다.');
    }
    out('');

    // 2. 미세먼지·추세
    out('## 2. 미세먼지·추세');
    const air = state.air && state.air.current;
    if (air) {
      const v25 = num(air.pm2_5), v10 = num(air.pm10);
      out('- 초미세먼지 PM2.5: ' + (v25 === null ? '?' : Math.round(v25) + '㎍/㎥ (' + pm25Grade(v25).label + ')'));
      out('- 미세먼지 PM10: ' + (v10 === null ? '?' : Math.round(v10) + '㎍/㎥ (' + pm10Grade(v10).label + ')'));
      out('- 추세: ' + trendText(state.air));
      out('- 자료 기준: ' + (state.airTs ? timeAgo(state.airTs) : '–') + ' · Open-Meteo 대기질 모델');
    } else {
      out('- 미세먼지를 불러오지 못했습니다.');
    }
    out('');

    // 3. 주요 뉴스
    out('## 3. 주요 뉴스');
    const newsTopic = NEWS_TOPICS.filter(function (t) { return t.id === state.news.topic; })[0];
    if (state.news.items && state.news.items.length) {
      out('(' + (newsTopic ? newsTopic.label : '주요') + ' 뉴스 · ' +
        (state.news.ts ? timeAgo(state.news.ts) + ' 업데이트' : '업데이트 시각 미상') + ')');
      state.news.items.slice(0, 8).forEach(function (n, i) {
        out((i + 1) + '. ' + n.title + (n.source ? ' — ' + n.source : ''));
      });
    } else {
      out('- 뉴스를 불러오지 못했거나 아직 없습니다.');
    }
    out('');

    // 4. 지원사업 매칭
    out('## 4. 지원사업 매칭');
    const keywords = benefitKeys();
    out('- 관심 키워드: ' + (keywords.length ? keywords.join(', ') : '없음'));
    if (state.benefits.sample) {
      out('- 실제 지원사업 목록은 아직 불러오지 않았습니다 (data.go.kr 인증키 필요).');
    } else {
      const matched = state.benefits.items.filter(benefitMatchesKeyword);
      const pool = matched.length ? matched : state.benefits.items.slice(0, 5);
      if (matched.length) {
        out('- 키워드 매칭 ' + matched.length + '건 (불러온 ' + state.benefits.items.length + '건 중)');
      } else {
        out('- 키워드 매칭 없음 · 참고용 최근 목록');
      }
      pool.slice(0, 5).forEach(function (b) {
        out('- ' + (b['서비스명'] || '(이름 없음)') + ' · ' + (b['소관기관명'] || '기관 미상') +
          ' · 신청기한 ' + (b['신청기한'] || '미상'));
      });
    }
    out('');

    // 5. 알림 현황
    out('## 5. 알림 현황');
    const alerts = computeAlerts();
    if (alerts.length) {
      alerts.forEach(function (a) { out('- ' + a.icon + ' ' + a.title + ' — ' + a.detail); });
    } else {
      out('- 지금은 기준을 넘는 항목이 없습니다.');
    }
    const th = state.settings.thresholds;
    out('- 알림 기준: 초미세먼지 ' + th.pm25 + '㎍/㎥ · 미세먼지 ' + th.pm10 + '㎍/㎥ · 일교차 ' +
      th.diurnal + '℃ · 강수확률 ' + th.pop + '%');
    out('');

    // 6. 입력창 메모
    const memo = $('#ai-input') ? $('#ai-input').value.trim() : '';
    if (memo) {
      out('## 6. 메모 (비서 입력창에 적어 둔 내용)');
      out(memo);
    }
    return lines.join('\n');
  }

  function fallbackCopy(text) {
    let ok = false;
    let ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    } finally {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    }
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () {
        return fallbackCopy(text);
      });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function copyDashboardSummary() {
    const text = buildDashboardSummary();
    const label = $('#ai-summary-state');
    copyText(text).then(function (ok) {
      if (ok) {
        if (label) label.textContent = text.split('\n').length + '줄 요약을 복사했어요 · ' + clockText(new Date().toISOString());
        toast('대시보드 요약을 복사했어요! Claude 앱에 바로 붙여넣어 보세요.');
        return;
      }
      const input = $('#ai-input');
      if (input) {
        input.value = text;
        input.style.height = 'auto';
        input.style.height = Math.min(120, input.scrollHeight) + 'px';
        input.focus();
        input.select();
      }
      toast('자동 복사가 안 돼 입력창에 넣었어요. 길게 눌러 복사해 주세요.');
    });
  }

  function dashboardContext() {
    const lines = [];
    const place = state.settings.place;
    const w = state.weather;
    if (w && w.current) {
      const info = wmo(w.current.weather_code);
      lines.push('[위치] ' + place.name + ' (' + place.lat + ', ' + place.lon + ')');
      lines.push('[현재 날씨] ' + Math.round(num(w.current.temperature_2m) || 0) + '°C ' + info[0] +
        ', 체감 ' + Math.round(num(w.current.apparent_temperature) || 0) + '°C, 습도 ' +
        Math.round(num(w.current.relative_humidity_2m) || 0) + '%, 바람 ' +
        Math.round(num(w.current.wind_speed_10m) || 0) + 'm/s');
    }
    if (w && w.daily && w.daily.time) {
      const d = w.daily;
      const rows = [];
      for (let i = 0; i < Math.min(4, d.time.length); i++) {
        rows.push(d.time[i] + ' ' + Math.round(num(d.temperature_2m_min[i])) + '~' +
          Math.round(num(d.temperature_2m_max[i])) + '° ' + wmo(d.weather_code[i])[0] +
          ' (강수 ' + (d.precipitation_probability_max[i] || 0) + '%)');
      }
      lines.push('[예보] ' + rows.join(' / '));
    }
    const air = state.air && state.air.current;
    if (air) {
      const v25 = num(air.pm2_5), v10 = num(air.pm10);
      lines.push('[미세먼지] PM2.5 ' + (v25 === null ? '?' : Math.round(v25) + '㎍/㎥(' + pm25Grade(v25).label + ')') +
        ', PM10 ' + (v10 === null ? '?' : Math.round(v10) + '㎍/㎥(' + pm10Grade(v10).label + ')') +
        ' · ' + trendText(state.air));
    }
    if (state.news.items && state.news.items.length) {
      const top = state.news.items.slice(0, 6).map(function (n, i) { return (i + 1) + '. ' + n.title; });
      lines.push('[주요 뉴스]\n' + top.join('\n'));
    }
    if (!state.benefits.sample && state.benefits.items.length) {
      const matched = state.benefits.items.filter(benefitMatchesKeyword).slice(0, 6);
      const pool = matched.length ? matched : state.benefits.items.slice(0, 6);
      lines.push('[지원사업 ' + (matched.length ? '관심 키워드 매칭' : '최근 목록') + ']\n' +
        pool.map(function (b) { return '- ' + b['서비스명'] + ' (' + (b['소관기관명'] || '') + ', 기한 ' + (b['신청기한'] || '미상') + ')'; }).join('\n'));
    } else if (state.benefits.sample) {
      lines.push('[지원사업] 아직 data.go.kr 인증키가 없어 실제 목록을 불러오지 못했습니다.');
    }
    const alerts = computeAlerts();
    if (alerts.length) lines.push('[알림] ' + alerts.map(function (a) { return a.title; }).join(' / '));
    const text = lines.join('\n');
    return text.slice(0, 1600);
  }

  function systemPrompt() {
    const sys = [
      '너는 장태진님의 개인 비서다. 한국어로 답한다.',
      '간결하고 실행 가능하게, 모바일 화면에서 읽기 좋게 짧은 문장과 불릿으로 쓴다.',
      '모르는 값은 추측하지 말고 모른다고 말한다. 의료·법률·금융은 단정하지 말고 확인 경로를 알려준다.',
      '오늘 날짜: ' + nowKorean()
    ];
    const ctx = state.settings.includeContext ? dashboardContext() : '';
    if (ctx) sys.push('아래는 방금 대시보드에서 불러온 실제 데이터다. 질문에 답할 때 근거로 사용한다.\n' + ctx);
    return sys.join('\n\n');
  }

  function currentModel() {
    const sel = $('#ai-model');
    if (sel.value === '__custom') {
      const custom = $('#ai-model-custom').value.trim();
      return custom || '';
    }
    return sel.value;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function lightMarkdown(text) {
    let html = escapeHtml(text);
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/^###\s*(.+)$/gm, '<strong>$1</strong>');
    return html;
  }

  function renderChat() {
    const log = $('#ai-log');
    log.textContent = '';
    if (!state.chat.length) {
      const hint = el('div', 'bubble ai');
      hint.innerHTML = '무엇을 도와드릴까요? 아래 예시를 눌러도 됩니다.<br><span class="muted tiny">예: “오늘 미세먼지 나쁘면 실내 활동 추천해줘”</span>';
      log.appendChild(hint);
    }
    state.chat.forEach(function (m) {
      if (m.role === 'user') {
        log.appendChild(el('div', 'bubble me', m.content));
      } else {
        const b = el('div', 'bubble ai');
        b.innerHTML = lightMarkdown(m.content);
        log.appendChild(b);
      }
    });
    log.scrollTop = log.scrollHeight;
  }

  function addTyping() {
    const log = $('#ai-log');
    const b = el('div', 'bubble ai');
    const wrap = el('span', 'typing');
    wrap.appendChild(el('i'));
    wrap.appendChild(el('i'));
    wrap.appendChild(el('i'));
    b.appendChild(wrap);
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }

  function persistChat() {
    storageSet(K.chat, state.chat.slice(-24));
  }

  function openaiErrorText(err) {
    if (!err) return '알 수 없는 오류가 발생했어요.';
    if (err.name === 'AbortError') return '응답이 너무 오래 걸려 중단했어요. 다시 시도해 주세요.';
    if (err.status === 401) return 'OpenAI API 키가 올바르지 않거나 만료됐어요. 설정 → API 키에서 다시 저장해 주세요.';
    if (err.status === 403) return '이 키로는 해당 모델을 쓸 수 없어요. 모델을 gpt-4o-mini로 바꿔 보세요.';
    if (err.status === 404) return '선택한 모델을 찾을 수 없어요. 모델 이름을 확인해 주세요. (' + err.message + ')';
    if (err.status === 429) return '요청 한도나 결제 한도에 걸렸어요. OpenAI 사용량·결제 설정을 확인해 주세요.';
    if (err.status === 400) return '요청이 거부됐어요: ' + err.message;
    return '오류: ' + (err.message || '네트워크를 확인해 주세요.');
  }

  function geminiErrorText(err) {
    if (!err) return '알 수 없는 오류가 발생했어요.';
    if (err.friendly) return err.message;
    if (err.name === 'AbortError') return '응답이 너무 오래 걸려 중단했어요. 다시 시도해 주세요.';
    const data = err.data || {};
    const gerr = data.error || {};
    const reasons = [];
    if (Array.isArray(gerr.details)) {
      gerr.details.forEach(function (d) { if (d && d.reason) reasons.push(String(d.reason)); });
    }
    if (Array.isArray(gerr.errors)) {
      gerr.errors.forEach(function (d) { if (d && d.reason) reasons.push(String(d.reason)); });
    }
    const joined = [String(gerr.status || ''), String(gerr.message || ''), reasons.join(' ')].join(' ');
    const has = function (needle) { return joined.indexOf(needle) !== -1; };

    if (has('API_KEY_INVALID') || has('API key not valid') || has('API_KEY_MISSING')) {
      return 'Gemini API 키가 올바르지 않아요. 설정 → API 키의 Gemini API 키를 다시 저장해 주세요.';
    }
    if (has('API_KEY_SERVICE_BLOCKED') || has('SERVICE_DISABLED') || has('PERMISSION_DENIED')) {
      return '이 키로는 Gemini API를 쓸 수 없어요. Google AI Studio에서 키와 API 사용 설정을 확인해 주세요.';
    }
    if (err.status === 403) return '이 키에 권한이 없어요. Google AI Studio에서 키를 다시 만들어 주세요.';
    if (err.status === 404) {
      return '선택한 Gemini 모델을 지금은 쓸 수 없어요. 모델을 ' + GEMINI_PREFERRED +
        '로 바꾸거나, 설정 → API 키의 연결 테스트로 쓸 수 있는 모델을 확인해 주세요. (' +
        (gerr.message || err.message) + ')';
    }
    if (err.status === 429 || has('RESOURCE_EXHAUSTED') || has('quota')) {
      return 'Gemini 무료 사용량 한도를 넘었어요. 1분쯤 뒤 다시 시도하거나, 한도가 남은 다른 모델(예: ' + GEMINI_PREFERRED + ')을 골라 주세요.';
    }
    if (err.status === 400) return '요청이 거부됐어요: ' + (gerr.message || err.message);
    if (typeof err.status !== 'number') {
      return 'Gemini에 연결하지 못했어요. 네트워크를 확인해 주세요. (' + (err.message || 'fetch 실패') + ')';
    }
    return 'Gemini 오류: ' + (gerr.message || err.message || '알 수 없는 오류');
  }

  function aiErrorText(err) {
    if (activeProvider() === 'gemini') return geminiErrorText(err);
    return openaiErrorText(err);
  }

  async function askOpenAI(key, model) {
    const history = state.chat.slice(-12).map(function (m) { return { role: m.role, content: m.content }; });
    const messages = [{ role: 'system', content: systemPrompt() }].concat(history);
    const data = await fetchJSON(OPENAI, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.4,
        max_tokens: 900
      })
    }, 70000);
    const reply = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || '').trim()
      : '';
    return reply;
  }

  function geminiGenerate(key, model, body) {
    const url = GEMINI_BASE + '/models/' + encodeURIComponent(model) +
      ':generateContent?key=' + encodeURIComponent(key);
    return fetchJSON(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, 70000);
  }

  // 404(모델 없음·신규 사용자 제공 중단)일 때 쓸 모델을 정합니다.
  // Google이 알려 준 모델을 먼저 쓰고, 없으면 /v1beta/models에서 최신 Flash를 고릅니다.
  async function resolveGeminiModel(key, err) {
    const suggested = geminiSuggestedModel(err);
    if (suggested) return switchGeminiModel(suggested, 'Google이 안내한 모델 {model}로 바꿨어요');
    try {
      const data = await fetchJSON(GEMINI_BASE + '/models?key=' + encodeURIComponent(key), null, 20000);
      return ensureGeminiModel(geminiGenerateModels(data), '쓸 수 있는 최신 모델 {model}로 바꿨어요');
    } catch (e) {
      return '';
    }
  }

  async function askGemini(key, model) {
    const contents = state.chat.slice(-12).map(function (m) {
      return { role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] };
    });
    while (contents.length && contents[0].role !== 'user') contents.shift();
    const body = {
      contents: contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048 }
    };
    const sys = systemPrompt();
    if (sys) body.systemInstruction = { parts: [{ text: sys }] };

    let usedModel = model;
    let data;
    try {
      data = await geminiGenerate(key, usedModel, body);
    } catch (err) {
      // 모델이 내려간 경우(404)에만 자동으로 최신 Flash로 바꿔 한 번 다시 시도합니다.
      if (!err || err.status !== 404) throw err;
      const next = await resolveGeminiModel(key, err);
      if (!next || next === usedModel) throw err;
      usedModel = next;
      data = await geminiGenerate(key, usedModel, body);
    }

    const cand = data && data.candidates && data.candidates[0];
    const parts = cand && cand.content && cand.content.parts;
    let reply = '';
    if (Array.isArray(parts)) {
      parts.forEach(function (p) {
        if (p && p.thought !== true && typeof p.text === 'string') reply += p.text;
      });
    }
    reply = reply.trim();
    if (!reply) {
      const block = data && data.promptFeedback && data.promptFeedback.blockReason;
      const finish = cand && cand.finishReason;
      const mine = new Error('Gemini가 이 내용에는 답하지 않았어요' + (block || finish ? ' (' + (block || finish) + ')' : '') +
        '. 질문을 조금 바꿔 다시 보내 주세요.');
      mine.friendly = true;
      throw mine;
    }
    return reply;
  }

  async function sendChat(text) {
    const provider = activeProvider();
    const key = activeKey();
    if (!key) {
      toast(providerInfo().missingKeyToast);
      showTab('assistant');
      return;
    }
    const model = currentModel();
    if (!model) { toast('모델 이름을 입력해 주세요'); return; }

    state.chat.push({ role: 'user', content: text });
    persistChat();
    renderChat();

    const sendBtn = $('#ai-send');
    sendBtn.disabled = true;
    const typing = addTyping();

    try {
      const reply = provider === 'gemini' ? await askGemini(key, model) : await askOpenAI(key, model);
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      state.chat.push({ role: 'assistant', content: reply || '(응답이 비어 있어요. 다시 시도해 주세요.)' });
      persistChat();
      renderChat();
    } catch (err) {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      const b = el('div', 'bubble err', aiErrorText(err));
      $('#ai-log').appendChild(b);
      $('#ai-log').scrollTop = $('#ai-log').scrollHeight;
    } finally {
      sendBtn.disabled = false;
    }
  }

  function renderQuickChips() {
    const box = $('#ai-chips');
    box.textContent = '';
    QUICK_CHIPS.forEach(function (label) {
      const btn = el('button', 'chip', label);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        $('#ai-input').value = label;
        sendChat(label);
      });
      box.appendChild(btn);
    });
  }

  // ---------------------------------------------------------------- 키 상태
  function maskState(keyName) {
    const v = storageGet(keyName, null);
    if (!v) return '저장된 키 없음';
    const s = String(v);
    return '저장됨 · ' + s.slice(0, 4) + '…' + s.slice(-4);
  }

  function updateKeyStates() {
    const provider = activeProvider();
    const key = activeKey();
    const label = provider === 'gemini' ? 'Gemini' : 'OpenAI';

    if ($('#openai-state')) $('#openai-state').textContent = maskState(K.openai);
    if ($('#gemini-state')) $('#gemini-state').textContent = maskState(K.gemini);
    if ($('#datakey-state')) $('#datakey-state').textContent = maskState(K.data);
    if ($('#ai-key-state')) $('#ai-key-state').textContent = maskState(providerKeyName(provider));
    if ($('#ai-key-label')) $('#ai-key-label').textContent = label + ' API 키';
    if ($('#ai-provider')) $('#ai-provider').value = provider;
    if ($('#set-provider')) $('#set-provider').value = provider;

    const aiKeyInput = $('#ai-key-input');
    if (aiKeyInput) aiKeyInput.placeholder = provider === 'gemini' ? 'AIza...' : 'sk-...';
    const help = $('#ai-key-help');
    if (help) {
      help.href = provider === 'gemini' ? 'https://aistudio.google.com/app/apikey' : 'https://platform.openai.com/api-keys';
      help.textContent = provider === 'gemini' ? 'aistudio.google.com/app/apikey' : 'platform.openai.com/api-keys';
    }
    if ($('#ai-key-help-note')) {
      $('#ai-key-help-note').textContent = provider === 'gemini'
        ? '에서 무료로 발급합니다. 무료 한도 안에서는 요금이 들지 않아요.'
        : '에서 발급합니다. 요금은 사용한 만큼만 과금됩니다.';
    }
    if ($('#ai-setup-desc')) {
      $('#ai-setup-desc').textContent = provider === 'gemini'
        ? 'Gemini API 키를 넣으면 지금 화면의 날씨·미세먼지·뉴스·지원사업을 함께 보면서 답합니다. 키는 이 브라우저에만 저장되고, 요청은 Google Gemini로만 갑니다. 무료 한도 안에서는 요금이 들지 않아요.'
        : 'OpenAI API 키를 넣으면 지금 화면의 날씨·미세먼지·뉴스·지원사업을 함께 보면서 답합니다. 키는 이 브라우저에만 저장되고, 요청은 OpenAI로만 갑니다.';
    }
    if ($('#set-provider-note')) {
      $('#set-provider-note').textContent = provider === 'gemini'
        ? '지금 Gemini를 쓰고 있어요. 무료 한도 안에서는 요금이 들지 않고, 한도를 넘으면 잠시 뒤 다시 시도하면 됩니다.'
        : '지금 OpenAI를 쓰고 있어요. 사용한 만큼 요금이 나갑니다. 무료로 쓰려면 Gemini를 고르세요.';
    }
    if ($('#ai-model-custom')) {
      $('#ai-model-custom').placeholder = providerInfo().modelPlaceholder;
    }

    const setup = $('#ai-setup');
    if (setup) setup.hidden = !!key;

    const dataKey = storageGet(K.data, null);

    if (state.tab === 'benefits') {
      const notice = $('#benefit-key-notice');
      if (notice) notice.hidden = !!dataKey;
    }
    const kmaCard = $('#kma-card');
    if (kmaCard) kmaCard.hidden = !dataKey;
    const krCard = $('#kr-air-card');
    if (krCard) krCard.hidden = !dataKey || !(state.settings.airStation || '').trim();
  }

  // ---------------------------------------------------------------- 설정 화면
  function renderSettings() {
    const s = state.settings;
    $('#set-latlon').textContent = s.place.name + ' · ' + Number(s.place.lat).toFixed(4) + ', ' + Number(s.place.lon).toFixed(4);
    $('#th-pm25').value = s.thresholds.pm25;
    $('#th-pm10').value = s.thresholds.pm10;
    $('#th-diurnal').value = s.thresholds.diurnal;
    $('#th-pop').value = s.thresholds.pop;
    $('#th-keywords').value = s.keywords.join(', ');
    $('#air-station').value = s.airStation || '';
    renderModelSelect();
    $('#ai-context').checked = !!s.includeContext;
    if ($('#ai-provider')) $('#ai-provider').value = s.provider;
    if ($('#set-provider')) $('#set-provider').value = s.provider;
    updateKeyStates();

    const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    const label = perm === 'granted' ? '휴대폰 알림: 허용됨' :
      perm === 'denied' ? '휴대폰 알림: 차단됨 (브라우저 설정에서 변경)' :
        perm === 'unsupported' ? '휴대폰 알림: 이 브라우저는 지원하지 않음' : '휴대폰 알림: 아직 허용 안 함';
    $('#notify-state').textContent = label;
    $('#notify-btn').textContent = perm === 'granted' ? '알림 켜짐' : '알림 허용';
    $('#app-version').textContent = '버전 ' + VERSION;
  }

  function saveThresholds() {
    const th = state.settings.thresholds;
    const v25 = num($('#th-pm25').value);
    const v10 = num($('#th-pm10').value);
    const vd = num($('#th-diurnal').value);
    const vp = num($('#th-pop').value);
    if (v25 !== null) th.pm25 = v25;
    if (v10 !== null) th.pm10 = v10;
    if (vd !== null) th.diurnal = vd;
    if (vp !== null) th.pop = vp;
    state.settings.keywords = $('#th-keywords').value.split(',').map(function (k) { return k.trim(); }).filter(Boolean);
    state.settings.airStation = $('#air-station').value.trim();
    saveSettings();
    renderSettings();
    renderAlerts();
    if (state.tab === 'benefits' && state.benefits.loaded) renderBenefits();
    toast('기준을 저장했어요');
  }

  async function placeSearch() {
    const q = $('#set-place-search').value.trim();
    const box = $('#set-place-results');
    box.textContent = '';
    if (!q) { toast('동네 이름을 입력해 주세요'); return; }
    box.appendChild(el('p', 'muted tiny', '찾는 중…'));
    try {
      const results = await searchPlace(q);
      box.textContent = '';
      if (!results.length) {
        box.appendChild(el('p', 'muted tiny', '검색 결과가 없어요. “안양시”처럼 시·군 이름으로 시도해 보세요.'));
        return;
      }
      results.forEach(function (r) {
        const btn = el('button', 'result-item');
        btn.type = 'button';
        const name = r.name + (r.admin2 && r.admin2 !== r.name ? ' · ' + r.admin2 : '');
        btn.appendChild(document.createTextNode(name));
        const sub = [r.admin1, r.country].filter(Boolean).join(' · ');
        btn.appendChild(el('span', 'r-sub', sub + ' · ' + Number(r.latitude).toFixed(3) + ', ' + Number(r.longitude).toFixed(3)));
        btn.addEventListener('click', function () {
          state.settings.place = {
            name: r.name + (r.admin1 ? ' (' + r.admin1 + ')' : ''),
            lat: Number(r.latitude),
            lon: Number(r.longitude)
          };
          saveSettings();
          box.textContent = '';
          $('#set-place-search').value = '';
          renderSettings();
          toast(state.settings.place.name + '(으)로 위치를 바꿨어요');
          refreshHome(false);
        });
        box.appendChild(btn);
      });
    } catch (e) {
      box.textContent = '';
      box.appendChild(el('p', 'muted tiny', '위치 검색에 실패했어요: ' + ((e && e.message) || '네트워크 오류')));
    }
  }

  function useGeo() {
    if (!navigator.geolocation) { toast('이 브라우저는 위치를 지원하지 않아요'); return; }
    toast('현재 위치를 확인하는 중…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      state.settings.place = {
        name: '현재 위치',
        lat: Number(pos.coords.latitude.toFixed(4)),
        lon: Number(pos.coords.longitude.toFixed(4))
      };
      saveSettings();
      renderSettings();
      toast('현재 위치로 설정했어요');
      refreshHome(false);
    }, function () {
      toast('위치 권한을 허용해야 사용할 수 있어요');
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
  }

  async function testOpenAI(btnId, idleText) {
    const key = storageGet(K.openai, null);
    if (!key) { toast('먼저 OpenAI API 키를 저장해 주세요'); return; }
    const btn = $(btnId || '#ai-key-test');
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    try {
      const data = await fetchJSON('https://api.openai.com/v1/models', {
        headers: { 'Authorization': 'Bearer ' + key }
      }, 20000);
      const count = data && Array.isArray(data.data) ? data.data.length : 0;
      toast('연결 성공 · 사용 가능한 OpenAI 모델 ' + count + '개');
    } catch (e) {
      toast('연결 실패: ' + openaiErrorText(e));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = idleText || '연결 테스트'; }
    }
  }

  async function testGemini(btnId, idleText) {
    const key = storageGet(K.gemini, null);
    if (!key) { toast('먼저 Gemini API 키를 저장해 주세요'); return; }
    const btn = $(btnId || '#gemini-test');
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    try {
      const data = await fetchJSON(GEMINI_BASE + '/models?key=' + encodeURIComponent(key), null, 20000);
      const usable = geminiGenerateModels(data);
      const switched = ensureGeminiModel(usable, '연결 성공 · 지금 모델을 쓸 수 없어 {model}로 바꿨어요');
      if (!switched && usable.length) {
        toast('연결 성공 · 쓸 수 있는 Gemini 모델 ' + usable.length + '개 · 지금 모델(' +
          (state.settings.geminiModel || '직접 입력') + ')도 사용 가능');
      } else if (!switched) {
        toast('연결 성공 · 다만 이 키로 쓸 수 있는 모델을 찾지 못했어요');
      }
    } catch (e) {
      toast('연결 실패: ' + geminiErrorText(e));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = idleText || '연결 테스트'; }
    }
  }

  function testActiveKey() {
    if (activeProvider() === 'gemini') testGemini('#ai-key-test', '연결 테스트');
    else testOpenAI('#ai-key-test', '연결 테스트');
  }

  async function requestNotify() {
    if (!('Notification' in window)) { toast('이 브라우저는 알림을 지원하지 않아요'); return; }
    try {
      const perm = await Notification.requestPermission();
      renderSettings();
      toast(perm === 'granted' ? '이제 기준을 넘으면 알려드릴게요' : '알림이 허용되지 않았어요');
      if (perm === 'granted') maybeNotify();
    } catch (e) {
      toast('알림 권한을 요청하지 못했어요');
    }
  }

  async function testNotify() {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      toast('먼저 알림을 허용해 주세요');
      return;
    }
    const ok = await notifyVia('내 삶 대시보드 테스트 알림', {
      body: '이렇게 알려드릴게요. 설정한 기준을 넘으면 자동으로 보내드립니다.',
      icon: 'icons/icon-192.png',
      tag: 'mld-test'
    });
    toast(ok ? '테스트 알림을 보냈어요' : '알림을 표시하지 못했어요');
  }

  // ---------------------------------------------------------------- 탭
  function showTab(name) {
    const target = name || 'home';
    state.tab = target;
    $$('.view').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== target; });
    $$('.tab').forEach(function (t) { t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === target)); });
    window.scrollTo(0, 0);
    try { history.replaceState(null, '', '#' + target); } catch (e) { /* 무시 */ }

    if (target === 'home') {
      if (!state.weather) refreshHome(false);
      else renderAlerts();
    } else if (target === 'news') {
      if (!state.news.items.length) loadNews();
    } else if (target === 'benefits') {
      if (!state.benefits.loaded) loadBenefits();
      else updateKeyStates();
    } else if (target === 'assistant') {
      renderChat();
      updateKeyStates();
    } else if (target === 'settings') {
      renderSettings();
    }
  }

  // ---------------------------------------------------------------- 이벤트
  function bindEvents() {
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () { showTab(t.getAttribute('data-tab')); });
    });

    $('#btn-refresh').addEventListener('click', function () {
      const tab = state.tab;
      if (tab === 'news') loadNews().then(function () { toast('뉴스를 새로 불러왔어요'); });
      else if (tab === 'benefits') loadBenefits();
      else refreshHome(true);
    });

    $('#btn-alerts').addEventListener('click', function () {
      showTab('home');
      const list = $('#home-alert-list');
      if (list) list.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    $('#go-settings').addEventListener('click', function () { showTab('settings'); });
    $('#w-refresh').addEventListener('click', function () { refreshHome(true); });
    $('#news-refresh').addEventListener('click', function () { loadNews(); });

    // 지원사업
    $('#benefit-search').addEventListener('click', function () {
      state.benefits.keyword = $('#benefit-q').value;
      loadBenefits();
    });
    $('#benefit-q').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        state.benefits.keyword = $('#benefit-q').value;
        loadBenefits();
      }
    });
    $('#benefit-more').addEventListener('click', function () { loadBenefits({ more: true }); });
    $('#benefit-keyword-only').addEventListener('change', function () { renderBenefits(); });
    $$('[data-goto]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        showTab(a.getAttribute('data-goto'));
      });
    });

    // AI
    $('#ai-summary-copy').addEventListener('click', copyDashboardSummary);
    $('#ai-provider').addEventListener('change', function () { setProvider(this.value); });
    $('#set-provider').addEventListener('change', function () { setProvider(this.value); });
    $('#ai-key-save').addEventListener('click', function () {
      const v = $('#ai-key-input').value.trim();
      if (!v) { toast('키를 입력해 주세요'); return; }
      const provider = activeProvider();
      storageSet(providerKeyName(provider), v);
      $('#ai-key-input').value = '';
      updateKeyStates();
      toast((provider === 'gemini' ? 'Gemini' : 'OpenAI') + ' 키를 저장했어요 (이 브라우저에만)');
    });
    $('#ai-key-del').addEventListener('click', function () {
      const provider = activeProvider();
      storageDel(providerKeyName(provider));
      updateKeyStates();
      toast((provider === 'gemini' ? 'Gemini' : 'OpenAI') + ' 키를 삭제했어요');
    });
    $('#ai-key-test').addEventListener('click', testActiveKey);
    $('#ai-clear').addEventListener('click', function () {
      state.chat = [];
      persistChat();
      renderChat();
      toast('대화를 지웠어요');
    });
    $('#ai-model').addEventListener('change', function () {
      const v = $('#ai-model').value;
      if (v === '__custom') {
        $('#ai-model-custom-wrap').hidden = false;
        $('#ai-model-custom').focus();
      } else {
        $('#ai-model-custom-wrap').hidden = true;
        saveModel(v);
        if (activeProvider() === 'gemini' && GEMINI_LEGACY_MODELS.indexOf(v) !== -1) {
          toast(v + '는 새 Gemini 키에서 안 열릴 수 있어요. ' + GEMINI_PREFERRED + '를 권해요');
        }
      }
    });
    $('#ai-model-custom').addEventListener('change', function () {
      const v = $('#ai-model-custom').value.trim();
      if (v) saveModel(v);
    });
    $('#ai-context').addEventListener('change', function () {
      state.settings.includeContext = $('#ai-context').checked;
      saveSettings();
    });
    $('#ai-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const input = $('#ai-input');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      input.style.height = 'auto';
      sendChat(text);
    });
    $('#ai-input').addEventListener('input', function () {
      this.style.height = 'auto';
      this.style.height = Math.min(120, this.scrollHeight) + 'px';
    });
    $('#ai-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        $('#ai-form').dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });

    // 설정 · 키
    $('#openai-save').addEventListener('click', function () {
      const v = $('#openai-input').value.trim();
      if (!v) { toast('키를 입력해 주세요'); return; }
      storageSet(K.openai, v);
      $('#openai-input').value = '';
      updateKeyStates();
      toast('OpenAI 키를 저장했어요');
    });
    $('#openai-del').addEventListener('click', function () {
      storageDel(K.openai);
      updateKeyStates();
      toast('OpenAI 키를 삭제했어요');
    });
    $('#gemini-save').addEventListener('click', function () {
      const v = $('#gemini-input').value.trim();
      if (!v) { toast('키를 입력해 주세요'); return; }
      storageSet(K.gemini, v);
      $('#gemini-input').value = '';
      updateKeyStates();
      toast('Gemini 키를 저장했어요 (이 브라우저에만)');
    });
    $('#gemini-del').addEventListener('click', function () {
      storageDel(K.gemini);
      updateKeyStates();
      toast('Gemini 키를 삭제했어요');
    });
    $('#gemini-test').addEventListener('click', function () { testGemini('#gemini-test', '연결 테스트'); });
    $('#openai-test').addEventListener('click', function () { testOpenAI('#openai-test', '연결 테스트'); });
    $('#datakey-save').addEventListener('click', function () {
      const v = $('#datakey-input').value.trim();
      if (!v) { toast('인증키를 입력해 주세요'); return; }
      storageSet(K.data, v);
      $('#datakey-input').value = '';
      updateKeyStates();
      toast('data.go.kr 인증키를 저장했어요');
      loadKMA();
      loadKrAir();
      if (state.benefits.loaded) loadBenefits();
    });
    $('#datakey-del').addEventListener('click', function () {
      storageDel(K.data);
      updateKeyStates();
      state.benefits.loaded = false;
      state.benefits.sample = true;
      $('#benefit-key-notice').hidden = false;
      renderBenefits();
      toast('data.go.kr 인증키를 삭제했어요');
    });
    $('#air-station').addEventListener('change', function () {
      state.settings.airStation = this.value.trim();
      saveSettings();
      loadKrAir();
    });

    $('#set-place-find').addEventListener('click', placeSearch);
    $('#set-place-search').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); placeSearch(); }
    });
    $('#set-geo').addEventListener('click', useGeo);
    $('#th-save').addEventListener('click', saveThresholds);
    $('#notify-btn').addEventListener('click', requestNotify);
    $('#notify-test').addEventListener('click', testNotify);

    $('#install-btn').addEventListener('click', async function () {
      if (!state.deferredPrompt) { toast('이미 설치됐거나 이 브라우저는 지원하지 않아요'); return; }
      state.deferredPrompt.prompt();
      const choice = await state.deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') toast('홈 화면에 추가했어요');
      state.deferredPrompt = null;
      $('#install-btn').hidden = true;
    });

    $('#reset-all').addEventListener('click', function () {
      if (!confirm('저장된 키·설정·캐시를 이 브라우저에서 모두 지웁니다. 계속할까요?')) return;
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.indexOf('mld:') === 0 || k.indexOf('mld.') === 0)) keys.push(k);
      }
      keys.forEach(function (k) { storageDel(k); });
      toast('저장된 데이터를 지웠어요');
      setTimeout(function () { location.reload(); }, 600);
    });

    window.addEventListener('online', function () { $('#offline-bar').hidden = true; });
    window.addEventListener('offline', function () { $('#offline-bar').hidden = false; });
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.deferredPrompt = e;
      $('#install-btn').hidden = false;
      $('#install-status').textContent = '설치 버튼을 누르면 홈 화면에 추가됩니다.';
    });
    window.addEventListener('appinstalled', function () {
      toast('앱을 설치했어요');
      $('#install-btn').hidden = true;
    });
    window.addEventListener('scroll', function () {
      const bar = document.querySelector('.topbar');
      if (!bar) return;
      if (window.scrollY > 4) bar.classList.add('scrolled');
      else bar.classList.remove('scrolled');
    }, { passive: true });
  }

  // ---------------------------------------------------------------- PWA
  function registerSW() {
    if (!('serviceWorker' in navigator)) {
      $('#sw-state').textContent = '오프라인 캐시: 이 브라우저는 지원하지 않음';
      return;
    }
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      $('#sw-state').textContent = '오프라인 캐시: 켜짐 (앱 실행에 필요한 파일을 저장)';
      reg.addEventListener('updatefound', function () {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            toast('새 버전이 준비됐어요. 앱을 다시 열면 적용됩니다');
          }
        });
      });
    }).catch(function () {
      $('#sw-state').textContent = '오프라인 캐시: 등록 실패 (HTTPS에서만 동작)';
    });
  }

  // ---------------------------------------------------------------- 시작
  function init() {
    state.settings = loadSettings();
    const topicIds = NEWS_TOPICS.map(function (t) { return t.id; });
    const savedTopic = storageGet(K.topic, 'main');
    state.news.topic = topicIds.indexOf(savedTopic) !== -1 ? savedTopic : 'main';
    const savedChat = storageGet(K.chat, []);
    state.chat = Array.isArray(savedChat) ? savedChat.filter(function (m) {
      return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
    }) : [];

    renderNewsTopics();
    renderQuickChips();
    renderChat();
    bindEvents();
    renderSettings();
    updateKeyStates();
    if (geminiMovedFrom) {
      toast('Gemini 모델을 ' + state.settings.geminiModel + '로 바꿨어요 (' + geminiMovedFrom + '는 새 키에서 쓸 수 없어요)');
    }

    const hash = (location.hash || '').replace('#', '');
    const allowed = ['home', 'news', 'benefits', 'assistant', 'settings'];
    showTab(allowed.indexOf(hash) !== -1 ? hash : 'home');

    if (!navigator.onLine) $('#offline-bar').hidden = false;
    registerSW();
    refreshHome(false);

    // 뉴스는 첫 화면에서 미리 받아 두면 비서 답변이 풍부해집니다.
    setTimeout(function () { if (!state.news.items.length) loadNews(); }, 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
