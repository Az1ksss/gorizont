/**
 * Dual-Mode Vibe-to-Place AI Discovery Engine
 * 1. Built-in Semantic Vibe AI (zero-config, bilingual RU/EN, 16 mood dimensions,
 *    negation awareness, plus live Wikipedia OpenSearch for hyper-specific places).
 * 2. Optional Live Gemini 2.5 Flash AI mode (user-supplied API key in localStorage)
 *    returning real-world hidden gems with verified Wikipedia references.
 */

import { PLACES_ATLAS, VIBE_AXES } from './places-atlas.js';
import { fetchWikiSummary } from './media-fetcher.js';

const AXIS_LEXICON = {
  mist: [
    'туман', 'дымк', 'облак', 'пасмур', 'дожд', 'сыро', 'влажн', 'морося', 'серый',
    'серое', 'меланхол', 'груст', 'хмур', 'мрач', 'сумерк', 'mist', 'fog', 'rain',
    'cloud', 'overcast', 'moody', 'gloomy', 'melanchol', 'damp'
  ],
  warmth: [
    'тёпл', 'тепл', 'закат', 'рассвет', 'солнц', 'солнеч', 'золот', 'лето', 'летн',
    'юг', 'южн', 'жарк', 'оранжев', 'янтар', 'светл', 'лучи', 'warm', 'sunset',
    'sunrise', 'golden', 'sun', 'summer', 'amber', 'glow'
  ],
  solitude: [
    'тиш', 'одиноч', 'уедин', 'пуст', 'никого', 'без люд', 'нет люд', 'мало люд',
    'без толп', 'спокой', 'покой', 'край свет', 'далек', 'дикий', 'дика', 'свобод',
    'отдохнуть от всех', 'сбежать', 'медитац', 'дзен', 'alone', 'quiet', 'solitude',
    'empty', 'peaceful', 'remote', 'calm', 'zen', 'wild', 'escape'
  ],
  cozy: [
    'уют', 'улоч', 'деревн', 'домик', 'кофе', 'пекар', 'брусчат', 'старый город',
    'лампов', 'камин', 'окн', 'прогул', 'романт', 'маленьк', 'шале', 'кафе',
    'террас', 'книг', 'плед', 'cozy', 'village', 'cobblestone', 'cafe', 'alley',
    'charming', 'romantic', 'warm windows', 'old town'
  ],
  urbanNight: [
    'ноч', 'вечер', 'неон', 'фонар', 'огни', 'киберпанк', 'мегаполис', 'город',
    'вывеск', 'переул', 'бар', 'асфальт', 'отражен', 'токио', 'киото', 'азия',
    'ночной', 'сумерк', 'neon', 'cyberpunk', 'night', 'lantern', 'city', 'tokyo',
    'streetlights', 'alleyway'
  ],
  alpine: [
    'гор', 'альп', 'вершин', 'пик', 'хребет', 'долин', 'перевал', 'высоко', 'луг',
    'треккинг', 'поход', 'ущель', 'mountain', 'alpine', 'peak', 'valley', 'alps',
    'ridge', 'highland', 'summit', 'dolomites'
  ],
  ocean: [
    'океан', 'мор', 'прибо', 'волн', 'берег', 'пляж', 'утёс', 'утес', 'скал',
    'маяк', 'фьорд', 'бухт', 'залив', 'солён', 'солен', 'ветер', 'ocean', 'sea',
    'coast', 'cliff', 'wave', 'beach', 'fjord', 'shore', 'atlantic'
  ],
  desert: [
    'пустын', 'песок', 'песч', 'дюн', 'бархан', 'каньон', 'марс', 'космос',
    'другая планет', 'красн', 'степ', 'сух', 'звёзд', 'звезд', 'desert', 'sand',
    'dune', 'canyon', 'mars', 'arid', 'sahara', 'red rock'
  ],
  forest: [
    'лес', 'дерев', 'мох', 'мшист', 'зелен', 'хво', 'сосн', 'бамбук', 'джунгл',
    'тайг', 'природ', 'парк', 'троп', 'папорот', 'листв', 'осень', 'forest',
    'moss', 'woods', 'pine', 'bamboo', 'jungle', 'green', 'trees', 'nature'
  ],
  water: [
    'озер', 'озёр', 'водопад', 'рек', 'канал', 'зеркал', 'гладь', 'отражен',
    'пруд', 'лагун', 'бирюз', 'изумруд', 'вода', 'лодк', 'lake', 'waterfall',
    'river', 'canal', 'mirror', 'turquoise', 'emerald', 'reflection', 'water'
  ],
  ancient: [
    'древн', 'руин', 'храм', 'замок', 'монастыр', 'средневек', 'истор', 'камен',
    'готик', 'старин', 'аббатств', 'антич', 'заброш', 'затерян', 'тайн',
    'ancient', 'ruins', 'temple', 'castle', 'medieval', 'gothic', 'monastery', 'history'
  ],
  fairytale: [
    'сказк', 'сказоч', 'волшеб', 'фэнтез', 'миядзак', 'толкин', 'маги', 'мистик',
    'кино', 'фильм', 'мечт', 'сюрреал', 'нереальн', 'игрушеч', 'чудо', 'fairytale',
    'magical', 'fantasy', 'miyazaki', 'ghibli', 'mystic', 'dreamy', 'cinematic', 'surreal'
  ],
  winter: [
    'снег', 'зим', 'лёд', 'лед', 'мороз', 'холод', 'север', 'арктик', 'сияни',
    'поляр', 'снегопад', 'сугроб', 'скандинав', 'snow', 'winter', 'ice', 'cold',
    'arctic', 'aurora', 'nordic', 'frost'
  ],
  tropical: [
    'тропик', 'пальм', 'рай', 'остров', 'лагун', 'коралл', 'отпуск', 'релакс',
    'теплый океан', 'бирюзов', 'tropical', 'palm', 'paradise', 'island', 'lagoon', 'bali'
  ],
  dramatic: [
    'суров', 'мощ', 'драм', 'эпич', 'велич', 'обрыв', 'шторм', 'вулкан', 'чёрн',
    'черн', 'базальт', 'масштаб', 'сильн', 'дико', 'контраст', 'инопланет',
    'dramatic', 'epic', 'volcano', 'storm', 'black sand', 'alien', 'raw', 'massive'
  ],
  pastel: [
    'пастел', 'розов', 'нежно', 'голуб', 'синий город', 'цветн', 'ярки', 'акварел',
    'белые дома', 'эстетик', 'светл', 'воздуш', 'небесн', 'pastel', 'pink',
    'colorful', 'soft', 'blue city', 'aesthetic', 'airy', 'white houses'
  ]
};

