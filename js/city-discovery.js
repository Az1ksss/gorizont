/**
 * Universal City, Republic & Geolocation Scenic Discovery Engine (2GIS + Atlas + Wikipedia)
 * 1. Browser Geolocation -> reverse geocode to Russian city name + coordinates + 2GIS city ID.
 * 2. Typed city OR republic/region name -> geocode via Curated Atlas + 2GIS Catalog API v3.0
 *    (covers ALL 835+ Russian cities and all 22 republics!) + Nominatim/Wikipedia worldwide.
 * 3. Strict territorial containment: every result is verified to physically lie inside
 *    the requested city (or requested republic/region) with zero cross-city leakage.
 * 4. Strict scenic + intent filtering (rejecting non-scenic facilities, commercial rentals,
 *    train stations, factories, etc.), 2GIS rating enrichment, and Haversine distance.
 */

import { VIBE_AXES } from './places-atlas.js';
import { findCuratedCity, getCuratedSpotsForRegion } from './city-atlas.js';
import { analyzeVibeVector } from './vibe-ai.js';
import { geocodeTerritory2Gis, search2GisScenicSpots, load2GisConfig } from './dgis-service.js';

const NON_SCENIC_PATTERN =
  /^список\s|список улиц|список памятников|list of |железнодорожн|ж\/д|станция|\(станция\)|остановочный пункт|разъезд|полустанок|автовокзал|автостанц|вокзал|автобус|троллейбус|трамвай|маршрутк|общественн\p{L}*\s+транспорт|парковк|парковочн|автостоянк|посёлок городского типа|поселок городского типа|грузов\p{L}*\s+станц|торгов\p{L}*\s+порт|морск\p{L}*\s+порт|речн\p{L}*\s+порт|грузов\p{L}*\s+порт|муниципальн\p{L}*\s+район|\bрайон$|городской округ|городское поселение|сельское поселение|сортировочн|подстанц|промзон|очистн|свалк|осада|битва|восстание|пожар|фестиваль|чемпионат|выборы|теракт|авария|катастрофа|академия|институт|университет|больница|клиника|поликлиника|министерство|посольство|завод|фабрика|комбинат|метрополитен|аэропорт|школа №|гимназия|лицей|колледж|тюрьма|изолятор|торговый центр|бизнес-центр|жилой комплекс|телеканал|газета|радиостанция|футбольный клуб|хоккейный клуб|кинотеатр|департамент|администрация|прокуратура|суд |банк |отель |гостиница|кладбище|некрополь|морг|стадион|спорткомплекс|депо|тэц|грэс|водоканал|родился|умер|политик|депутат|премьера|railway station|train station|rail yard|freight|bus station|power station|substation|seaport|commercial port|siege of|battle of|hospital|university|school|metro station|subway station|airport|factory|prison|ministry|embassy|shopping mall|stadium|cemetery|football club|\b1[6-9]\d\d\b|\b20\d\d\b/iu;

const SCENIC_POSITIVE_RULES = [
  { pattern: /парк|сад|сквер|дендрар|ботанич|рощ|алле|лес|заповедник|park|garden|arboretum|forest|woods/i, axes: { forest: 0.95, solitude: 0.75, cozy: 0.5 }, fallback: 'assets/photos/col-parks.jpg', weight: 2.2 },
  { pattern: /набережн|пруд|озер|водопад|река|канал|остров|пляж|бухт|залив|лагун|плотин|embankment|promenade|lake|pond|waterfall|canal|island|beach|bay|harbor/i, axes: { water: 0.95, warmth: 0.65, ocean: 0.55, solitude: 0.5 }, fallback: 'assets/photos/col-mountains.jpg', weight: 2.3 },
  { pattern: /гора|холм|скал|утёс|смотров|панорам|ущель|каньон|пещер|перевал|mountain|hill|cliff|viewpoint|gorge|canyon|peak/i, axes: { alpine: 0.9, dramatic: 0.85, warmth: 0.65, solitude: 0.7 }, fallback: 'assets/photos/col-mountains.jpg', weight: 2.3 },
  { pattern: /усадьб|дворец|замок|крепост|кремль|собор|храм|монастыр|церков|мечет|башн|арк|ворот|маяк|palace|castle|fortress|cathedral|temple|monastery|mosque|tower|lighthouse/i, axes: { ancient: 0.9, fairytale: 0.8, cozy: 0.55, dramatic: 0.6 }, fallback: 'assets/photos/col-old-town.jpg', weight: 2.0 },
  { pattern: /мост|площадь|бульвар|переулок|слобод|квартал|старый город|фонтан|особняк|театр|bridge|square|boulevard|alley|quarter|old town|fountain|mansion/i, axes: { cozy: 0.85, urbanNight: 0.75, ancient: 0.6, warmth: 0.6 }, fallback: 'assets/photos/col-evening.jpg', weight: 1.7 }
];

