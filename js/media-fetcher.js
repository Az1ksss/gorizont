/**
 * Freshness-First, Zero-Duplicate Batched Photograph Resolver (2026 -> 2025 -> 2024...)
 * - Supports 2GIS photo URLs (when unlocked on key), Wikimedia Commons Categories,
 *   Russian/English Wikipedia, Wikimedia Commons Title Search, and Geotagged Commons Files
 *   around exact 2GIS GPS coordinates (works across all 835+ Russian cities!)
 * - Strict landscape framing & anti-junk filtering (zero trains, prisons, signs, archives, maps)
 * - Strict global cross-card deduplication (keys, burst series, AND fallback photos!)
 */

const mediaCache = new Map();

const EXCLUDED_FILE_PATTERN =
  /(?:^|[_\s\-.])(map|coat|arms|flag|logo|seal|locator|diagram|chart|icon|symbol|emblem|crest|wappen|blason|escudo|bandera|drapeau|schema|graph|commons-logo|edit-clear|question_book|karte|carte|mapa|blank|outline|relief|portrait|selfie|bust|coin|stamp|cpa|plaque|ticket|postage|museum_sign|castle_museum|museum_p\d|museum_exhibit|grave|tombstone|plan_of|drawing|sketch|painting|engraving|gravure|tunnel|parking|highway_sign|street_sign|road_sign|house_number|postcard|old_photo|vintage|historic|archive|retrophoto|exhibit|display|wc|toilet|toilets|meat_grinder|freight|tank_car|rail_yard|locomotive|train_station|railway_station|runway|airport|aerodrome|prison|bottle|bottles|market|bazaar|banner|lenin|hospital|school|cemetery|police|protest|accident|construction|garbage|trash|bus_stop|bus|trolleybus|tram|car_park|football|soccer|championship|quarterfinal|semifinal|stadium|arena|university|campus|renovated_and_enlarged|82k|me_at|posing)(?:[_\s\-.]|$)|(?:map|karte|carte|mapa)\.|открытк|марка|герб|флаг|схема|план|портрет|селфи|бюст|ленин|музей|экспонат|витрин|брус|архив|дореволюц|советск|мясорубк|цистерн|товарн\p{L}*\s+вагон|сортировочн|станция_тарки|аэропорт|аэродром|тюрьм|бутылк|рынок|базар|баннер|больниц|поликлиник|академи|университет|кампус|филиал_мгу|школ|кладбищ|могил|табличк|знак|парковк|стройк|автобус|троллейбус|трамвай|поезд|вагон|локомотив|тепловоз|электровоз|вокзал|митинг|авари|футбол|матч|стадион|арена|чемпионат|трасса|автодорог|перекрест|развязк|ул\.\s|улиц\p{L}*\s+.*\d{2}|18\d\d|19\d\d/iu;

const EXCLUDED_CAPTION_PATTERN =
  /музей истории|экспонат|витрин|брус плотины|почтовая марка|открытка|старое фото|архив|схема|карта|герб|флаг|картина|рисунок|живопись|гравюра|акварель|художник|железнодорожн\p{L}*\s+(?:станц|ветк|пут)|грузов\p{L}*\s+вагон|локомотив|тепловоз|цистерн|взлётно-посадоч|аэропорт|аэродром|тюрьм|рынок|бутылк|памятник ленину|бюст|больница|поликлиника|школа №|университет|кампус|филиал мгу|кладбище|мемориальная доска|баннер|футбол|матч|чемпионат|стадион|арена|автодорог|развязка|селфи|портрет|на фоне|museum exhibit|display case|postcard|postage stamp|coat of arms|location map|painting|watercolor|engraving|railway station|freight train|locomotive|runway|airport|prison|bust monument|lenin monument|banner|football match|champions league|quarterfinal|university|campus|renovated and enlarged|selfie|portrait of/iu;

const FALLBACK_POOL = [
  'assets/photos/col-parks.jpg',
  'assets/photos/col-sea.jpg',
  'assets/photos/col-old-town.jpg',
  'assets/photos/col-mountains.jpg',
  'assets/photos/col-evening.jpg',
  'assets/photos/col-north.jpg'
];