const REGION_LABELS = {
  all: 'весь мир',
  europe: 'Европа',
  asia: 'Азия и Ближний Восток',
  north: 'Север и Россия',
  americas: 'Америка',
  africa: 'Африка',
  islands: 'Тропические острова'
};

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function analyzeVibeVector(promptText) {
  const normalized = normalizeText(promptText);
  const vector = {};
  let totalSignal = 0;

  for (const axis of VIBE_AXES) {
    const terms = AXIS_LEXICON[axis.id] || [];
    let score = 0;
    for (const term of terms) {
      const cleanTerm = term.replace(/ё/g, 'е');
      if (normalized.includes(cleanTerm)) {
        score += cleanTerm.length >= 6 ? 1.25 : 1.0;
      }
    }
    if (score > 0) {
      vector[axis.id] = Math.min(1.8, score);
      totalSignal += vector[axis.id];
    }
  }

  // Detect solitude negations explicitly ("без людей", "нет туристов", "подальше от шума")
  if (/без\s+(люд|турист|толп|машин|шум)|нет\s+(люд|турист)|подальше\s+от/.test(normalized)) {
    vector.solitude = Math.max(vector.solitude || 0, 1.5);
    totalSignal += 1.2;
  }

  const detectedMoods = Object.entries(vector)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id]) => VIBE_AXES.find((a) => a.id === id)?.label)
    .filter(Boolean);

  return { vector, detectedMoods, totalSignal, normalized };
}

