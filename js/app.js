import { MOOD_COLLECTIONS } from './places-atlas.js';
import { POPULAR_CITIES, extractCityFromPrompt } from './city-atlas.js';
import { searchBuiltInVibeAI, searchWithGeminiAI } from './vibe-ai.js';
import {
  detectUserLocation,
  geocodeCityName,
  searchBuiltInCityVibeAI,
  haversineKm,
  formatDistanceLabel
} from './city-discovery.js';
import { hydrateBatchScreenshots } from './media-fetcher.js';
import {
  THEME_PRESETS,
  getPresetById,
  loadSavedThemeState,
  saveThemeState,
  applyThemeTokens,
  loadUserThemes,
  saveUserTheme,
  deleteUserTheme,
  generateRandomThemeTokens,
  encodeThemeCode,
  decodeThemeCode
} from './theme-manager.js';
import { load2GisConfig, save2GisConfig } from './dgis-service.js';

const STORAGE_SAVED_KEY = 'gorizont_saved_places_v1';
const STORAGE_AI_CONFIG_KEY = 'gorizont_ai_config_v1';
const STORAGE_HISTORY_KEY = 'gorizont_search_history_v1';

const SURPRISE_VIBES = [
  { city: 'Дагестан', prompt: 'водопады, каньоны и горные панорамы в Дагестане' },
  { city: 'Карелия', prompt: 'мраморный каньон, озёра и сосновые шхеры в Карелии' },
  { city: 'Дербент', prompt: 'древняя крепость и закат над Каспием в Дербенте' },
  { city: 'Владивосток', prompt: 'маяк у моря, мосты и скалистые утёсы во Владивостоке' },
  { city: 'Калининград', prompt: 'старые виллы, сосны и дюны Балтики в Калининграде' },
  { city: 'Алтай', prompt: 'бирюзовые горные озёра и перевалы на Алтае' },
  { city: 'Казань', prompt: 'вечерняя набережная и старая слобода в Казани' },
  { city: 'Пятигорск', prompt: 'смотровые площадки и зелёные парки в Пятигорске' },
  { city: 'Байкал', prompt: 'чистая вода, скалы и тишина на Байкале' },
  { city: 'Краснодар', prompt: 'современные парки и зелёные аллеи в Краснодаре' },
  { city: 'Йошкар-Ола', prompt: 'сказочная архитектура и набережная в Йошкар-Оле' },
  { city: 'Сочи', prompt: 'пальмовые парки, горы и Чёрное море в Сочи' }
];

const DEFAULT_CITY = 'Санкт-Петербург';
const DEFAULT_CITY_PROMPT = 'тихие каналы, старые улочки и уютные набережные у воды';
const DEFAULT_WORLD_PROMPT = 'туманные скалы у холодного океана, тишина и ощущение края света';

const CITY_EXAMPLE_PROMPTS = [
  { label: 'вид на море в Махачкале', prompt: 'красивые места с видом на море в Махачкале' },
  { label: 'водопады и каньоны Дагестана', prompt: 'водопады и каньоны в Дагестане' },
  { label: 'парки Краснодара', prompt: 'красивые парки и зелёные аллеи в Краснодаре' },
  { label: 'парки в Буйнакске', prompt: 'красивые парки и сады в Буйнакске' }
];

const WORLD_EXAMPLE_PROMPTS = [
  { label: 'туманные скалы у океана', prompt: 'туманные скалы у холодного океана, тишина и ощущение края света' },
  { label: 'дождливый Киото вечером', prompt: 'вечерний Киото после дождя, тёплые бумажные фонари и узкие каменные переулки' },
  { label: 'изумрудное озеро в Альпах', prompt: 'изумрудное горное озеро на рассвете, отражение заснеженных вершин и чистый воздух' },
  { label: 'розовый закат в пустыне', prompt: 'розовый закат в пустыне, красные скалы, мягкие дюны и ощущение другой планеты' }
];

const state = {
  scope: 'city',
  cityQuery: DEFAULT_CITY,
  cityContext: null,
  userCoords: null,
  prompt: DEFAULT_CITY_PROMPT,
  shotLimit: 'all',
  region: 'all',
  results: null,
  visibleCount: 5,
  batchMediaState: null,
  mediaByPlaceId: new Map(),
  savedPlaces: loadSavedPlaces(),
  searchHistory: loadSearchHistory(),
  aiConfig: loadAIConfig(),
  dgisConfig: load2GisConfig(),
  theme: loadSavedThemeState(),
  themeFilter: 'all',
  lightboxContext: null,
  isSearching: false,
  activeSearchToken: 0,
  lastSurpriseIdx: -1,
  toastTimer: null
};

const els = {
  header: document.getElementById('site-header'),
  scrollProgressBar: document.getElementById('scroll-progress-bar'),
  hero: document.getElementById('vibe-search'),
  heroImage: document.getElementById('hero-image'),
  form: document.getElementById('vibe-form'),
  composerLoadingBar: document.getElementById('composer-loading-bar'),
  input: document.getElementById('vibe-input'),
  scopeRadios: document.querySelectorAll('input[name="search-scope"]'),
  cityControls: document.getElementById('city-controls'),
  worldControls: document.getElementById('world-controls'),
  cityInput: document.getElementById('city-input'),
  citiesDatalist: document.getElementById('popular-cities-list'),
  geoLocateBtn: document.getElementById('geo-locate-btn'),
  geoBtnLabel: document.getElementById('geo-btn-label'),
  geoStatusText: document.getElementById('geo-status-text'),
  regionSelect: document.getElementById('region-select'),
  submitBtn: document.getElementById('search-submit-btn'),
  shotRadios: document.querySelectorAll('input[name="shot-count"]'),
  vibePrompts: document.getElementById('vibe-prompts'),
  recentSearches: document.getElementById('recent-searches'),
  resultsSection: document.getElementById('results'),
  resultsHeading: document.getElementById('results-heading'),
  resultsSummary: document.getElementById('results-summary'),
  engineNotice: document.getElementById('engine-notice'),
  resultsFeed: document.getElementById('results-feed'),
  loadMoreWrap: document.getElementById('load-more-wrap'),
  loadMoreBtn: document.getElementById('load-more-btn'),
  collectionsGrid: document.getElementById('collections-grid'),
  savedCount: document.getElementById('saved-count'),
  openThemeBtn: document.getElementById('open-theme-btn'),
  footerThemeBtn: document.getElementById('footer-theme-btn'),
  themeDrawer: document.getElementById('theme-drawer'),
  themePresetGrid: document.getElementById('theme-preset-grid'),
  themeFilterRadios: document.querySelectorAll('input[name="theme-filter"]'),
  themeRandomBtn: document.getElementById('theme-random-btn'),
  themeExportBtn: document.getElementById('theme-export-btn'),
  themeImportBtn: document.getElementById('theme-import-btn'),
  themeResetBtn: document.getElementById('theme-reset-btn'),
  saveThemeForm: document.getElementById('save-theme-form'),
  customThemeNameInput: document.getElementById('custom-theme-name'),
  fontPairingRadios: document.querySelectorAll('input[name="font-pairing"]'),
  colorInputs: document.querySelectorAll('.color-input[data-token]'),
  rangeHeroScrim: document.getElementById('range-hero-scrim'),
  valHeroScrim: document.getElementById('val-hero-scrim'),
  rangeRadiusMd: document.getElementById('range-radius-md'),
  valRadiusMd: document.getElementById('val-radius-md'),
  rangeShadowStrength: document.getElementById('range-shadow-strength'),
  valShadowStrength: document.getElementById('val-shadow-strength'),
  openSavedBtn: document.getElementById('open-saved-btn'),
  openAiBtn: document.getElementById('open-ai-btn'),
  footerAiBtn: document.getElementById('footer-ai-btn'),
  savedDrawer: document.getElementById('saved-drawer'),
  savedList: document.getElementById('saved-list'),
  aiDrawer: document.getElementById('ai-drawer'),
  aiForm: document.getElementById('ai-settings-form'),
  dgisEnabledToggle: document.getElementById('dgis-enabled-toggle'),
  dgisKeyInput: document.getElementById('dgis-key-input'),
  engineRadios: document.querySelectorAll('input[name="ai-engine"]'),
  geminiKeyInput: document.getElementById('gemini-key-input'),
  geminiKeyGroup: document.getElementById('gemini-key-group'),
  settingsFeedback: document.getElementById('settings-feedback'),
  lightbox: document.getElementById('lightbox'),
  lightboxTitle: document.getElementById('lightbox-title'),
  lightboxMeta: document.getElementById('lightbox-meta'),
  lightboxMediaWrap: document.getElementById('lightbox-media-wrap'),
  lightboxImg: document.getElementById('lightbox-img'),
  lightboxThumbs: document.getElementById('lightbox-thumbs'),
  lightboxCaption: document.getElementById('lightbox-caption'),
  lightboxMapsLink: document.getElementById('lightbox-maps-link'),
  lightboxDgisLink: document.getElementById('lightbox-dgis-link'),
  lightboxSourceLink: document.getElementById('lightbox-source-link'),
  lightboxNav: document.getElementById('lightbox-nav'),
  lightboxPrev: document.getElementById('lightbox-prev'),
  lightboxNext: document.getElementById('lightbox-next'),
  lightboxCounter: document.getElementById('lightbox-counter'),
  lightboxClose: document.getElementById('lightbox-close'),
  backToTopBtn: document.getElementById('back-to-top-btn'),
  appToast: document.getElementById('app-toast')
};