function normalizeSrc(src) {
  if (!src) return '';
  if (src.startsWith('//')) return `https:${src}`;
  return src;
}

function extractFilename(urlOrTitle) {
  const withoutQuery = String(urlOrTitle || '').split('?')[0];
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }
  const cleanTitle = decoded.replace(/^(?:File|Файл):/i, '');
  const parts = cleanTitle.split('/');
  const last = parts[parts.length - 1] || '';
  return last.replace(/^\d+px-/, '').replace(/^lossless-page\d+-\d+px-/, '');
}

function getFileKey(urlOrTitle) {
  return extractFilename(urlOrTitle).toLowerCase();
}

function getSeriesFingerprint(titleOrUrl) {
  const base = extractFilename(titleOrUrl)
    .replace(/\.[a-z]+$/i, '')
    .toLowerCase()
    .replace(/\(\d{4}[^)]*\)/g, ' ')
    .replace(/\b20\d\d[-_.]\d{2}[-_.]\d{2}\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[\s_\-.,()]+/g, ' ')
    .trim();
  return base || getFileKey(titleOrUrl);
}

function isCleanPhotoFile(titleOrUrl) {
  if (!titleOrUrl) return false;
  const filename = extractFilename(titleOrUrl);
  if (!filename) return false;
  if (!/\.(jpe?g|webp)$/i.test(filename)) return false;
  if (/\.svg\.|\.tif\.|\.gif\.|\.png$/i.test(filename)) return false;
  if (EXCLUDED_FILE_PATTERN.test(filename)) return false;
  return true;
}

