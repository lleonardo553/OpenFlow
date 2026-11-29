export interface GeneratedCaptionSegment {
  start: number;
  duration: number;
  text: string;
}

export interface TranscriptionProgress {
  stage: 'decoding' | 'loading-model' | 'transcribing' | 'done';
  percent: number;
  message: string;
}

const WHISPER_LANG_MAP: Record<string, string | undefined> = {
  'pt-BR': 'portuguese',
  'en-US': 'english',
  'es-ES': 'spanish',
  'fr-FR': 'french',
  'de-DE': 'german',
  'it-IT': 'italian',
  'ja-JP': 'japanese',
  auto: undefined,
};

const ISO_LANG_MAP: Record<string, string | undefined> = {
  'pt-BR': 'pt',
  'en-US': 'en',
  'es-ES': 'es',
  'fr-FR': 'fr',
  'de-DE': 'de',
  'it-IT': 'it',
  'ja-JP': 'ja',
  auto: undefined,
};

type AsrChunk = {
  text?: string;
  timestamp?: [number | null, number | null];
};

type AsrOutput = {
  text?: string;
  chunks?: AsrChunk[];
};

const SAMPLE_RATE_16K = 16000;
const CHUNK_WINDOW_SEC = 24; // Native <=30s Whisper window: faster, lower RAM, streams live results!
const MAX_LOCAL_WHISPER_DURATION_SEC = 600; // Up to 10 min per pass

// Dedicated off-main-thread Web Worker running @xenova/transformers@2.17.2 + Xenova/whisper-tiny (quantized)
// Configured with single-threaded SIMD WASM + explicit CDN wasmPaths + safe CacheStorage probe
// so the UI NEVER freezes and works on GitHub Pages, HTTPS, and without COOP/COEP headers!
const WHISPER_WORKER_SOURCE = `
let pipelinePromise = null;

async function canUseCacheStorage() {
  try {
    if (typeof caches === 'undefined') return false;
    await caches.open('openflow-whisper-v1');
    return true;
  } catch {
    return false;
  }
}

async function importTransformers() {
  const urls = [
    'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js',
    'https://unpkg.com/@xenova/transformers@2.17.2/dist/transformers.min.js'
  ];
  let lastErr = null;
  for (const url of urls) {
    try {
      const mod = await import(url);
      const baseDist = url.slice(0, url.lastIndexOf('/') + 1);
      return { mod, baseDist };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Não foi possível carregar a biblioteca Whisper IA da internet.');
}

async function getPipeline() {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      self.postMessage({
        type: 'progress',
        stage: 'loading-model',
        percent: 15,
        message: 'Carregando modelo Whisper IA (apenas na 1ª vez)...'
      });

      const { mod, baseDist } = await importTransformers();
      const cacheOk = await canUseCacheStorage();

      if (mod.env) {
        mod.env.allowLocalModels = false;
        mod.env.useBrowserCache = cacheOk;
        if (mod.env.backends && mod.env.backends.onnx && mod.env.backends.onnx.wasm) {
          mod.env.backends.onnx.wasm.numThreads = 1;
          mod.env.backends.onnx.wasm.proxy = false;
          mod.env.backends.onnx.wasm.wasmPaths = baseDist;
        }
      }

      const asr = await mod.pipeline(
        'automatic-speech-recognition',
        'Xenova/whisper-tiny',
        {
          quantized: true,
          progress_callback: (info) => {
            if (info && typeof info.progress === 'number') {
              const pct = Math.min(48, Math.round(16 + info.progress * 0.32));
              self.postMessage({
                type: 'progress',
                stage: 'loading-model',
                percent: pct,
                message: 'Baixando IA Whisper (' + Math.round(info.progress) + '%)...'
              });
            }
          }
        }
      );
      return asr;
    })().catch((err) => {
      pipelinePromise = null;
      throw err;
    });
  }
  return pipelinePromise;
}

self.onmessage = async (event) => {
  const { id, pcmBuffer, language } = event.data || {};
  try {
    const transcriber = await getPipeline();
    const pcm = new Float32Array(pcmBuffer);
    const options = {
      task: 'transcribe',
      return_timestamps: true
    };
    if (language) {
      options.language = language;
    }
    const result = await transcriber(pcm, options);
    self.postMessage({ type: 'result', id, result });
  } catch (err) {
    const msg =
      err && typeof err === 'object' && 'message' in err && err.message
        ? String(err.message)
        : String(err || 'Erro desconhecido ao executar Whisper IA.');
    self.postMessage({ type: 'error', id, message: msg });
  }
};
`;

