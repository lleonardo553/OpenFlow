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

type AsrChunk = {
  text?: string;
  timestamp?: [number | null, number | null];
};

type AsrOutput = {
  text?: string;
  chunks?: AsrChunk[];
};

const MAX_AUDIO_DECODE_DURATION_SEC = 600; // 10 min per pass to protect browser RAM

// Dedicated background Web Worker using @xenova/transformers@2.17.2 + Xenova/whisper-tiny (quantized)
// Configured with single-threaded SIMD WASM + explicit CDN wasmPaths + safe CacheStorage check
// so it works reliably on GitHub Pages, HTTPS, iframes, and without COOP/COEP headers!
const WHISPER_WORKER_SOURCE = `
let pipelinePromise = null;

async function canUseCacheStorage() {
  try {
    if (typeof caches === 'undefined') return false;
    await caches.open('openflow-whisper-check');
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
  throw lastErr || new Error('Não foi possível baixar a biblioteca Whisper IA da CDN.');
}

async function getPipeline() {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      self.postMessage({
        type: 'progress',
        stage: 'loading-model',
        percent: 38,
        message: 'Carregando motor Whisper IA em segundo plano...'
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
              const pct = Math.min(82, Math.round(40 + info.progress * 0.42));
              self.postMessage({
                type: 'progress',
                stage: 'loading-model',
                percent: pct,
                message: 'Baixando modelo Whisper IA (' + Math.round(info.progress) + '%)...'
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
    self.postMessage({
      type: 'progress',
      stage: 'transcribing',
      percent: 85,
      message: 'Transcrevendo falas do áudio em segundo plano...'
    });

    const pcm = new Float32Array(pcmBuffer);
    const options = {
      task: 'transcribe',
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5
    };
    if (language) {
      options.language = language;
    }

    const result = await transcriber(pcm, options);
    self.postMessage({ type: 'result', id, result });
  } catch (err) {
    const msg =
      (err && typeof err === 'object' && 'message' in err && err.message)
        ? String(err.message)
        : String(err || 'Falha desconhecida no motor Whisper IA.');
    self.postMessage({
      type: 'error',
      id,
      message: msg
    });
  }
};
`;

let sharedWorker: Worker | null = null;
let sharedWorkerUrl: string | null = null;
let activeReject: ((err: Error) => void) | null = null;

function getOrCreateWhisperWorker(): Worker {
  if (sharedWorker) return sharedWorker;
  const blob = new Blob([WHISPER_WORKER_SOURCE], { type: 'text/javascript' });
  sharedWorkerUrl = URL.createObjectURL(blob);
  sharedWorker = new Worker(sharedWorkerUrl, { type: 'module' });
  return sharedWorker;
}

export function cancelActiveTranscription() {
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
    rej(new Error('Transcrição cancelada pelo usuário.'));
  }
}

/**
 * Decodes ANY browser-playable video (.mp4, .mov, .webm) or audio (.mp3, .wav, .ogg, .m4a)
 * into 16kHz mono Float32Array PCM sliced to [trimStart, trimStart + maxDuration].
 */