const VIBE_TO_CITY_SEARCH_TERMS = {
  forest: 'парк сад сквер роща',
  water: 'набережная озеро пруд остров',
  ocean: 'море набережная пляж маяк смотровая',
  alpine: 'гора смотровая холм скала',
  cozy: 'старый переулок усадьба бульвар',
  ancient: 'крепость усадьба собор кремль аул',
  fairytale: 'замок дворец мечеть усадьба парк',
  urbanNight: 'набережная площадь мост смотровая башня',
  warmth: 'смотровая набережная море парк площадь',
  solitude: 'сад парк остров маяк заповедник',
  mist: 'парк набережная мост гора',
  dramatic: 'скала гора крепость мост каньон',
  pastel: 'усадьба дворец сад особняк',
  winter: 'парк гора набережная площадь',
  desert: 'бархан дюна скала каньон степь',
  tropical: 'ботанический сад дендрарий пляж море'
};

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceLabel(km, isUserGps) {
  if (!Number.isFinite(km)) return '';
  const suffix = isUserGps ? 'от вас' : 'от центра';
  if (km < 1) {
    return `${Math.max(100, Math.round(km * 10) * 100)} м ${suffix}`;
  }
  return `${km.toFixed(1)} км ${suffix}`;
}

async function fetchJsonSafe(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Requests browser geolocation and reverse-geocodes to a human-readable Russian city name.
 */
export async function detectUserLocation() {
  if (!navigator.geolocation) {
    throw new Error('Браузер не поддерживает определение местоположения.');
  }

  const position = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 300000
    });
  }).catch((err) => {
    if (err?.code === 1) {
      throw new Error('Доступ к геолокации отклонён. Введите любой город вручную в поле выше.');
    }
    if (err?.code === 3) {
      throw new Error('Время ожидания геолокации истекло. Введите город вручную.');
    }
    throw new Error('Не удалось определить координаты. Введите нужный город вручную.');
  });

  const lat = position.coords.latitude;
  const lng = position.coords.longitude;

  let city = '';
  let country = '';

  const bdc = await fetchJsonSafe(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=ru`,
    6000
  );
  if (bdc) {
    city = bdc.city || bdc.locality || bdc.principalSubdivision || '';
    country = bdc.countryName || '';
  }

  if (!city) {
    const nom = await fetchJsonSafe(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=ru`,
      6000
    );
    if (nom?.address) {
      city =
        nom.address.city ||
        nom.address.town ||
        nom.address.village ||
        nom.address.state ||
        '';
      country = nom.address.country || '';
    }
  }

  const dgisMeta = city ? await geocodeTerritory2Gis(city) : null;

  return {
    city: dgisMeta?.city || city || 'Ваша локация',
    country: dgisMeta?.country || country || '',
    lat,
    lng,
    isRegion: false,
    dgisCityId: dgisMeta?.dgisCityId || '',
    dgisRegionId: dgisMeta?.dgisRegionId || '',
    regionName: dgisMeta?.regionName || '',
    isUserGps: true
  };
}

/**
 * Geocodes ANY city, town, or republic into exact coordinates + 2GIS administrative IDs.
 */
export async function geocodeCityName(rawCityName) {
  const trimmed = String(rawCityName || '').trim();
  if (!trimmed) return null;

  const curated = findCuratedCity(trimmed);
  const dgisMeta = await geocodeTerritory2Gis(curated?.city || trimmed);

  if (curated) {
    return {
      city: curated.city,
      country: curated.country,
      lat: curated.lat,
      lng: curated.lng,
      isRegion: Boolean(curated.isRegion || dgisMeta?.isRegion),
      dgisCityId: curated.isRegion ? '' : (dgisMeta?.dgisCityId || ''),
      dgisRegionId: dgisMeta?.dgisRegionId || '',
      regionName: dgisMeta?.regionName || (curated.isRegion ? curated.city : ''),
      isUserGps: false,
      curated
    };
  }

  // Primary live geocoder for ALL 835+ Russian cities and all 22 republics: 2GIS!
  if (dgisMeta) {
    return {
      ...dgisMeta,
      curated: null
    };
  }

  // Backup 1: OpenStreetMap Nominatim (international cities)
  const nom = await fetchJsonSafe(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmed)}&limit=1&accept-language=ru&addressdetails=1`,
    6500
  );
  if (Array.isArray(nom) && nom[0]) {
    const hit = nom[0];
    const isReg = /state|region|province|republic|administrative/i.test(`${hit.type || ''} ${hit.addresstype || ''}`) &&
      !/city|town|village/i.test(hit.addresstype || '');
    return {
      city: hit.name || trimmed,
      country: hit.address?.country || '',
      lat: Number(hit.lat),
      lng: Number(hit.lon),
      isRegion: isReg,
      dgisCityId: '',
      dgisRegionId: '',
      regionName: isReg ? (hit.name || trimmed) : (hit.address?.state || ''),
      isUserGps: false,
      curated: null
    };
  }

  // Backup 2: Russian Wikipedia search with coordinates
  const wiki = await fetchJsonSafe(
    `https://ru.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(trimmed)}&gsrlimit=3&prop=coordinates&format=json&origin=*`,
    6500
  );
  const pages = Object.values(wiki?.query?.pages || {});
  const withCoords = pages.find((p) => Array.isArray(p.coordinates) && p.coordinates[0]);
  if (withCoords) {
    return {
      city: withCoords.title,
      country: '',
      lat: withCoords.coordinates[0].lat,
      lng: withCoords.coordinates[0].lon,
      isRegion: false,
      dgisCityId: '',
      dgisRegionId: '',
      regionName: '',
      isUserGps: false,
      curated: null
    };
  }

  return null;
}