let sharedWorker: Worker | null = null;
let sharedWorkerUrl: string | null = null;
let activeCancelFlag = false;
let activeReject: ((err: Error) => void) | null = null;

function getOrCreateWhisperWorker(): Worker {
  if (sharedWorker) return sharedWorker;
  const blob = new Blob([WHISPER_WORKER_SOURCE], { type: 'text/javascript' });
  sharedWorkerUrl = URL.createObjectURL(blob);
  sharedWorker = new Worker(sharedWorkerUrl, { type: 'module' });
  return sharedWorker;
}

export function cancelActiveTranscription() {
  activeCancelFlag = true;
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  if (sharedWorkerUrl) {
    URL.revokeObjectURL(sharedWorkerUrl);
    sharedWorkerUrl = null;
  }
  if (activeReject) {
    const rej = activeReject;
    activeReject = null;
    rej(new Error('CANCELLED'));
  }
}

/**
 * Extracts 16kHz mono PCM directly from ANY selected video or audio file's internal audio track
 * (no microphone required!). Includes safe resampling and size guards so the browser never freezes.
 */
export async function extractMono16kAudioFromUrl(
  url: string,
  trimStart = 0,
  maxDuration?: number,
  onProgress?: (p: TranscriptionProgress) => void
): Promise<{ pcm: Float32Array; duration: number }> {
  onProgress?.({
    stage: 'decoding',
    percent: 4,
    message: 'Extraindo faixa de áudio da mídia selecionada...',
  });

  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error('Não foi possível acessar o arquivo de mídia selecionado.');
  }
  const blob = await resp.blob();
  if (blob.size > 250 * 1024 * 1024) {
    throw new Error(
      'Arquivo maior que 250 MB. Recorte ou importe um trecho menor (ou o áudio MP3/WAV) para transcrever.'
    );
  }

  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API indisponível neste navegador.');
  }

  onProgress?.({
    stage: 'decoding',
    percent: 9,
    message: 'Decodificando áudio interno do vídeo/arquivo...',
  });

  const audioCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuffer);
  } catch {
    await audioCtx.close().catch(() => {});
    throw new Error(
      'Não foi possível decodificar a faixa de áudio deste vídeo (codec não suportado pelo navegador ou vídeo sem som). Tente converter o áudio para MP3/WAV.'
    );
  }
  await audioCtx.close().catch(() => {});

  const safeStart = Math.max(0, Math.min(trimStart, Math.max(0, decoded.duration - 0.1)));
  const availableDur = Math.max(0.1, decoded.duration - safeStart);
  const requestedDur =
    maxDuration && maxDuration > 0 ? Math.min(availableDur, maxDuration) : availableDur;
  const clipDur = Math.min(MAX_LOCAL_WHISPER_DURATION_SEC, requestedDur);

  onProgress?.({
    stage: 'decoding',
    percent: 13,
    message: 'Convertendo áudio para 16 kHz mono...',
  });

  const targetLength = Math.max(1600, Math.ceil(clipDur * SAMPLE_RATE_16K));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (OfflineCtx) {
    const offline = new OfflineCtx(1, targetLength, SAMPLE_RATE_16K);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0, safeStart, clipDur);
    const rendered = await offline.startRendering();
    return {
      pcm: new Float32Array(rendered.getChannelData(0)),
      duration: clipDur,
    };
  }

  const mono = decoded.getChannelData(0);
  const startSample = Math.floor(safeStart * decoded.sampleRate);
  const endSample = Math.min(mono.length, Math.floor((safeStart + clipDur) * decoded.sampleRate));
  const srcLen = Math.max(1, endSample - startSample);
  const out = new Float32Array(targetLength);
  const ratio = srcLen / targetLength;
  for (let i = 0; i < targetLength; i++) {
    const idx = startSample + Math.floor(i * ratio);
    out[i] = mono[Math.min(mono.length - 1, idx)] || 0;
  }
  return { pcm: out, duration: clipDur };
}

