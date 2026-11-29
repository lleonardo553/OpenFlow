import { MediaAsset, MediaType } from '../types/editor';
import { generateId } from './constants';

const MAX_WAVEFORM_DECODE_BYTES = 25 * 1024 * 1024; // 25 MB cap so large 4K MP4/MOV never freezes RAM

function detectMediaType(file: File): MediaType {
  const lower = file.name.toLowerCase();
  if (
    file.type.startsWith('video/') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mkv') ||
    lower.endsWith('.m4v') ||
    lower.endsWith('.avi')
  ) {
    return 'video';
  }
  if (
    file.type.startsWith('audio/') ||
    lower.endsWith('.mp3') ||
    lower.endsWith('.wav') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.m4a') ||
    lower.endsWith('.aac')
  ) {
    return 'audio';
  }
  return 'image';
}

function getExtension(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'MEDIA';
}

export function generateFallbackWaveform(samples = 80, seed = 1): number[] {
  const arr: number[] = [];
  for (let i = 0; i < samples; i++) {
    const val = 0.25 + 0.55 * Math.abs(Math.sin((i + seed) * 0.35) * Math.cos((i + seed) * 0.13));
    arr.push(Number(val.toFixed(2)));
  }
  return arr;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

async function extractAudioWaveformFromFile(
  file: File,
  samples = 84
): Promise<number[]> {
  const fallback = generateFallbackWaveform(samples, file.name.length);
  // Skip heavy full-file PCM decode for large video files (> 25 MB) so import never hangs
  if (file.size > MAX_WAVEFORM_DECODE_BYTES) {
    return fallback;
  }

  const decodeTask = (async () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return fallback;

    const buffer = await file.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
      const raw = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(raw.length / samples));
      const peaks: number[] = [];
      for (let i = 0; i < samples; i++) {
        let max = 0;
        const offset = i * blockSize;
        const step = Math.max(1, Math.floor(blockSize / 64));
        for (let j = 0; j < blockSize && offset + j < raw.length; j += step) {
          const val = Math.abs(raw[offset + j]);
          if (val > max) max = val;
        }
        peaks.push(Math.min(1, Math.max(0.05, max)));
      }
      return peaks;
    } finally {
      await ctx.close().catch(() => {});
    }
  })();

  return withTimeout(decodeTask, 3000, fallback);
}

function extractVideoMetadata(
  url: string
): Promise<{ duration: number; width: number; height: number; thumbnail: string }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let done = false;
    let bestDur = 10;
    let bestW = 1920;
    let bestH = 1080;

    const finish = (duration: number, width: number, height: number, thumbnail: string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore
      }
      resolve({ duration, width, height, thumbnail });
    };

    const captureThumb = (): string => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 180;
        const ctx = canvas.getContext('2d');
        if (ctx && video.videoWidth > 0 && video.videoHeight > 0) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', 0.72);
        }
      } catch {
        // ignore taint/codec errors
      }
      return '';
    };

    const timer = setTimeout(() => {
      finish(bestDur, bestW, bestH, captureThumb());
    }, 4000);

    video.onloadedmetadata = () => {
      bestDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
      bestW = video.videoWidth || 1920;
      bestH = video.videoHeight || 1080;
      try {
        video.currentTime = Math.min(0.4, bestDur * 0.1);
      } catch {
        // fallback handled by onloadeddata/timer
      }
    };

    video.onseeked = () => {
      finish(bestDur, bestW, bestH, captureThumb());
    };

    video.onloadeddata = () => {
      const thumb = captureThumb();
      if (thumb) {
        finish(bestDur, bestW, bestH, thumb);
      }
    };

    video.onerror = () => {
      finish(bestDur, bestW, bestH, '');
    };

    video.src = url;
    video.load();
  });
}

function extractAudioDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    let done = false;
    const finish = (dur: number) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // ignore
      }
      resolve(dur);
    };
    const timer = setTimeout(() => finish(10), 3000);
    audio.onloadedmetadata = () => {
      finish(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 10);
    };
    audio.onerror = () => finish(10);
    audio.src = url;
  });
}