export async function extractMono16kAudioFromUrl(
  url: string,
  trimStart = 0,
  maxDuration?: number,
  onProgress?: (p: TranscriptionProgress) => void
): Promise<{ pcm: Float32Array; duration: number }> {
  onProgress?.({
    stage: 'decoding',
    percent: 8,
    message: 'Lendo arquivo de vídeo/áudio...',
  });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Não foi possível ler o arquivo de mídia para extrair o áudio.');
  }
  const arrayBuffer = await response.arrayBuffer();

  if (arrayBuffer.byteLength > 180 * 1024 * 1024) {
    throw new Error(
      'Arquivo acima de 180 MB para decodificação direta. Recorte um trecho menor ou importe o áudio MP3/WAV.'
    );
  }

  onProgress?.({
    stage: 'decoding',
    percent: 20,
    message: 'Decodificando faixa de áudio...',
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API indisponível neste navegador.');
  }

  const audioCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    await audioCtx.close().catch(() => {});
    throw new Error(
      'Este vídeo/arquivo não possui faixa de áudio compatível ou está sem som.'
    );
  }
  await audioCtx.close().catch(() => {});

  const safeStart = Math.max(0, Math.min(trimStart, Math.max(0, decoded.duration - 0.1)));
  const availableDur = Math.max(0.1, decoded.duration - safeStart);
  const requestedDur =
    maxDuration && maxDuration > 0 ? Math.min(availableDur, maxDuration) : availableDur;
  const clipDur = Math.min(MAX_AUDIO_DECODE_DURATION_SEC, requestedDur);

  onProgress?.({
    stage: 'decoding',
    percent: 32,
    message: 'Convertendo áudio para 16 kHz mono...',
  });

  const targetRate = 16000;
  const targetLength = Math.max(1600, Math.ceil(clipDur * targetRate));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (OfflineCtx) {
    const offline = new OfflineCtx(1, targetLength, targetRate);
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

function runWhisperInWorker(
  pcm: Float32Array,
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
          `Web Worker indisponível (${e instanceof Error ? e.message : 'bloqueado'}). Use "Detectar Trechos de Fala (Offline)" ou "Microfone".`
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
        reject(new Error(data.message || 'Falha ao transcrever o áudio com IA.'));
      }
    };

    worker.onerror = (errEv: ErrorEvent) => {
      cleanup();
      if (sharedWorker) {
        sharedWorker.terminate();
        sharedWorker = null;
      }
      const detail = errEv?.message ? ` (${errEv.message})` : '';
      reject(
        new Error(
          `Não foi possível iniciar o Whisper IA${detail}. Verifique a internet ou use "Detectar Trechos de Fala (Offline)" / "Microfone".`
        )
      );
    };

    // Copy buffer so fallback can still use PCM if needed, then transfer copy zero-copy
    const transferCopy = pcm.slice();
    worker.postMessage(
      { id: reqId, pcmBuffer: transferCopy.buffer, language },
      [transferCopy.buffer]
    );
  });
}