function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function persistSearchHistory() {
  try {
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(state.searchHistory.slice(0, 5)));
  } catch {
    // Ignore storage errors
  }
}

function pushSearchHistory(scope, city, prompt) {
  const cleanPrompt = String(prompt || '').trim();
  const cleanCity = String(city || '').trim();
  if (!cleanPrompt) return;
  const key = `${scope}|${cleanCity.toLowerCase()}|${cleanPrompt.toLowerCase()}`;
  state.searchHistory = state.searchHistory.filter(
    (h) => `${h.scope}|${String(h.city || '').toLowerCase()}|${h.prompt.toLowerCase()}` !== key
  );
  state.searchHistory.unshift({ scope, city: cleanCity, prompt: cleanPrompt });
  state.searchHistory = state.searchHistory.slice(0, 5);
  persistSearchHistory();
  renderRecentSearches();
}

function renderRecentSearches() {
  if (!els.recentSearches) return;
  if (!state.searchHistory.length) {
    els.recentSearches.hidden = true;
    return;
  }

  const frag = document.createDocumentFragment();
  const label = document.createElement('span');
  label.textContent = 'Недавние: ';
  frag.appendChild(label);

  state.searchHistory.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prompt-link';
    const shortPrompt = item.prompt.length > 34 ? `${item.prompt.slice(0, 34).trim()}...` : item.prompt;
    btn.textContent = item.scope === 'city' && item.city && !shortPrompt.toLowerCase().includes(item.city.toLowerCase().slice(0, 4))
      ? `${item.city}: ${shortPrompt}`
      : shortPrompt;
    btn.addEventListener('click', () => {
      state.scope = item.scope === 'world' ? 'world' : 'city';
      if (item.scope === 'city' && item.city) {
        els.cityInput.value = item.city;
      }
      els.input.value = item.prompt;
      syncScopeUI({ triggerSearch: false });
      runDiscovery(item.prompt, { scrollToResults: true });
    });
    frag.appendChild(btn);
    if (idx < state.searchHistory.length - 1) {
      frag.appendChild(document.createTextNode(', '));
    }
  });

  frag.appendChild(document.createTextNode(' · '));
  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'prompt-link';
  clearBtn.textContent = 'очистить';
  clearBtn.addEventListener('click', () => {
    state.searchHistory = [];
    persistSearchHistory();
    renderRecentSearches();
  });
  frag.appendChild(clearBtn);

  els.recentSearches.replaceChildren(frag);
  els.recentSearches.hidden = false;
}

function syncUrlQuery(scope, city, prompt) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('scope', scope);
    if (scope === 'city' && city) {
      url.searchParams.set('city', city);
    } else {
      url.searchParams.delete('city');
    }
    if (prompt) {
      url.searchParams.set('q', prompt);
    } else {
      url.searchParams.delete('q');
    }
    window.history.replaceState(null, '', url.toString());
  } catch {
    // Ignore history API errors
  }
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}

function loadSavedPlaces() {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedPlaces() {
  try {
    localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(state.savedPlaces));
  } catch {
    // Ignore quota errors
  }
}

function loadAIConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_AI_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      engine: parsed.engine === 'gemini' ? 'gemini' : 'builtin',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : ''
    };
  } catch {
    return { engine: 'builtin', apiKey: '' };
  }
}

function persistAIConfig() {
  try {
    localStorage.setItem(STORAGE_AI_CONFIG_KEY, JSON.stringify(state.aiConfig));
  } catch {
    // Ignore quota errors
  }
}

function formatCoords(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return '';
  }
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