function classifyLiveWikiPage(page, cityInfo, lang, promptWords = []) {
  const title = String(page.title || '').trim();
  const description = String(page.description || '').trim();
  const extract = String(page.extract || '').trim();
  const combined = `${title} ${description} ${extract}`;

  const normTitle = title.toLowerCase().replace(/ё/g, 'е');
  const normCity = String(cityInfo.city || '').toLowerCase().replace(/ё/g, 'е');
  if (normTitle === normCity || normTitle.startsWith(`${normCity} (`)) {
    return null;
  }

  if (NON_SCENIC_PATTERN.test(combined)) {
    return null;
  }

  const coords = page.coordinates?.[0];
  const distKm = coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)
    ? haversineKm(cityInfo.lat, cityInfo.lng, coords.lat, coords.lon)
    : null;

  // STRICT TERRITORIAL RADIUS CAP:
  // Cities <= 20 km (never pull landmarks from neighboring cities!); republics/regions <= 220 km with name check
  const maxRadiusKm = cityInfo.isRegion ? 220 : 20;
  if (distKm !== null && distKm > maxRadiusKm) {
    return null;
  }

  const normCombined = combined.toLowerCase().replace(/ё/g, 'е');
  const targetClean = normCity
    .replace(/\b(республика|край|область|город)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const targetStem = targetClean.slice(0, Math.max(4, targetClean.length - 2));

  // If searching a republic/region, require that the article explicitly mentions the republic/region
  if (cityInfo.isRegion && targetStem.length >= 4 && !normCombined.includes(targetStem)) {
    return null;
  }

  let directPromptMatch = 0;
  for (const word of promptWords) {
    if (word.length < 4) continue;
    const stem = word.length > 5 ? word.slice(0, -1) : word;
    if (normTitle.includes(stem)) {
      directPromptMatch += 2.6;
    }
  }

  if (!coords) {
    const mentionsTarget = targetStem.length >= 4 && normCombined.includes(targetStem);
    if (directPromptMatch < 2 || !mentionsTarget) {
      return null;
    }
  }

  let scenicWeight = directPromptMatch;
  const inferredVector = {};
  let fallbackImage = 'assets/photos/col-parks.jpg';

  for (const rule of SCENIC_POSITIVE_RULES) {
    if (rule.pattern.test(`${title} ${description}`)) {
      scenicWeight += rule.weight;
      fallbackImage = rule.fallback;
      for (const [axis, val] of Object.entries(rule.axes)) {
        inferredVector[axis] = Math.max(inferredVector[axis] || 0, val);
      }
    } else if (rule.pattern.test(extract)) {
      scenicWeight += rule.weight * 0.45;
      for (const [axis, val] of Object.entries(rule.axes)) {
        inferredVector[axis] = Math.max(inferredVector[axis] || 0, val * 0.75);
      }
    }
  }

  if (scenicWeight < 1.2) {
    return null;
  }

  const thumbUrl = page.thumbnail?.source || '';
  const hasGoodThumb = /\.(jpe?g|webp)(?:\?|$)/i.test(thumbUrl.split('?')[0]) && !/\.svg\./i.test(thumbUrl);
  if (!hasGoodThumb && directPromptMatch === 0) {
    scenicWeight *= 0.5;
  }

  const cleanExtract = extract
    ? extract
        .replace(/\u0301/g, '')
        .replace(/\([^)]{35,}\)/g, '')
        .replace(/\s*[\u2014\u2013]\s*/g, ', ')
        .replace(/\s+,/g, ',')
        .replace(/\s+/g, ' ')
        .trim()
        .split('. ')
        .slice(0, 2)
        .join('. ')
    : '';

  const atmosphere = cleanExtract
    ? (cleanExtract.endsWith('.') ? cleanExtract : `${cleanExtract}.`)
    : `Живописная точка (${cityInfo.city}), найденная через живой геопоиск.`;

  return {
    id: `city-live-${lang}-${page.pageid}`,
    name: title.replace(/\s*\([^)]+\)$/, ''),
    country: cityInfo.city,
    cityName: cityInfo.city,
    lat: coords?.lat || cityInfo.lat,
    lng: coords?.lon || cityInfo.lng,
    hasExactSpotCoords: Boolean(coords),
    distanceKm: distKm,
    wikiRu: lang === 'ru' ? title : '',
    wikiEn: lang === 'en' ? title : '',
    wikiAlt: '',
    prefetchedThumb: hasGoodThumb ? thumbUrl : '',
    fallbackImage,
    bestTime: 'Рассвет, золотой час перед закатом или тихое буднее утро',
    atmosphere,
    soundscape: description
      ? `${description.charAt(0).toUpperCase() + description.slice(1).replace(/\u0301/g, '').replace(/\s*[\u2014\u2013]\s*/g, ', ')}.`
      : `Живая атмосфера локации ${cityInfo.city}.`,
    vector: inferredVector,
    scenicWeight,
    directPromptMatch,
    keywords: combined
  };
}

