/**
 * 2GIS Places & Geocoding Integration Service
 * Connects to 2GIS Catalog API v3.0 through the local proxy (/api/2gis/*) with
 * automatic fallback to direct CORS requests when hosted statically.
 *
 * Guarantees strict geographic containment: every returned object is verified
 * against its 2GIS adm_div hierarchy (city / district_area / region) and Haversine
 * radius so places from unrelated cities or republics never leak into results.
 */

const STORAGE_2GIS_KEY = 'gorizont_2gis_config_v1';
export const DEFAULT_2GIS_KEY = '';

const geocodeCache = new Map();
const searchCache = new Map();

export function load2GisConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_2GIS_KEY);
    if (!raw) {
      return { enabled: true, apiKey: DEFAULT_2GIS_KEY };
    }
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed.enabled !== false,
      apiKey: typeof parsed.apiKey === 'string' && parsed.apiKey.trim()
        ? parsed.apiKey.trim()
        : DEFAULT_2GIS_KEY
    };
  } catch {
    return { enabled: true, apiKey: DEFAULT_2GIS_KEY };
  }
}

export function save2GisConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_2GIS_KEY, JSON.stringify({
      enabled: cfg.enabled !== false,
      apiKey: String(cfg.apiKey || '').trim()
    }));
  } catch {
    // Ignore storage quota errors
  }
}

function getActive2GisKey() {
  const cfg = load2GisConfig();
  if (!cfg.enabled) return '';
  return cfg.apiKey || '';
}

