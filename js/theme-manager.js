/**
 * Expanded Theme Presets (16 Curated Themes) & Full Custom Theme Studio Manager
 * - 8 Light + 8 Dark accessible handcrafted presets across the full color spectrum
 * - Unlimited user-saved custom themes persisted in localStorage
 * - Harmonious WCAG-safe random palette generator
 * - Typography pairing selector (max 2 font families)
 * - Live customization of 7 color surfaces, hero scrim, corner radius, and shadow softness
 */

const THEME_STORAGE_KEY = 'gorizont_theme_v3';
const USER_THEMES_STORAGE_KEY = 'gorizont_user_themes_v1';

export const FONT_PAIRINGS = [
  {
    id: 'unbounded',
    label: 'Уверенный',
    display: "'Unbounded', -apple-system, BlinkMacSystemFont, sans-serif",
    body: "'Golos Text', -apple-system, BlinkMacSystemFont, sans-serif"
  },
  {
    id: 'classic',
    label: 'Классика',
    display: "Georgia, 'Times New Roman', serif",
    body: "'Golos Text', -apple-system, BlinkMacSystemFont, sans-serif"
  },
  {
    id: 'minimal',
    label: 'Минимализм',
    display: "'Golos Text', -apple-system, BlinkMacSystemFont, sans-serif",
    body: "'Golos Text', -apple-system, BlinkMacSystemFont, sans-serif"
  }
];

