import {
  ExportConfig,
  MediaAsset,
  ProjectSettings,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';
import { getCanvasDimensions, RESOLUTION_PRESETS } from '../utils/constants';
import { evaluateClipTransform } from '../utils/keyframes';
import { MediaElementCache, renderFrameToCanvas } from './renderer';

export interface ExportProgress {
  percent: number;
  currentTime: number;
  totalDuration: number;
  renderedFrames: number;
  totalFrames: number;
  phase: 'preparing' | 'rendering' | 'finalizing' | 'done' | 'cancelled' | 'error';
  message: string;
}

function getExportBitrate(config: ExportConfig): number {
  const preset = RESOLUTION_PRESETS.find((r) => r.id === config.resolution) ?? RESOLUTION_PRESETS[5];
  const qualityMult =
    config.quality === 'low'
      ? 0.55
      : config.quality === 'high'
      ? 1.45
      : config.quality === 'ultra'
      ? 2.1
      : 1.0;
  const fpsMult = config.fps > 60 ? 1.45 : config.fps >= 60 ? 1.25 : 1.0;
  return Math.round(preset.bitrateMbps * 1_000_000 * qualityMult * fpsMult);
}

function selectSupportedMimeType(preferred: 'webm' | 'mp4'): { mimeType: string; ext: string } {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];

  const list = preferred === 'mp4' ? [...mp4Candidates, ...webmCandidates] : [...webmCandidates, ...mp4Candidates];

  for (const mime of list) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return {
        mimeType: mime,
        ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm',
      };
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export async function exportTimelineVideo(params: {
  config: ExportConfig;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  projectSettings: ProjectSettings;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
}): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const { config, tracks, clips, assets, projectSettings, signal, onProgress } = params;

  const { width, height } = getCanvasDimensions(config.resolution, config.aspectRatio);
  const startTime = Math.max(0, config.startTime);
  const endTime = Math.max(startTime + 0.5, config.endTime);
  const totalDuration = endTime - startTime;
  const fps = config.fps;
  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));

  onProgress({
    percent: 0,
    currentTime: 0,
    totalDuration,
    renderedFrames: 0,
    totalFrames,
    phase: 'preparing',
    message: `Preparando renderização ${width}×${height} @ ${fps} FPS (qualidade original)...`,
  });

  // 1. Prepare dedicated media cache for export (never interferes with live editor playback)
  const assetsById = new Map<string, MediaAsset>();
  assets.forEach((a) => assetsById.set(a.id, a));

  const mediaCache: MediaElementCache = {
    videos: new Map(),
    images: new Map(),
  };

  const usedAssetIds = new Set(clips.map((c) => c.assetId).filter(Boolean) as string[]);
  await Promise.all(
    Array.from(usedAssetIds).map(async (assetId) => {
      const asset = assetsById.get(assetId);
      if (!asset) return;
      if (asset.type === 'image') {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            mediaCache.images.set(asset.id, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = asset.url;
        });
      } else if (asset.type === 'video') {
        await new Promise<void>((resolve) => {
          const vid = document.createElement('video');
          vid.crossOrigin = 'anonymous';
          vid.preload = 'auto';
          vid.muted = true;
          vid.playsInline = true;
          vid.onloadeddata = () => {
            mediaCache.videos.set(asset.id, vid);
            resolve();
          };
          vid.onerror = () => resolve();
          vid.src = asset.url;
          setTimeout(resolve, 4000);
        });
      }
    })
  );

  if (signal.aborted) {
    throw new DOMException('Exportação cancelada', 'AbortError');
  }

  // 2. Setup full-resolution offscreen canvas (ALWAYS ignores performance preview downscale!)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Falha ao inicializar contexto Canvas 2D para exportação.');

  // 3. Mix audio tracks into a MediaStreamAudioDestinationNode
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let audioCtx: AudioContext | null = null;
  let mixedStream: MediaStream = canvas.captureStream(fps);

  const audioElementsToClean: HTMLAudioElement[] = [];

  try {
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();

      const soloTrackIds = new Set(tracks.filter((t) => t.solo).map((t) => t.id));
      const trackById = new Map(tracks.map((t) => [t.id, t]));

      // Schedule decoded audio buffers for crisp synchronized audio export
      const audioClips = clips.filter((c) => {
        const tr = trackById.get(c.trackId);
        if (!tr || tr.muted) return false;
        if (soloTrackIds.size > 0 && !soloTrackIds.has(tr.id)) return false;
        if (c.audio.muted || c.audio.volume <= 0) return false;
        if (c.startTime + c.duration < startTime || c.startTime > endTime) return false;
        return c.type === 'audio' || c.type === 'video';
      });

      const audioBaseTime = audioCtx.currentTime + 0.08;
      for (const clip of audioClips) {
        const asset = clip.assetId ? assetsById.get(clip.assetId) : undefined;
        if (!asset) continue;
        try {
          const resp = await fetch(asset.url);
          const arrBuf = await resp.arrayBuffer();
          const decoded = await audioCtx.decodeAudioData(arrBuf);
          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = decoded;
          srcNode.playbackRate.value = Math.max(0.25, Math.min(4, clip.speed || 1));

          const gainNode = audioCtx.createGain();
          const evalMid = evaluateClipTransform(clip, clip.startTime + clip.duration / 2);
          gainNode.gain.value = Math.max(0, Math.min(2, evalMid.volume));

          srcNode.connect(gainNode);
          gainNode.connect(dest);

          const clipOffsetInExport = Math.max(0, clip.startTime - startTime);
          const skipInsideClip = Math.max(0, startTime - clip.startTime);
          const offsetInFile = clip.trimStart + skipInsideClip * (clip.speed || 1);
          const playDur = Math.max(0.05, Math.min(clip.duration - skipInsideClip, endTime - Math.max(startTime, clip.startTime)));

          if (offsetInFile < decoded.duration) {
            srcNode.start(audioBaseTime + clipOffsetInExport, offsetInFile, playDur);
          }
        } catch {
          // Video without audio stream or unsupported audio codec — safely ignore
        }
      }

      const audioTracks = dest.stream.getAudioTracks();
      if (audioTracks.length > 0) {
        mixedStream = new MediaStream([
          ...mixedStream.getVideoTracks(),
          ...audioTracks,
        ]);
      }
    }
  } catch {
    // Fallback to video-only stream if AudioContext unavailable
  }

  // 4. Configure MediaRecorder
  const { mimeType, ext } = selectSupportedMimeType(config.format);
  const videoBitsPerSecond = getExportBitrate(config);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(mixedStream, {
    mimeType,
    videoBitsPerSecond,
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = (ev) => {
      reject(new Error(`Erro no gravador de vídeo: ${String(ev)}`));
    };
  });

  recorder.start(250);

  // 5. Real-time synchronized render loop
  const renderStartWall = performance.now();
  let renderedFrames = 0;

  try {
    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (signal.aborted) {
          reject(new DOMException('Exportação cancelada', 'AbortError'));
          return;
        }

        const elapsedSec = (performance.now() - renderStartWall) / 1000;
        const currentTimelineTime = startTime + elapsedSec;

        // Sync active video elements
        for (const clip of clips) {
          if (clip.type !== 'video' || !clip.assetId) continue;
          const vid = mediaCache.videos.get(clip.assetId);
          if (!vid) continue;
          if (currentTimelineTime >= clip.startTime && currentTimelineTime <= clip.startTime + clip.duration) {
            const targetT = clip.trimStart + (currentTimelineTime - clip.startTime) * (clip.speed || 1);
            if (vid.paused) {
              vid.playbackRate = Math.max(0.25, Math.min(4, clip.speed || 1));
              vid.currentTime = Math.min(Math.max(0, targetT), vid.duration || targetT);
              vid.play().catch(() => {});
            } else if (Math.abs(vid.currentTime - targetT) > 0.25) {
              vid.currentTime = Math.min(Math.max(0, targetT), vid.duration || targetT);
            }
          } else if (!vid.paused) {
            vid.pause();
          }
        }

        // Draw FULL-RESOLUTION frame (isPerformanceMode = false!)
        renderFrameToCanvas({
          ctx,
          width,
          height,
          projectWidth: width,
          projectHeight: height,
          time: Math.min(endTime, currentTimelineTime),
          tracks,
          clips,
          assetsById,
          mediaCache,
          projectSettings,
          isPerformanceMode: false,
        });

        renderedFrames++;
        const pct = Math.min(99, Math.round((elapsedSec / totalDuration) * 100));
        onProgress({
          percent: pct,
          currentTime: Math.min(totalDuration, elapsedSec),
          totalDuration,
          renderedFrames,
          totalFrames,
          phase: 'rendering',
          message: `Renderizando ${width}×${height} @ ${fps} FPS — ${pct}%`,
        });

        if (elapsedSec >= totalDuration) {
          resolve();
          return;
        }

        requestAnimationFrame(step);
      };

      requestAnimationFrame(step);
    });
  } finally {
    mediaCache.videos.forEach((v) => v.pause());
    audioElementsToClean.forEach((a) => a.pause());
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
  }

  onProgress({
    percent: 99,
    currentTime: totalDuration,
    totalDuration,
    renderedFrames: totalFrames,
    totalFrames,
    phase: 'finalizing',
    message: 'Finalizando empacotamento do vídeo...',
  });

  const blob = await stopPromise;
  const cleanName = (config.filename || 'OpenFlow_Export').replace(/\.[^/.]+$/, '');
  const finalFilename = `${cleanName}_${config.resolution}_${config.fps}fps.${ext}`;

  onProgress({
    percent: 100,
    currentTime: totalDuration,
    totalDuration,
    renderedFrames: totalFrames,
    totalFrames,
    phase: 'done',
    message: 'Exportação concluída com sucesso!',
  });

  return { blob, filename: finalFilename, mimeType };
}
