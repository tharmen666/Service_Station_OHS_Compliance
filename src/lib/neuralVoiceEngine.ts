import type { JurisdictionCode } from '../data/eastAfricaConfig';
import type { Language } from '../data/translations';

export const DEFAULT_NEURAL_MALE_VOICE = 'en-ZA-LukeNeural' as const;
export const NELLY_MALE_PITCH = 0.96;
export const DEFAULT_VOICE_RATE = 0.94;
export const DEFAULT_NARRATION_RATE = DEFAULT_VOICE_RATE;

export const ALLOWED_MALE_NEURAL_VOICES = new Set<string>([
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

export const EXCLUDED_FEMALE_VOICE_REGEX =
  /\b(ayanda|leah|leah online|wanjiku|asilia|ezinne|sonia|libby|maisie|hazel|susan|zira|jenny|aria|michelle|natasha|samantha|victoria|karen|moira|tessa|ava|emma|rehema|thando|adri|imani|zuri|tanja|yvette|xiaoxiao|xiaoyi|kate|serena|martha|claire|elena|laura|helena|sabina|hedda|hortense|julie|pauline|rachel|female|woman|girl)\b/i;

export const EXCLUDED_FEMALE_NAMES = EXCLUDED_FEMALE_VOICE_REGEX;

const WARM_MALE_NEURAL_NAMES =
  /\b(luke|abeo|elimu|chilemba|rafiki|themba|willem|andrew|brian|guy|steffan|christopher|eric|george|daniel|ryan|liam|mark|david)\b/i;

export interface ResolvedMaleNeuralVoice {
  voiceId: string;
  locale: string;
  displayLabel: string;
  accentRegion: string;
  persona: 'male';
  speaksNativeLang: boolean;
}

const VOICE_METADATA: Record<
  string,
  { locale: string; displayLabel: string; accentRegion: string; speaksNativeLang: boolean }
> = {
  'en-ZA-LukeNeural': {
    locale: 'en-ZA',
    displayLabel: 'South Africa · English (LukeNeural Male)',
    accentRegion: 'South Africa (en-ZA)',
    speaksNativeLang: false,
  },
  'zu-ZA-ThembaNeural': {
    locale: 'zu-ZA',
    displayLabel: 'South Africa · isiZulu (ThembaNeural Male)',
    accentRegion: 'South Africa (zu-ZA)',
    speaksNativeLang: true,
  },
  'af-ZA-WillemNeural': {
    locale: 'af-ZA',
    displayLabel: 'South Africa · Afrikaans (WillemNeural Male)',
    accentRegion: 'South Africa (af-ZA)',
    speaksNativeLang: true,
  },
  'en-KE-ChilembaNeural': {
    locale: 'en-KE',
    displayLabel: 'East Africa · English (ChilembaNeural Male)',
    accentRegion: 'Kenya / Uganda (en-KE)',
    speaksNativeLang: false,
  },
  'sw-KE-RafikiNeural': {
    locale: 'sw-KE',
    displayLabel: 'East Africa · Kiswahili (RafikiNeural Male)',
    accentRegion: 'Kenya / Uganda (sw-KE)',
    speaksNativeLang: true,
  },
  'en-TZ-ElimuNeural': {
    locale: 'en-TZ',
    displayLabel: 'Tanzania · English (ElimuNeural Male)',
    accentRegion: 'Tanzania (en-TZ)',
    speaksNativeLang: false,
  },
  'sw-TZ-DaudiNeural': {
    locale: 'sw-TZ',
    displayLabel: 'Tanzania · Kiswahili (DaudiNeural Male)',
    accentRegion: 'Tanzania (sw-TZ)',
    speaksNativeLang: true,
  },
  'en-NG-AbeoNeural': {
    locale: 'en-GH',
    displayLabel: 'Ghana · West African English (AbeoNeural Male)',
    accentRegion: 'Ghana (en-GH)',
    speaksNativeLang: false,
  },
  'fr-FR-YvesNeural': {
    locale: 'fr-FR',
    displayLabel: 'France · Français (YvesNeural Male)',
    accentRegion: 'France (fr-FR)',
    speaksNativeLang: true,
  },
  'de-DE-ChristophNeural': {
    locale: 'de-DE',
    displayLabel: 'Germany · Deutsch (ChristophNeural Male)',
    accentRegion: 'Germany (de-DE)',
    speaksNativeLang: true,
  },
  'zh-CN-YunyangNeural': {
    locale: 'zh-CN',
    displayLabel: 'China · Mandarin (YunyangNeural Male)',
    accentRegion: 'China (zh-CN)',
    speaksNativeLang: true,
  },
  'en-GB-RyanNeural': {
    locale: 'en-GB',
    displayLabel: 'United Kingdom · English (RyanNeural Male)',
    accentRegion: 'United Kingdom (en-GB)',
    speaksNativeLang: false,
  },
  'en-US-AndrewMultilingualNeural': {
    locale: 'en-US',
    displayLabel: 'International · English (AndrewMultilingual Male)',
    accentRegion: 'International (en-US)',
    speaksNativeLang: false,
  },
};

export function normalizeCountryCode(countryCode?: string): JurisdictionCode {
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

function buildResolved(
  voiceId: string,
  localeOverride?: string,
  displayOverride?: string,
  accentOverride?: string
): ResolvedMaleNeuralVoice {
  const safeId = ALLOWED_MALE_NEURAL_VOICES.has(voiceId) ? voiceId : DEFAULT_NEURAL_MALE_VOICE;
  const meta = VOICE_METADATA[safeId] ?? VOICE_METADATA[DEFAULT_NEURAL_MALE_VOICE];
  return {
    voiceId: safeId,
    locale: localeOverride ?? meta.locale,
    displayLabel: displayOverride ?? meta.displayLabel,
    accentRegion: accentOverride ?? meta.accentRegion,
    persona: 'male',
    speaksNativeLang: meta.speaksNativeLang,
  };
}

export function resolveMaleNeuralVoice(
  countryCode?: JurisdictionCode | string,
  lang?: Language | string
): ResolvedMaleNeuralVoice {
  const hasExplicitCountry = Boolean(countryCode && String(countryCode).trim());
  const cc = normalizeCountryCode(countryCode);
  const l = String(lang || '').trim().toLowerCase();

  if (l === 'zu' || l === 'zu-za') return buildResolved('zu-ZA-ThembaNeural');
  if (l === 'af' || l === 'af-za') return buildResolved('af-ZA-WillemNeural');
  if (l === 'xh' || l === 'xh-za') {
    return buildResolved(
      DEFAULT_NEURAL_MALE_VOICE,
      'xh-ZA',
      'South Africa · isiXhosa Regional (LukeNeural Male)',
      'South Africa (xh-ZA)'
    );
  }
  if (l === 'st' || l === 'st-za') {
    return buildResolved(
      DEFAULT_NEURAL_MALE_VOICE,
      'st-ZA',
      'South Africa · Sesotho Regional (LukeNeural Male)',
      'South Africa (st-ZA)'
    );
  }
  if (l === 'sw' || l.startsWith('sw-')) {
    if (cc === 'TZ' || l === 'sw-tz') return buildResolved('sw-TZ-DaudiNeural');
    if (cc === 'UG' || l === 'sw-ug') {
      return buildResolved(
        'sw-KE-RafikiNeural',
        'sw-UG',
        'Uganda · Kiswahili (RafikiNeural Male)',
        'Uganda (sw-UG)'
      );
    }
    return buildResolved('sw-KE-RafikiNeural');
  }
  if (l === 'rw' || l === 'rw-rw') {
    return buildResolved(
      'sw-KE-RafikiNeural',
      'rw-RW',
      'East Africa · Kinyarwanda Regional (RafikiNeural Male)',
      'Rwanda (rw-RW)'
    );
  }
  if (l === 'fr' || l === 'fr-fr') return buildResolved('fr-FR-YvesNeural');
  if (l === 'de' || l === 'de-de') return buildResolved('de-DE-ChristophNeural');
  if (l === 'zh' || l === 'zh-cn') return buildResolved('zh-CN-YunyangNeural');

  if (hasExplicitCountry) {
    if (cc === 'TZ') return buildResolved('en-TZ-ElimuNeural');
    if (cc === 'UG') {
      return buildResolved(
        'en-KE-ChilembaNeural',
        'en-UG',
        'Uganda · East African English (ChilembaNeural Male)',
        'Uganda (en-UG)'
      );
    }
    if (cc === 'GH') return buildResolved('en-NG-AbeoNeural');
    if (cc === 'KE') return buildResolved('en-KE-ChilembaNeural');
    if (cc === 'ZA') return buildResolved(DEFAULT_NEURAL_MALE_VOICE);
  }

  if (l === 'en-tz') return buildResolved('en-TZ-ElimuNeural');
  if (l === 'en-ug') {
    return buildResolved(
      'en-KE-ChilembaNeural',
      'en-UG',
      'Uganda · East African English (ChilembaNeural Male)',
      'Uganda (en-UG)'
    );
  }
  if (l === 'en-gh') return buildResolved('en-NG-AbeoNeural');
  if (l === 'en-ke') return buildResolved('en-KE-ChilembaNeural');

  return buildResolved(DEFAULT_NEURAL_MALE_VOICE);
}

export function normalizeSpeechTokens(rawText: string): string {
  return String(rawText || '')
    .replace(/ISO\/IEC 42001:2023/g, 'I-S-O 42001')
    .replace(/ISO\/IEC 42001/g, 'I-S-O 42001')
    .replace(/ISO 45001:2018/g, 'I-S-O 45001')
    .replace(/ISO 45001/g, 'I-S-O 45001')
    .replace(/ISO 22000/g, 'I-S-O 22000')
    .replace(/\bCl\.\s*(\d+(?:\.\d+)*)/gi, 'Clause $1')
    .replace(/\bSec(?:tion)?\.?\s*16\.2\b/gi, 'Section 16 point 2')
    .replace(/\bSec(?:tion)?\.?\s*16\(2\)/gi, 'Section 16 sub 2')
    .replace(/\bSec(?:tion)?\.?\s*16\.1\b/gi, 'Section 16 point 1')
    .replace(/\bSec(?:tion)?\.?\s*(\d+)/gi, 'Section $1')
    .replace(/SANS 10089-3/g, 'SANS 10089 part 3')
    .replace(/SANS 10089-1/g, 'SANS 10089 part 1')
    .replace(/SANS 10049/g, 'SANS 10049')
    .replace(/Reg(?:ulation)?\.?\s*R638/gi, 'Regulation R 6 3 8')
    .replace(/GN R1589/g, 'Regulation G N R 1 5 8 9')
    .replace(/FAIL_CLOSED/g, 'fail-closed')
    .replace(/SWA_ACTIVE_LOCK/g, 'Stop-Work active lock')
    .replace(/AI_ADVISORY_ONLY/g, 'AI advisory only')
    .replace(/G\.E\.A\.R\./g, 'GEAR')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isExcludedFemaleVoice(v: SpeechSynthesisVoice): boolean {
  return EXCLUDED_FEMALE_VOICE_REGEX.test(v?.name || '');
}

const COUNTRY_MALE_HINTS: Record<JurisdictionCode, RegExp> = {
  ZA: /\b(luke|themba|willem)\b/i,
  KE: /\b(chilemba|rafiki|elimu|luke|abeo)\b/i,
  TZ: /\b(elimu|daudi|chilemba|rafiki|luke)\b/i,
  UG: /\b(chilemba|rafiki|elimu|luke|abeo)\b/i,
  GH: /\b(abeo|luke|chilemba|elimu)\b/i,
};

function scoreOfflineMaleVoice(v: SpeechSynthesisVoice, cc: JurisdictionCode, targetLocale: string): number {
  const n = (v.name || '').toLowerCase();
  const l = (v.lang || '').toLowerCase();
  const targetLower = targetLocale.toLowerCase();
  let score = 0;

  if (l === targetLower) score += 260;
  else if (l.startsWith(targetLower.split('-')[0])) score += 140;
  if (COUNTRY_MALE_HINTS[cc].test(n)) score += 220;
  if (/\bmale\b/i.test(n)) score += 150;
  if (WARM_MALE_NEURAL_NAMES.test(n)) score += 110;
  if (/natural|online|neural/i.test(n)) score += 80;
  if (/-(za|ke|tz|ug|gh|ng)$/.test(l)) score += 60;
  if (isExcludedFemaleVoice(v)) score -= 1000;
  return score;
}

/**
 * Selects only verified non-female browser voices for offline Web Speech synthesis.
 * Never falls back to an excluded female voice.
 */
export function selectOfflineMaleVoice(
  countryCode?: JurisdictionCode | string,
  lang?: Language | string,
  voicesArg?: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const cc = normalizeCountryCode(countryCode);
  const resolved = resolveMaleNeuralVoice(cc, lang);
  const voices =
    voicesArg ??
    (typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis.getVoices()
      : []);

  const pool = voices.filter((v) => !isExcludedFemaleVoice(v));
  if (pool.length === 0) return null;

  return [...pool].sort(
    (a, b) => scoreOfflineMaleVoice(b, cc, resolved.locale) - scoreOfflineMaleVoice(a, cc, resolved.locale)
  )[0];
}

// 40-entry LRU cache of object URLs synthesized via /api/tts
const MAX_TTS_CACHE_SIZE = 40;
const ttsAudioUrlCache = new Map<string, string>();

function readCachedAudioUrl(key: string): string | null {
  const hit = ttsAudioUrlCache.get(key);
  if (!hit) return null;
  ttsAudioUrlCache.delete(key);
  ttsAudioUrlCache.set(key, hit);
  return hit;
}

function storeCachedAudioUrl(key: string, url: string): void {
  if (ttsAudioUrlCache.has(key)) {
    ttsAudioUrlCache.delete(key);
  }
  ttsAudioUrlCache.set(key, url);
  if (ttsAudioUrlCache.size > MAX_TTS_CACHE_SIZE) {
    const oldestKey = ttsAudioUrlCache.keys().next().value;
    if (oldestKey) {
      const oldestUrl = ttsAudioUrlCache.get(oldestKey);
      ttsAudioUrlCache.delete(oldestKey);
      if (oldestUrl && typeof URL !== 'undefined') {
        URL.revokeObjectURL(oldestUrl);
      }
    }
  }
}

export interface NellyVoicePlaybackState {
  isSpeaking: boolean;
  isMuted: boolean;
  activeSourceId: string | null;
  activeVoiceId: string;
  activeDisplayLabel: string;
}

let narrationSessionId = 0;
let activeAbortController: AbortController | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let pendingPauseTimer: ReturnType<typeof setTimeout> | null = null;
let speechHeartbeatTimer: ReturnType<typeof setInterval> | null = null;

let currentPlaybackState: NellyVoicePlaybackState = {
  isSpeaking: false,
  isMuted: false,
  activeSourceId: null,
  activeVoiceId: DEFAULT_NEURAL_MALE_VOICE,
  activeDisplayLabel: VOICE_METADATA[DEFAULT_NEURAL_MALE_VOICE].displayLabel,
};

export function setNellyVoiceMuted(muted: boolean): void {
  if (muted) {
    stopNellyNarration();
  }
  notifyPlaybackState({ isMuted: muted });
}

const stateListeners = new Set<(state: NellyVoicePlaybackState) => void>();

function notifyPlaybackState(partial: Partial<NellyVoicePlaybackState>) {
  currentPlaybackState = { ...currentPlaybackState, ...partial };
  stateListeners.forEach((fn) => fn(currentPlaybackState));
}

export function getNellyVoiceState(): NellyVoicePlaybackState {
  return currentPlaybackState;
}

export function subscribeNellyVoiceState(
  listener: (state: NellyVoicePlaybackState) => void
): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

function stopSpeechHeartbeat() {
  if (speechHeartbeatTimer !== null) {
    clearInterval(speechHeartbeatTimer);
    speechHeartbeatTimer = null;
  }
}

function startSpeechHeartbeat() {
  stopSpeechHeartbeat();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  speechHeartbeatTimer = setInterval(() => {
    const synth = window.speechSynthesis;
    if (synth.speaking && !synth.paused) {
      try {
        synth.pause();
        synth.resume();
      } catch {
        // ignore
      }
    }
  }, 10000);
}

export function stopNellyNarration(): void {
  narrationSessionId += 1;

  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  if (pendingPauseTimer !== null) {
    clearTimeout(pendingPauseTimer);
    pendingPauseTimer = null;
  }

  stopSpeechHeartbeat();

  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }

  activeUtteranceRef = null;

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  if (currentPlaybackState.isSpeaking || currentPlaybackState.activeSourceId !== null) {
    notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
  }
}

export function pauseNellyNarration(): void {
  if (activeAudioEl && !activeAudioEl.paused) {
    activeAudioEl.pause();
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.pause();
    } catch {
      // ignore
    }
  }
}

export function resumeNellyNarration(): void {
  if (activeAudioEl && activeAudioEl.paused) {
    void activeAudioEl.play();
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
  }
}

async function loadSpeechVoices(timeoutMs = 500): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing.length > 0) return existing;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, timeoutMs);
  });
}