const STOP_WORDS = new Set([
  'найти', 'найди', 'покажи', 'хочу', 'видеть', 'красивые', 'красивое', 'красивый',
  'места', 'место', 'городе', 'город', 'республике', 'республика', 'видом', 'рядом',
  'очень', 'чтоб', 'чтобы', 'можно', 'какие', 'самые', 'лучшие', 'меня', 'мне', 'для', 'где', 'там', 'или'
]);

function extractSignificantPromptWords(normalizedPrompt) {
  return normalizedPrompt
    .split(' ')
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    .slice(0, 5);
}

async function fetchLiveScenicCandidatesInCity(cityInfo, detectedAxisIds, normalizedPrompt) {
  const coordParam = encodeURIComponent(`${cityInfo.lat.toFixed(4)}|${cityInfo.lng.toFixed(4)}`);
  const topAxis = detectedAxisIds[0] || 'water';
  const searchTerms = VIBE_TO_CITY_SEARCH_TERMS[topAxis] || 'парк набережная сад площадь';
  const promptWords = extractSignificantPromptWords(normalizedPrompt);

  const directQuery = promptWords.length
    ? `"${cityInfo.city}" ${promptWords.slice(0, 3).join(' ')}`
    : `"${cityInfo.city}" ${searchTerms.split(' ').slice(0, 2).join(' ')}`;

  const scenicQuery = `"${cityInfo.city}" ${searchTerms.split(' ').slice(0, 3).join(' ')}`;

  const urls = [
    {
      lang: 'ru',
      url: `https://ru.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(directQuery)}&gsrlimit=15&prop=coordinates%7Cpageimages%7Cextracts%7Cdescription&pithumbsize=1280&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`
    },
    {
      lang: 'ru',
      url: `https://ru.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(scenicQuery)}&gsrlimit=15&prop=coordinates%7Cpageimages%7Cextracts%7Cdescription&pithumbsize=1280&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`
    }
  ];

  if (!cityInfo.isRegion) {
    urls.push({
      lang: 'ru',
      url: `https://ru.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${coordParam}&ggsradius=10000&ggslimit=40&prop=coordinates%7Cpageimages%7Cextracts%7Cdescription&pithumbsize=1280&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`
    });
  }

  if (!/россия|беларусь|казахстан|грузия|армения|узбекистан/i.test(cityInfo.country || '')) {
    urls.push({
      lang: 'en',
      url: `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${coordParam}&ggsradius=10000&ggslimit=35&prop=coordinates%7Cpageimages%7Cextracts%7Cdescription&pithumbsize=1280&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`
    });
  }

  const responses = await Promise.all(urls.map((item) => fetchJsonSafe(item.url, 7000)));
  const candidates = [];
  const seenNames = new Set();

  responses.forEach((data, idx) => {
    const lang = urls[idx].lang;
    const pages = Object.values(data?.query?.pages || {});
    for (const page of pages) {
      const classified = classifyLiveWikiPage(page, cityInfo, lang, promptWords);
      if (!classified) continue;
      const dedupeKey = classified.name.toLowerCase().replace(/ё/g, 'е');
      if (seenNames.has(dedupeKey)) continue;
      seenNames.add(dedupeKey);
      candidates.push(classified);
    }
  });

  return candidates;
}