function computeCosineSimilarity(queryVec, placeVec) {
  let dot = 0;
  let normQ = 0;
  let normP = 0;

  for (const [k, v] of Object.entries(queryVec)) {
    normQ += v * v;
    if (placeVec[k]) {
      dot += v * placeVec[k];
    }
  }
  for (const v of Object.values(placeVec)) {
    normP += v * v;
  }
  if (normQ === 0 || normP === 0) return 0;
  return dot / (Math.sqrt(normQ) * Math.sqrt(normP));
}

function computeLexicalBonus(normalizedQuery, place) {
  const words = normalizedQuery.split(' ').filter((w) => w.length >= 3);
  if (!words.length) return 0;

  const haystack = normalizeText(`${place.name} ${place.country} ${place.keywords} ${place.atmosphere}`);
  let hits = 0;
  let exactPlaceHit = 0;

  const nameNorm = normalizeText(`${place.name} ${place.country}`);
  for (const word of words) {
    const stem = word.length > 5 ? word.slice(0, -1) : word;
    if (nameNorm.includes(stem)) {
      exactPlaceHit += 0.45;
    } else if (haystack.includes(stem)) {
      hits += 0.14;
    }
  }

  return Math.min(0.85, hits + exactPlaceHit);
}

function buildTailoredReason(place, detectedMoods) {
  if (!detectedMoods.length) {
    return `${place.atmosphere} Лучше всего раскрывается: ${place.bestTime.toLowerCase()}.`;
  }
  const sharedAxes = Object.entries(place.vector)
    .filter(([, weight]) => weight >= 0.65)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => {
      const axis = VIBE_AXES.find((a) => a.id === id);
      return axis?.shortLabel || axis?.label?.toLowerCase();
    })
    .filter(Boolean)
    .slice(0, 2);

  const moodBridge = sharedAxes.length
    ? `Совпадает с запросом через ${sharedAxes.join(', ')}. `
    : '';

  return `${moodBridge}${place.atmosphere}`;
}