function extractImageMetadata(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve({ width: 1280, height: 720 }), 3000);
    img.onload = () => {
      clearTimeout(timer);
      resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve({ width: 1280, height: 720 });
    };
    img.src = url;
  });
}

/**
 * Creates a ready-to-use MediaAsset IMMEDIATELY (0ms, synchronous) so the user
 * sees their imported PC files right away without waiting for decoding.
 */
export function createInitialMediaAsset(file: File): MediaAsset {
  const type = detectMediaType(file);
  const url = URL.createObjectURL(file);
  const id = generateId('asset');
  const extension = getExtension(file.name);

  return {
    id,
    name: file.name,
    type,
    mimeType:
      file.type ||
      (type === 'video' ? 'video/mp4' : type === 'audio' ? 'audio/mpeg' : 'image/png'),
    extension,
    size: file.size,
    url,
    duration: type === 'image' ? 5 : 10,
    width: type === 'audio' ? undefined : 1920,
    height: type === 'audio' ? undefined : 1080,
    thumbnail: type === 'image' ? url : undefined,
    waveform:
      type === 'audio' || type === 'video'
        ? generateFallbackWaveform(84, file.name.length)
        : undefined,
    createdAt: Date.now(),
  };
}

/**
 * Enriches duration, dimensions, thumbnail, and audio waveform in the background
 * with strict timeouts so large PC files never hang import.
 */
export async function enrichMediaAssetMetadata(
  file: File,
  asset: MediaAsset
): Promise<Partial<MediaAsset>> {
  if (asset.type === 'video') {
    const [meta, waveform] = await Promise.all([
      extractVideoMetadata(asset.url),
      extractAudioWaveformFromFile(file, 84),
    ]);
    return {
      duration: meta.duration,
      width: meta.width,
      height: meta.height,
      thumbnail: meta.thumbnail || asset.thumbnail,
      waveform,
    };
  }

  if (asset.type === 'audio') {
    const [duration, waveform] = await Promise.all([
      extractAudioDuration(asset.url),
      extractAudioWaveformFromFile(file, 96),
    ]);
    return {
      duration,
      waveform,
    };
  }

  const meta = await extractImageMetadata(asset.url);
  return {
    width: meta.width,
    height: meta.height,
    thumbnail: asset.url,
  };
}

export async function importMediaFile(file: File): Promise<MediaAsset> {
  const initial = createInitialMediaAsset(file);
  const patch = await enrichMediaAssetMetadata(file, initial);
  return { ...initial, ...patch };
}

/**
 * Generates a real playable WAV Blob (synthesized beat / SFX / ambient pad)
 * so users can drop real working audio onto the timeline immediately!
 */