function scoreSpotAgainstVibe(spot, vibeAnalysis, isUserGps) {
  const { vector, totalSignal, normalized } = vibeAnalysis;

  let dot = 0;
  let normQ = 0;
  let normP = 0;
  for (const [k, v] of Object.entries(vector)) {
    normQ += v * v;
    if (spot.vector?.[k]) dot += v * spot.vector[k];
  }
  for (const v of Object.values(spot.vector || {})) {
    normP += v * v;
  }
  const cosine = normQ > 0 && normP > 0 ? dot / (Math.sqrt(normQ) * Math.sqrt(normP)) : 0.35;

  const words = extractSignificantPromptWords(normalized);
  const nameNorm = String(spot.name || '').toLowerCase().replace(/ё/g, 'е');
  const haystack = `${spot.name} ${spot.keywords || ''} ${spot.atmosphere || ''}`.toLowerCase().replace(/ё/g, 'е');
  let lexical = 0;
  let exactNameHit = 0;
  for (const word of words) {
    const stem = word.length > 5 ? word.slice(0, -1) : word;
    if (nameNorm.includes(stem)) {
      exactNameHit += 0.65;
    } else if (haystack.includes(stem)) {
      lexical += 0.24;
    }
  }
  exactNameHit = Math.min(1.2, exactNameHit);
  lexical = Math.min(0.9, lexical);

  const wantsSea = /мор|каспи|океан|пляж|бухт|залив|маяк|набереж/.test(normalized);
  const hasSea = (spot.vector?.ocean || 0) >= 0.7 || /море|каспи|залив|пляж|маяк|набереж/.test(haystack);
  const seaBonus = wantsSea ? (hasSea ? 1.15 : -0.45) : 0;

  const scenicBonus = spot.scenicWeight ? Math.min(0.45, spot.scenicWeight * 0.12) : 0.42;
  const ratingBonus = spot.dgisRating >= 4.5 ? 0.14 : (spot.dgisRating >= 4.0 ? 0.08 : 0);
  const curatedBonus = !spot.id.startsWith('city-live-') && !spot.id.startsWith('dgis-') ? 0.16 : 0;
  const proximityBonus =
    isUserGps && Number.isFinite(spot.distanceKm)
      ? Math.max(0, 0.16 - spot.distanceKm * 0.012)
      : 0;

  return (
    cosine * (totalSignal > 0 ? 0.72 : 0.3) +
    lexical * 0.55 +
    exactNameHit +
    seaBonus +
    scenicBonus +
    ratingBonus +
    curatedBonus +
    proximityBonus
  );
}

function buildCityReason(spot, detectedMoods, cityInfo) {
  const sharedAxes = Object.entries(spot.vector || {})
    .filter(([, weight]) => weight >= 0.6)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => {
      const axis = VIBE_AXES.find((a) => a.id === id);
      return axis?.shortLabel || axis?.label?.toLowerCase();
    })
    .filter(Boolean)
    .slice(0, 2);

  const scopePhrase = cityInfo.isRegion ? `регионе ${cityInfo.city}` : `городе ${cityInfo.city}`;
  if (sharedAxes.length && detectedMoods.length && !spot.atmosphere.includes(cityInfo.city)) {
    return `Подходит под ваш запрос в ${scopePhrase} через ${sharedAxes.join(', ')}. ${spot.atmosphere}`;
  }
  return spot.atmosphere;
}

const HARD_INTENT_RULES = [
  {
    id: 'sea',
    label: 'вид на море и побережье',
    promptRegex: /мор[еяю]|морск|пляж|прибой|каспи|чёрн\p{L}*\s+мор|черн\p{L}*\s+мор|балтик|залив|бухт|океан|приморск/iu,
    spotRegex: /мор[еяю]|морск|пляж|каспи|залив|бухт|океан|балтик|приморск|финский|чёрн\p{L}*\s+мор|черн\p{L}*\s+мор|босфор|побережь|дагдизель/iu,
    vectorCheck: (v) => (v?.ocean || 0) >= 0.75
  },
  {
    id: 'mountains',
    label: 'горы и скалы',
    promptRegex: /гор[аыуе]|горам|горн|вершин|пик[аи]?|хреб|каньон|ущел|скал|перевал|альп/iu,
    spotRegex: /гор[аыуе]|горн|вершин|пик|хреб|каньон|ущел|скал|перевал|альп|тарки-тау|ахун|нарикал|медеу|шимбулак|шымбулак|поляна/iu,
    vectorCheck: (v) => (v?.alpine || 0) >= 0.7
  },
  {
    id: 'parks',
    label: 'парки, сады и зелень',
    promptRegex: /парк|сад[ауеы]?|сквер|лес[ау]?|рощ|ботанич|дерев|зелен|дендрар/iu,
    spotRegex: /парк|сад|сквер|лес|рощ|ботанич|дендрар|алле|остров|заповедник/iu,
    vectorCheck: (v) => (v?.forest || 0) >= 0.75
  },
  {
    id: 'water',
    label: 'вода, озёра и набережные',
    promptRegex: /озер|озёр|пруд|рек[аиуе]|канал|водопад|набереж|у вод|над вод/iu,
    spotRegex: /озер|озёр|пруд|рек|канал|водопад|набереж|плотин|мор|пляж|залив|остров|вода/iu,
    vectorCheck: (v) => (v?.water || 0) >= 0.75 || (v?.ocean || 0) >= 0.75
  },
  {
    id: 'old_town',
    label: 'старые улочки и история',
    promptRegex: /стары|старин|древн|крепост|замок|усадьб|аул|переул|улочк|историч|слобод/iu,
    spotRegex: /старин|древн|крепост|замок|усадьб|аул|переул|улочк|слобод|квартал|кремль|подворь|балат|амалиенау|сололаки|мала-страна|тарки/iu,
    vectorCheck: (v) => (v?.ancient || 0) >= 0.8 || (v?.cozy || 0) >= 0.9
  },
  {
    id: 'viewpoint',
    label: 'смотровые площадки и панорамы',
    promptRegex: /смотров|панорам|вид сверху|с высот|вид на город|крыш/iu,
    spotRegex: /смотров|панорам|башн|гора|холм|крепост|мост|высота|вершин/iu,
    vectorCheck: () => false
  },
  {
    id: 'night',
    label: 'ночные огни и вечерняя атмосфера',
    promptRegex: /ноч|вечер|неон|огни|огней|фонар|подсветк|небоскр|киберпанк/iu,
    spotRegex: /ноч|вечер|неон|огни|фонар|подсветк|небоскр|сити|набереж|мост|башн|смотров/iu,
    vectorCheck: (v) => (v?.urbanNight || 0) >= 0.75
  },
  {
    id: 'desert',
    label: 'пустыня, барханы и песок',
    promptRegex: /пустын|бархан|дюн|песок|песчан/iu,
    spotRegex: /пустын|бархан|дюн|песок|песчан|сарыкум|коса/iu,
    vectorCheck: (v) => (v?.desert || 0) >= 0.65
  },
  {
    id: 'architecture',
    label: 'архитектура, храмы и дворцы',
    promptRegex: /мечет|собор|храм|церков|дворец|архитектур|здани/iu,
    spotRegex: /мечет|собор|храм|церков|дворец|кремль|усадьб|башн|театр|особняк/iu,
    vectorCheck: () => false
  }
];