function splitIntoBreathSentences(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [text];
}

export interface SpeakNellyNeuralParams {
  text: string;
  countryCode?: JurisdictionCode | string;
  lang?: Language | string;
  rate?: number;
  sourceId?: string;
  onStart?: (voice: ResolvedMaleNeuralVoice) => void;
  onEnd?: () => void;
  onError?: () => void;
}

export async function speakNellyNeural(
  params: SpeakNellyNeuralParams
): Promise<ResolvedMaleNeuralVoice> {
  const resolved = resolveMaleNeuralVoice(params.countryCode, params.lang);
  const effectiveRate =
    typeof params.rate === 'number' && Number.isFinite(params.rate)
      ? params.rate
      : DEFAULT_VOICE_RATE;
  const sourceId = params.sourceId ?? 'global';

  stopNellyNarration();
  const sessionId = narrationSessionId;

  const cleanText = normalizeSpeechTokens(params.text);
  if (!cleanText || currentPlaybackState.isMuted) {
    notifyPlaybackState({
      isSpeaking: false,
      activeSourceId: null,
      activeVoiceId: resolved.voiceId,
      activeDisplayLabel: resolved.displayLabel,
    });
    params.onEnd?.();
    return resolved;
  }

  notifyPlaybackState({
    isSpeaking: true,
    activeSourceId: sourceId,
    activeVoiceId: resolved.voiceId,
    activeDisplayLabel: resolved.displayLabel,
  });

  if (typeof window === 'undefined') {
    params.onEnd?.();
    return resolved;
  }

  // Primary engine: Live Edge Neural TTS (/api/tts)
  if (typeof Audio !== 'undefined' && typeof fetch === 'function') {
    const cacheKey = `${resolved.voiceId}|${effectiveRate.toFixed(2)}|${cleanText}`;
    try {
      let audioUrl = readCachedAudioUrl(cacheKey);
      let serverVoiceId = resolved.voiceId;

      if (!audioUrl) {
        const controller = new AbortController();
        activeAbortController = controller;

        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: cleanText,
            countryCode: normalizeCountryCode(params.countryCode),
            lang: params.lang || 'en',
            rate: effectiveRate,
            voiceId: resolved.voiceId,
          }),
        });

        if (activeAbortController === controller) {
          activeAbortController = null;
        }

        if (sessionId !== narrationSessionId) {
          return resolved;
        }

        if (res.ok) {
          serverVoiceId = res.headers.get('X-Nelly-Voice') || resolved.voiceId;
          const buf = await res.arrayBuffer();
          if (sessionId !== narrationSessionId) {
            return resolved;
          }
          if (buf.byteLength > 256) {
            const blob = new Blob([buf], { type: 'audio/mpeg' });
            audioUrl = URL.createObjectURL(blob);
            storeCachedAudioUrl(cacheKey, audioUrl);
          }
        }
      }

      if (audioUrl && sessionId === narrationSessionId) {
        const audio = new Audio(audioUrl);
        audio.preload = 'auto';
        activeAudioEl = audio;

        const started = await new Promise<boolean>((resolve) => {
          let settled = false;
          let hasStarted = false;
          const settle = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
          };

          audio.onended = () => {
            if (activeAudioEl === audio) {
              activeAudioEl = null;
            }
            if (sessionId === narrationSessionId) {
              notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
              params.onEnd?.();
            }
          };

          audio.onerror = () => {
            if (activeAudioEl === audio) {
              activeAudioEl = null;
            }
            if (!hasStarted) {
              settle(false);
            } else if (sessionId === narrationSessionId) {
              notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
              params.onError?.();
            }
          };

          audio
            .play()
            .then(() => {
              if (sessionId !== narrationSessionId) {
                audio.pause();
                if (activeAudioEl === audio) {
                  activeAudioEl = null;
                }
                settle(false);
                return;
              }
              hasStarted = true;
              const startedVoice = buildResolved(serverVoiceId, resolved.locale);
              notifyPlaybackState({
                isSpeaking: true,
                activeSourceId: sourceId,
                activeVoiceId: startedVoice.voiceId,
                activeDisplayLabel: startedVoice.displayLabel,
              });
              params.onStart?.(startedVoice);
              // Resolve as soon as playback begins so stop() cannot race or hang
              settle(true);
            })
            .catch(() => {
              if (activeAudioEl === audio) {
                activeAudioEl = null;
              }
              settle(false);
            });
        });

        if (started || sessionId !== narrationSessionId) {
          return resolved;
        }
      }
    } catch {
      if (sessionId !== narrationSessionId) {
        return resolved;
      }
      // Fall through cleanly to hardened male-only Web Speech synthesis
    }
  }

  // Hardened offline Web Speech fallback: strictly filters out female voices
  if (!('speechSynthesis' in window)) {
    if (sessionId === narrationSessionId) {
      notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
      params.onEnd?.();
    }
    return resolved;
  }

  const voices = await loadSpeechVoices();
  if (sessionId !== narrationSessionId) {
    return resolved;
  }

  const maleVoice = selectOfflineMaleVoice(params.countryCode, params.lang, voices);
  if (!maleVoice && voices.length > 0) {
    // Only excluded female voices exist on host -> suppress female fallback completely
    notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
    params.onEnd?.();
    return resolved;
  }

  const synth = window.speechSynthesis;
  const sentences = splitIntoBreathSentences(cleanText);
  let startedReported = false;

  const speakNext = (idx: number) => {
    if (sessionId !== narrationSessionId) return;
    if (idx >= sentences.length) {
      stopSpeechHeartbeat();
      activeUtteranceRef = null;
      notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
      params.onEnd?.();
      return;
    }

    const utt = new SpeechSynthesisUtterance(sentences[idx]);
    activeUtteranceRef = utt;
    if (maleVoice) {
      try {
        utt.voice = maleVoice;
      } catch {
        // ignore synthetic voice assignment errors
      }
      utt.lang = maleVoice.lang || resolved.locale;
    } else {
      utt.lang = resolved.locale;
    }
    utt.rate = effectiveRate;
    utt.pitch = NELLY_MALE_PITCH;

    utt.onstart = () => {
      if (sessionId !== narrationSessionId) return;
      startSpeechHeartbeat();
      if (!startedReported) {
        startedReported = true;
        params.onStart?.(resolved);
      }
    };

    utt.onend = () => {
      if (sessionId !== narrationSessionId) return;
      if (idx + 1 >= sentences.length) {
        stopSpeechHeartbeat();
        if (activeUtteranceRef === utt) activeUtteranceRef = null;
        notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
        params.onEnd?.();
        return;
      }
      pendingPauseTimer = setTimeout(() => {
        pendingPauseTimer = null;
        speakNext(idx + 1);
      }, 220);
    };

    utt.onerror = () => {
      stopSpeechHeartbeat();
      if (activeUtteranceRef === utt) activeUtteranceRef = null;
      if (sessionId !== narrationSessionId) return;
      notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
      params.onError?.();
    };

    try {
      if (synth.paused) synth.resume();
      synth.speak(utt);
    } catch {
      notifyPlaybackState({ isSpeaking: false, activeSourceId: null });
      params.onError?.();
    }
  };

  speakNext(0);
  return resolved;
}