function buildMapsUrl(place) {
  const hasExactCoords =
    place.hasExactSpotCoords !== false &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng) &&
    (place.lat !== 0 || place.lng !== 0);

  if (state.userCoords && hasExactCoords && place.isUserGps) {
    return `https://www.google.com/maps/dir/?api=1&origin=${state.userCoords.lat},${state.userCoords.lng}&destination=${place.lat},${place.lng}`;
  }
  if (hasExactCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`;
  }
  const query = place.cityName ? `${place.name}, ${place.cityName}` : place.name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function isPlaceSaved(placeId) {
  return state.savedPlaces.some((item) => item.id === placeId);
}

function updateSavedCountUI() {
  els.savedCount.textContent = `(${state.savedPlaces.length})`;
}

function setGeoStatus(message, isError = false) {
  els.geoStatusText.textContent = message || '';
  els.geoStatusText.classList.toggle('is-error', Boolean(isError));
}

function showToast(message) {
  if (!els.appToast || !message) return;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  els.appToast.textContent = message;
  els.appToast.hidden = false;
  window.requestAnimationFrame(() => {
    els.appToast.classList.add('is-shown');
  });
  state.toastTimer = setTimeout(() => {
    els.appToast.classList.remove('is-shown');
    setTimeout(() => {
      if (!els.appToast.classList.contains('is-shown')) {
        els.appToast.hidden = true;
      }
    }, 240);
  }, 2400);
}

/* ==========================================================================
   Theme Studio Logic (16 Curated Themes + Unlimited User Themes + Randomizer)
   ========================================================================== */

function syncThemeControlsUI() {
  const tokens = state.theme.tokens;

  els.themePresetGrid.querySelectorAll('.preset-option').forEach((btn) => {
    const isMatch = !state.theme.isCustom && btn.dataset.presetId === state.theme.presetId;
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-checked', String(isMatch));
  });

  for (const radio of els.fontPairingRadios) {
    radio.checked = radio.value === (tokens.fontPairing || 'unbounded');
  }

  const hexIdByToken = {
    bgPage: 'hex-bg-page',
    bgSurface: 'hex-bg-surface',
    bgSubtle: 'hex-bg-subtle',
    textPrimary: 'hex-text-primary',
    textMuted: 'hex-text-muted',
    accent: 'hex-accent',
    bgHeroInk: 'hex-bg-hero-ink'
  };

  for (const input of els.colorInputs) {
    const tokenName = input.dataset.token;
    const value = tokens[tokenName] || '#000000';
    input.value = value;
    const hexEl = document.getElementById(hexIdByToken[tokenName]);
    if (hexEl) hexEl.textContent = value.toUpperCase();
  }

  const scrimPct = Math.round(Number(tokens.heroScrim) * 100);
  els.rangeHeroScrim.value = String(scrimPct);
  els.valHeroScrim.textContent = `${scrimPct}%`;

  const radiusVal = Math.round(Number(tokens.radiusMd) || 0);
  els.rangeRadiusMd.value = String(radiusVal);
  els.valRadiusMd.textContent = `${radiusVal} px`;

  const shadowVal = Math.round(Number(tokens.shadowStrength ?? 60));
  if (els.rangeShadowStrength) {
    els.rangeShadowStrength.value = String(shadowVal);
    els.valShadowStrength.textContent = `${shadowVal}%`;
  }
}

function renderThemePresets() {
  const userThemes = loadUserThemes();
  let list = [];
  if (state.themeFilter === 'user') {
    list = userThemes;
  } else if (state.themeFilter === 'light') {
    list = [...userThemes.filter((t) => t.mode === 'light'), ...THEME_PRESETS.filter((t) => t.mode === 'light')];
  } else if (state.themeFilter === 'dark') {
    list = [...userThemes.filter((t) => t.mode === 'dark'), ...THEME_PRESETS.filter((t) => t.mode === 'dark')];
  } else {
    list = [...userThemes, ...THEME_PRESETS];
  }

  const frag = document.createDocumentFragment();
  if (list.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'preset-empty';
    empty.textContent = 'Пока нет сохранённых тем. Настройте цвета ниже и нажмите «Сохранить».';
    frag.appendChild(empty);
    els.themePresetGrid.replaceChildren(frag);
    return;
  }

  for (const preset of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'radio';
    btn.className = 'preset-option';
    btn.dataset.presetId = preset.id;
    btn.title = preset.description || preset.name;
    btn.innerHTML = `
      <span class="preset-swatches" aria-hidden="true">
        <span class="preset-swatch" style="background-color: ${preset.tokens.bgPage};"></span>
        <span class="preset-swatch" style="background-color: ${preset.tokens.bgSurface};"></span>
        <span class="preset-swatch" style="background-color: ${preset.tokens.textPrimary};"></span>
        <span class="preset-swatch" style="background-color: ${preset.tokens.accent};"></span>
      </span>
      <span class="preset-name">${preset.name}</span>
    `;

    if (preset.isUserTheme) {
      const delBtn = document.createElement('span');
      delBtn.className = 'preset-delete-btn';
      delBtn.setAttribute('role', 'button');
      delBtn.setAttribute('aria-label', `Удалить тему ${preset.name}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        deleteUserTheme(preset.id);
        renderThemePresets();
        syncThemeControlsUI();
        showToast(`Тема «${preset.name}» удалена`);
      });
      btn.appendChild(delBtn);
    }

    btn.addEventListener('click', () => {
      state.theme = {
        presetId: preset.id,
        isCustom: false,
        tokens: { ...THEME_PRESETS[0].tokens, ...preset.tokens }
      };
      applyThemeTokens(state.theme.tokens);
      saveThemeState(state.theme);
      syncThemeControlsUI();
      showToast(`Тема «${preset.name}» применена`);
    });
    frag.appendChild(btn);
  }
  els.themePresetGrid.replaceChildren(frag);
  syncThemeControlsUI();
}

function bindThemeEvents() {
  for (const radio of els.themeFilterRadios) {
    radio.addEventListener('change', (event) => {
      state.themeFilter = event.target.value;
      renderThemePresets();
    });
  }

  for (const radio of els.fontPairingRadios) {
    radio.addEventListener('change', (event) => {
      state.theme.isCustom = true;
      state.theme.tokens.fontPairing = event.target.value;
      applyThemeTokens(state.theme.tokens);
      saveThemeState(state.theme);
      syncThemeControlsUI();
    });
  }

  for (const input of els.colorInputs) {
    input.addEventListener('input', (event) => {
      const tokenName = input.dataset.token;
      state.theme.isCustom = true;
      state.theme.tokens[tokenName] = event.target.value;
      applyThemeTokens(state.theme.tokens);
      saveThemeState(state.theme);
      syncThemeControlsUI();
    });
  }

  els.rangeHeroScrim.addEventListener('input', (event) => {
    state.theme.isCustom = true;
    state.theme.tokens.heroScrim = Number(event.target.value) / 100;
    applyThemeTokens(state.theme.tokens);
    saveThemeState(state.theme);
    syncThemeControlsUI();
  });

  els.rangeRadiusMd.addEventListener('input', (event) => {
    state.theme.isCustom = true;
    state.theme.tokens.radiusMd = Number(event.target.value);
    applyThemeTokens(state.theme.tokens);
    saveThemeState(state.theme);
    syncThemeControlsUI();
  });

  if (els.rangeShadowStrength) {
    els.rangeShadowStrength.addEventListener('input', (event) => {
      state.theme.isCustom = true;
      state.theme.tokens.shadowStrength = Number(event.target.value);
      applyThemeTokens(state.theme.tokens);
      saveThemeState(state.theme);
      syncThemeControlsUI();
    });
  }

  if (els.themeRandomBtn) {
    els.themeRandomBtn.addEventListener('click', () => {
      const preferDark = state.themeFilter === 'dark' ? true : (state.themeFilter === 'light' ? false : Math.random() > 0.48);
      state.theme = {
        presetId: state.theme.presetId,
        isCustom: true,
        tokens: generateRandomThemeTokens(preferDark)
      };
      applyThemeTokens(state.theme.tokens);
      saveThemeState(state.theme);
      syncThemeControlsUI();
      showToast('Собрана новая случайная палитра');
    });
  }

  if (els.saveThemeForm) {
    els.saveThemeForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const rawName = els.customThemeNameInput.value.trim();
      const name = rawName || `Моя тема ${loadUserThemes().length + 1}`;
      const saved = saveUserTheme(name, state.theme.tokens);
      state.theme = {
        presetId: saved.id,
        isCustom: false,
        tokens: { ...saved.tokens }
      };
      saveThemeState(state.theme);
      els.customThemeNameInput.value = '';
      renderThemePresets();
      syncThemeControlsUI();
      showToast(`Тема «${saved.name}» сохранена`);
    });
  }

  if (els.themeExportBtn) {
    els.themeExportBtn.addEventListener('click', async () => {
      const code = encodeThemeCode(state.theme.tokens);
      if (!code) return;
      try {
        await copyTextToClipboard(code);
        showToast('Код темы скопирован в буфер обмена');
      } catch {
        window.prompt('Скопируйте код темы:', code);
      }
    });
  }

  if (els.themeImportBtn) {
    els.themeImportBtn.addEventListener('click', () => {
      const raw = window.prompt('Вставьте код темы для импорта:');
      if (!raw) return;
      const decoded = decodeThemeCode(raw);
      if (!decoded) {
        showToast('Некорректный код темы');
        return;
      }
      state.theme = {
        presetId: state.theme.presetId,
        isCustom: true,
        tokens: decoded
      };
      applyThemeTokens(state.theme.tokens);
      saveThemeState(state.theme);
      syncThemeControlsUI();
      showToast('Кастомная тема импортирована');
    });
  }

  els.themeResetBtn.addEventListener('click', () => {
    const base = getPresetById(state.theme.presetId);
    state.theme = {
      presetId: base.id,
      isCustom: false,
      tokens: { ...THEME_PRESETS[0].tokens, ...base.tokens }
    };
    applyThemeTokens(state.theme.tokens);
    saveThemeState(state.theme);
    syncThemeControlsUI();
    showToast('Настройки темы сброшены');
  });
}