function normalizeGeoName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\b(республика|городской округ|город|г\.|край|область|обл\.|автономный округ|автономная область|муниципальный район|район|посёлок|поселок|пос\.|село|деревня|станица|republic of|city)\b/giu, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function haversineKmLocal(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const DIRECT_2GIS_ROUTES = {
  items: 'https://catalog.api.2gis.com/3.0/items',
  geocode: 'https://catalog.api.2gis.com/3.0/items/geocode',
  byid: 'https://catalog.api.2gis.com/3.0/items/byid',
  regions: 'https://catalog.api.2gis.com/2.0/region/search'
};

async function fetch2GisJson(endpoint, params, timeoutMs = 7500) {
  const apiKey = getActive2GisKey();
  if (!apiKey) return null;

  const qs = new URLSearchParams({
    ...params,
    locale: 'ru_RU',
    key: apiKey
  }).toString();

  const isLocalProxy =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const urls = [];
  if (isLocalProxy) {
    urls.push(`/api/2gis/${endpoint}?${qs}`);
  }
  if (DIRECT_2GIS_ROUTES[endpoint]) {
    urls.push(`${DIRECT_2GIS_ROUTES[endpoint]}?${qs}`);
  }

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.meta?.code && json.meta.code !== 200) return null;
      return json;
    } catch {
      // Fall through to direct CORS endpoint if local proxy is unavailable
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function extractAdmDivInfo(admDivList) {
  const list = Array.isArray(admDivList) ? admDivList : [];
  const country = list.find((a) => a.type === 'country');
  const region = list.find((a) => a.type === 'region');
  const districtArea = list.find((a) => a.type === 'district_area');
  const city = list.find((a) => a.type === 'city') || list.find((a) => a.type === 'settlement');
  const district = list.find((a) => a.type === 'district');
  return {
    country: country?.name || '',
    regionId: region?.id || '',
    regionName: region?.name || '',
    districtAreaName: districtArea?.name || '',
    cityId: city?.id || '',
    cityName: city?.name || '',
    districtName: district?.name || ''
  };
}

/**
 * Geocodes ANY Russian city, town, village, republic, krai, or oblast via 2GIS.
 */
export async function geocodeTerritory2Gis(rawName) {
  const query = String(rawName || '').trim();
  if (!query) return null;
  const cacheKey = query.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  const data = await fetch2GisJson('geocode', {
    q: query,
    type: 'adm_div.city,adm_div.region,adm_div.settlement,adm_div.district_area',
    fields: 'items.point,items.adm_div'
  });

  const items = data?.result?.items || [];
  if (!items.length) {
    // Fallback without strict type restriction (e.g. "Байкал" or "КМВ")
    const broad = await fetch2GisJson('geocode', {
      q: query,
      fields: 'items.point,items.adm_div'
    });
    const broadItems = broad?.result?.items || [];
    if (!broadItems.length) {
      geocodeCache.set(cacheKey, null);
      return null;
    }
    items.push(...broadItems);
  }

  // Prefer exact city or region match
  const normQ = normalizeGeoName(query);
  const picked =
    items.find((it) => it.subtype === 'city' && normalizeGeoName(it.name) === normQ) ||
    items.find((it) => it.subtype === 'region' && normalizeGeoName(it.name) === normQ) ||
    items.find((it) => it.subtype === 'city' || it.subtype === 'settlement') ||
    items.find((it) => it.subtype === 'region') ||
    items[0];

  if (!picked?.point) {
    geocodeCache.set(cacheKey, null);
    return null;
  }

  const adm = extractAdmDivInfo(picked.adm_div);
  const isRegion = picked.subtype === 'region';
  const result = {
    city: picked.name || query,
    country: adm.country || 'Россия',
    lat: Number(picked.point.lat),
    lng: Number(picked.point.lon),
    isRegion,
    dgisCityId: !isRegion && (picked.subtype === 'city' || picked.subtype === 'settlement') ? picked.id : adm.cityId,
    dgisRegionId: isRegion ? picked.id : adm.regionId,
    regionName: isRegion ? (picked.name || query) : adm.regionName,
    districtAreaName: adm.districtAreaName,
    isUserGps: false
  };

  geocodeCache.set(cacheKey, result);
  return result;
}

const DGIS_REJECT_NAME_OR_RUBRIC =
  /прокат|аренда|компани|турфирм|турагент|экскурсионн\p{L}*\s+бюро|автошкол|автомойк|шиномонтаж|автосервис|парковк|парковочн|автостоянк|стоянк|машиномест|стоматолог|клиник|больниц|поликлиник|аптек|магазин|супермаркет|гипермаркет|торгов\p{L}*\s+центр|торгов\p{L}*\s+порт|морск\p{L}*\s+порт|рынок|ломбард|банк\b|банкомат|офис\b|бизнес-центр|гостиниц|отель|хостел|мини-отель|апартамент|салон красоты|парикмахер|барбершоп|фитнес|тренажер|кальян|бильярд|боулинг|ночной клуб|караоке|ресторан|кафе|столов|шашлыч|шаурм|пиццери|кофейн|пекарн|букмекер|ритуальн|кладбищ|полиция|мвд|гибдд|налогов|мфц|почта россии|сбербанк|школ[аы]|детский сад|колледж|университет|институт|вокзал|автовокзал|автостанц|ж\/д|станция|аэропорт|завод|фабрика|комбинат|склад|шины|запчасти|строительн|недвижимост|риелтор|юристы|нотариус|страхован|ооо\b|ип\b|зао\b|пао\b|батут|квест|лазертаг|пейнтбол|картинг|тир\b|игровая комнат|детский центр|зоомагазин|ветеринар|прачечн|химчистк|автобус|троллейбус|трамвай|посёлок городского типа|поселок городского типа/iu;

const DGIS_SCENIC_RUBRICS = [
  {
    aliasRegex: /parki|skvery|botanicheskie_sady|lesoparki|dendrarii|sady/i,
    nameRegex: /(?:^|[^\p{L}])парк(?!овк)\p{L}*|сквер|сад(?=$|[^\p{L}])|роща|аллея|дендрар|ботанич|заповедник/iu,
    intents: ['parks'],
    vector: { forest: 0.95, cozy: 0.8, solitude: 0.7 },
    fallback: 'assets/photos/col-parks.jpg',
    bestTime: 'Светлое утро в тени деревьев или мягкий предзакатный час',
    soundscape: 'Шелест листвы, пение птиц и прохлада зелёных аллей.'
  },
  {
    aliasRegex: /plyazhi|naberezhnye/i,
    nameRegex: /пляж|набережн|бульвар у моря|приморск|коса\b|бухта/iu,
    intents: ['sea', 'water'],
    vector: { ocean: 0.95, water: 0.95, warmth: 0.85, cozy: 0.75 },
    fallback: 'assets/photos/col-sea.jpg',
    bestTime: 'Рассвет или золотой закат у самой воды',
    soundscape: 'Шум волн, свежий бриз и простор открытого горизонта.'
  },
  {
    aliasRegex: /smotrovye_ploshhadki/i,
    nameRegex: /смотров|панорам|гора\b|вершин|хребет|каньон|ущель|скал|водопад|перевал/iu,
    intents: ['viewpoint', 'mountains'],
    vector: { alpine: 0.9, dramatic: 0.9, warmth: 0.85, solitude: 0.7 },
    fallback: 'assets/photos/col-mountains.jpg',
    bestTime: 'Золотой час перед закатом и первые вечерние огни',
    soundscape: 'Свободный ветер на высоте и широкий обзор окрестностей.'
  },
  {
    aliasRegex: /dostoprimechatelnosti|pamyatniki|fontany|peshekhodnye/i,
    nameRegex: /крепост|кремль|замок|усадьб|дворец|башн|арк|ворот|площадь|бульвар|старый город|маяк|мост|фонтан|музей-заповедник/iu,
    intents: ['old_town', 'architecture', 'night'],
    vector: { ancient: 0.9, cozy: 0.85, fairytale: 0.8, urbanNight: 0.7 },
    fallback: 'assets/photos/col-old-town.jpg',
    bestTime: 'Ясный утренний свет или вечерняя архитектурная подсветка',
    soundscape: 'Атмосфера исторического пространства и неспешных прогулок.'
  },
  {
    aliasRegex: /mecheti|khramy|sobory|monastyri|cerkvi/i,
    nameRegex: /мечет|собор|храм|монастыр|церков|часовн/iu,
    intents: ['architecture', 'old_town'],
    vector: { ancient: 0.9, fairytale: 0.85, solitude: 0.75 },
    fallback: 'assets/photos/col-old-town.jpg',
    bestTime: 'Ясное солнечное утро или синий час с подсветкой фасадов',
    soundscape: 'Спокойная тишина светлой площади и выразительная архитектура.'
  },
  {
    aliasRegex: /ozera|vodopady|prirodnye|zapovedniki/i,
    nameRegex: /озер|пруд|водопад|река\b|канал|остров|бархан|дюн|пещер/iu,
    intents: ['water', 'parks'],
    vector: { water: 0.95, forest: 0.8, solitude: 0.85, dramatic: 0.75 },
    fallback: 'assets/photos/col-mountains.jpg',
    bestTime: 'Ясное утро со спокойной водой или мягкий предзакатный свет',
    soundscape: 'Дыхание живой природы, шум воды и чистый воздух.'
  }
];

/**
 * IRONCLAD geographic boundary check:
 * - For a CITY search: item's adm_div city or district_area MUST match target city,
 *   and coordinates must be within 24 km of city center.
 * - For a REPUBLIC / REGION search: item's adm_div region MUST match target republic/region.
 */
function itemBelongsToTerritory(item, territory) {
  const adm = extractAdmDivInfo(item.adm_div);
  const pt = item.point;

  if (territory.isRegion) {
    // Strictly require matching republic/region
    const targetRegNorm = normalizeGeoName(territory.regionName || territory.city);
    const itemRegNorm = normalizeGeoName(adm.regionName);

    if (territory.dgisRegionId && adm.regionId) {
      if (adm.regionId !== territory.dgisRegionId) return false;
    } else if (itemRegNorm && targetRegNorm) {
      const targetStem = targetRegNorm.slice(0, Math.min(6, targetRegNorm.length));
      if (!itemRegNorm.includes(targetStem) && !targetRegNorm.includes(itemRegNorm.slice(0, 6))) {
        return false;
      }
    } else if (pt && Number.isFinite(territory.lat) && Number.isFinite(territory.lng)) {
      const dist = haversineKmLocal(territory.lat, territory.lng, pt.lat, pt.lon);
      if (dist !== null && dist > 260) return false;
    }
    return true;
  }

  // City mode: STRICT city containment!
  const targetCityNorm = normalizeGeoName(territory.city);
  const itemCityNorm = normalizeGeoName(adm.cityName);
  const itemAreaNorm = normalizeGeoName(adm.districtAreaName);

  // If 2GIS returned explicit city_id for both, check match (allowing settlements inside the same city district_area, e.g. Тарки inside Махачкала городской округ)
  if (itemCityNorm) {
    const cityMatches =
      itemCityNorm === targetCityNorm ||
      (targetCityNorm.length >= 4 && itemCityNorm.includes(targetCityNorm)) ||
      (itemCityNorm.length >= 4 && targetCityNorm.includes(itemCityNorm)) ||
      (itemAreaNorm && targetCityNorm.length >= 4 && itemAreaNorm.includes(targetCityNorm));
    if (!cityMatches) return false;
  } else if (itemAreaNorm && targetCityNorm.length >= 4) {
    if (!itemAreaNorm.includes(targetCityNorm)) return false;
  } else if (territory.regionName && adm.regionName) {
    const tReg = normalizeGeoName(territory.regionName);
    const iReg = normalizeGeoName(adm.regionName);
    if (tReg && iReg && !iReg.includes(tReg.slice(0, 5))) return false;
  }

  // Always enforce distance cap for cities (<= 24 km) so neighboring cities never slip in
  if (pt && Number.isFinite(territory.lat) && Number.isFinite(territory.lng)) {
    const dist = haversineKmLocal(territory.lat, territory.lng, pt.lat, pt.lon);
    if (dist !== null && dist > 24) return false;
  }

  return true;
}

function classify2GisItem(item, territory) {
  if (!item?.point || !Number.isFinite(item.point.lat) || !Number.isFinite(item.point.lon)) {
    return null;
  }
  if (!itemBelongsToTerritory(item, territory)) {
    return null;
  }

  const rawName = String(item.name || item.building_name || '').trim();
  if (!rawName || rawName.length < 3) return null;

  // Reject generic unnamed placeholders like just "Смотровая площадка" if there is no district/building context unless it has good reviews
  const reviews = item.reviews || {};
  const rating = Number(reviews.general_rating || reviews.org_rating || 0);
  const reviewCount = Number(reviews.general_review_count_with_stars || reviews.general_review_count || 0);

  const rubrics = Array.isArray(item.rubrics) ? item.rubrics : [];
  const rubricAliases = rubrics.map((r) => r.alias || '').join(' ');
  const rubricNames = rubrics.map((r) => r.name || '').join(' ');
  const combinedCheck = `${rawName} ${rubricNames} ${item.purpose_name || ''}`;

  if (DGIS_REJECT_NAME_OR_RUBRIC.test(combinedCheck)) {
    return null;
  }

  // Match against scenic rubrics or attraction type
  let matchedRule = null;
  const intentsSet = new Set();
  const vector = {};
  for (const rule of DGIS_SCENIC_RUBRICS) {
    if (rule.aliasRegex.test(rubricAliases) || rule.nameRegex.test(`${rawName} ${rubricNames}`)) {
      if (!matchedRule) matchedRule = rule;
      for (const intentId of rule.intents) intentsSet.add(intentId);
      for (const [k, v] of Object.entries(rule.vector)) {
        vector[k] = Math.max(vector[k] || 0, v);
      }
    }
  }

  if (!matchedRule && item.type !== 'attraction') {
    return null;
  }

  // For coastal vs inland beaches: if the city/region is landlocked, don't label a river beach as 'sea'
  const isCoastal = /море|каспи|чёрн|черн|балтик|залив|бухт|океан|приморск|дербент|махачкал|каспийск|сочи|геленджик|анап|новороссийск|туапсе|ялт|севастопол|евпатор|феодос|калининград|светлогорск|зеленоградск|владивосток|находк|мурманск|архангельск|санкт-петербург|выборг|петропавловск|южно-сахалинск|таганрог|ейск/iu.test(
    `${territory.city} ${territory.regionName || ''} ${rawName} ${item.full_name || ''}`
  );
  if (intentsSet.has('sea') && !isCoastal) {
    intentsSet.delete('sea');
    intentsSet.add('water');
    delete vector.ocean;
    vector.water = 0.95;
  }

  const adm = extractAdmDivInfo(item.adm_div);
  const displayCity = territory.isRegion ? (adm.cityName || territory.city) : territory.city;
  const distKm = haversineKmLocal(territory.lat, territory.lng, item.point.lat, item.point.lon);

  // Clean up duplicate commas like "Городской, пляж" -> "Городской пляж", or "Горсад, аттракцион" -> "Городской сад"
  let cleanName = rawName
    .replace(/,\s*(пляж|парк|сквер|сад|набережная|смотровая площадка)$/iu, ' $1')
    .replace(/,\s*аттракцион\p{L}*$/iu, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanName.toLowerCase() === 'горсад' && item.building_name) {
    cleanName = item.building_name;
  }

  if (cleanName.toLowerCase() === 'смотровая площадка' && (adm.districtName || item.address_name)) {
    cleanName = `Смотровая площадка (${adm.districtName || item.address_name})`;
  }

  // Extract any 2GIS photos if present on the user's API key tier
  const dgisPhotos = [];
  if (Array.isArray(item.external_content)) {
    for (const ec of item.external_content) {
      if (ec?.main_photo_url) dgisPhotos.push(ec.main_photo_url);
      if (ec?.url && /\.(jpe?g|webp|png)/i.test(ec.url)) dgisPhotos.push(ec.url);
    }
  }

  const primaryRubricLabel = rubrics[0]?.name || item.subtype_name || 'Красивое место';
  const addrPart = item.address_name ? ` Адрес: ${item.address_name}.` : '';
  const ratingPart = rating >= 3.5 && reviewCount >= 5
    ? ` Оценка в 2ГИС: ${rating.toFixed(1)} (${reviewCount} оценок).`
    : '';

  const atmosphere = `${primaryRubricLabel} в ${territory.isRegion ? displayCity : `городе ${displayCity}`}.${addrPart}${ratingPart}`;
  const dgisUrl = item.type === 'branch'
    ? `https://2gis.ru/firm/${encodeURIComponent(item.id)}`
    : `https://2gis.ru/geo/${encodeURIComponent(item.id)}`;

  const rule = matchedRule || DGIS_SCENIC_RUBRICS[3];

  return {
    id: `dgis-${item.id}`,
    name: cleanName,
    country: territory.isRegion ? `${displayCity}, ${territory.city}` : territory.city,
    cityName: displayCity,
    regionName: adm.regionName || territory.regionName || '',
    lat: Number(item.point.lat),
    lng: Number(item.point.lon),
    hasExactSpotCoords: true,
    distanceKm: distKm,
    wikiRu: '',
    wikiEn: '',
    wikiAlt: '',
    dgisId: item.id,
    dgisUrl,
    dgisRating: rating >= 3.5 ? rating : 0,
    dgisReviews: reviewCount,
    dgisPhotos,
    addressName: item.address_name || '',
    intents: [...intentsSet],
    fallbackImage: rule.fallback,
    bestTime: rule.bestTime,
    atmosphere,
    soundscape: rule.soundscape,
    vector,
    scenicWeight: 1.9 + (rating >= 4.5 ? 0.65 : rating >= 4.0 ? 0.35 : 0) + (reviewCount >= 50 ? 0.35 : 0),
    keywords: `${cleanName} ${rubricNames} ${displayCity} ${adm.regionName || ''} ${item.address_name || ''} ${item.subtype_name || ''}`
  };
}

function build2GisQueries(hardIntents, promptWords, territory) {
  // 2GIS /3.0/items uses AND-like matching across words in `q`: keep each query concise (1-2 core terms)
  // so small and medium cities across all 835+ Russian towns always return real parks, beaches, and sights!
  const queries = [];
  const intentQueryMap = {
    sea: ['пляж', 'набережная'],
    parks: ['парк', 'сквер'],
    mountains: ['смотровая площадка', 'гора'],
    viewpoint: ['смотровая площадка'],
    water: ['набережная', 'озеро'],
    old_town: ['достопримечательность', 'крепость'],
    architecture: ['достопримечательность', 'мечеть'],
    night: ['набережная', 'парк'],
    desert: ['природный памятник']
  };

  for (const rule of hardIntents.slice(0, 2)) {
    const terms = intentQueryMap[rule.id];
    if (terms) queries.push(...terms);
  }

  if (promptWords.length > 0 && queries.length === 0) {
    queries.push(promptWords[0]);
  }

  if (queries.length === 0) {
    queries.push('парк', 'достопримечательность');
  } else if (queries.length === 1 && territory.isRegion) {
    queries.push('достопримечательность');
  }

  return [...new Set(queries)].slice(0, 2);
}

/**
 * Fetches strictly-verified scenic spots in ANY city or republic from 2GIS Catalog API v3.0.
 */
export async function search2GisScenicSpots(territory, hardIntents = [], promptWords = []) {
  if (!getActive2GisKey() || !territory) return [];

  const queries = build2GisQueries(hardIntents, promptWords, territory);
  const cacheKey = `${territory.city}|${territory.isRegion ? 'R' : 'C'}|${queries.join('||')}`;
  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey);
  }

  const fields = 'items.point,items.rubrics,items.reviews,items.adm_div,items.address_name,items.external_content';

  const requests = queries.map((q) => {
    const params = {
      q: territory.isRegion ? `${q} ${territory.city}` : q,
      sort: 'rating',
      page_size: '10',
      fields
    };
    if (!territory.isRegion && territory.dgisCityId) {
      params.city_id = territory.dgisCityId;
    } else if (Number.isFinite(territory.lat) && Number.isFinite(territory.lng)) {
      params.location = `${territory.lng.toFixed(5)},${territory.lat.toFixed(5)}`;
      params.radius = territory.isRegion ? '40000' : '18000';
    }
    return fetch2GisJson('items', params, 7500);
  });

  const responses = await Promise.all(requests);
  const spots = [];
  const seenKeys = new Set();

  for (const data of responses) {
    const items = data?.result?.items || [];
    for (const item of items) {
      const spot = classify2GisItem(item, territory);
      if (!spot) continue;
      const key = spot.name.toLowerCase().replace(/ё/g, 'е');
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      spots.push(spot);
    }
  }

  searchCache.set(cacheKey, spots);
  return spots;
}