export const THEME_PRESETS = [
  // ===== 8 Светлых тем =====
  {
    id: 'nordic',
    name: 'Нордик',
    mode: 'light',
    description: 'Светлый минеральный фон и глубокий морской акцент',
    tokens: {
      bgPage: '#f3f6f8',
      bgSurface: '#ffffff',
      bgSubtle: '#e5edf2',
      textPrimary: '#0d1c26',
      textMuted: '#465b6a',
      accent: '#0d69a6',
      bgHeroInk: '#0b1923',
      heroScrim: 0.56,
      radiusMd: 10,
      shadowStrength: 60,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'caspian-dusk',
    name: 'Каспийский закат',
    mode: 'light',
    description: 'Тёплый известняк и терракотовый акцент заката',
    tokens: {
      bgPage: '#f4efe7',
      bgSurface: '#fffdf9',
      bgSubtle: '#e8dfd2',
      textPrimary: '#1f1a16',
      textMuted: '#63564b',
      accent: '#b85428',
      bgHeroInk: '#1b1410',
      heroScrim: 0.54,
      radiusMd: 12,
      shadowStrength: 55,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'sulak-turquoise',
    name: 'Сулакская бирюза',
    mode: 'light',
    description: 'Чистый скальный свет и глубина бирюзовой реки',
    tokens: {
      bgPage: '#edf6f6',
      bgSurface: '#ffffff',
      bgSubtle: '#daecec',
      textPrimary: '#0d2529',
      textMuted: '#3f6369',
      accent: '#0b7d82',
      bgHeroInk: '#082024',
      heroScrim: 0.55,
      radiusMd: 12,
      shadowStrength: 58,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'derbent-stone',
    name: 'Дербентский камень',
    mode: 'light',
    description: 'Южный песчаник крепости и гранатовый акцент',
    tokens: {
      bgPage: '#f3ede4',
      bgSurface: '#fdfaf5',
      bgSubtle: '#e5dacb',
      textPrimary: '#271c15',
      textMuted: '#695346',
      accent: '#9e3b2e',
      bgHeroInk: '#20140e',
      heroScrim: 0.56,
      radiusMd: 8,
      shadowStrength: 52,
      fontPairing: 'classic'
    }
  },
  {
    id: 'baikal-ice',
    name: 'Байкальский лёд',
    mode: 'light',
    description: 'Хрустальный зимний свет и сапфировый акцент',
    tokens: {
      bgPage: '#eef4fa',
      bgSurface: '#ffffff',
      bgSubtle: '#dce8f5',
      textPrimary: '#0c1b2e',
      textMuted: '#47607c',
      accent: '#1e56b8',
      bgHeroInk: '#091526',
      heroScrim: 0.54,
      radiusMd: 10,
      shadowStrength: 62,
      fontPairing: 'minimal'
    }
  },
  {
    id: 'lavender-mist',
    name: 'Лавандовый туман',
    mode: 'light',
    description: 'Мягкий светло-сиреневый фон и глубокий индиго',
    tokens: {
      bgPage: '#f3f1f8',
      bgSurface: '#fcfbff',
      bgSubtle: '#e4dff0',
      textPrimary: '#1d182d',
      textMuted: '#585070',
      accent: '#5c3fb5',
      bgHeroInk: '#151024',
      heroScrim: 0.56,
      radiusMd: 14,
      shadowStrength: 55,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'golden-autumn',
    name: 'Золотая осень',
    mode: 'light',
    description: 'Тёплый пергамент, солнечный мёд и янтарный лист',
    tokens: {
      bgPage: '#f7f2e7',
      bgSurface: '#fffdf7',
      bgSubtle: '#ebe0ca',
      textPrimary: '#261d11',
      textMuted: '#68553d',
      accent: '#b46412',
      bgHeroInk: '#21170a',
      heroScrim: 0.55,
      radiusMd: 12,
      shadowStrength: 50,
      fontPairing: 'classic'
    }
  },
  {
    id: 'sakura-porcelain',
    name: 'Сакура и фарфор',
    mode: 'light',
    description: 'Тонкий фарфоровый свет и вишнёвый акцент',
    tokens: {
      bgPage: '#faf2f4',
      bgSurface: '#ffffff',
      bgSubtle: '#f0dfe4',
      textPrimary: '#2a161e',
      textMuted: '#6e4b59',
      accent: '#b83260',
      bgHeroInk: '#231018',
      heroScrim: 0.55,
      radiusMd: 14,
      shadowStrength: 52,
      fontPairing: 'minimal'
    }
  },
  {
    id: 'karelian-granite',
    name: 'Карельский гранит',
    mode: 'light',
    description: 'Чистый светлый гранит и глубокая северная хвоя',
    tokens: {
      bgPage: '#eff3f1',
      bgSurface: '#ffffff',
      bgSubtle: '#dde6e2',
      textPrimary: '#11221b',
      textMuted: '#496358',
      accent: '#1c6b4a',
      bgHeroInk: '#0a1712',
      heroScrim: 0.56,
      radiusMd: 10,
      shadowStrength: 56,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'southern-sun',
    name: 'Южное солнце',
    mode: 'light',
    description: 'Тёплый кремовый свет и насыщенный шафрановый акцент',
    tokens: {
      bgPage: '#faf4e8',
      bgSurface: '#fffdf8',
      bgSubtle: '#eee2cb',
      textPrimary: '#291c0d',
      textMuted: '#6c573c',
      accent: '#c46d0e',
      bgHeroInk: '#1f1407',
      heroScrim: 0.54,
      radiusMd: 12,
      shadowStrength: 54,
      fontPairing: 'classic'
    }
  },

  // ===== 10 Тёмных тем =====
  {
    id: 'fjord-night',
    name: 'Ночной фьорд',
    mode: 'dark',
    description: 'Глубокая северная морская ночь для просмотра фото',
    tokens: {
      bgPage: '#0a141c',
      bgSurface: '#12212d',
      bgSubtle: '#1a2e3e',
      textPrimary: '#ecf3f8',
      textMuted: '#99b0c2',
      accent: '#3fa9e8',
      bgHeroInk: '#060d13',
      heroScrim: 0.62,
      radiusMd: 10,
      shadowStrength: 75,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'pine-dark',
    name: 'Лесной мох',
    mode: 'dark',
    description: 'Тёмный хвойный фон с мягким изумрудным акцентом',
    tokens: {
      bgPage: '#0e1713',
      bgSurface: '#16241e',
      bgSubtle: '#20332b',
      textPrimary: '#ebf2ee',
      textMuted: '#9ab1a4',
      accent: '#42a876',
      bgHeroInk: '#09110d',
      heroScrim: 0.6,
      radiusMd: 10,
      shadowStrength: 70,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'volcanic-basalt',
    name: 'Вулканический базальт',
    mode: 'dark',
    description: 'Тёмный графит горных скал и тёплая медь',
    tokens: {
      bgPage: '#141312',
      bgSurface: '#1f1d1b',
      bgSubtle: '#2c2926',
      textPrimary: '#f4efe9',
      textMuted: '#afa69c',
      accent: '#e07b39',
      bgHeroInk: '#0c0b0a',
      heroScrim: 0.62,
      radiusMd: 8,
      shadowStrength: 78,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'midnight-neon',
    name: 'Полуночный неон',
    mode: 'dark',
    description: 'Глубокий вечерний индиго и яркий ледяной циан',
    tokens: {
      bgPage: '#0b0e1c',
      bgSurface: '#13182e',
      bgSubtle: '#1c2442',
      textPrimary: '#edf1ff',
      textMuted: '#9aa6d1',
      accent: '#3ec6ff',
      bgHeroInk: '#070914',
      heroScrim: 0.64,
      radiusMd: 12,
      shadowStrength: 80,
      fontPairing: 'minimal'
    }
  },
  {
    id: 'black-sea-night',
    name: 'Чёрное море ночью',
    mode: 'dark',
    description: 'Тёмный морской сапфир с тёплым золотым акцентом',
    tokens: {
      bgPage: '#09111f',
      bgSurface: '#101c31',
      bgSubtle: '#192a46',
      textPrimary: '#edf3fc',
      textMuted: '#95a8c9',
      accent: '#e0a93b',
      bgHeroInk: '#050a14',
      heroScrim: 0.62,
      radiusMd: 10,
      shadowStrength: 76,
      fontPairing: 'classic'
    }
  },
  {
    id: 'espresso-vintage',
    name: 'Кофейный винтаж',
    mode: 'dark',
    description: 'Тёплый тёмный эспрессо и карамельное свечение',
    tokens: {
      bgPage: '#17120e',
      bgSurface: '#231b15',
      bgSubtle: '#32271e',
      textPrimary: '#f5ede4',
      textMuted: '#b8a695',
      accent: '#d68c45',
      bgHeroInk: '#0f0b08',
      heroScrim: 0.6,
      radiusMd: 12,
      shadowStrength: 72,
      fontPairing: 'classic'
    }
  },
  {
    id: 'emerald-taiga',
    name: 'Изумрудная тайга',
    mode: 'dark',
    description: 'Глубокий малахитовый сумрак и мятное сияние',
    tokens: {
      bgPage: '#081615',
      bgSurface: '#0f2523',
      bgSubtle: '#183633',
      textPrimary: '#e9f6f4',
      textMuted: '#93b6b1',
      accent: '#2ec4a6',
      bgHeroInk: '#050f0e',
      heroScrim: 0.62,
      radiusMd: 12,
      shadowStrength: 75,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'amethyst-night',
    name: 'Виноградная ночь',
    mode: 'dark',
    description: 'Тёмный вечерний аметист и мягкое розовое золото',
    tokens: {
      bgPage: '#140f1c',
      bgSurface: '#1f172b',
      bgSubtle: '#2c223d',
      textPrimary: '#f3eef9',
      textMuted: '#ada0c4',
      accent: '#d46aa3',
      bgHeroInk: '#0c0812',
      heroScrim: 0.63,
      radiusMd: 14,
      shadowStrength: 75,
      fontPairing: 'minimal'
    }
  },
  {
    id: 'aurora-borealis',
    name: 'Северное сияние',
    mode: 'dark',
    description: 'Арктическая ночь и яркое бирюзовое сияние',
    tokens: {
      bgPage: '#07131a',
      bgSurface: '#0e212d',
      bgSubtle: '#173242',
      textPrimary: '#eaf7fa',
      textMuted: '#8fb7c4',
      accent: '#2ce0a7',
      bgHeroInk: '#040b10',
      heroScrim: 0.64,
      radiusMd: 12,
      shadowStrength: 78,
      fontPairing: 'unbounded'
    }
  },
  {
    id: 'tokyo-rain',
    name: 'Токийский дождь',
    mode: 'dark',
    description: 'Мокрый вечерний асфальт и коралловые огни',
    tokens: {
      bgPage: '#0d1018',
      bgSurface: '#161b29',
      bgSubtle: '#222a3e',
      textPrimary: '#f1f3fa',
      textMuted: '#9aa3bf',
      accent: '#f05d73',
      bgHeroInk: '#080a10',
      heroScrim: 0.64,
      radiusMd: 10,
      shadowStrength: 80,
      fontPairing: 'minimal'
    }
  }
];

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 13, g: 28, b: 38 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function getRelativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function shiftBrightness(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  if (amount < 0) {
    const f = 1 + amount;
    return rgbToHex(r * f, g * f, b * f);
  }
  return rgbToHex(
    r + (255 - r) * amount,
    g + (255 - g) * amount,
    b + (255 - b) * amount
  );
}

function mixHex(hexA, hexB, ratio) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r * (1 - ratio) + b.r * ratio,
    a.g * (1 - ratio) + b.g * ratio,
    a.b * (1 - ratio) + b.b * ratio
  );
}

/**
 * Generates an aesthetically harmonious, WCAG-AA readable custom palette on demand.
 */
export function generateRandomThemeTokens(preferDark = Math.random() > 0.5) {
  const baseHue = Math.floor(Math.random() * 360);
  const accentHue = (baseHue + (Math.random() > 0.45 ? 18 : 155)) % 360;
  const radiusMd = [6, 8, 10, 12, 14, 16][Math.floor(Math.random() * 6)];
  const pairings = ['unbounded', 'classic', 'minimal'];
  const fontPairing = pairings[Math.floor(Math.random() * pairings.length)];

  if (preferDark) {
    return {
      bgPage: hslToHex(baseHue, 28, 8),
      bgSurface: hslToHex(baseHue, 26, 13),
      bgSubtle: hslToHex(baseHue, 24, 19),
      textPrimary: hslToHex(baseHue, 22, 95),
      textMuted: hslToHex(baseHue, 18, 69),
      accent: hslToHex(accentHue, 74, 58),
      bgHeroInk: hslToHex(baseHue, 34, 5),
      heroScrim: 0.62,
      radiusMd,
      shadowStrength: 75,
      fontPairing
    };
  }

  return {
    bgPage: hslToHex(baseHue, 24, 95),
    bgSurface: '#ffffff',
    bgSubtle: hslToHex(baseHue, 24, 89),
    textPrimary: hslToHex(baseHue, 34, 13),
    textMuted: hslToHex(baseHue, 18, 37),
    accent: hslToHex(accentHue, 74, 38),
    bgHeroInk: hslToHex(baseHue, 36, 10),
    heroScrim: 0.55,
    radiusMd,
    shadowStrength: 56,
    fontPairing
  };
}

export function loadUserThemes() {
  try {
    const raw = localStorage.getItem(USER_THEMES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserTheme(name, tokens) {
  const list = loadUserThemes();
  const isDark = getRelativeLuminance(tokens.bgPage) < 0.35;
  const item = {
    id: `user-${Date.now()}`,
    name: String(name || '').trim().slice(0, 28) || 'Моя тема',
    mode: isDark ? 'dark' : 'light',
    isUserTheme: true,
    tokens: { ...tokens }
  };
  list.unshift(item);
  try {
    localStorage.setItem(USER_THEMES_STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
  } catch {
    // Ignore storage quota errors
  }
  return item;
}

export function deleteUserTheme(id) {
  const next = loadUserThemes().filter((t) => t.id !== id);
  try {
    localStorage.setItem(USER_THEMES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function getPresetById(id) {
  const builtIn = THEME_PRESETS.find((p) => p.id === id);
  if (builtIn) return builtIn;
  const userSaved = loadUserThemes().find((p) => p.id === id);
  return userSaved || THEME_PRESETS[0];
}

export function loadSavedThemeState() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem('gorizont_theme_v2');
    if (!raw) {
      return { presetId: 'nordic', isCustom: false, tokens: { ...THEME_PRESETS[0].tokens } };
    }
    const parsed = JSON.parse(raw);
    const base = getPresetById(parsed.presetId);
    return {
      presetId: base.id,
      isCustom: Boolean(parsed.isCustom),
      tokens: {
        ...THEME_PRESETS[0].tokens,
        ...base.tokens,
        ...(parsed.tokens || {})
      }
    };
  } catch {
    return { presetId: 'nordic', isCustom: false, tokens: { ...THEME_PRESETS[0].tokens } };
  }
}

export function encodeThemeCode(tokens) {
  try {
    const clean = {
      bgPage: tokens.bgPage,
      bgSurface: tokens.bgSurface,
      bgSubtle: tokens.bgSubtle,
      textPrimary: tokens.textPrimary,
      textMuted: tokens.textMuted,
      accent: tokens.accent,
      bgHeroInk: tokens.bgHeroInk,
      heroScrim: Number(tokens.heroScrim),
      radiusMd: Number(tokens.radiusMd),
      shadowStrength: Number(tokens.shadowStrength ?? 60),
      fontPairing: tokens.fontPairing || 'unbounded'
    };
    return btoa(unescape(encodeURIComponent(JSON.stringify(clean))));
  } catch {
    return '';
  }
}

export function decodeThemeCode(code) {
  try {
    const raw = decodeURIComponent(escape(atob(String(code || '').trim())));
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.bgPage || !parsed.accent) {
      return null;
    }
    return {
      ...THEME_PRESETS[0].tokens,
      ...parsed
    };
  } catch {
    return null;
  }
}

export function saveThemeState(themeState) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(themeState));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Applies all CSS custom properties derived from a theme token set to :root.
 * Automatically preserves WCAG AA button foreground contrast, borders, shadows, and fonts.
 */
export function applyThemeTokens(tokens) {
  const root = document.documentElement;
  const pageLum = getRelativeLuminance(tokens.bgPage);
  const isDarkPage = pageLum < 0.35;

  const accentLum = getRelativeLuminance(tokens.accent);
  const accentHover = accentLum > 0.38
    ? shiftBrightness(tokens.accent, -0.15)
    : shiftBrightness(tokens.accent, -0.18);
  const accentText = accentLum > 0.42 ? '#0d1c26' : '#ffffff';

  const textRgb = hexToRgb(tokens.textPrimary);
  const pageRgb = hexToRgb(tokens.bgPage);
  const heroRgb = hexToRgb(tokens.bgHeroInk);
  const accentRgb = hexToRgb(tokens.accent);

  const borderSubtle = isDarkPage
    ? `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.14)`
    : `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.12)`;
  const borderStrong = isDarkPage
    ? `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.28)`
    : `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.24)`;

  const headerScrolledBg = `rgba(${pageRgb.r}, ${pageRgb.g}, ${pageRgb.b}, 0.94)`;
  const composerBarBg = mixHex(tokens.bgSurface, tokens.bgSubtle, 0.36);
  const skeletonHighlight = isDarkPage
    ? shiftBrightness(tokens.bgSubtle, 0.1)
    : shiftBrightness(tokens.bgSubtle, 0.35);

  const scrimMid = Math.max(0.18, Number(tokens.heroScrim) - 0.18).toFixed(2);
  const scrimTop = Number(tokens.heroScrim).toFixed(2);
  const scrimBottom = Math.min(0.92, Number(tokens.heroScrim) + 0.18).toFixed(2);

  const radiusMd = Math.max(0, Math.min(24, Number(tokens.radiusMd) || 0));
  const radiusSm = Math.max(0, Math.round(radiusMd * 0.6));

  const shadowAmt = Math.max(0, Math.min(100, Number(tokens.shadowStrength ?? 60))) / 100;
  const composerShadowAlpha = (0.14 + shadowAmt * 0.32).toFixed(2);
  const cardShadowAlpha = (0.04 + shadowAmt * 0.14).toFixed(2);
  const accentGlow = `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${(0.18 + shadowAmt * 0.16).toFixed(2)})`;

  const pairing = FONT_PAIRINGS.find((f) => f.id === tokens.fontPairing) || FONT_PAIRINGS[0];

  root.style.setProperty('--bg-page', tokens.bgPage);
  root.style.setProperty('--bg-surface', tokens.bgSurface);
  root.style.setProperty('--bg-subtle', tokens.bgSubtle);
  root.style.setProperty('--bg-composer-bar', composerBarBg);
  root.style.setProperty('--bg-hero-ink', tokens.bgHeroInk);
  root.style.setProperty('--header-scrolled-bg', headerScrolledBg);
  root.style.setProperty('--skeleton-highlight', skeletonHighlight);
  root.style.setProperty('--text-primary', tokens.textPrimary);
  root.style.setProperty('--text-muted', tokens.textMuted);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-hover', accentHover);
  root.style.setProperty('--accent-text', accentText);
  root.style.setProperty('--accent-glow', accentGlow);
  root.style.setProperty('--focus-ring', tokens.accent);
  root.style.setProperty('--border-subtle', borderSubtle);
  root.style.setProperty('--border-strong', borderStrong);
  root.style.setProperty('--radius-md', `${radiusMd}px`);
  root.style.setProperty('--radius-sm', `${radiusSm}px`);
  root.style.setProperty('--composer-shadow', `0 24px 64px rgba(6, 15, 22, ${composerShadowAlpha})`);
  root.style.setProperty('--card-shadow-hover', `0 14px 36px rgba(6, 15, 22, ${cardShadowAlpha})`);
  root.style.setProperty('--font-display', pairing.display);
  root.style.setProperty('--font-body', pairing.body);
  root.style.setProperty(
    '--hero-scrim-gradient',
    `linear-gradient(180deg, rgba(${heroRgb.r}, ${heroRgb.g}, ${heroRgb.b}, ${scrimTop}) 0%, rgba(${heroRgb.r}, ${heroRgb.g}, ${heroRgb.b}, ${scrimMid}) 44%, rgba(${heroRgb.r}, ${heroRgb.g}, ${heroRgb.b}, ${scrimBottom}) 100%)`
  );
}
