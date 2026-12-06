import { EdgeTTS } from '@andresaya/edge-tts';

export const DEFAULT_NEURAL_MALE_VOICE = 'en-ZA-LukeNeural';

export const ALLOWED_MALE_NEURAL_VOICES = new Set([
  'en-ZA-LukeNeural',
  'zu-ZA-ThembaNeural',
  'af-ZA-WillemNeural',
  'en-KE-ChilembaNeural',
  'sw-KE-RafikiNeural',
  'en-TZ-ElimuNeural',
  'sw-TZ-DaudiNeural',
  'en-NG-AbeoNeural',
  'fr-FR-YvesNeural',
  'de-DE-ChristophNeural',
  'zh-CN-YunyangNeural',
  'en-GB-RyanNeural',
  'en-US-AndrewMultilingualNeural',
]);

const VOICE_METADATA = {
  'en-ZA-LukeNeural': { locale: 'en-ZA', accentRegion: 'South Africa (en-ZA)' },
  'zu-ZA-ThembaNeural': { locale: 'zu-ZA', accentRegion: 'South Africa (zu-ZA)' },
  'af-ZA-WillemNeural': { locale: 'af-ZA', accentRegion: 'South Africa (af-ZA)' },
  'en-KE-ChilembaNeural': { locale: 'en-KE', accentRegion: 'East Africa (en-KE)' },
  'sw-KE-RafikiNeural': { locale: 'sw-KE', accentRegion: 'East Africa (sw-KE)' },
  'en-TZ-ElimuNeural': { locale: 'en-TZ', accentRegion: 'Tanzania (en-TZ)' },
  'sw-TZ-DaudiNeural': { locale: 'sw-TZ', accentRegion: 'Tanzania (sw-TZ)' },
  'en-NG-AbeoNeural': { locale: 'en-GH', accentRegion: 'West Africa (en-GH)' },
  'fr-FR-YvesNeural': { locale: 'fr-FR', accentRegion: 'France (fr-FR)' },
  'de-DE-ChristophNeural': { locale: 'de-DE', accentRegion: 'Germany (de-DE)' },
  'zh-CN-YunyangNeural': { locale: 'zh-CN', accentRegion: 'China (zh-CN)' },
  'en-GB-RyanNeural': { locale: 'en-GB', accentRegion: 'United Kingdom (en-GB)' },
  'en-US-AndrewMultilingualNeural': { locale: 'en-US', accentRegion: 'International (en-US)' },
};

function normalizeCountryCode(countryCode) {
  const raw = String(countryCode || '').trim();
  const upper = raw.toUpperCase();
  if (upper === 'ZA' || upper === 'KE' || upper === 'TZ' || upper === 'UG' || upper === 'GH') {
    return upper;
  }
  switch (raw.toLowerCase()) {
    case 'kenya':
    case 'rwanda':
    case 'rw':
      return 'KE';
    case 'tanzania':
      return 'TZ';
    case 'uganda':
      return 'UG';
    case 'ghana':
      return 'GH';
    case 'south africa':
    default:
      return 'ZA';
  }
}