export function createSynthAudioAsset(
  preset: 'lofi-beat' | 'cyber-synth' | 'whoosh-sfx' | 'pop-sfx'
): MediaAsset {
  const sampleRate = 22050;
  const duration = preset === 'whoosh-sfx' ? 1.2 : preset === 'pop-sfx' ? 0.6 : 12;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const waveformBins = 80;
  const waveform = new Array(waveformBins).fill(0.05);
  const samplesPerBin = Math.max(1, Math.floor(numSamples / waveformBins));

  const chordFreqs = [220, 261.63, 329.63, 392.0];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    if (preset === 'lofi-beat') {
      const beatPos = t % 0.5;
      const kick =
        Math.exp(-beatPos * 28) *
        Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-beatPos * 35)) * beatPos);
      const chordIdx = Math.floor(t / 3) % chordFreqs.length;
      const baseF = chordFreqs[chordIdx];
      const pad =
        0.18 * Math.sin(2 * Math.PI * baseF * t) +
        0.12 * Math.sin(2 * Math.PI * baseF * 1.25 * t) +
        0.09 * Math.sin(2 * Math.PI * baseF * 1.5 * t);
      const hihat =
        t % 0.25 < 0.03 ? (Math.random() * 2 - 1) * 0.14 * Math.exp(-((t % 0.25) * 90)) : 0;
      sample = kick * 0.5 + pad + hihat;
    } else if (preset === 'cyber-synth') {
      const arpNotes = [130.81, 164.81, 196.0, 261.63, 196.0, 164.81];
      const note = arpNotes[Math.floor(t * 6) % arpNotes.length];
      const env = Math.exp(-((t * 6) % 1) * 4);
      const saw = ((t * note) % 1) * 2 - 1;
      const bass = Math.sin(2 * Math.PI * 65.4 * t) * 0.35;
      sample = saw * 0.22 * env + bass;
    } else if (preset === 'whoosh-sfx') {
      const env = Math.sin((t / duration) * Math.PI);
      const noise = Math.random() * 2 - 1;
      const sweep = Math.sin(2 * Math.PI * (120 + 480 * (t / duration)) * t);
      sample = (noise * 0.35 + sweep * 0.45) * env;
    } else {
      const env = Math.exp(-t * 14);
      sample = Math.sin(2 * Math.PI * (520 - 300 * t) * t) * env * 0.85;
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
    const bin = Math.min(waveformBins - 1, Math.floor(i / samplesPerBin));
    if (Math.abs(clamped) > waveform[bin]) waveform[bin] = Math.abs(clamped);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);

  const labels: Record<typeof preset, string> = {
    'lofi-beat': 'Lo-Fi Studio Beat.wav',
    'cyber-synth': 'Cyberpunk Synthwave.wav',
    'whoosh-sfx': 'Transição Whoosh.wav',
    'pop-sfx': 'Efeito Pop UI.wav',
  };

  return {
    id: generateId('asset'),
    name: labels[preset],
    type: 'audio',
    mimeType: 'audio/wav',
    extension: 'WAV',
    size: blob.size,
    url,
    duration,
    waveform,
    createdAt: Date.now(),
    isDemo: true,
  };
}

/**
 * Generates high-res demo visual images (including a Chroma Key Green Screen sample!)
 */