async function searchLiveWikipediaPlace(promptText) {
  const cleanQuery = promptText.trim();
  if (cleanQuery.length < 3) return null;

  try {
    const url = `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&srlimit=3&format=json&origin=*`;
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = await response.json();
    const hits = data?.query?.search || [];

    for (const hit of hits) {
      const summary = await fetchWikiSummary(hit.title, 'ru');
      if (summary && summary.coordinates && summary.imageUrl) {
        return {
          id: `wiki-live-${hit.pageid}`,
          name: summary.title,
          country: summary.description ? summary.description.charAt(0).toUpperCase() + summary.description.slice(1) : 'Найдено в живом поиске',
          region: 'all',
          lat: summary.coordinates.lat,
          lng: summary.coordinates.lon,
          wikiEn: '',
          wikiAlt: '',
          wikiRu: summary.title,
          fallbackImage: 'assets/photos/col-north.jpg',
          bestTime: 'Зависит от сезона и освещения',
          atmosphere: summary.extract ? summary.extract.split('. ').slice(0, 2).join('. ') + '.' : 'Реальная локация, подобранная через живой геопоиск.',
          soundscape: 'Живая атмосфера выбранного места.',
          matchScore: 91,
          whyItFits: summary.extract
            ? summary.extract.split('. ').slice(0, 2).join('. ') + '.'
            : 'Найдено напрямую по вашему описанию в географическом каталоге.'
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function searchBuiltInVibeAI(promptText, region = 'all', limit = 4) {
  const { vector, detectedMoods, totalSignal, normalized } = analyzeVibeVector(promptText);

  const pool = region === 'all'
    ? PLACES_ATLAS
    : PLACES_ATLAS.filter((p) => p.region === region);

  let effectivePool = pool.length >= 3 ? pool : PLACES_ATLAS;

  // Enforce strict hard filtering in World mode too (e.g. "вид на море" -> ONLY ocean/sea places)
  const worldHardFilters = [
    { re: /мор[еяю]|морск|пляж|океан|прибой|берег|залив|бухт/iu, test: (p) => (p.vector.ocean || 0) >= 0.7 },
    { re: /пустын|бархан|дюн|песок/iu, test: (p) => (p.vector.desert || 0) >= 0.7 },
    { re: /снег|зим|лёд|лед|арктик|сияни/iu, test: (p) => (p.vector.winter || 0) >= 0.65 },
    { re: /неон|киберпанк|ночной город|мегаполис/iu, test: (p) => (p.vector.urbanNight || 0) >= 0.75 },
    { re: /лес|джунгл|мох|бамбук/iu, test: (p) => (p.vector.forest || 0) >= 0.75 },
    { re: /гор[аыуе]|альп|вершин|пик/iu, test: (p) => (p.vector.alpine || 0) >= 0.7 }
  ];
  for (const f of worldHardFilters) {
    if (f.re.test(normalized)) {
      const strict = effectivePool.filter(f.test);
      if (strict.length >= 2) effectivePool = strict;
    }
  }

  const scored = effectivePool.map((place) => {
    const cosine = totalSignal > 0 ? computeCosineSimilarity(vector, place.vector) : 0.35;
    const lexical = computeLexicalBonus(normalized, place);
    // Small deterministic tie-breaker seeded by prompt hash so identical prompts stay consistent
    let hash = 0;
    for (let i = 0; i < normalized.length; i += 1) {
      hash = (hash * 31 + normalized.charCodeAt(i)) % 997;
    }
    const seedJitter = ((hash + place.id.length * 17) % 19) * 0.002;
    const rawScore = cosine * 0.72 + lexical * 0.58 + seedJitter;
    return { place, rawScore, lexical };
  });

  scored.sort((a, b) => b.rawScore - a.rawScore);

  const topScore = scored[0]?.rawScore || 0.5;
  let results = scored.slice(0, limit).map(({ place, rawScore }, idx) => {
    const normalizedPct = Math.round(
      Math.max(76, Math.min(98, 78 + (rawScore / Math.max(topScore, 0.45)) * 18 - idx * 2))
    );
    return {
      ...place,
      matchScore: normalizedPct,
      whyItFits: buildTailoredReason(place, detectedMoods)
    };
  });

  // If user typed a specific city/landmark not well-covered in our atlas, supplement with live Wiki geo-search
  if (scored[0] && scored[0].lexical < 0.25 && totalSignal < 1.5 && promptText.trim().length <= 45) {
    const livePlace = await searchLiveWikipediaPlace(promptText);
    if (livePlace && !results.some((r) => normalizeText(r.name) === normalizeText(livePlace.name))) {
      results = [livePlace, ...results.slice(0, limit - 1)];
    }
  }

  return {
    engine: 'builtin',
    engineLabel: 'Семантический подбор',
    detectedMoods: detectedMoods.length
      ? detectedMoods
      : ['Свободный обзор красивых локаций'],
    regionLabel: REGION_LABELS[region] || 'весь мир',
    places: results
  };
}

/**
 * Calls Google Gemini 2.5 Flash directly with structured JSON output
 * when the user configures their own Gemini API key.
 * Supports both Worldwide mode and City / Geolocation mode.
 */
export async function searchWithGeminiAI(promptText, options, apiKey) {
  const isCityMode = options?.scope === 'city' && options?.cityInfo;
  const cityInfo = options?.cityInfo || null;
  const region = options?.region || 'all';

  let locationConstraint = 'Любой регион мира.';
  if (isCityMode) {
    const coordHint = Number.isFinite(cityInfo.lat) && Number.isFinite(cityInfo.lng)
      ? ` (координаты: ${cityInfo.lat.toFixed(4)}, ${cityInfo.lng.toFixed(4)})`
      : '';
    locationConstraint = `Критически важно: подбери ровно 4 РАЗНЫХ реальных красивых и фотогеничных места ИМЕННО в городе ${cityInfo.city}${coordHint} или в его ближайших живописных окрестностях (парки, набережные, старые кварталы, смотровые площадки, сады, пруды, архитектура).`;
  } else if (region !== 'all') {
    locationConstraint = `Предпочтительный регион: ${REGION_LABELS[region] || region}.`;
  }

  const systemInstruction = [
    'Ты куратор красивых реальных мест. Пользователь описывает свой вайб, атмосферу или настроение.',
    locationConstraint,
    'Разделяй городские парки, набережные, архитектуру, смотровые площадки и загородные природные локации. Сохраняй географическую точность, никогда не выдумывай достопримечательности, не утверждай, что объект гарантированно открыт сейчас. Если локация находится за пределами города, обязательно укажи это и примерную удалённость.',
    'Отвечай строго на русском языке (кроме поля wikiEn, где нужно точное название статьи в английской Википедии, и поля wikiRu, где нужно точное название статьи в русской Википедии для загрузки живых фотографий).',
    'Не используй длинное тире в тексте, заменяй его запятыми, двоеточием или точками.',
    'Верни строго JSON по схеме:',
    '{ "detectedMoods": ["оттенок 1", "оттенок 2", "оттенок 3"], "places": [ { "name": "Название места на русском", "country": "Город или страна", "wikiRu": "Точное название статьи в русской Википедии", "wikiEn": "Exact English Wikipedia Article Title", "wikiAlt": "Second related English Wikipedia Article Title if relevant", "lat": 0.0, "lng": 0.0, "matchScore": 95, "whyItFits": "2 коротких предложения почему это место попадает в вайб", "bestTime": "Когда лучше прийти и в какой свет", "soundscape": "1 короткая фраза о звуках и ощущениях" } ] }'
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: `${systemInstruction}\n\nЗапрос пользователя: ${promptText}` }]
        }
      ],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API вернул статус ${response.status}${errText ? ': проверьте ключ API' : ''}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = JSON.parse(rawText);

  if (!parsed || !Array.isArray(parsed.places) || parsed.places.length === 0) {
    throw new Error('ИИ вернул пустой список мест');
  }

  const places = parsed.places.slice(0, 4).map((item, idx) => ({
    id: `gemini-${Date.now()}-${idx}`,
    name: String(item.name || 'Неизвестное место').replace(/[\u2014\u2013]/g, ','),
    country: isCityMode
      ? cityInfo.city
      : String(item.country || 'Земля').replace(/[\u2014\u2013]/g, ','),
    cityName: isCityMode ? cityInfo.city : '',
    region,
    lat: Number(item.lat) || 0,
    lng: Number(item.lng) || 0,
    wikiEn: String(item.wikiEn || ''),
    wikiAlt: String(item.wikiAlt || ''),
    wikiRu: String(item.wikiRu || ''),
    fallbackImage: 'assets/photos/col-north.jpg',
    bestTime: String(item.bestTime || 'На рассвете или закате').replace(/[\u2014\u2013]/g, ','),
    atmosphere: String(item.whyItFits || '').replace(/[\u2014\u2013]/g, ','),
    whyItFits: String(item.whyItFits || '').replace(/[\u2014\u2013]/g, ','),
    soundscape: String(item.soundscape || 'Атмосфера живого места.').replace(/[\u2014\u2013]/g, ','),
    matchScore: Math.max(82, Math.min(99, Number(item.matchScore) || 94 - idx * 2))
  }));

  return {
    engine: 'gemini',
    engineLabel: isCityMode ? `Gemini 2.5 Flash (${cityInfo.city})` : 'Gemini 2.5 Flash',
    cityInfo: isCityMode ? cityInfo : null,
    detectedMoods: Array.isArray(parsed.detectedMoods) && parsed.detectedMoods.length
      ? parsed.detectedMoods.slice(0, 4).map((m) => String(m).replace(/[\u2014\u2013]/g, ','))
      : ['Персональный подбор Gemini'],
    regionLabel: isCityMode ? cityInfo.city : (REGION_LABELS[region] || 'весь мир'),
    places
  };
}