/* ==========================================================================
   Core UI & Discovery Logic
   ========================================================================== */

function syncAIConfigFormUI() {
  if (els.dgisEnabledToggle) {
    els.dgisEnabledToggle.checked = state.dgisConfig.enabled;
  }
  if (els.dgisKeyInput) {
    els.dgisKeyInput.value = state.dgisConfig.apiKey;
  }
  for (const radio of els.engineRadios) {
    radio.checked = radio.value === state.aiConfig.engine;
  }
  els.geminiKeyInput.value = state.aiConfig.apiKey;
  els.geminiKeyGroup.style.opacity = state.aiConfig.engine === 'gemini' ? '1' : '0.68';
}

function initHeaderScrollBehavior() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ticking = false;

  const updateOnScroll = () => {
    ticking = false;
    const scrollY = window.scrollY || 0;
    const heroRect = els.hero.getBoundingClientRect();
    els.header.classList.toggle('is-scrolled', heroRect.bottom <= 140 || scrollY > 180);

    // Smooth scroll progress bar along scrolled header
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.max(0, Math.min(1, scrollY / maxScroll));
    if (els.scrollProgressBar) {
      els.scrollProgressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    // Back-to-top floating button
    if (els.backToTopBtn) {
      const showTop = scrollY > 560;
      if (showTop) {
        els.backToTopBtn.hidden = false;
        window.requestAnimationFrame(() => els.backToTopBtn.classList.add('is-visible'));
      } else {
        els.backToTopBtn.classList.remove('is-visible');
      }
    }

    // Subtle GPU parallax on the real hero landscape photo
    if (!reducedMotion && els.heroImage && heroRect.bottom > 0) {
      const shift = Math.min(130, scrollY * 0.22);
      els.heroImage.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0) scale(1.06)`;
    }
  };

  const requestUpdate = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateOnScroll);
    }
  };

  updateOnScroll();
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });

  if (els.backToTopBtn) {
    els.backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    });
  }
}

function observeResultSpreadsReveal() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spreads = els.resultsFeed.querySelectorAll('.place-spread');
  if (reducedMotion || !('IntersectionObserver' in window) || spreads.length <= 1) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('reveal-pending');
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.05, rootMargin: '0px 0px -24px 0px' }
  );

  spreads.forEach((spread, idx) => {
    if (idx === 0) return; // Keep top spread immediately visible
    spread.classList.add('reveal-pending');
    observer.observe(spread);
  });
}

function initCollectionRevealObserver() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = els.collectionsGrid.querySelectorAll('.collection-item');
  if (reducedMotion || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('reveal-pending');
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
  );

  items.forEach((item, idx) => {
    item.style.transitionDelay = `${(idx % 3) * 65}ms`;
    item.classList.add('reveal-pending');
    observer.observe(item);
  });
}

function populateCitiesDatalist() {
  const frag = document.createDocumentFragment();
  for (const city of POPULAR_CITIES) {
    const opt = document.createElement('option');
    opt.value = city;
    frag.appendChild(opt);
  }
  els.citiesDatalist.replaceChildren(frag);
}

function renderExamplePrompts() {
  const examples = state.scope === 'city' ? CITY_EXAMPLE_PROMPTS : WORLD_EXAMPLE_PROMPTS;
  const frag = document.createDocumentFragment();

  const prefix = document.createElement('span');
  prefix.textContent = state.scope === 'city' ? 'Попробуй вайб: ' : 'Попробуй: ';
  frag.appendChild(prefix);

  examples.forEach((item, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prompt-link';
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      els.input.value = item.prompt;
      runDiscovery(item.prompt, { scrollToResults: true });
    });
    frag.appendChild(btn);
    if (index < examples.length - 1) {
      frag.appendChild(document.createTextNode(', '));
    }
  });

  if (state.scope === 'city') {
    frag.appendChild(document.createTextNode(' · '));
    const surpriseBtn = document.createElement('button');
    surpriseBtn.type = 'button';
    surpriseBtn.className = 'prompt-link';
    surpriseBtn.textContent = 'случайный вайб';
    surpriseBtn.addEventListener('click', () => {
      let nextIdx = Math.floor(Math.random() * SURPRISE_VIBES.length);
      if (nextIdx === state.lastSurpriseIdx) {
        nextIdx = (nextIdx + 1) % SURPRISE_VIBES.length;
      }
      state.lastSurpriseIdx = nextIdx;
      const pick = SURPRISE_VIBES[nextIdx];
      els.cityInput.value = pick.city;
      els.input.value = pick.prompt;
      showToast(`Идея маршрута: ${pick.city}`);
      runDiscovery(pick.prompt, { scrollToResults: true });
    });
    frag.appendChild(surpriseBtn);
  }

  els.vibePrompts.replaceChildren(frag);
}

function syncScopeUI({ triggerSearch = false } = {}) {
  const isCity = state.scope === 'city';
  els.cityControls.hidden = !isCity;
  els.worldControls.hidden = isCity;

  for (const radio of els.scopeRadios) {
    radio.checked = radio.value === state.scope;
  }

  els.input.placeholder = isCity
    ? 'Например: красивые места с видом на море в Махачкале, Тарки, тихий парк у воды или старые улочки'
    : 'Например: туманные скалы у холодного океана, где почти нет людей, пахнет дождём и хочется просто молчать';

  renderExamplePrompts();

  if (triggerSearch) {
    const currentText = els.input.value.trim();
    if (!currentText || currentText === DEFAULT_CITY_PROMPT || currentText === DEFAULT_WORLD_PROMPT) {
      const nextDefault = isCity ? DEFAULT_CITY_PROMPT : DEFAULT_WORLD_PROMPT;
      els.input.value = nextDefault;
      state.prompt = nextDefault;
    }
    runDiscovery(els.input.value, { scrollToResults: false });
  }
}

function renderCollections() {
  const frag = document.createDocumentFragment();
  for (const col of MOOD_COLLECTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'collection-item';
    btn.dataset.prompt = col.prompt;
    btn.innerHTML = `
      <div class="collection-media">
        <img
          src="${col.image}"
          alt="${col.title}"
          class="collection-img"
          width="900"
          height="600"
          loading="lazy"
        >
      </div>
      <h3 class="collection-title">${col.title}</h3>
      <p class="collection-desc">${col.description}</p>
    `;
    btn.addEventListener('click', () => {
      els.input.value = col.prompt;
      state.prompt = col.prompt;
      runDiscovery(col.prompt, { scrollToResults: true });
    });
    frag.appendChild(btn);
  }
  els.collectionsGrid.replaceChildren(frag);
  initCollectionRevealObserver();
}

function getGalleryLayoutClass(count) {
  if (count <= 1) return 'layout-one';
  if (count === 2) return 'layout-two';
  if (count === 3) return 'layout-three';
  if (count === 4) return 'layout-four';
  return 'layout-multi';
}

function createShotFigure(place, allShots, shot, index, eagerLoad = false) {
  const figure = document.createElement('figure');
  figure.className = 'shot-figure';
  figure.style.animationDelay = `${index * 45}ms`;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'shot-trigger';
  trigger.setAttribute('aria-label', `Увеличить кадр ${index + 1}: ${place.name}`);

  const skeleton = document.createElement('div');
  skeleton.className = 'shot-skeleton';
  skeleton.setAttribute('aria-hidden', 'true');

  const img = document.createElement('img');
  img.className = 'shot-img';
  img.alt = shot.caption || `${place.name}, кадр ${index + 1}`;
  img.loading = eagerLoad ? 'eager' : 'lazy';
  img.decoding = 'async';

  let usedBackup = false;
  let usedFallback = false;
  let activeUrl = shot.url;

  img.addEventListener('load', () => {
    img.classList.add('is-loaded');
    skeleton.remove();
  });
  img.addEventListener('error', () => {
    if (!usedBackup && shot.backupUrl && shot.backupUrl !== activeUrl) {
      usedBackup = true;
      activeUrl = shot.backupUrl;
      img.src = shot.backupUrl;
    } else if (!usedFallback && shot.fallbackUrl) {
      usedFallback = true;
      activeUrl = shot.fallbackUrl;
      img.src = shot.fallbackUrl;
    } else {
      skeleton.remove();
      img.classList.add('is-loaded');
    }
  });

  img.src = shot.url;

  trigger.addEventListener('click', () => {
    const resolvedShots = allShots.map((s, i) =>
      i === index ? { ...s, url: activeUrl } : s
    );
    openLightbox(place, resolvedShots, index);
  });

  trigger.append(skeleton, img);

  const caption = document.createElement('figcaption');
  caption.className = 'shot-caption';
  caption.textContent = allShots.length > 1
    ? `Кадр ${index + 1}: ${shot.caption}`
    : shot.caption;

  figure.append(trigger, caption);
  return figure;
}

function renderShotsIntoGallery(galleryEl, place, mediaResult, eagerLoad = false) {
  const allShots = mediaResult?.shots || [];
  const visibleShots = state.shotLimit === 'all'
    ? allShots
    : allShots.slice(0, Number(state.shotLimit) || 2);

  galleryEl.className = `shot-gallery ${getGalleryLayoutClass(visibleShots.length)}`;
  const frag = document.createDocumentFragment();
  visibleShots.forEach((shot, index) => {
    frag.appendChild(createShotFigure(place, visibleShots, shot, index, eagerLoad));
  });
  galleryEl.replaceChildren(frag);
}

function renderLoadingGallery(galleryEl) {
  const count = state.shotLimit === 'all' ? 3 : (Number(state.shotLimit) || 2);
  galleryEl.className = `shot-gallery ${getGalleryLayoutClass(count)}`;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const figure = document.createElement('figure');
    figure.className = 'shot-figure';
    const box = document.createElement('div');
    box.className = 'shot-trigger';
    const skel = document.createElement('div');
    skel.className = 'shot-skeleton';
    box.appendChild(skel);
    const caption = document.createElement('figcaption');
    caption.className = 'shot-caption';
    caption.textContent = 'Подбираем свежие кадры локации...';
    figure.append(box, caption);
    frag.appendChild(figure);
  }
  galleryEl.replaceChildren(frag);
}

function buildPlaceSpreadElement(place, idx) {
  const article = document.createElement('article');
  article.className = 'place-spread';
  article.style.animationDelay = `${Math.min(idx, 4) * 55}ms`;

  const coords = place.hasExactSpotCoords !== false ? formatCoords(place.lat, place.lng) : '';
  const metaParts = [place.country];
  if (place.dgisRating >= 3.5) {
    const ratingLabel = place.dgisReviews >= 5
      ? `2ГИС ${place.dgisRating.toFixed(1)} ★ (${place.dgisReviews})`
      : `2ГИС ${place.dgisRating.toFixed(1)} ★`;
    metaParts.push(ratingLabel);
  }
  if (place.distanceLabel) metaParts.push(place.distanceLabel);
  metaParts.push(`Совпадение ${place.matchScore}%`);
  if (coords) metaParts.push(coords);

  const saved = isPlaceSaved(place.id);
  const mapsUrl = buildMapsUrl(place);

  const header = document.createElement('div');
  header.className = 'place-header';

  const identity = document.createElement('div');
  identity.className = 'place-identity';
  identity.innerHTML = `
    <h3 class="place-title">${place.name}</h3>
    <p class="place-meta">${metaParts.join(' · ')}</p>
  `;

  const narrative = document.createElement('div');
  narrative.className = 'place-narrative';

  const desc = document.createElement('p');
  desc.className = 'place-description';
  desc.textContent = place.whyItFits || place.atmosphere;

  const details = document.createElement('p');
  details.className = 'place-details';
  details.textContent = `Лучший свет: ${place.bestTime}. ${place.soundscape}`;

  const actions = document.createElement('div');
  actions.className = 'place-actions';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = `text-action-btn${saved ? ' is-saved' : ''}`;
  saveBtn.dataset.savePlaceId = place.id;
  saveBtn.textContent = saved ? 'Сохранено в подборке' : 'Сохранить место';
  saveBtn.addEventListener('click', () => toggleSavePlace(place, saveBtn));

  const mapLink = document.createElement('a');
  mapLink.className = 'text-link';
  mapLink.href = mapsUrl;
  mapLink.target = '_blank';
  mapLink.rel = 'noopener noreferrer';
  mapLink.textContent = place.isUserGps ? 'Маршрут на карте' : 'Открыть на карте';

  actions.append(saveBtn, mapLink);

  if (place.dgisUrl) {
    const dgisLink = document.createElement('a');
    dgisLink.className = 'text-link';
    dgisLink.href = place.dgisUrl;
    dgisLink.target = '_blank';
    dgisLink.rel = 'noopener noreferrer';
    dgisLink.textContent = 'Открыть в 2ГИС';
    actions.append(dgisLink);
  }

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'text-action-btn';
  shareBtn.textContent = 'Поделиться';
  shareBtn.addEventListener('click', async () => {
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set('scope', state.scope);
    if (place.cityName) shareUrl.searchParams.set('city', place.cityName);
    shareUrl.searchParams.set('q', place.name);
    const shareText = `${place.name} (${place.country}) · ${place.dgisUrl || mapsUrl}`;
    try {
      await copyTextToClipboard(`${shareText}\n${shareUrl.toString()}`);
      showToast(`Ссылка на «${place.name}» скопирована`);
    } catch {
      showToast('Не удалось скопировать ссылку');
    }
  });
  actions.appendChild(shareBtn);

  narrative.append(desc, details, actions);
  header.append(identity, narrative);

  const gallery = document.createElement('div');
  gallery.dataset.galleryPlaceId = place.id;
  gallery.dataset.cardIndex = String(idx);

  const cachedMedia = state.mediaByPlaceId.get(place.id);
  if (cachedMedia) {
    renderShotsIntoGallery(gallery, place, cachedMedia, idx < 2);
  } else {
    renderLoadingGallery(gallery);
  }

  article.append(header, gallery);
  return article;
}

function updateLoadMoreUI() {
  if (!els.loadMoreWrap || !els.loadMoreBtn || !state.results) return;
  const remaining = state.results.places.length - state.visibleCount;
  if (remaining > 0) {
    els.loadMoreBtn.textContent = `Показать ещё места (${remaining})`;
    els.loadMoreWrap.hidden = false;
  } else {
    els.loadMoreWrap.hidden = true;
  }
}

function renderResults(discovery) {
  state.results = discovery;
  state.visibleCount = Math.min(5, discovery.places.length);
  state.batchMediaState = null;

  if (discovery.cityInfo?.city) {
    els.resultsHeading.textContent = discovery.cityInfo.isUserGps
      ? `Красивые места рядом: ${discovery.cityInfo.city}`
      : `Места под ваш вайб: ${discovery.cityInfo.city}`;
  } else {
    els.resultsHeading.textContent = 'Места под ваш вайб по всему миру';
  }

  const moodsText = discovery.detectedMoods.join(', ');
  const promptShort = state.prompt.length > 74
    ? `${state.prompt.slice(0, 74).trim()}...`
    : state.prompt;

  els.resultsSummary.textContent =
    `Запрос: «${promptShort}» · Оттенки вайба: ${moodsText} · Режим: ${discovery.engineLabel}`;

  const frag = document.createDocumentFragment();
  const initialPlaces = discovery.places.slice(0, state.visibleCount);
  initialPlaces.forEach((place, idx) => {
    frag.appendChild(buildPlaceSpreadElement(place, idx));
  });

  els.resultsFeed.replaceChildren(frag);
  updateLoadMoreUI();
  observeResultSpreadsReveal();
}

async function handleLoadMoreClick() {
  if (!state.results) return;
  const prevCount = state.visibleCount;
  const nextPlaces = state.results.places.slice(prevCount, prevCount + 5);
  if (!nextPlaces.length) return;

  state.visibleCount += nextPlaces.length;
  const frag = document.createDocumentFragment();
  nextPlaces.forEach((place, offset) => {
    frag.appendChild(buildPlaceSpreadElement(place, prevCount + offset));
  });
  els.resultsFeed.appendChild(frag);
  updateLoadMoreUI();

  const token = state.activeSearchToken;
  await hydrateResultMedia(nextPlaces, token);
}

async function hydrateResultMedia(places, token) {
  state.batchMediaState = await hydrateBatchScreenshots(
    places,
    (place, media) => {
      state.mediaByPlaceId.set(place.id, media);
      if (token !== state.activeSearchToken) return;
      const galleryEl = els.resultsFeed.querySelector(`[data-gallery-place-id="${CSS.escape(place.id)}"]`);
      if (galleryEl) {
        const cardIdx = Number(galleryEl.dataset.cardIndex || 99);
        renderShotsIntoGallery(galleryEl, place, media, cardIdx < 2);
      }
    },
    state.batchMediaState
  );
}

function rerenderShotCount() {
  if (!state.results) return;
  for (const place of state.results.places) {
    const galleryEl = els.resultsFeed.querySelector(`[data-gallery-place-id="${CSS.escape(place.id)}"]`);
    if (!galleryEl) continue;
    const media = state.mediaByPlaceId.get(place.id);
    if (media) {
      renderShotsIntoGallery(galleryEl, place, media);
    } else {
      renderLoadingGallery(galleryEl);
    }
  }
}

async function resolveActiveCityContext(promptText) {
  // Automatically recognize if user explicitly named a city or signature landmark inside their prompt
  const cityMentionedInPrompt = extractCityFromPrompt(promptText);
  if (cityMentionedInPrompt) {
    const currentInput = els.cityInput.value.trim().toLowerCase();
    if (currentInput !== cityMentionedInPrompt.toLowerCase()) {
      els.cityInput.value = cityMentionedInPrompt;
      els.geoLocateBtn.classList.remove('is-active');
      els.geoBtnLabel.textContent = 'Моё местоположение';
      setGeoStatus('');
    }
  }

  const typedCity = els.cityInput.value.trim();

  if (
    state.cityContext?.isUserGps &&
    typedCity.toLowerCase() === String(state.cityContext.city || '').toLowerCase()
  ) {
    return state.cityContext;
  }

  const targetCity = typedCity || DEFAULT_CITY;
  if (!typedCity) {
    els.cityInput.value = DEFAULT_CITY;
  }

  const geocoded = await geocodeCityName(targetCity);
  if (!geocoded) {
    throw new Error(`Не удалось найти город «${targetCity}». Проверьте название или выберите другой город.`);
  }
  state.cityQuery = geocoded.city;
  state.cityContext = geocoded;
  return geocoded;
}

async function runDiscovery(rawPrompt, { scrollToResults = false } = {}) {
  const promptText = rawPrompt.trim();
  if (!promptText) {
    els.input.focus();
    return;
  }

  state.prompt = promptText;
  state.isSearching = true;
  state.activeSearchToken += 1;
  const token = state.activeSearchToken;

  els.submitBtn.disabled = true;
  els.submitBtn.textContent = 'Ищем места...';
  if (els.composerLoadingBar) els.composerLoadingBar.hidden = false;
  els.engineNotice.hidden = true;
  els.resultsSummary.textContent = state.scope === 'city'
    ? 'Ищем красивые локации в выбранном городе и подгружаем свежие кадры...'
    : 'Анализируем оттенки вайба и подбираем реальные точки мира...';

  if (scrollToResults) {
    els.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  let discovery = null;

  try {
    if (state.scope === 'city') {
      const cityInfo = await resolveActiveCityContext(promptText);
      if (token !== state.activeSearchToken) return;

      if (state.aiConfig.engine === 'gemini' && state.aiConfig.apiKey.trim()) {
        try {
          discovery = await searchWithGeminiAI(
            promptText,
            { scope: 'city', cityInfo },
            state.aiConfig.apiKey
          );
          discovery.places = discovery.places.map((p) => {
            const distKm = haversineKm(cityInfo.lat, cityInfo.lng, p.lat, p.lng);
            return {
              ...p,
              isUserGps: Boolean(cityInfo.isUserGps),
              distanceLabel: formatDistanceLabel(distKm, Boolean(cityInfo.isUserGps))
            };
          });
        } catch (err) {
          els.engineNotice.textContent = `${err.message}. Переключились на встроенный подбор по городу.`;
          els.engineNotice.hidden = false;
          discovery = await searchBuiltInCityVibeAI(promptText, cityInfo, 4);
        }
      } else {
        discovery = await searchBuiltInCityVibeAI(promptText, cityInfo, 10);
      }
    } else {
      if (state.aiConfig.engine === 'gemini' && state.aiConfig.apiKey.trim()) {
        try {
          discovery = await searchWithGeminiAI(
            promptText,
            { scope: 'world', region: state.region },
            state.aiConfig.apiKey
          );
        } catch (err) {
          els.engineNotice.textContent = `${err.message}. Переключились на встроенный семантический подбор.`;
          els.engineNotice.hidden = false;
          discovery = await searchBuiltInVibeAI(promptText, state.region, 4);
        }
      } else {
        discovery = await searchBuiltInVibeAI(promptText, state.region, 8);
      }
    }
  } catch (err) {
    if (token !== state.activeSearchToken) return;
    els.engineNotice.textContent = err.message || 'Не удалось выполнить поиск. Попробуйте другой запрос или город.';
    els.engineNotice.hidden = false;
    els.resultsSummary.textContent = 'Уточните город или переключитесь на поиск по всему миру.';
    els.submitBtn.disabled = false;
    els.submitBtn.textContent = 'Найти места';
    if (els.composerLoadingBar) els.composerLoadingBar.hidden = true;
    if (els.loadMoreWrap) els.loadMoreWrap.hidden = true;
    state.isSearching = false;
    return;
  }

  if (token !== state.activeSearchToken) return;

  if (discovery.notice) {
    els.engineNotice.textContent = discovery.notice;
    els.engineNotice.hidden = false;
  }

  renderResults(discovery);
  els.submitBtn.disabled = false;
  els.submitBtn.textContent = 'Найти места';
  state.isSearching = false;

  const activeCityName = discovery.cityInfo?.city || '';
  if (scrollToResults) {
    pushSearchHistory(state.scope, activeCityName, promptText);
    syncUrlQuery(state.scope, activeCityName, promptText);
  }

  const initialVisible = discovery.places.slice(0, state.visibleCount);
  await hydrateResultMedia(initialVisible, token);
  if (token === state.activeSearchToken && els.composerLoadingBar) {
    els.composerLoadingBar.hidden = true;
  }
}

async function handleGeolocateClick() {
  els.geoLocateBtn.disabled = true;
  els.geoBtnLabel.textContent = 'Определяем...';
  setGeoStatus('Запрашиваем доступ к геолокации...');

  try {
    const location = await detectUserLocation();
    state.scope = 'city';
    state.userCoords = { lat: location.lat, lng: location.lng, city: location.city };
    state.cityContext = location;
    state.cityQuery = location.city;

    els.cityInput.value = location.city;
    els.geoLocateBtn.classList.add('is-active');
    els.geoBtnLabel.textContent = 'Геолокация активна';
    setGeoStatus(`Определён город: ${location.city}`);
    syncScopeUI({ triggerSearch: false });

    const currentPrompt = els.input.value.trim() || DEFAULT_CITY_PROMPT;
    els.input.value = currentPrompt;
    await runDiscovery(currentPrompt, { scrollToResults: true });
  } catch (err) {
    els.geoLocateBtn.classList.remove('is-active');
    els.geoBtnLabel.textContent = 'Моё местоположение';
    setGeoStatus(err.message || 'Не удалось получить геолокацию.', true);
  } finally {
    els.geoLocateBtn.disabled = false;
  }
}

function toggleSavePlace(place, btnEl) {
  const existingIdx = state.savedPlaces.findIndex((item) => item.id === place.id);
  if (existingIdx >= 0) {
    state.savedPlaces.splice(existingIdx, 1);
    if (btnEl) {
      btnEl.classList.remove('is-saved');
      btnEl.textContent = 'Сохранить место';
    }
    showToast('Убрано из сохранённых');
  } else {
    const media = state.mediaByPlaceId.get(place.id);
    const thumb = media?.shots?.[0]?.url || place.fallbackImage || 'assets/photos/col-parks.jpg';
    state.savedPlaces.unshift({
      id: place.id,
      name: place.name,
      country: place.country,
      cityName: place.cityName || '',
      lat: place.lat,
      lng: place.lng,
      thumb,
      fallbackImage: place.fallbackImage || 'assets/photos/col-parks.jpg'
    });
    if (btnEl) {
      btnEl.classList.add('is-saved');
      btnEl.textContent = 'Сохранено в подборке';
    }
    showToast(`Сохранено: ${place.name}`);
  }

  persistSavedPlaces();
  updateSavedCountUI();
  renderSavedList();
}

function renderSavedList() {
  if (!state.savedPlaces.length) {
    els.savedList.innerHTML =
      '<p class="saved-empty">Пока ничего не сохранено. Нажмите «Сохранить место» рядом с любой локацией, чтобы собрать свой список маршрутов.</p>';
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of state.savedPlaces) {
    const row = document.createElement('div');
    row.className = 'saved-row';

    const img = document.createElement('img');
    img.className = 'saved-thumb';
    img.src = item.thumb || item.fallbackImage;
    img.alt = item.name;
    img.addEventListener('error', () => {
      if (item.fallbackImage && img.src !== item.fallbackImage) {
        img.src = item.fallbackImage;
      }
    });

    const info = document.createElement('div');
    info.className = 'saved-info';

    const coords = formatCoords(item.lat, item.lng);
    const metaText = coords ? `${item.country} · ${coords}` : item.country;

    info.innerHTML = `
      <p class="saved-name">${item.name}</p>
      <p class="saved-meta">${metaText}</p>
    `;

    const actions = document.createElement('div');
    actions.className = 'saved-row-actions';

    const mapLink = document.createElement('a');
    mapLink.className = 'text-link';
    mapLink.href = buildMapsUrl(item);
    mapLink.target = '_blank';
    mapLink.rel = 'noopener noreferrer';
    mapLink.textContent = 'На карте';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'text-action-btn';
    removeBtn.textContent = 'Убрать';
    removeBtn.addEventListener('click', () => {
      state.savedPlaces = state.savedPlaces.filter((p) => p.id !== item.id);
      persistSavedPlaces();
      updateSavedCountUI();
      renderSavedList();
      const feedBtn = els.resultsFeed.querySelector(`[data-save-place-id="${CSS.escape(item.id)}"]`);
      if (feedBtn) {
        feedBtn.classList.remove('is-saved');
        feedBtn.textContent = 'Сохранить место';
      }
    });

    actions.append(mapLink, removeBtn);
    info.appendChild(actions);
    row.append(img, info);
    frag.appendChild(row);
  }
  els.savedList.replaceChildren(frag);
}

function renderLightboxSlide() {
  const ctx = state.lightboxContext;
  if (!ctx) return;
  const { place, shots, index } = ctx;
  const shot = shots[index] || shots[0];
  if (!shot) return;

  const coords = place.hasExactSpotCoords !== false ? formatCoords(place.lat, place.lng) : '';
  const metaParts = [place.country];
  if (place.distanceLabel) metaParts.push(place.distanceLabel);
  if (coords) metaParts.push(coords);

  els.lightboxTitle.textContent = place.name;
  els.lightboxMeta.textContent = metaParts.join(' · ');
  els.lightboxImg.src = shot.url;
  els.lightboxImg.alt = shot.caption || place.name;
  els.lightboxCaption.textContent = shot.caption || place.atmosphere;
  els.lightboxMapsLink.href = buildMapsUrl(place);
  els.lightboxMapsLink.textContent = place.isUserGps ? 'Маршрут на карте' : 'Открыть на карте';

  if (els.lightboxDgisLink) {
    if (place.dgisUrl) {
      els.lightboxDgisLink.href = place.dgisUrl;
      els.lightboxDgisLink.hidden = false;
    } else {
      els.lightboxDgisLink.hidden = true;
    }
  }

  if (shots.length > 1) {
    els.lightboxNav.hidden = false;
    els.lightboxCounter.textContent = `${index + 1} / ${shots.length}`;
    if (els.lightboxThumbs) {
      const frag = document.createDocumentFragment();
      shots.forEach((thumbShot, thumbIdx) => {
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.role = 'tab';
        tBtn.className = `lightbox-thumb-btn${thumbIdx === index ? ' is-active' : ''}`;
        tBtn.setAttribute('aria-selected', String(thumbIdx === index));
        tBtn.setAttribute('aria-label', `Кадр ${thumbIdx + 1}`);
        const tImg = document.createElement('img');
        tImg.src = thumbShot.url;
        tImg.alt = '';
        tImg.loading = 'lazy';
        tBtn.appendChild(tImg);
        tBtn.addEventListener('click', () => {
          if (!state.lightboxContext || state.lightboxContext.index === thumbIdx) return;
          const dir = thumbIdx > state.lightboxContext.index ? 1 : -1;
          state.lightboxContext.index = thumbIdx;
          els.lightboxImg.classList.remove('slide-next', 'slide-prev');
          void els.lightboxImg.offsetWidth;
          els.lightboxImg.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
          renderLightboxSlide();
        });
        frag.appendChild(tBtn);
      });
      els.lightboxThumbs.replaceChildren(frag);
      els.lightboxThumbs.hidden = false;
    }
  } else {
    els.lightboxNav.hidden = true;
    if (els.lightboxThumbs) els.lightboxThumbs.hidden = true;
  }

  if (shot.sourceUrl) {
    els.lightboxSourceLink.href = shot.sourceUrl;
    els.lightboxSourceLink.hidden = false;
  } else {
    els.lightboxSourceLink.hidden = true;
  }
}

function openLightbox(place, shots, index = 0) {
  state.lightboxContext = { place, shots, index };
  renderLightboxSlide();
  els.lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  els.lightboxClose.focus();
}

function stepLightbox(delta) {
  if (!state.lightboxContext) return;
  const total = state.lightboxContext.shots.length;
  if (total <= 1) return;
  state.lightboxContext.index = (state.lightboxContext.index + delta + total) % total;
  els.lightboxImg.classList.remove('slide-next', 'slide-prev');
  void els.lightboxImg.offsetWidth;
  els.lightboxImg.classList.add(delta > 0 ? 'slide-next' : 'slide-prev');
  renderLightboxSlide();
}

function closeLightbox() {
  els.lightbox.hidden = true;
  state.lightboxContext = null;
  document.body.style.overflow = '';
}

function openDrawer(drawerEl) {
  drawerEl.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeDrawer(drawerEl) {
  drawerEl.hidden = true;
  document.body.style.overflow = '';
}

function bindEvents() {
  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    runDiscovery(els.input.value, { scrollToResults: true });
  });

  els.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      runDiscovery(els.input.value, { scrollToResults: true });
    }
  });

  els.cityInput.addEventListener('input', () => {
    if (state.cityContext?.isUserGps) {
      els.geoLocateBtn.classList.remove('is-active');
      els.geoBtnLabel.textContent = 'Моё местоположение';
      setGeoStatus('');
    }
  });

  els.cityInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runDiscovery(els.input.value, { scrollToResults: true });
    }
  });

  els.geoLocateBtn.addEventListener('click', handleGeolocateClick);

  for (const radio of els.scopeRadios) {
    radio.addEventListener('change', (event) => {
      state.scope = event.target.value === 'world' ? 'world' : 'city';
      setGeoStatus('');
      syncScopeUI({ triggerSearch: true });
    });
  }

  for (const radio of els.shotRadios) {
    radio.addEventListener('change', (event) => {
      state.shotLimit = event.target.value === 'all' ? 'all' : Number(event.target.value);
      rerenderShotCount();
    });
  }

  els.regionSelect.addEventListener('change', (event) => {
    state.region = event.target.value;
    if (state.scope === 'world' && state.prompt) {
      runDiscovery(state.prompt, { scrollToResults: false });
    }
  });

  const openThemeDrawer = () => {
    syncThemeControlsUI();
    openDrawer(els.themeDrawer);
  };
  els.openThemeBtn.addEventListener('click', openThemeDrawer);
  els.footerThemeBtn.addEventListener('click', openThemeDrawer);

  els.openSavedBtn.addEventListener('click', () => {
    renderSavedList();
    openDrawer(els.savedDrawer);
  });

  const openAiSettings = () => {
    syncAIConfigFormUI();
    els.settingsFeedback.textContent = '';
    openDrawer(els.aiDrawer);
  };
  els.openAiBtn.addEventListener('click', openAiSettings);
  els.footerAiBtn.addEventListener('click', openAiSettings);

  for (const radio of els.engineRadios) {
    radio.addEventListener('change', (event) => {
      els.geminiKeyGroup.style.opacity = event.target.value === 'gemini' ? '1' : '0.68';
    });
  }

  els.aiForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const dgisEnabled = els.dgisEnabledToggle ? els.dgisEnabledToggle.checked : true;
    const dgisKey = els.dgisKeyInput ? els.dgisKeyInput.value.trim() : '';
    state.dgisConfig = { enabled: dgisEnabled, apiKey: dgisKey };
    save2GisConfig(state.dgisConfig);

    const selectedEngine = [...els.engineRadios].find((r) => r.checked)?.value || 'builtin';
    const key = els.geminiKeyInput.value.trim();

    if (selectedEngine === 'gemini' && !key) {
      els.settingsFeedback.textContent = 'Введите ключ Gemini API или выберите встроенный ИИ.';
      return;
    }

    state.aiConfig = { engine: selectedEngine, apiKey: key };
    persistAIConfig();
    const dgisNote = dgisEnabled && dgisKey ? '2ГИС API активен' : '2ГИС отключён';
    els.settingsFeedback.textContent = selectedEngine === 'gemini'
      ? `Сохранено: Gemini 2.5 Flash + ${dgisNote}.`
      : `Сохранено: встроенный ИИ + ${dgisNote}.`;
    showToast('Настройки поиска сохранены');
  });

  document.querySelectorAll('[data-close-drawer]').forEach((el) => {
    el.addEventListener('click', () => {
      const targetId = el.getAttribute('data-close-drawer');
      const target = document.getElementById(targetId);
      if (target) closeDrawer(target);
    });
  });

  document.querySelectorAll('[data-close-lightbox]').forEach((el) => {
    el.addEventListener('click', closeLightbox);
  });
  els.lightboxClose.addEventListener('click', closeLightbox);
  els.lightboxPrev.addEventListener('click', () => stepLightbox(-1));
  els.lightboxNext.addEventListener('click', () => stepLightbox(1));

  if (els.loadMoreBtn) {
    els.loadMoreBtn.addEventListener('click', handleLoadMoreClick);
  }

  // Mobile swipe navigation inside fullscreen Lightbox
  if (els.lightboxMediaWrap) {
    let touchStartX = 0;
    els.lightboxMediaWrap.addEventListener('touchstart', (ev) => {
      touchStartX = ev.changedTouches?.[0]?.clientX || 0;
    }, { passive: true });
    els.lightboxMediaWrap.addEventListener('touchend', (ev) => {
      const endX = ev.changedTouches?.[0]?.clientX || 0;
      const dx = endX - touchStartX;
      if (Math.abs(dx) > 48) {
        stepLightbox(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  document.addEventListener('keydown', (event) => {
    if (!els.lightbox.hidden) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(-1);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(1);
        return;
      }
    }
    if (event.key === 'Escape') {
      if (!els.lightbox.hidden) closeLightbox();
      if (!els.themeDrawer.hidden) closeDrawer(els.themeDrawer);
      if (!els.savedDrawer.hidden) closeDrawer(els.savedDrawer);
      if (!els.aiDrawer.hidden) closeDrawer(els.aiDrawer);
    }
  });
}

function init() {
  applyThemeTokens(state.theme.tokens);
  renderThemePresets();
  syncThemeControlsUI();
  bindThemeEvents();

  initHeaderScrollBehavior();
  populateCitiesDatalist();
  renderCollections();
  renderRecentSearches();
  updateSavedCountUI();
  syncAIConfigFormUI();
  bindEvents();

  // Support shareable URL deep links (?scope=city&city=Махачкала&q=...)
  const params = new URLSearchParams(window.location.search);
  const urlScope = params.get('scope');
  const urlCity = params.get('city');
  const urlQ = params.get('q');

  if (urlScope === 'world') {
    state.scope = 'world';
  }
  const initialCity = (urlCity || '').trim() || DEFAULT_CITY;
  const initialPrompt = (urlQ || '').trim() || (state.scope === 'world' ? DEFAULT_WORLD_PROMPT : DEFAULT_CITY_PROMPT);

  els.cityInput.value = initialCity;
  els.input.value = initialPrompt;
  syncScopeUI({ triggerSearch: false });
  runDiscovery(initialPrompt, { scrollToResults: false });
}

init();