/**
 * Encodes 16kHz mono Float32 PCM into a lightweight WAV Blob (~1.9 MB per minute)
 * for instant (<2s) Groq/OpenAI Whisper Cloud transcription.
 */
function encodeMono16kWav(pcm: Float32Array): Blob {
  const numSamples = pcm.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE_16K, true);
  view.setUint32(28, SAMPLE_RATE_16K * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function splitLongCaption(
  text: string,
  start: number,
  end: number
): GeneratedCaptionSegment[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (/^[\[\(]?(blank_audio|silence|silêncio|música|music|applause|laughter)[\]\)]?$/i.test(clean)) {
    return [];
  }

  const totalDur = Math.max(0.7, end - start);
  const words = clean.split(' ');
  if (words.length <= 8 || totalDur <= 3.4) {
    return [
      {
        start: Number(start.toFixed(2)),
        duration: Number(totalDur.toFixed(2)),
        text: clean,
      },
    ];
  }

  const maxWords = 6;
  const groups: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    groups.push(words.slice(i, i + maxWords).join(' '));
  }
  const totalChars = groups.reduce((acc, g) => acc + g.length, 0) || 1;
  let cursor = start;
  return groups.map((g, idx) => {
    const share = (g.length / totalChars) * totalDur;
    const dur = idx === groups.length - 1 ? Math.max(0.6, end - cursor) : Math.max(0.6, share);
    const seg = {
      start: Number(cursor.toFixed(2)),
      duration: Number(dur.toFixed(2)),
      text: g,
    };
    cursor += dur;
    return seg;
  });
}

function runWorkerOnChunk(
  chunkPcm: Float32Array,
  language: string | undefined,
  onProgress?: (p: TranscriptionProgress) => void
): Promise<AsrOutput> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = getOrCreateWhisperWorker();
    } catch (e) {
      reject(
        new Error(
          `Web Worker bloqueado (${e instanceof Error ? e.message : 'erro'}). Use o Modo Turbo (API Groq grátis) ou Importar .SRT.`
        )
      );
      return;
    }

    const reqId = Date.now() + Math.random();
    activeReject = reject;

    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      activeReject = null;
    };

    worker.onmessage = (ev: MessageEvent) => {
      const data = ev.data || {};
      if (data.type === 'progress') {
        onProgress?.({
          stage: data.stage,
          percent: data.percent,
          message: data.message,
        });
      } else if (data.type === 'result' && data.id === reqId) {
        cleanup();
        resolve(data.result as AsrOutput);
      } else if (data.type === 'error' && data.id === reqId) {
        cleanup();
        reject(new Error(data.message || 'Erro no motor Whisper IA.'));
      }
    };

    worker.onerror = (ev: ErrorEvent) => {
      cleanup();
      if (sharedWorker) {
        sharedWorker.terminate();
        sharedWorker = null;
      }
      reject(
        new Error(
          `Falha ao iniciar Whisper IA no navegador${ev?.message ? ` (${ev.message})` : ''}. Verifique sua conexão com a internet ou use o Modo Turbo (Groq grátis).`
        )
      );
    };

    const copy = chunkPcm.slice();
    worker.postMessage({ id: reqId, pcmBuffer: copy.buffer, language }, [copy.buffer]);
  });
}

/**
 * REAL IN-BROWSER DIRECT MEDIA TRANSCRIPTION (No Microphone! Off-Main-Thread Worker!)
 * Processes the selected video/audio in 24-second chunks and STREAMS captions onto the timeline
 * as each chunk finishes, so the user sees real transcribed text quickly and never freezes!
 */