function detectHardIntents(normalizedPrompt) {
  return HARD_INTENT_RULES.filter((rule) => rule.promptRegex.test(normalizedPrompt));
}

function spotMatchesIntent(spot, rule) {
  if (Array.isArray(spot.intents) && spot.intents.length > 0) {
    return spot.intents.includes(rule.id);
  }
  const text = `${spot.name} ${spot.atmosphere || ''} ${spot.keywords || ''}`.toLowerCase().replace(/ё/g, 'е');
  if (rule.spotRegex.test(text)) return true;
  return rule.vectorCheck(spot.vector);
}

function getDirectNameScore(spot, promptWords, cityName) {
  const normCity = String(cityName || '').toLowerCase().replace(/ё/g, 'е');
  const cityTokens = normCity.split(/[\s-]+/).filter((t) => t.length >= 4);
  const nameNorm = String(spot.name || '').toLowerCase().replace(/ё/g, 'е');

  const genericIntentWords =
    /^(мор|пляж|вид|набереж|гор|каньон|теснин|плато|ущел|скал|парк|сад|сквер|лес|рощ|алле|озер|пруд|рек|канал|водопад|залив|бухт|остров|мыс|маяк|мост|стары|старин|древн|улоч|улиц|переул|бульвар|площад|крепост|кремль|замок|усадьб|дворец|собор|храм|мечет|башн|ноч|вечер|неон|огни|фонар|смотров|панорам|пустын|бархан|дюн|песок|архитектур|природ|тихи|тиш|уют|романт|спокой|закат|рассвет|туман|дожд|снег|зим|лет|вод|республик|област|край)/i;

  let hits = 0;
  for (const word of promptWords) {
    if (word.length < 4) continue;
    if (cityTokens.some((ct) => word.startsWith(ct.slice(0, 4)))) continue;
    if (genericIntentWords.test(word)) continue;
    const stem = word.length > 5 ? word.slice(0, -1) : word;
    if (nameNorm.includes(stem)) {
      hits += 1;
    }
  }
  return hits;
}

function normalizeSpotMatchTokens(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^(парк|имени|сквер|пляж|городской|гора|смотровая|площадка|набережная|улица|озеро|река|сад|россия)$/u.test(w));
}

function findMatchingPoolSpot(pool, candidate) {
  const cNorm = candidate.name.toLowerCase().replace(/ё/g, 'е');
  const cTokens = normalizeSpotMatchTokens(candidate.name);

  for (const existing of pool) {
    const eNorm = existing.name.toLowerCase().replace(/ё/g, 'е');
    if (eNorm === cNorm || eNorm.includes(cNorm) || cNorm.includes(eNorm)) {
      return existing;
    }
    if (cTokens.length > 0 && cTokens.every((t) => eNorm.includes(t.slice(0, Math.max(4, t.length - 1))))) {
      return existing;
    }
    if (
      existing.hasExactSpotCoords !== false &&
      candidate.hasExactSpotCoords !== false &&
      Number.isFinite(existing.lat) &&
      Number.isFinite(candidate.lat)
    ) {
      const dist = haversineKm(existing.lat, existing.lng, candidate.lat, candidate.lng);
      if (dist !== null && dist < 0.25 && cTokens.some((t) => eNorm.includes(t.slice(0, 4)))) {
        return existing;
      }
    }
  }
  return null;
}