export function createDemoVisualAssets(): MediaAsset[] {
  const assets: MediaAsset[] = [];

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 1280;
  bgCanvas.height = 720;
  const bgCtx = bgCanvas.getContext('2d');
  if (bgCtx) {
    const sky = bgCtx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, '#090d1f');
    sky.addColorStop(0.45, '#1e1b4b');
    sky.addColorStop(0.75, '#7c3aed');
    sky.addColorStop(1, '#f43f5e');
    bgCtx.fillStyle = sky;
    bgCtx.fillRect(0, 0, 1280, 720);

    const sunGrad = bgCtx.createRadialGradient(640, 410, 10, 640, 410, 170);
    sunGrad.addColorStop(0, '#fef08a');
    sunGrad.addColorStop(0.5, '#fb923c');
    sunGrad.addColorStop(1, 'rgba(244,63,94,0)');
    bgCtx.fillStyle = sunGrad;
    bgCtx.beginPath();
    bgCtx.arc(640, 410, 170, 0, Math.PI * 2);
    bgCtx.fill();

    bgCtx.fillStyle = '#090b14';
    const buildings = [
      [0, 460, 120, 260],
      [110, 390, 95, 330],
      [195, 480, 110, 240],
      [295, 340, 85, 380],
      [370, 430, 130, 290],
      [780, 410, 115, 310],
      [885, 320, 100, 400],
      [975, 450, 125, 270],
      [1090, 370, 95, 350],
      [1175, 440, 110, 280],
    ];
    for (const [bx, by, bw, bh] of buildings) {
      bgCtx.fillRect(bx, by, bw, bh);
      bgCtx.fillStyle = '#00e5ff';
      for (let wy = by + 18; wy < 690; wy += 24) {
        for (let wx = bx + 14; wx < bx + bw - 14; wx += 22) {
          if ((wx + wy) % 3 !== 0) {
            bgCtx.globalAlpha = 0.55;
            bgCtx.fillRect(wx, wy, 9, 12);
          }
        }
      }
      bgCtx.globalAlpha = 1;
      bgCtx.fillStyle = '#090b14';
    }

    bgCtx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
    bgCtx.lineWidth = 2;
    for (let y = 550; y <= 720; y += 26) {
      bgCtx.beginPath();
      bgCtx.moveTo(0, y);
      bgCtx.lineTo(1280, y);
      bgCtx.stroke();
    }

    const bgUrl = bgCanvas.toDataURL('image/png');
    assets.push({
      id: generateId('asset'),
      name: 'Cenario_Cyber_4K_Demo.png',
      type: 'image',
      mimeType: 'image/png',
      extension: 'PNG',
      size: 245000,
      url: bgUrl,
      duration: 12,
      width: 1280,
      height: 720,
      thumbnail: bgUrl,
      createdAt: Date.now(),
      isDemo: true,
    });
  }

  const chromaCanvas = document.createElement('canvas');
  chromaCanvas.width = 720;
  chromaCanvas.height = 720;
  const cCtx = chromaCanvas.getContext('2d');
  if (cCtx) {
    cCtx.fillStyle = '#00b140';
    cCtx.fillRect(0, 0, 720, 720);

    cCtx.save();
    cCtx.translate(360, 360);

    const badgeGrad = cCtx.createLinearGradient(-190, -190, 190, 190);
    badgeGrad.addColorStop(0, '#1e293b');
    badgeGrad.addColorStop(1, '#0f172a');
    cCtx.fillStyle = badgeGrad;
    cCtx.beginPath();
    cCtx.arc(0, 0, 195, 0, Math.PI * 2);
    cCtx.fill();

    cCtx.lineWidth = 14;
    cCtx.strokeStyle = '#00e5ff';
    cCtx.stroke();

    const playGrad = cCtx.createLinearGradient(-70, -80, 90, 80);
    playGrad.addColorStop(0, '#00e5ff');
    playGrad.addColorStop(1, '#a855f7');
    cCtx.fillStyle = playGrad;
    cCtx.beginPath();
    cCtx.moveTo(-55, -85);
    cCtx.lineTo(95, 0);
    cCtx.lineTo(-55, 85);
    cCtx.closePath();
    cCtx.fill();

    cCtx.fillStyle = '#f43f5e';
    cCtx.beginPath();
    const rx = -145;
    const ry = 115;
    const rw = 290;
    const rh = 56;
    const rr = 28;
    cCtx.moveTo(rx + rr, ry);
    cCtx.lineTo(rx + rw - rr, ry);
    cCtx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
    cCtx.lineTo(rx + rw, ry + rh - rr);
    cCtx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rr, ry + rh);
    cCtx.lineTo(rx + rr, ry + rh);
    cCtx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rr);
    cCtx.lineTo(rx, ry + rr);
    cCtx.quadraticCurveTo(rx, ry, rx + rr, ry);
    cCtx.closePath();
    cCtx.fill();

    cCtx.fillStyle = '#ffffff';
    cCtx.font = 'bold 28px Inter, sans-serif';
    cCtx.textAlign = 'center';
    cCtx.textBaseline = 'middle';
    cCtx.fillText('CHROMA KEY PRO', 0, 143);

    cCtx.restore();

    const chromaUrl = chromaCanvas.toDataURL('image/png');
    assets.push({
      id: generateId('asset'),
      name: 'Objeto_FundoVerde_Chroma.png',
      type: 'image',
      mimeType: 'image/png',
      extension: 'PNG',
      size: 162000,
      url: chromaUrl,
      duration: 8,
      width: 720,
      height: 720,
      thumbnail: chromaUrl,
      createdAt: Date.now(),
      isDemo: true,
    });
  }

  return assets;
}