function splitLongChunk(
  text: string,
  start: number,
  end: number
): GeneratedCaptionSegment[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const totalDur = Math.max(0.8, end - start);
  const words = clean.split(' ');

  if (words.length <= 9 || totalDur <= 3.6) {
    return [
      {
        start: Number(start.toFixed(2)),
        duration: Number(totalDur.toFixed(2)),
        text: clean,
      },
    ];
  }

  const maxWordsPerCaption = 7;
  const groups: string[] = [];
  for (let i = 0; i < words.length; i += maxWordsPerCaption) {
    groups.push(words.slice(i, i + maxWordsPerCaption).join(' '));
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

/**
 * Real AI Speech-to-Text transcription running 100% off the main thread in a Web Worker!
 */
export async function transcribeMediaWithWhisperAI(params: {
  url: string;
  languageCode: string;
  trimStart?: number;
  clipDuration?: number;
  timelineOffset?: number;
  onProgress?: (p: TranscriptionProgress) => void;
}): Promise<GeneratedCaptionSegment[]> {
  const {
    url,
    languageCode,
    trimStart = 0,
    clipDuration,
    timelineOffset = 0,
    onProgress,
  } = params;

  const { pcm, duration } = await extractMono16kAudioFromUrl(
    url,
    trimStart,
    clipDuration,
    onProgress
  );

  let peak = 0;
  for (let i = 0; i < pcm.length; i += 16) {
    const v = Math.abs(pcm[i]);
    if (v > peak) peak = v;
  }
  if (peak < 0.002) {
    throw new Error('O áudio deste vídeo/arquivo está mudo (sem som detectável).');
  }

  const whisperLang = WHISPER_LANG_MAP[languageCode];
  const result = await runWhisperInWorker(pcm, whisperLang, onProgress);

  onProgress?.({
    stage: 'done',
    percent: 100,
    message: 'Finalizando sincronização das legendas...',
  });

  const segments: GeneratedCaptionSegment[] = [];
  if (Array.isArray(result.chunks) && result.chunks.length > 0) {
    for (let i = 0; i < result.chunks.length; i++) {
      const ch = result.chunks[i];
      const text = (ch.text || '').trim();
      if (!text) continue;
      if (/^[\[\(]?(blank_audio|silence|silêncio|música|music|applause|laughter)[\]\)]?$/i.test(text)) {
        continue;
      }

      const rawStart =
        ch.timestamp && typeof ch.timestamp[0] === 'number' ? ch.timestamp[0] : i * 2.5;
      const nextStart =
        result.chunks[i + 1]?.timestamp &&
        typeof result.chunks[i + 1].timestamp?.[0] === 'number'
          ? (result.chunks[i + 1].timestamp![0] as number)
          : duration;
      const rawEnd =
        ch.timestamp && typeof ch.timestamp[1] === 'number'
          ? ch.timestamp[1]
          : Math.min(duration, Math.max(rawStart + 1.4, nextStart));

      const s = Math.max(0, rawStart) + timelineOffset;
      const e = Math.max(s + 0.7, rawEnd + timelineOffset);
      segments.push(...splitLongChunk(text, s, e));
    }
  } else if (result.text && result.text.trim()) {
    segments.push(
      ...splitLongChunk(result.text.trim(), timelineOffset, timelineOffset + duration)
    );
  }

  return segments;
}

/**
 * Offline Voice Activity Detection (VAD) on the real decoded audio signal.
 */
export async function detectRealSpeechIntervalsFromAudio(params: {
  url: string;
  trimStart?: number;
  clipDuration?: number;
  timelineOffset?: number;
  scriptLines?: string[];
  onProgress?: (p: TranscriptionProgress) => void;
}): Promise<GeneratedCaptionSegment[]> {
  const {
    url,
    trimStart = 0,
    clipDuration,
    timelineOffset = 0,
    scriptLines = [],
    onProgress,
  } = params;

  const { pcm, duration } = await extractMono16kAudioFromUrl(
    url,
    trimStart,
    clipDuration,
    onProgress
  );

  onProgress?.({
    stage: 'transcribing',
    percent: 75,
    message: 'Analisando trechos reais de fala (VAD)...',
  });

  const frameSec = 0.1;
  const samplesPerFrame = Math.floor(16000 * frameSec);
  const frameCount = Math.floor(pcm.length / samplesPerFrame);
  const rms: number[] = new Array(frameCount);
  let maxRms = 0;

  for (let f = 0; f < frameCount; f++) {
    let sumSq = 0;
    const base = f * samplesPerFrame;
    for (let j = 0; j < samplesPerFrame; j += 4) {
      const s = pcm[base + j];
      sumSq += s * s;
    }
    const val = Math.sqrt(sumSq / (samplesPerFrame / 4));
    rms[f] = val;
    if (val > maxRms) maxRms = val;
  }

  if (maxRms < 0.002) {
    throw new Error('O áudio analisado está em silêncio.');
  }

  const threshold = Math.max(0.015, maxRms * 0.16);
  const rawIntervals: { start: number; end: number }[] = [];
  let active = false;
  let segStart = 0;
  let silentFrames = 0;

  for (let f = 0; f < frameCount; f++) {
    const isVoice = rms[f] >= threshold;
    if (isVoice) {
      if (!active) {
        active = true;
        segStart = f * frameSec;
      }
      silentFrames = 0;
    } else if (active) {
      silentFrames++;
      if (silentFrames >= 4 || f === frameCount - 1) {
        const end = (f - silentFrames + 1) * frameSec;
        if (end - segStart >= 0.45) {
          rawIntervals.push({ start: segStart, end });
        }
        active = false;
        silentFrames = 0;
      }
    }
  }
  if (active) {
    rawIntervals.push({ start: segStart, end: duration });
  }

  const intervals: { start: number; end: number }[] = [];
  for (const iv of rawIntervals) {
    const len = iv.end - iv.start;
    if (len <= 4.2) {
      intervals.push(iv);
    } else {
      const parts = Math.ceil(len / 3.2);
      const step = len / parts;
      for (let p = 0; p < parts; p++) {
        intervals.push({ start: iv.start + p * step, end: iv.start + (p + 1) * step });
      }
    }
  }

  const cleanedLines = scriptLines.map((l) => l.trim()).filter(Boolean);
  const segments: GeneratedCaptionSegment[] = [];

  if (cleanedLines.length > 0 && intervals.length > 0) {
    for (let i = 0; i < cleanedLines.length; i++) {
      const iv = intervals[i];
      if (iv) {
        segments.push({
          start: Number((timelineOffset + iv.start).toFixed(2)),
          duration: Number(Math.max(0.9, iv.end - iv.start).toFixed(2)),
          text: cleanedLines[i],
        });
      } else {
        const prev = segments[segments.length - 1];
        const nextStart = prev ? prev.start + prev.duration + 0.15 : timelineOffset;
        segments.push({
          start: Number(nextStart.toFixed(2)),
          duration: 2.2,
          text: cleanedLines[i],
        });
      }
    }
  } else {
    intervals.forEach((iv, idx) => {
      segments.push({
        start: Number((timelineOffset + iv.start).toFixed(2)),
        duration: Number(Math.max(0.8, iv.end - iv.start).toFixed(2)),
        text: `Fala ${idx + 1} (clique para editar)`,
      });
    });
  }

  onProgress?.({
    stage: 'done',
    percent: 100,
    message: `${segments.length} trecho(s) detectado(s) no áudio real!`,
  });

  return segments;
}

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