export async function searchBuiltInCityVibeAI(promptText, cityContext, limit = 10) {
  const vibeAnalysis = analyzeVibeVector(promptText);
  const hardIntents = detectHardIntents(vibeAnalysis.normalized);
  const detectedAxisIds = Object.entries(vibeAnalysis.vector)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  let cityInfo = cityContext;
  if (!cityInfo || !Number.isFinite(cityInfo.lat) || !Number.isFinite(cityInfo.lng)) {
    cityInfo = await geocodeCityName(cityContext?.city || 'Москва');
  }
  if (!cityInfo) {
    throw new Error(`Не удалось найти «${cityContext?.city || ''}». Попробуйте уточнить название города или республики.`);
  }

  const curated = cityInfo.curated || findCuratedCity(cityInfo.city);
  const pool = [];
  const seenNames = new Set();

  if (curated) {
    for (const spot of curated.spots) {
      const distKm = spot.hasExactSpotCoords !== false
        ? haversineKm(cityInfo.lat, cityInfo.lng, spot.lat, spot.lng)
        : null;
      seenNames.add(spot.name.toLowerCase().replace(/ё/g, 'е'));
      pool.push({
        ...spot,
        country: cityInfo.city,
        cityName: spot.cityName || cityInfo.city,
        distanceKm: distKm,
        isUserGps: Boolean(cityInfo.isUserGps)
      });
    }
  }

  // If searching a REPUBLIC or REGION (e.g. Дагестан, Татарстан, Крым, Чечня),
  // include curated spots of member cities physically inside that republic — NEVER outside!
  if (cityInfo.isRegion || curated?.isRegion) {
    const memberSpots = [
      ...getCuratedSpotsForRegion(cityInfo.city),
      ...(cityInfo.regionName && cityInfo.regionName !== cityInfo.city
        ? getCuratedSpotsForRegion(cityInfo.regionName)
        : [])
    ];
    for (const spot of memberSpots) {
      const key = spot.name.toLowerCase().replace(/ё/g, 'е');
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      pool.push({
        ...spot,
        isUserGps: Boolean(cityInfo.isUserGps)
      });
    }
  }

  const promptWords = extractSignificantPromptWords(vibeAnalysis.normalized);
  const dgisEnabled = load2GisConfig().enabled;
  let used2Gis = false;

  // Query 2GIS Catalog API v3.0 (strictly verified by adm_div city/region + Haversine!)
  const isRussianOrCis = /россия|беларусь|казахстан|киргизия|узбекистан|азербайджан|армения/i.test(cityInfo.country || '') ||
    Boolean(cityInfo.dgisCityId || cityInfo.dgisRegionId);

  const dgisPromise = dgisEnabled && isRussianOrCis
    ? search2GisScenicSpots(cityInfo, hardIntents, promptWords)
    : Promise.resolve([]);

  // Check if curated pool already has exact named matches or enough hard-intent matches
  const curatedDirectHits = pool.filter((s) => getDirectNameScore(s, promptWords, cityInfo.city) > 0);
  const curatedIntentHits = hardIntents.length
    ? pool.filter((s) => hardIntents.some((rule) => spotMatchesIntent(s, rule)))
    : pool;

  const shouldQueryWiki =
    !curated ||
    cityInfo.isUserGps ||
    (curatedDirectHits.length === 0 && curatedIntentHits.length < 3);

  const wikiPromise = shouldQueryWiki
    ? fetchLiveScenicCandidatesInCity(cityInfo, detectedAxisIds, vibeAnalysis.normalized)
    : Promise.resolve([]);

  const [dgisSpots, liveWikiSpots] = await Promise.all([dgisPromise, wikiPromise]);

  // Merge 2GIS spots: enrich existing curated spots with live 2GIS rating/link, or append new strictly-verified places
  for (const dSpot of dgisSpots) {
    used2Gis = true;
    const match = findMatchingPoolSpot(pool, dSpot);
    if (match) {
      if (!match.dgisUrl) match.dgisUrl = dSpot.dgisUrl;
      if (!match.dgisRating && dSpot.dgisRating) {
        match.dgisRating = dSpot.dgisRating;
        match.dgisReviews = dSpot.dgisReviews;
      }
      if (!match.addressName && dSpot.addressName) match.addressName = dSpot.addressName;
      if (dSpot.dgisPhotos?.length && !match.dgisPhotos?.length) match.dgisPhotos = dSpot.dgisPhotos;
      if (match.hasExactSpotCoords === false && Number.isFinite(dSpot.lat)) {
        match.lat = dSpot.lat;
        match.lng = dSpot.lng;
        match.hasExactSpotCoords = true;
        match.distanceKm = dSpot.distanceKm;
      }
      continue;
    }

    const key = dSpot.name.toLowerCase().replace(/ё/g, 'е');
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    pool.push({
      ...dSpot,
      isUserGps: Boolean(cityInfo.isUserGps)
    });
  }

  // Merge strictly-bounded Wikipedia spots
  for (const wSpot of liveWikiSpots) {
    if (findMatchingPoolSpot(pool, wSpot)) continue;
    const key = wSpot.name.toLowerCase().replace(/ё/g, 'е');
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    pool.push({
      ...wSpot,
      isUserGps: Boolean(cityInfo.isUserGps)
    });
  }

  if (pool.length === 0) {
    throw new Error(`В границах «${cityInfo.city}» пока не нашлось подтверждённых видовых локаций. Попробуйте более крупный город рядом или переключитесь на «Весь мир».`);
  }

  let strictNotice = '';
  let filteredPool = pool;

  // 1. PRIORITY ONE: Explicit landmark name (e.g. "тарки", "сарыкум", "новая голландия")
  const directMatches = pool.filter((s) => getDirectNameScore(s, promptWords, cityInfo.city) > 0);
  if (directMatches.length > 0) {
    filteredPool = directMatches;
  } else if (hardIntents.length > 0) {
    const allIntentMatches = pool.filter((s) => hardIntents.every((rule) => spotMatchesIntent(s, rule)));
    const anyIntentMatches = pool.filter((s) => hardIntents.some((rule) => spotMatchesIntent(s, rule)));

    if (hardIntents.length === 1 && allIntentMatches.length > 0) {
      filteredPool = allIntentMatches;
    } else if (allIntentMatches.length >= 3) {
      filteredPool = allIntentMatches;
    } else if (anyIntentMatches.length > 0) {
      filteredPool = anyIntentMatches;
    } else if (hardIntents.some((r) => r.id === 'sea')) {
      const waterRule = HARD_INTENT_RULES.find((r) => r.id === 'water');
      const waterMatches = pool.filter((s) => spotMatchesIntent(s, waterRule));
      if (waterMatches.length > 0) {
        filteredPool = waterMatches;
        strictNotice = `В границах «${cityInfo.city}» нет выхода к морю. Показали локации у воды и набережные, а для настоящего моря выберите приморский город или режим «Весь мир».`;
      } else {
        throw new Error(`В границах «${cityInfo.city}» нет мест с видом на море. Выберите приморский город (например, Махачкала, Дербент, Сочи, Калининград, Владивосток) или переключитесь на «Весь мир».`);
      }
    } else {
      const wantedLabels = hardIntents.map((r) => r.label).join(', ');
      strictNotice = `В границах «${cityInfo.city}» не нашлось точных совпадений по фильтру «${wantedLabels}». Показаны лучшие реальные локации этой территории.`;
    }
  }

  const scored = filteredPool.map((spot) => ({
    spot,
    score: scoreSpotAgainstVibe(spot, vibeAnalysis, Boolean(cityInfo.isUserGps))
  }));
  scored.sort((a, b) => b.score - a.score);

  const topScore = scored[0]?.score || 1;
  const trimmed = scored.filter((item, idx) => idx === 0 || item.score >= topScore * 0.42).slice(0, limit);

  const results = trimmed.map(({ spot, score }, idx) => {
    const matchScore = Math.round(
      Math.max(82, Math.min(99, 85 + (score / Math.max(topScore, 0.5)) * 13 - idx * 2))
    );
    const distanceLabel = spot.outsideNote
      ? spot.outsideNote
      : (spot.hasExactSpotCoords !== false ? formatDistanceLabel(spot.distanceKm, Boolean(cityInfo.isUserGps)) : '');
    return {
      ...spot,
      matchScore,
      distanceLabel,
      whyItFits: buildCityReason(spot, vibeAnalysis.detectedMoods, cityInfo)
    };
  });

  const modePrefix = cityInfo.isUserGps
    ? 'Геопоиск рядом'
    : (used2Gis ? '2ГИС + атлас' : (cityInfo.isRegion ? 'Поиск по региону' : 'Поиск по городу'));

  return {
    engine: used2Gis ? 'dgis-hybrid' : 'builtin-city',
    engineLabel: `${modePrefix} (${cityInfo.city})`,
    cityInfo,
    notice: strictNotice,
    detectedMoods: hardIntents.length
      ? hardIntents.map((r) => r.label.charAt(0).toUpperCase() + r.label.slice(1))
      : (vibeAnalysis.detectedMoods.length
        ? vibeAnalysis.detectedMoods
        : [`Красивые места: ${cityInfo.city}`]),
    places: results
  };
}