export function resolveMaleNeuralVoice(countryCode, lang, requestedVoiceId) {
  const cleanRequested = typeof requestedVoiceId === 'string' ? requestedVoiceId.trim() : '';
  if (cleanRequested && ALLOWED_MALE_NEURAL_VOICES.has(cleanRequested)) {
    const meta = VOICE_METADATA[cleanRequested] || VOICE_METADATA[DEFAULT_NEURAL_MALE_VOICE];
    return {
      voiceId: cleanRequested,
      locale: meta.locale,
      accentRegion: meta.accentRegion,
    };
  }

  const hasExplicitCountry = Boolean(countryCode && String(countryCode).trim());
  const cc = normalizeCountryCode(countryCode);
  const l = String(lang || '').trim().toLowerCase();

  let voiceId = DEFAULT_NEURAL_MALE_VOICE;
  let localeOverride;

  if (l === 'zu' || l === 'zu-za') {
    voiceId = 'zu-ZA-ThembaNeural';
  } else if (l === 'af' || l === 'af-za') {
    voiceId = 'af-ZA-WillemNeural';
  } else if (l === 'xh' || l === 'xh-za') {
    voiceId = 'en-ZA-LukeNeural';
    localeOverride = 'xh-ZA';
  } else if (l === 'st' || l === 'st-za') {
    voiceId = 'en-ZA-LukeNeural';
    localeOverride = 'st-ZA';
  } else if (l === 'sw' || l.startsWith('sw-')) {
    if (cc === 'TZ' || l === 'sw-tz') voiceId = 'sw-TZ-DaudiNeural';
    else {
      voiceId = 'sw-KE-RafikiNeural';
      if (cc === 'UG' || l === 'sw-ug') localeOverride = 'sw-UG';
    }
  } else if (l === 'rw' || l === 'rw-rw') {
    voiceId = 'sw-KE-RafikiNeural';
    localeOverride = 'rw-RW';
  } else if (l === 'fr' || l === 'fr-fr') {
    voiceId = 'fr-FR-YvesNeural';
  } else if (l === 'de' || l === 'de-de') {
    voiceId = 'de-DE-ChristophNeural';
  } else if (l === 'zh' || l === 'zh-cn') {
    voiceId = 'zh-CN-YunyangNeural';
  } else if (hasExplicitCountry) {
    if (cc === 'TZ') voiceId = 'en-TZ-ElimuNeural';
    else if (cc === 'UG') {
      voiceId = 'en-KE-ChilembaNeural';
      localeOverride = 'en-UG';
    } else if (cc === 'GH') voiceId = 'en-NG-AbeoNeural';
    else if (cc === 'KE') voiceId = 'en-KE-ChilembaNeural';
    else voiceId = DEFAULT_NEURAL_MALE_VOICE;
  } else if (l === 'en-tz') {
    voiceId = 'en-TZ-ElimuNeural';
  } else if (l === 'en-ug') {
    voiceId = 'en-KE-ChilembaNeural';
    localeOverride = 'en-UG';
  } else if (l === 'en-gh') {
    voiceId = 'en-NG-AbeoNeural';
  } else if (l === 'en-ke') {
    voiceId = 'en-KE-ChilembaNeural';
  }

  const meta = VOICE_METADATA[voiceId] || VOICE_METADATA[DEFAULT_NEURAL_MALE_VOICE];
  return {
    voiceId,
    locale: localeOverride || meta.locale,
    accentRegion: meta.accentRegion,
  };
}

export function formatEdgeRate(rate) {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return '-6%';
  const pct = Math.max(-30, Math.min(30, Math.round((rate - 1) * 100)));
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

export async function synthesizeNeuralSpeech({
  text,
  countryCode,
  lang,
  language,
  rate,
  voiceId,
}) {
  const cleanText = typeof text === 'string' ? text.trim().slice(0, 2500) : '';
  if (!cleanText) {
    throw new Error('Missing text');
  }

  const resolved = resolveMaleNeuralVoice(countryCode, language || lang, voiceId);
  const options = {
    rate: formatEdgeRate(rate),
    pitch: '+0Hz',
    outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
    timeout: 20000,
  };

  let result;
  try {
    const tts = new EdgeTTS();
    result = await tts.generate(cleanText, resolved.voiceId, options);
  } catch {
    await new Promise((r) => setTimeout(r, 250));
    const retryTts = new EdgeTTS();
    result = await retryTts.generate(cleanText, resolved.voiceId, options);
  }

  return {
    audio: Buffer.from(result.audio),
    voiceId: resolved.voiceId,
    locale: resolved.locale,
    accentRegion: resolved.accentRegion,
  };
}

async function parseJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        engine: 'edge-neural-tts',
        maleOnly: true,
        defaultVoice: DEFAULT_NEURAL_MALE_VOICE,
        voices: Array.from(ALLOWED_MALE_NEURAL_VOICES),
      })
    );
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  let body;
  try {
    body = await parseJsonBody(req);
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Invalid JSON body' }));
    return;
  }

  const cleanText = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!cleanText) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'Missing text' }));
    return;
  }

  try {
    const out = await synthesizeNeuralSpeech(body);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Nelly-Voice', out.voiceId);
    res.setHeader('X-Nelly-Locale', out.locale);
    res.setHeader('X-Nelly-Accent', out.accentRegion);
    res.end(out.audio);
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'TTS synthesis unavailable' }));
  }
}