function upgradeThumbWidth(url, targetWidth = 1280) {
  if (!url) return '';
  const normalized = normalizeSrc(url);
  if (normalized.includes('/thumb/')) {
    return normalized.replace(/\/(\d+)px-([^/?]+)/, (match, widthStr, filename) => {
      const width = Number(widthStr);
      if (width >= targetWidth) return match;
      return `/${targetWidth}px-${filename}`;
    });
  }
  return normalized;
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u0301/g, '')
    .replace(/\bw:/g, '')
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCaptureTimestampMs(imageInfo) {
  const origRaw = stripHtml(imageInfo?.extmetadata?.DateTimeOriginal?.value || '');
  const isoMatch = origRaw.match(/(\d{4})[-:](\d{2})[-:](\d{2})(?:[\sT](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (isoMatch) {
    const [, y, m, d, hh = '00', mm = '00', ss = '00'] = isoMatch;
    const ms = Date.parse(`${y}-${m}-${d}T${hh}:${mm}:${ss}Z`);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function parsePhotoYear(imageInfo, title) {
  const origRaw = stripHtml(imageInfo?.extmetadata?.DateTimeOriginal?.value || '');
  const origMatch = origRaw.match(/\b(18\d\d|19\d\d|20[0-2]\d)\b/);
  if (origMatch) return Number(origMatch[1]);

  const filename = extractFilename(title);
  const fileMatch = filename.match(/(?:^|[^\d])(18\d\d|19\d\d|20[0-2]\d)(?:[^\d]|$)/);
  if (fileMatch) return Number(fileMatch[1]);

  const tsMatch = String(imageInfo?.timestamp || '').match(/^(\d{4})-/);
  if (tsMatch) return Number(tsMatch[1]);
  return 0;
}

function scoreImageCandidate(candidate) {
  const { width = 0, height = 0, year = 0, caption = '', isCommonsCat = false, isGeoMatch = false } = candidate;
  if (width && height) {
    const ratio = width / height;
    // Reject low-res, vertical smartphone portraits, or ultra-thin strips
    if (width < 700 || ratio < 1.06 || ratio > 3.1) return -1000;
  }
  if (EXCLUDED_CAPTION_PATTERN.test(caption)) return -1000;
  if (year > 0 && year < 2011) return -900;

  let score = 0;
  if (year >= 2026) score += 1250;
  else if (year === 2025) score += 1080;
  else if (year === 2024) score += 940;
  else if (year === 2023) score += 810;
  else if (year >= 2020) score += 660;
  else if (year >= 2017) score += 460;
  else if (year >= 2014) score += 310;
  else if (year >= 2011) score += 140;
  else score += 260;

  if (width >= 1600) score += 90;
  else if (width >= 1000) score += 50;

  if (width && height) {
    const ratio = width / height;
    if (ratio >= 1.32 && ratio <= 2.05) score += 75;
    else if (ratio >= 1.18 && ratio <= 2.35) score += 35;
  }

  if (isCommonsCat) score += 50;
  if (isGeoMatch) score -= 45; // Prefer exact article/category photos slightly over generic geo-radius shots
  return score;
}

async function fetchJsonWithTimeout(url, timeoutMs = 5200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchWikiSummary(title, lang = 'en') {
  if (!title) return null;
  const encoded = encodeURIComponent(title.trim().replace(/ /g, '_'));
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}`;
  const data = await fetchJsonWithTimeout(url);
  if (!data || data.type === 'disambiguation') return null;

  const original = data.originalimage;
  const thumb = data.thumbnail;
  let imageUrl = '';
  let width = 0;
  let height = 0;

  if (original && original.source && isCleanPhotoFile(original.source)) {
    width = original.width || 0;
    height = original.height || 0;
    const isLandscapeEnough = !width || !height || width >= height * 1.05;
    if (isLandscapeEnough) {
      imageUrl = width > 1800 && thumb?.source
        ? upgradeThumbWidth(thumb.source, 1280)
        : normalizeSrc(original.source);
    }
  }

  if (!imageUrl && thumb && thumb.source && isCleanPhotoFile(thumb.source)) {
    width = thumb.width || 0;
    height = thumb.height || 0;
    const isLandscapeEnough = !width || !height || width >= height * 1.05;
    if (isLandscapeEnough) {
      imageUrl = upgradeThumbWidth(thumb.source, 1280);
    }
  }

  return {
    title: data.title || title,
    description: data.description || '',
    extract: data.extract || '',
    coordinates: data.coordinates || null,
    pageUrl: data.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encoded}`,
    imageUrl,
    width,
    height
  };
}

function buildCandidateFromImageInfoPage(page, placeName, { isCommonsCat = false, isGeoMatch = false } = {}) {
  const title = page.title || '';
  if (!isCleanPhotoFile(title)) return null;
  const ii = page.imageinfo?.[0];
  if (!ii) return null;

  const thumbUrl = upgradeThumbWidth(ii.thumburl || ii.url || '', 1280);
  if (!thumbUrl || !isCleanPhotoFile(thumbUrl)) return null;

  const year = parsePhotoYear(ii, title);
  const captureMs = parseCaptureTimestampMs(ii);
  const rawDesc = stripHtml(ii.extmetadata?.ImageDescription?.value || '');
  const cleanName = extractFilename(title)
    .replace(/\.[a-z]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  let captionBase = rawDesc && rawDesc.length >= 6 && rawDesc.length <= 105
    ? rawDesc
    : (cleanName.length >= 5 && cleanName.length <= 95 ? cleanName : placeName);

  if (/^(?:img|dsc|pxl|dgimg|photo|mvimg|vid|p\d{6}|20\d{6})\b/i.test(captionBase)) {
    captionBase = placeName;
  }

  const candidate = {
    url: thumbUrl,
    key: getFileKey(title || thumbUrl),
    seriesKey: getSeriesFingerprint(title || thumbUrl),
    captureMs,
    width: ii.width || 0,
    height: ii.height || 0,
    year,
    caption: captionBase.slice(0, 110),
    sourceUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/^Файл:/i, 'File:'))}`,
    isCommonsCat,
    isGeoMatch
  };
  candidate.score = scoreImageCandidate(candidate);
  return candidate.score > 0 ? candidate : null;
}

async function fetchCommonsCategoryFreshPhotos(categoryName, placeName) {
  if (!categoryName) return [];
  const cleanCat = categoryName.replace(/^Category:/i, '').trim();
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query` +
    `&generator=categorymembers` +
    `&gcmtitle=${encodeURIComponent(`Category:${cleanCat}`)}` +
    `&gcmtype=file` +
    `&gcmsort=timestamp` +
    `&gcmdir=desc` +
    `&gcmlimit=24` +
    `&prop=imageinfo` +
    `&iiprop=url%7Csize%7Ctimestamp%7Cextmetadata` +
    `&iiurlwidth=1280` +
    `&format=json&origin=*`;

  const data = await fetchJsonWithTimeout(url, 7000);
  const pages = Object.values(data?.query?.pages || {});
  const results = [];

  for (const page of pages) {
    if (!page.imageinfo) continue;
    const candidate = buildCandidateFromImageInfoPage(page, placeName, { isCommonsCat: true });
    if (candidate) results.push(candidate);
  }
  return results;
}

/**
 * Searches Wikimedia Commons File namespace (namespace=6) by exact place + city keywords.
 * Ideal for 2GIS-discovered parks, beaches, and viewpoints across all 835+ Russian cities.
 */
async function fetchCommonsTitleSearchPhotos(query, placeName, requiredHint = '') {
  if (!query || query.trim().length < 3) return [];
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query` +
    `&generator=search` +
    `&gsrnamespace=6` +
    `&gsrsearch=${encodeURIComponent(query.trim())}` +
    `&gsrlimit=18` +
    `&prop=imageinfo` +
    `&iiprop=url%7Csize%7Ctimestamp%7Cextmetadata` +
    `&iiurlwidth=1280` +
    `&format=json&origin=*`;

  const data = await fetchJsonWithTimeout(url, 6500);
  const pages = Object.values(data?.query?.pages || {});
  const hintClean = String(requiredHint || '').toLowerCase().replace(/ё/g, 'е').trim();
  const hintStem = hintClean.slice(0, Math.min(5, hintClean.length));
  const results = [];

  for (const page of pages) {
    if (!page.imageinfo) continue;
    const candidate = buildCandidateFromImageInfoPage(page, placeName, { isCommonsCat: false });
    if (!candidate) continue;
    if (hintStem.length >= 4) {
      const hay = `${page.title || ''} ${candidate.caption || ''}`.toLowerCase().replace(/ё/g, 'е');
      // Require the file/caption to actually belong to the requested city/place rather than a homonym in another city (e.g. Izberbash beach vs Makhachkala beach)
      if (!hay.includes(hintStem)) {
        continue;
      }
    }
    if (candidate.score > 100) results.push(candidate);
  }
  return results;
}

/**
 * Fetches real geotagged Wikimedia Commons photographs right around exact GPS coordinates
 * (especially powerful when 2GIS provides exact point coordinates in smaller towns).
 */
async function fetchCommonsGeoPhotos(lat, lng, radiusM, placeName) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return [];
  const coordParam = encodeURIComponent(`${lat.toFixed(5)}|${lng.toFixed(5)}`);
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query` +
    `&generator=geosearch` +
    `&ggsnamespace=6` +
    `&ggscoord=${coordParam}` +
    `&ggsradius=${Math.min(10000, Math.max(300, radiusM))}` +
    `&ggslimit=18` +
    `&prop=imageinfo` +
    `&iiprop=url%7Csize%7Ctimestamp%7Cextmetadata` +
    `&iiurlwidth=1280` +
    `&format=json&origin=*`;

  const data = await fetchJsonWithTimeout(url, 6500);
  const pages = Object.values(data?.query?.pages || {});
  const results = [];

  for (const page of pages) {
    if (!page.imageinfo) continue;
    const candidate = buildCandidateFromImageInfoPage(page, placeName, { isGeoMatch: true });
    if (candidate) results.push(candidate);
  }
  return results;
}

async function fetchWikiArticleFreshPhotos(title, lang, placeName) {
  if (!title) return { candidates: [], pageUrl: '' };
  const encoded = encodeURIComponent(title.trim());

  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query` +
    `&generator=images` +
    `&titles=${encoded}` +
    `&gimlimit=24` +
    `&prop=imageinfo` +
    `&iiprop=url%7Csize%7Ctimestamp%7Cextmetadata` +
    `&iiurlwidth=1280` +
    `&format=json&origin=*`;

  const data = await fetchJsonWithTimeout(url, 7000);
  const pages = Object.values(data?.query?.pages || {});
  const candidates = [];

  for (const page of pages) {
    if (!page.imageinfo) continue;
    const candidate = buildCandidateFromImageInfoPage(page, placeName);
    if (candidate) candidates.push(candidate);
  }

  return {
    candidates,
    pageUrl: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.trim().replace(/ /g, '_'))}`
  };
}

async function batchLookupCommonsCategories(places) {
  const categoryByPlaceId = new Map();
  const byLang = { ru: [], en: [] };

  for (const place of places) {
    if (place.commonsCategory) {
      categoryByPlaceId.set(place.id, place.commonsCategory);
      continue;
    }
    const cityNorm = String(place.cityName || '').toLowerCase().replace(/ё/g, 'е');
    const wikiRuNorm = String(place.wikiRu || '').toLowerCase().replace(/ё/g, 'е');
    // Skip Wikidata P373 lookup when wikiRu is only the generic city article — otherwise a park pulls random city uploads (stadiums, street signs, universities)
    if (place.wikiRu && wikiRuNorm !== cityNorm) {
      byLang.ru.push({ id: place.id, title: place.wikiRu });
    } else if (place.wikiEn) {
      byLang.en.push({ id: place.id, title: place.wikiEn });
    }
  }

  const qidToPlaceIds = new Map();

  for (const lang of ['ru', 'en']) {
    const items = byLang[lang];
    if (!items.length) continue;
    const titlesParam = items.map((i) => i.title).join('|');
    const url =
      `https://${lang}.wikipedia.org/w/api.php?action=query` +
      `&titles=${encodeURIComponent(titlesParam)}` +
      `&redirects=1&prop=pageprops&ppprop=wikibase_item&format=json&origin=*`;

    const data = await fetchJsonWithTimeout(url, 5500);
    const pages = Object.values(data?.query?.pages || {});
    const normMap = new Map();
    for (const p of pages) {
      const qid = p.pageprops?.wikibase_item;
      if (qid && p.title) normMap.set(p.title.toLowerCase(), qid);
    }
    for (const item of items) {
      const qid = normMap.get(item.title.toLowerCase());
      if (qid) {
        const list = qidToPlaceIds.get(qid) || [];
        list.push(item.id);
        qidToPlaceIds.set(qid, list);
      }
    }
  }

  const qids = [...qidToPlaceIds.keys()];
  if (qids.length) {
    const wdUrl =
      `https://www.wikidata.org/w/api.php?action=wbgetentities` +
      `&ids=${encodeURIComponent(qids.join('|'))}` +
      `&props=claims&format=json&origin=*`;
    const wdData = await fetchJsonWithTimeout(wdUrl, 5500);
    for (const qid of qids) {
      const p373 = wdData?.entities?.[qid]?.claims?.P373?.[0]?.mainsnak?.datavalue?.value;
      if (p373) {
        for (const placeId of qidToPlaceIds.get(qid) || []) {
          categoryByPlaceId.set(placeId, p373);
        }
      }
    }
  }

  return categoryByPlaceId;
}

function pickUniqueFallbackImage(place, batchUsedFallbacks) {
  const preferred = place.fallbackImage || 'assets/photos/col-parks.jpg';
  if (!batchUsedFallbacks || !batchUsedFallbacks.has(preferred)) {
    if (batchUsedFallbacks) batchUsedFallbacks.add(preferred);
    return preferred;
  }
  const alt = FALLBACK_POOL.find((url) => !batchUsedFallbacks.has(url)) || preferred;
  batchUsedFallbacks.add(alt);
  return alt;
}

/**
 * Selects up to 6 genuinely distinct shots per place:
 * 1) Never repeats an image file already shown on another card in the same search batch
 * 2) Never repeats near-identical burst photos taken seconds apart from the same camera walk
 * 3) Never repeats the same fallback image across cards
 */
function selectDistinctPlaceShots(place, rawCandidates, fallbackPageUrl, batchState, maxShots = 6) {
  const { batchUsedKeys, batchUsedFallbacks } = batchState;
  const deduped = new Map();
  for (const c of rawCandidates) {
    if (!c || !c.url) continue;
    const key = c.key || getFileKey(c.url);
    if (batchUsedKeys && batchUsedKeys.has(key)) continue;
    const prev = deduped.get(key);
    if (!prev || c.score > prev.score) {
      deduped.set(key, c);
    }
  }

  const sorted = [...deduped.values()].sort((a, b) => b.score - a.score);
  const maxForPlace = Number.isInteger(place.maxShots) ? place.maxShots : maxShots;

  const picked = [];
  const seriesCount = new Map();
  const pickedTimestamps = [];

  // Pass 1: pick the best shot from each DISTINCT photographer/series
  for (const c of sorted) {
    if (picked.length >= maxForPlace) break;
    const sKey = c.seriesKey || c.key;
    if (seriesCount.has(sKey)) continue;
    if (c.captureMs && pickedTimestamps.some((ts) => Math.abs(ts - c.captureMs) < 120000)) {
      continue;
    }
    picked.push(c);
    seriesCount.set(sKey, 1);
    if (c.captureMs) pickedTimestamps.push(c.captureMs);
  }

  // Pass 2: if a spot has only 1 series (e.g. a single 2026 walk), allow up to 2 well-spaced angles (>= 4 min apart)
  if (picked.length < 2) {
    for (const c of sorted) {
      if (picked.length >= 2) break;
      if (picked.includes(c)) continue;
      const sKey = c.seriesKey || c.key;
      const count = seriesCount.get(sKey) || 0;
      if (count >= 2) continue;
      if (c.captureMs && pickedTimestamps.some((ts) => Math.abs(ts - c.captureMs) < 240000)) {
        continue;
      }
      picked.push(c);
      seriesCount.set(sKey, count + 1);
      if (c.captureMs) pickedTimestamps.push(c.captureMs);
    }
  }

  // Pass 3: if still only 1 shot and a contrasting frame exists, include it
  if (picked.length < 2 && sorted.length >= 2) {
    const furthest = [...sorted].reverse().find((c) => !picked.includes(c));
    if (furthest) picked.push(furthest);
  }

  const safeFallback = pickUniqueFallbackImage(place, batchUsedFallbacks);

  // Reserve up to 3 backup URLs per place so any transient image error self-heals with a real photo before local fallback
  const reserveUrls = sorted
    .filter((c) => !picked.includes(c))
    .slice(0, 3)
    .map((c) => c.url);

  const chosen = picked.map((c, idx) => {
    if (batchUsedKeys) batchUsedKeys.add(c.key || getFileKey(c.url));
    const yearSuffix = c.year >= 2014 ? ` · ${c.year}` : '';
    const caption = c.caption.includes(String(c.year))
      ? c.caption
      : `${c.caption}${yearSuffix}`;
    return {
      url: c.url,
      backupUrl: reserveUrls[idx] || reserveUrls[0] || '',
      fallbackUrl: safeFallback,
      caption,
      year: c.year || 0,
      sourceUrl: c.sourceUrl || fallbackPageUrl || place.dgisUrl || '',
      isLive: true
    };
  });

  if (chosen.length === 0) {
    chosen.push({
      url: safeFallback,
      fallbackUrl: safeFallback,
      caption: `${place.name}, общий вид`,
      year: 0,
      sourceUrl: fallbackPageUrl || place.dgisUrl || '',
      isLive: false
    });
  }

  return {
    shots: chosen,
    wikiUrl: fallbackPageUrl || ''
  };
}

async function searchSpecificWikiTitleForSpot(place) {
  const query = `${place.name} ${place.cityName || ''}`.trim();
  if (!query) return '';
  const url =
    `https://ru.wikipedia.org/w/api.php?action=query&list=search` +
    `&srsearch=${encodeURIComponent(query)}&srlimit=4&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url, 5000);
  const hits = data?.query?.search || [];
  const cityLower = String(place.cityName || '').toLowerCase().replace(/ё/g, 'е');
  const spotWords = String(place.name || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^(городской|центральный|новый|старый|большой|малый|имени)$/u.test(w));

  for (const hit of hits) {
    const t = String(hit.title || '');
    const tLower = t.toLowerCase().replace(/ё/g, 'е');
    if (tLower === cityLower) continue;
    if (/станция|вокзал|метрополитен|завод|институт|университет|битва|осада|список |район$|область$|автобус/i.test(t)) continue;
    // Require the resolved Wikipedia title to actually match at least one word of the landmark name
    // so a beach like "Каменный пляж" in Makhachkala never resolves to another town like "Избербаш"
    const hasNameOverlap = spotWords.some((w) => tLower.includes(w.slice(0, Math.max(4, w.length - 1))));
    if (!hasNameOverlap) continue;
    return t;
  }
  return '';
}

async function fetchRawCandidatesForPlace(place, resolvedCommonsCat = '') {
  const cacheKey = `raw::${place.id || place.wikiRu || place.wikiEn || place.name}`;
  if (mediaCache.has(cacheKey)) {
    return mediaCache.get(cacheKey);
  }

  const candidates = [];
  let pageUrl = '';
  const commonsCat = resolvedCommonsCat || place.commonsCategory || '';

  // 0. If 2GIS returned direct photo URLs (unlocked tier), prioritize them first!
  if (Array.isArray(place.dgisPhotos) && place.dgisPhotos.length > 0) {
    place.dgisPhotos.forEach((pUrl, idx) => {
      if (!pUrl) return;
      candidates.push({
        url: pUrl,
        key: `dgis-${place.dgisId || place.id}-${idx}`,
        seriesKey: `dgis-${place.dgisId || place.id}-${idx}`,
        captureMs: 0,
        width: 1280,
        height: 850,
        year: 2026,
        caption: `${place.name} (2ГИС)`,
        sourceUrl: place.dgisUrl || '',
        score: 1350 - idx * 20
      });
    });
  }

  // 1. Curated or Wikidata P373 Commons Category (highest freshness & variety)
  if (commonsCat) {
    const catPhotos = await fetchCommonsCategoryFreshPhotos(commonsCat, place.name);
    candidates.push(...catPhotos);
  }

  // 2 & 3. Parallelized Wikipedia + Commons Title search when category alone returned < 3 distinct series
  const distinctSeriesCount = new Set(candidates.map((c) => c.seriesKey)).size;
  if (distinctSeriesCount < 3) {
    const preferRu = Boolean(place.wikiRu) && (!place.wikiEn || place.cityName);
    const primaryLang = preferRu ? 'ru' : 'en';
    let primaryTitle = preferRu ? place.wikiRu : place.wikiEn;

    if (preferRu && place.cityName && primaryTitle.toLowerCase() === place.cityName.toLowerCase() && !commonsCat) {
      const specificTitle = await searchSpecificWikiTitleForSpot(place);
      if (specificTitle) primaryTitle = specificTitle;
    }

    const cleanSpotName = String(place.name || '').replace(/[«»"()]/g, ' ').replace(/\s+/g, ' ').trim();
    const searchStr = place.cityName && !cleanSpotName.toLowerCase().includes(place.cityName.toLowerCase().slice(0, 5))
      ? `${cleanSpotName} ${place.cityName}`
      : cleanSpotName;

    const secondaryLang = preferRu ? 'en' : 'ru';
    const secondaryTitle = preferRu ? place.wikiEn : place.wikiRu;

    const [primaryArt, titlePhotos, secondaryArt] = await Promise.all([
      primaryTitle ? fetchWikiArticleFreshPhotos(primaryTitle, primaryLang, place.name) : Promise.resolve({ candidates: [], pageUrl: '' }),
      fetchCommonsTitleSearchPhotos(searchStr, place.name, place.cityName || cleanSpotName),
      secondaryTitle && secondaryTitle !== primaryTitle
        ? fetchWikiArticleFreshPhotos(secondaryTitle, secondaryLang, place.name)
        : Promise.resolve({ candidates: [], pageUrl: '' })
    ]);

    if (primaryArt.pageUrl) pageUrl = primaryArt.pageUrl;
    candidates.push(...primaryArt.candidates, ...titlePhotos);
    if (!pageUrl && secondaryArt.pageUrl) pageUrl = secondaryArt.pageUrl;
    candidates.push(...secondaryArt.candidates);

    if (new Set(candidates.map((c) => c.seriesKey)).size < 2 && place.cityName) {
      const specificTitle = await searchSpecificWikiTitleForSpot(place);
      if (specificTitle && specificTitle !== primaryTitle) {
        const specificArt = await fetchWikiArticleFreshPhotos(specificTitle, 'ru', place.name);
        if (!pageUrl) pageUrl = specificArt.pageUrl;
        candidates.push(...specificArt.candidates);
      }
    }
  }

  // 4. Geotagged Wikimedia Commons Files right around the exact GPS coordinates (works across 835+ cities!)
  if (
    new Set(candidates.map((c) => c.seriesKey)).size < 2 &&
    place.hasExactSpotCoords !== false &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng)
  ) {
    const nearGeo = await fetchCommonsGeoPhotos(place.lat, place.lng, 1200, place.name);
    candidates.push(...nearGeo);
    if (candidates.length < 2) {
      const townGeo = await fetchCommonsGeoPhotos(place.lat, place.lng, 4500, place.name);
      candidates.push(...townGeo);
    }
  }

  // 5. Final real-photo fallback from the city's Wikipedia article / Commons
  if (candidates.length === 0 && place.cityName) {
    const cityArt = await fetchWikiArticleFreshPhotos(place.cityName, 'ru', place.name);
    if (!pageUrl) pageUrl = cityArt.pageUrl;
    candidates.push(...cityArt.candidates);
  }

  if (new Set(candidates.map((c) => c.seriesKey)).size < 3 && place.wikiAlt) {
    const altArt = await fetchWikiArticleFreshPhotos(place.wikiAlt, 'en', place.name);
    candidates.push(...altArt.candidates);
  }

  if (candidates.length < 2 && place.prefetchedThumb && isCleanPhotoFile(place.prefetchedThumb)) {
    candidates.push({
      url: upgradeThumbWidth(place.prefetchedThumb, 1280),
      key: getFileKey(place.prefetchedThumb),
      seriesKey: getSeriesFingerprint(place.prefetchedThumb),
      captureMs: 0,
      width: 1280,
      height: 850,
      year: 0,
      caption: `${place.name}, общий вид`,
      sourceUrl: pageUrl,
      score: 240
    });
  }

  const bundle = { candidates, pageUrl };
  mediaCache.set(cacheKey, bundle);
  return bundle;
}

/**
 * Rate-limit-friendly batched media hydration with strict cross-card deduplication.
 */
export async function hydrateBatchScreenshots(places, onPlaceReady, existingBatchState = null) {
  const batchState = existingBatchState || {
    batchUsedKeys: new Set(),
    batchUsedFallbacks: new Set()
  };
  const catMap = await batchLookupCommonsCategories(places);

  for (let i = 0; i < places.length; i += 3) {
    const group = places.slice(i, i + 3);
    const bundles = await Promise.all(
      group.map((place) => fetchRawCandidatesForPlace(place, catMap.get(place.id) || ''))
    );
    group.forEach((place, idx) => {
      const bundle = bundles[idx];
      const result = selectDistinctPlaceShots(place, bundle.candidates, bundle.pageUrl, batchState, 6);
      onPlaceReady(place, result);
    });
  }
  return batchState;
}
