import { MediaAsset, MediaType } from '../types/editor';
import { generateId } from './constants';

function detectMediaType(file: File): MediaType {
  const lower = file.name.toLowerCase();
  if (
    file.type.startsWith('video/') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.webm')
  ) {
    return 'video';
  }
  if (
    file.type.startsWith('audio/') ||
    lower.endsWith('.mp3') ||
    lower.endsWith('.wav')
  ) {
    return 'audio';
  }
  return 'image';
}

function getExtension(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'MEDIA';
}

async function extractAudioWaveform(url: string, samples = 96): Promise<number[]> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return generateFallbackWaveform(samples);
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(buffer);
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
  } catch {
    return generateFallbackWaveform(samples);
  }
}

export function generateFallbackWaveform(samples = 80): number[] {
  const arr: number[] = [];
  for (let i = 0; i < samples; i++) {
    const val = 0.25 + 0.55 * Math.abs(Math.sin(i * 0.35) * Math.cos(i * 0.13));
    arr.push(Number(val.toFixed(2)));
  }
  return arr;
}

function extractVideoMetadata(
  url: string
): Promise<{ duration: number; width: number; height: number; thumbnail: string }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    let done = false;
    const finish = (duration: number, width: number, height: number, thumbnail: string) => {
      if (done) return;
      done = true;
      resolve({ duration, width, height, thumbnail });
    };

    const timer = setTimeout(() => {
      finish(10, 1920, 1080, '');
    }, 6000);

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
      const w = video.videoWidth || 1920;
      const h = video.videoHeight || 1080;
      video.currentTime = Math.min(0.5, dur * 0.15);

      video.onseeked = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 240;
          canvas.height = 135;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            finish(dur, w, h, canvas.toDataURL('image/jpeg', 0.72));
            return;
          }
        } catch {
          // ignore
        }
        finish(dur, w, h, '');
      };
    };

    video.onerror = () => {
      clearTimeout(timer);
      finish(10, 1920, 1080, '');
    };
  });
}

function extractAudioDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.src = url;
    const timer = setTimeout(() => resolve(10), 5000);
    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 10);
    };
    audio.onerror = () => {
      clearTimeout(timer);
      resolve(10);
    };
  });
}

function extractImageMetadata(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1280, height: 720 });
    img.src = url;
  });
}

export async function importMediaFile(file: File): Promise<MediaAsset> {
  const type = detectMediaType(file);
  const url = URL.createObjectURL(file);
  const id = generateId('asset');
  const extension = getExtension(file.name);

  if (type === 'video') {
    const meta = await extractVideoMetadata(url);
    const waveform = await extractAudioWaveform(url, 84);
    return {
      id,
      name: file.name,
      type,
      mimeType: file.type || 'video/mp4',
      extension,
      size: file.size,
      url,
      duration: meta.duration,
      width: meta.width,
      height: meta.height,
      thumbnail: meta.thumbnail,
      waveform,
      createdAt: Date.now(),
    };
  }

  if (type === 'audio') {
    const [duration, waveform] = await Promise.all([
      extractAudioDuration(url),
      extractAudioWaveform(url, 100),
    ]);
    return {
      id,
      name: file.name,
      type,
      mimeType: file.type || 'audio/mpeg',
      extension,
      size: file.size,
      url,
      duration,
      waveform,
      createdAt: Date.now(),
    };
  }

  const meta = await extractImageMetadata(url);
  return {
    id,
    name: file.name,
    type: 'image',
    mimeType: file.type || 'image/png',
    extension,
    size: file.size,
    url,
    duration: 5,
    width: meta.width,
    height: meta.height,
    thumbnail: url,
    createdAt: Date.now(),
  };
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
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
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
      const kick = Math.exp(-beatPos * 28) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-beatPos * 35)) * beatPos);
      const chordIdx = Math.floor(t / 3) % chordFreqs.length;
      const baseF = chordFreqs[chordIdx];
      const pad =
        0.18 * Math.sin(2 * Math.PI * baseF * t) +
        0.12 * Math.sin(2 * Math.PI * baseF * 1.25 * t) +
        0.09 * Math.sin(2 * Math.PI * baseF * 1.5 * t);
      const hihat = (t % 0.25) < 0.03 ? (Math.random() * 2 - 1) * 0.14 * Math.exp(-((t % 0.25) * 90)) : 0;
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
 * so users can immediately test compositing, Chroma Key, animations, and export.
 */
export function createDemoVisualAssets(): MediaAsset[] {
  const assets: MediaAsset[] = [];

  // 1. Cyber City Sunset Background (1280x720)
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

    // Glowing Sun
    const sunGrad = bgCtx.createRadialGradient(640, 410, 10, 640, 410, 170);
    sunGrad.addColorStop(0, '#fef08a');
    sunGrad.addColorStop(0.5, '#fb923c');
    sunGrad.addColorStop(1, 'rgba(244,63,94,0)');
    bgCtx.fillStyle = sunGrad;
    bgCtx.beginPath();
    bgCtx.arc(640, 410, 170, 0, Math.PI * 2);
    bgCtx.fill();

    // City skyline silhouettes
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
      // Neon windows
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

    // Horizon grid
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

  // 2. Green Screen Chroma Key Sample Subject (for testing Chroma Key Avançado!)
  const chromaCanvas = document.createElement('canvas');
  chromaCanvas.width = 720;
  chromaCanvas.height = 720;
  const cCtx = chromaCanvas.getContext('2d');
  if (cCtx) {
    // Pure studio green screen background
    cCtx.fillStyle = '#00b140';
    cCtx.fillRect(0, 0, 720, 720);

    // Stylized Creator / Mascot Badge on green screen
    cCtx.save();
    cCtx.translate(360, 360);

    // Outer neon badge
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

    // Play prism inside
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

    // Label banner (safe rounded rect compatible with all browsers)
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