export async function transcribeMediaDirectlyLocalAI(params: {
  url: string;
  languageCode: string;
  trimStart?: number;
  clipDuration?: number;
  timelineOffset?: number;
  onChunkSegments?: (segments: GeneratedCaptionSegment[]) => void;
  onProgress?: (p: TranscriptionProgress) => void;
}): Promise<GeneratedCaptionSegment[]> {
  activeCancelFlag = false;
  const {
    url,
    languageCode,
    trimStart = 0,
    clipDuration,
    timelineOffset = 0,
    onChunkSegments,
    onProgress,
  } = params;

  const { pcm, duration } = await extractMono16kAudioFromUrl(
    url,
    trimStart,
    clipDuration,
    onProgress
  );

  // Check for silence
  let peak = 0;
  for (let i = 0; i < pcm.length; i += 16) {
    const v = Math.abs(pcm[i]);
    if (v > peak) peak = v;
  }
  if (peak < 0.002) {
    throw new Error('O áudio da mídia selecionada está mudo (sem som detectável).');
  }

  const whisperLang = WHISPER_LANG_MAP[languageCode];
  const samplesPerWindow = CHUNK_WINDOW_SEC * SAMPLE_RATE_16K;
  const totalChunks = Math.max(1, Math.ceil(pcm.length / samplesPerWindow));
  const allSegments: GeneratedCaptionSegment[] = [];

  for (let c = 0; c < totalChunks; c++) {
    if (activeCancelFlag) break;

    const startSample = c * samplesPerWindow;
    const endSample = Math.min(pcm.length, startSample + samplesPerWindow);
    const chunkPcm = pcm.subarray(startSample, endSample);
    const chunkOffsetSec = startSample / SAMPLE_RATE_16K;
    const chunkDurSec = chunkPcm.length / SAMPLE_RATE_16K;

    // Skip silent chunk quickly
    let chunkPeak = 0;
    for (let i = 0; i < chunkPcm.length; i += 16) {
      const v = Math.abs(chunkPcm[i]);
      if (v > chunkPeak) chunkPeak = v;
    }
    if (chunkPeak < 0.003) continue;

    const pctStart = 50 + Math.round((c / totalChunks) * 48);
    onProgress?.({
      stage: 'transcribing',
      percent: pctStart,
      message: `Transcrevendo áudio (${c + 1}/${totalChunks}) · ${chunkOffsetSec.toFixed(0)}s–${(
        chunkOffsetSec + chunkDurSec
      ).toFixed(0)}s...`,
    });

    let result: AsrOutput;
    try {
      result = await runWorkerOnChunk(chunkPcm, whisperLang, onProgress);
    } catch (err) {
      if (err instanceof Error && err.message === 'CANCELLED') {
        break;
      }
      throw err;
    }

    const chunkSegs: GeneratedCaptionSegment[] = [];
    if (Array.isArray(result.chunks) && result.chunks.length > 0) {
      for (let i = 0; i < result.chunks.length; i++) {
        const ch = result.chunks[i];
        const txt = (ch.text || '').trim();
        if (!txt) continue;
        const sRel = ch.timestamp && typeof ch.timestamp[0] === 'number' ? ch.timestamp[0] : 0;
        const nextStart =
          result.chunks[i + 1]?.timestamp &&
          typeof result.chunks[i + 1].timestamp?.[0] === 'number'
            ? (result.chunks[i + 1].timestamp![0] as number)
            : chunkDurSec;
        const eRel =
          ch.timestamp && typeof ch.timestamp[1] === 'number'
            ? ch.timestamp[1]
            : Math.min(chunkDurSec, Math.max(sRel + 1.2, nextStart));

        const absStart = timelineOffset + chunkOffsetSec + Math.max(0, sRel);
        const absEnd = timelineOffset + chunkOffsetSec + Math.max(sRel + 0.7, Math.min(chunkDurSec, eRel));
        chunkSegs.push(...splitLongCaption(txt, absStart, absEnd));
      }
    } else if (result.text && result.text.trim()) {
      chunkSegs.push(
        ...splitLongCaption(
          result.text.trim(),
          timelineOffset + chunkOffsetSec,
          timelineOffset + chunkOffsetSec + chunkDurSec
        )
      );
    }

    if (chunkSegs.length > 0) {
      allSegments.push(...chunkSegs);
      // Stream immediately onto timeline so user sees captions appear chunk by chunk!
      onChunkSegments?.(chunkSegs);
    }
  }

  onProgress?.({
    stage: 'done',
    percent: 100,
    message: `Transcrição concluída (${allSegments.length} legendas).`,
  });

  return allSegments;
}

/**
 * ULTRA-FAST (< 2 SECONDS!) Cloud Whisper Transcription via Groq (Free Tier) or OpenAI API.
 * Extracts compact 16kHz mono WAV directly from the selected video/audio (~1.9 MB/min)
 * and receives exact timestamped Portuguese/English/Spanish subtitles!
 */
export async function transcribeMediaViaCloudWhisper(params: {
  url: string;
  languageCode: string;
  provider: 'groq' | 'openai';
  apiKey: string;
  trimStart?: number;
  clipDuration?: number;
  timelineOffset?: number;
  onProgress?: (p: TranscriptionProgress) => void;
}): Promise<GeneratedCaptionSegment[]> {
  const {
    url,
    languageCode,
    provider,
    apiKey,
    trimStart = 0,
    clipDuration,
    timelineOffset = 0,
    onProgress,
  } = params;

  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Informe sua chave API (Groq grátis ou OpenAI) para usar o Modo Turbo.');
  }

  const { pcm, duration } = await extractMono16kAudioFromUrl(
    url,
    trimStart,
    clipDuration,
    onProgress
  );

  onProgress?.({
    stage: 'transcribing',
    percent: 55,
    message: 'Enviando áudio compactado (16 kHz) para Whisper Turbo...',
  });

  const wavBlob = encodeMono16kWav(pcm);
  const form = new FormData();
  form.append('file', wavBlob, 'audio.wav');
  form.append('model', provider === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1');
  form.append('response_format', 'verbose_json');
  const isoLang = ISO_LANG_MAP[languageCode];
  if (isoLang) form.append('language', isoLang);

  const endpoint =
    provider === 'groq'
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${trimmedKey}`,
    },
    body: form,
  });

  if (!res.ok) {
    let errText = `Erro HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) errText = errJson.error.message;
    } catch {
      // ignore
    }
    throw new Error(`API ${provider.toUpperCase()}: ${errText}`);
  }

  const data = (await res.json()) as {
    text?: string;
    segments?: { start: number; end: number; text: string }[];
  };

  onProgress?.({
    stage: 'done',
    percent: 100,
    message: 'Sincronizando legendas na timeline...',
  });

  const segments: GeneratedCaptionSegment[] = [];
  if (Array.isArray(data.segments) && data.segments.length > 0) {
    for (const seg of data.segments) {
      const s = timelineOffset + Math.max(0, seg.start || 0);
      const e = timelineOffset + Math.max((seg.start || 0) + 0.6, seg.end || (seg.start || 0) + 1.5);
      segments.push(...splitLongCaption(seg.text || '', s, e));
    }
  } else if (data.text && data.text.trim()) {
    segments.push(...splitLongCaption(data.text.trim(), timelineOffset, timelineOffset + duration));
  }

  return segments;
}

/**
 * Instant .SRT and .VTT subtitle file parser (0ms).
 */
export function parseSubtitleFile(content: string, timelineOffset = 0): GeneratedCaptionSegment[] {
  const normalized = content.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/, '').trim();
  const blocks = normalized.split(/\n{2,}/);
  const segments: GeneratedCaptionSegment[] = [];

  const parseTs = (ts: string): number => {
    const clean = ts.trim().replace(',', '.');
    const parts = clean.split(':').map(Number);
    if (parts.length === 3) {
      return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
    }
    if (parts.length === 2) {
      return (parts[0] || 0) * 60 + (parts[1] || 0);
    }
    return 0;
  };

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const tsIdx = lines.findIndex((l) => l.includes('-->'));
    if (tsIdx === -1) continue;
    const [startRaw, endRaw] = lines[tsIdx].split('-->');
    if (!startRaw || !endRaw) continue;
    const start = parseTs(startRaw);
    const end = parseTs(endRaw.split(/\s+/)[0] || '');
    const text = lines
      .slice(tsIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;
    segments.push({
      start: Number((timelineOffset + Math.max(0, start)).toFixed(2)),
      duration: Number(Math.max(0.5, end - start).toFixed(2)),
      text,
    });
  }

  return segments;
}
