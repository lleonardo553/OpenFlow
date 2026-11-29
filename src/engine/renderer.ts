import {
  EffectsSettings,
  MediaAsset,
  ProjectSettings,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';
import { applyChromaKeyToImageData } from '../utils/chromaKey';
import { evaluateClipTransform } from '../utils/keyframes';

export interface RenderedLayerBounds {
  clipId: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotation: number; // degrees
}

export interface MediaElementCache {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
}

// Reusable scratch canvases for chroma key & pixelation to avoid GC stutter during playback
let chromaScratchCanvas: HTMLCanvasElement | null = null;
let chromaScratchCtx: CanvasRenderingContext2D | null = null;

// Cache chroma-keyed static image canvases so playback never re-runs pixel loops on unchanged images
const staticChromaCache = new Map<string, HTMLCanvasElement>();
const MAX_CHROMA_CACHE = 16;

function getChromaScratch(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (!chromaScratchCanvas) {
    chromaScratchCanvas = document.createElement('canvas');
    chromaScratchCtx = chromaScratchCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!chromaScratchCtx) return null;
  if (chromaScratchCanvas.width !== w || chromaScratchCanvas.height !== h) {
    chromaScratchCanvas.width = w;
    chromaScratchCanvas.height = h;
  } else {
    chromaScratchCtx.clearRect(0, 0, w, h);
  }
  return { canvas: chromaScratchCanvas, ctx: chromaScratchCtx };
}

function buildCssFilter(effects: EffectsSettings, scaleRatio: number): string {
  const parts: string[] = [];
  if (effects.brightness !== 0) {
    parts.push(`brightness(${100 + effects.brightness}%)`);
  }
  if (effects.contrast !== 0) {
    parts.push(`contrast(${100 + effects.contrast}%)`);
  }
  if (effects.saturation !== 0) {
    parts.push(`saturate(${Math.max(0, 100 + effects.saturation)}%)`);
  }
  if (effects.hue !== 0) {
    parts.push(`hue-rotate(${effects.hue}deg)`);
  }
  if (effects.blur > 0) {
    parts.push(`blur(${Math.max(0.5, effects.blur * scaleRatio).toFixed(1)}px)`);
  }
  if (effects.grayscale > 0) {
    parts.push(`grayscale(${effects.grayscale}%)`);
  }
  if (effects.sepia > 0) {
    parts.push(`sepia(${effects.sepia}%)`);
  }
  if (effects.neonGlow > 0) {
    parts.push(`contrast(${100 + Math.round(effects.neonGlow * 0.25)}%)`);
    parts.push(`saturate(${100 + Math.round(effects.neonGlow * 0.6)}%)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function applyPostEffectsOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effects: EffectsSettings,
  time: number
) {
  // Vignette
  if (effects.vignette > 0) {
    const alpha = Math.min(0.92, (effects.vignette / 100) * 0.85);
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.25,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(2)})`);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Glitch RGB horizontal slices & color shift
  if (effects.glitch > 0) {
    const strength = effects.glitch / 100;
    const slices = Math.max(2, Math.floor(strength * 9));
    ctx.save();
    for (let i = 0; i < slices; i++) {
      const seed = Math.sin(time * 24 + i * 19.3);
      const y = Math.floor(((seed * 0.5 + 0.5) * height) % height);
      const sliceH = Math.max(3, Math.floor((0.02 + Math.abs(Math.cos(time * 13 + i)) * 0.05) * height));
      const shiftX = Math.round(Math.sin(time * 41 + i * 7) * width * 0.045 * strength);
      ctx.drawImage(ctx.canvas, 0, y, width, sliceH, shiftX, y, width, sliceH);
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = i % 2 === 0 ? `rgba(0,229,255,${0.18 * strength})` : `rgba(244,63,94,${0.18 * strength})`;
      ctx.fillRect(0, y, width, Math.max(2, sliceH * 0.45));
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // VHS Retro scanlines + subtle noise bar
  if (effects.vhs > 0) {
    const strength = effects.vhs / 100;
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.22 * strength).toFixed(2)})`;
    const step = Math.max(3, Math.round(height / 150));
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, Math.max(1, Math.floor(step * 0.6)));
    }
    // Moving tracking bar
    const barY = ((time * 90) % (height + 40)) - 20;
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.14 * strength).toFixed(2)})`;
    ctx.fillRect(0, barY, width, Math.max(3, height * 0.015));
    // Warm slight tint
    ctx.fillStyle = `rgba(255, 190, 120, ${(0.06 * strength).toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Neon glow subtle bloom overlay
  if (effects.neonGlow > 0) {
    const strength = effects.neonGlow / 100;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.28 * strength;
    ctx.filter = `blur(${Math.max(4, Math.round(width * 0.012))}px)`;
    ctx.drawImage(ctx.canvas, 0, 0, width, height);
    ctx.restore();
  }
}

export function renderFrameToCanvas(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  projectWidth: number;
  projectHeight: number;
  time: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assetsById: Map<string, MediaAsset>;
  mediaCache: MediaElementCache;
  projectSettings: ProjectSettings;
  isPerformanceMode?: boolean;
}): RenderedLayerBounds[] {
  const {
    ctx,
    width,
    height,
    projectHeight,
    time,
    tracks,
    clips,
    assetsById,
    mediaCache,
    projectSettings,
    isPerformanceMode = false,
  } = params;

  const scaleRatio = height / Math.max(1, projectHeight);
  const bounds: RenderedLayerBounds[] = [];

  // 1. Background fill
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = projectSettings.backgroundColor || '#000000';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. Track order: in timeline UI, index 0 is TOP layer (rendered LAST on canvas),
  // so iterate tracks from bottom to top for painter's algorithm!
  const visibleVisualTracks = tracks
    .filter((t) => t.category === 'visual' && !t.hidden)
    .slice()
    .reverse();

  const clipsByTrack = new Map<string, TimelineClip[]>();
  for (const clip of clips) {
    if (time < clip.startTime || time > clip.startTime + clip.duration) continue;
    const arr = clipsByTrack.get(clip.trackId);
    if (arr) arr.push(clip);
    else clipsByTrack.set(clip.trackId, [clip]);
  }

  for (const track of visibleVisualTracks) {
    const activeClips = clipsByTrack.get(track.id);
    if (!activeClips || activeClips.length === 0) continue;

    for (const clip of activeClips) {
      // Adjustment / Effect Layer applies over everything rendered so far
      if (clip.type === 'effect') {
        const evalTr = evaluateClipTransform(clip, time);
        if (evalTr.opacity <= 0.01) continue;
        const cssFilter = buildCssFilter(clip.effects, scaleRatio);
        if (cssFilter !== 'none') {
          const scratch = getChromaScratch(width, height);
          if (scratch) {
            scratch.ctx.drawImage(ctx.canvas, 0, 0, width, height);
            ctx.save();
            ctx.globalAlpha = evalTr.opacity;
            ctx.filter = cssFilter;
            ctx.drawImage(scratch.canvas, 0, 0, width, height);
            ctx.restore();
          }
        }
        applyPostEffectsOnCanvas(ctx, width, height, clip.effects, time);
        continue;
      }

      const evalTr = evaluateClipTransform(clip, time);
      if (evalTr.opacity <= 0.005) continue;

      const cx = width / 2 + (evalTr.x / 100) * (width / 2);
      const cy = height / 2 + (evalTr.y / 100) * (height / 2);

      // Render Video or Image clip
      if (clip.type === 'video' || clip.type === 'image') {
        const asset = clip.assetId ? assetsById.get(clip.assetId) : undefined;
        if (!asset) continue;

        let sourceEl: HTMLVideoElement | HTMLImageElement | undefined;
        let srcW = asset.width || 1280;
        let srcH = asset.height || 720;

        if (clip.type === 'video') {
          const videoEl = mediaCache.videos.get(asset.id);
          if (!videoEl || videoEl.readyState < 2) continue;
          sourceEl = videoEl;
          srcW = videoEl.videoWidth || srcW;
          srcH = videoEl.videoHeight || srcH;
        } else {
          const imgEl = mediaCache.images.get(asset.id);
          if (!imgEl || !imgEl.complete || imgEl.naturalWidth === 0) continue;
          sourceEl = imgEl;
          srcW = imgEl.naturalWidth || srcW;
          srcH = imgEl.naturalHeight || srcH;
        }

        // Crop calculation
        const cropL = (clip.crop.left / 100) * srcW;
        const cropR = (clip.crop.right / 100) * srcW;
        const cropT = (clip.crop.top / 100) * srcH;
        const cropB = (clip.crop.bottom / 100) * srcH;
        const sW = Math.max(4, srcW - cropL - cropR);
        const sH = Math.max(4, srcH - cropT - cropB);

        // Fit inside canvas keeping aspect ratio at scale=100%
        const fitScale = Math.min(width / sW, height / sH);
        const drawW = sW * fitScale;
        const drawH = sH * fitScale;

        let drawSource: CanvasImageSource = sourceEl;
        let dSrcX = cropL;
        let dSrcY = cropT;
        let dSrcW = sW;
        let dSrcH = sH;

        // Advanced Chroma Key processing (YCbCr + spill reduction)
        if (clip.chromaKey.enabled) {
          const maxChromaDim = isPerformanceMode ? 420 : 800;
          const chromaRatio = Math.min(1, maxChromaDim / Math.max(sW, sH));
          const cw = Math.max(8, Math.round(sW * chromaRatio));
          const ch = Math.max(8, Math.round(sH * chromaRatio));

          if (clip.type === 'image') {
            const cacheKey = `${asset.id}|${cw}x${ch}|${cropL.toFixed(0)},${cropT.toFixed(
              0
            )},${sW.toFixed(0)},${sH.toFixed(0)}|${clip.chromaKey.keyColor}|${
              clip.chromaKey.similarity
            }|${clip.chromaKey.smoothness}|${clip.chromaKey.spillReduction}|${
              clip.chromaKey.edgeChoke
            }|${clip.chromaKey.invertMask}`;
            let cachedCanvas = staticChromaCache.get(cacheKey);
            if (!cachedCanvas) {
              cachedCanvas = document.createElement('canvas');
              cachedCanvas.width = cw;
              cachedCanvas.height = ch;
              const cctx = cachedCanvas.getContext('2d', { willReadFrequently: true });
              if (cctx) {
                cctx.drawImage(sourceEl, cropL, cropT, sW, sH, 0, 0, cw, ch);
                const imgData = cctx.getImageData(0, 0, cw, ch);
                applyChromaKeyToImageData(imgData, clip.chromaKey);
                cctx.putImageData(imgData, 0, 0);
              }
              if (staticChromaCache.size >= MAX_CHROMA_CACHE) {
                const firstKey = staticChromaCache.keys().next().value;
                if (firstKey) staticChromaCache.delete(firstKey);
              }
              staticChromaCache.set(cacheKey, cachedCanvas);
            }
            drawSource = cachedCanvas;
            dSrcX = 0;
            dSrcY = 0;
            dSrcW = cw;
            dSrcH = ch;
          } else {
            const scratch = getChromaScratch(cw, ch);
            if (scratch) {
              scratch.ctx.drawImage(sourceEl, cropL, cropT, sW, sH, 0, 0, cw, ch);
              const imgData = scratch.ctx.getImageData(0, 0, cw, ch);
              applyChromaKeyToImageData(imgData, clip.chromaKey);
              scratch.ctx.putImageData(imgData, 0, 0);
              drawSource = scratch.canvas;
              dSrcX = 0;
              dSrcY = 0;
              dSrcW = cw;
              dSrcH = ch;
            }
          }
        }

        // Pixelate effect
        if (clip.effects.pixelate > 0) {
          const factor = Math.max(2, Math.round(clip.effects.pixelate * 1.4));
          const pw = Math.max(4, Math.round(drawW / factor));
          const ph = Math.max(4, Math.round(drawH / factor));
          const scratch = getChromaScratch(pw, ph);
          if (scratch) {
            scratch.ctx.imageSmoothingEnabled = false;
            scratch.ctx.drawImage(drawSource, dSrcX, dSrcY, dSrcW, dSrcH, 0, 0, pw, ph);
            drawSource = scratch.canvas;
            dSrcX = 0;
            dSrcY = 0;
            dSrcW = pw;
            dSrcH = ph;
          }
        }

        ctx.save();
        ctx.globalAlpha = evalTr.opacity;
        ctx.globalCompositeOperation = clip.transform.blendMode || 'source-over';
        ctx.filter = buildCssFilter(clip.effects, scaleRatio);
        if (clip.effects.pixelate > 0) {
          ctx.imageSmoothingEnabled = false;
        }
        ctx.translate(cx, cy);
        ctx.rotate((evalTr.rotation * Math.PI) / 180);
        ctx.scale(
          evalTr.scaleX * (clip.crop.flipH ? -1 : 1),
          evalTr.scaleY * (clip.crop.flipV ? -1 : 1)
        );
        ctx.drawImage(drawSource, dSrcX, dSrcY, dSrcW, dSrcH, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        // Clip-local post effects (vignette, glitch, vhs, neon)
        if (
          clip.effects.vignette > 0 ||
          clip.effects.glitch > 0 ||
          clip.effects.vhs > 0 ||
          clip.effects.neonGlow > 0
        ) {
          applyPostEffectsOnCanvas(ctx, width, height, clip.effects, time);
        }

        bounds.push({
          clipId: clip.id,
          cx,
          cy,
          width: drawW * Math.abs(evalTr.scaleX),
          height: drawH * Math.abs(evalTr.scaleY),
          rotation: evalTr.rotation,
        });
      }

      // Render Text or Auto-Caption clip
      if ((clip.type === 'text' || clip.type === 'caption') && clip.textStyle) {
        const ts = clip.textStyle;
        const scaledFontSize = Math.max(10, ts.fontSize * scaleRatio);
        const lines = (ts.content || '').split('\n');
        const lineHeight = scaledFontSize * 1.25;

        ctx.save();
        ctx.globalAlpha = evalTr.opacity;
        ctx.globalCompositeOperation = clip.transform.blendMode || 'source-over';
        ctx.filter = buildCssFilter(clip.effects, scaleRatio);
        ctx.translate(cx, cy);
        ctx.rotate((evalTr.rotation * Math.PI) / 180);
        ctx.scale(evalTr.scaleX, evalTr.scaleY);

        ctx.font = `${ts.italic ? 'italic ' : ''}${ts.bold ? '800 ' : '500 '}${scaledFontSize}px ${ts.fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = ts.align || 'center';

        let maxLineW = 40;
        for (const line of lines) {
          const m = ctx.measureText(line);
          const extraSpacing = Math.max(0, line.length - 1) * ts.letterSpacing * scaleRatio;
          maxLineW = Math.max(maxLineW, m.width + extraSpacing);
        }
        const totalH = lines.length * lineHeight;
        const padX = scaledFontSize * 0.48;
        const padY = scaledFontSize * 0.26;
        const boxW = maxLineW + padX * 2;
        const boxH = totalH + padY * 2;

        // Background pill/box (safe rounded rect path for universal browser compatibility)
        if (ts.backgroundOpacity > 0) {
          ctx.save();
          ctx.globalAlpha = evalTr.opacity * (ts.backgroundOpacity / 100);
          ctx.fillStyle = ts.backgroundColor || '#000000';
          const rad = Math.max(0, Math.min(boxW / 2, boxH / 2, ts.borderRadius * scaleRatio));
          const bx = -boxW / 2;
          const by = -boxH / 2;
          ctx.beginPath();
          ctx.moveTo(bx + rad, by);
          ctx.lineTo(bx + boxW - rad, by);
          ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + rad);
          ctx.lineTo(bx + boxW, by + boxH - rad);
          ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - rad, by + boxH);
          ctx.lineTo(bx + rad, by + boxH);
          ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - rad);
          ctx.lineTo(bx, by + rad);
          ctx.quadraticCurveTo(bx, by, bx + rad, by);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        if (ts.shadow && !isPerformanceMode) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
          ctx.shadowBlur = Math.max(3, 12 * scaleRatio);
          ctx.shadowOffsetY = Math.max(1, 4 * scaleRatio);
        }

        const startY = -totalH / 2 + lineHeight / 2;
        const textX =
          ts.align === 'left'
            ? -maxLineW / 2
            : ts.align === 'right'
            ? maxLineW / 2
            : 0;

        lines.forEach((line, idx) => {
          const yPos = startY + idx * lineHeight;
          if (ts.strokeWidth > 0) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = Math.max(1, ts.strokeWidth * scaleRatio);
            ctx.strokeStyle = ts.strokeColor || '#000000';
            ctx.strokeText(line, textX, yPos);
          }
          ctx.fillStyle = ts.color || '#ffffff';
          ctx.fillText(line, textX, yPos);
        });

        ctx.restore();

        bounds.push({
          clipId: clip.id,
          cx,
          cy,
          width: boxW * Math.abs(evalTr.scaleX),
          height: boxH * Math.abs(evalTr.scaleY),
          rotation: evalTr.rotation,
        });
      }

      // Render Emoji / Sticker clip
      if (clip.type === 'emoji' && clip.emoji) {
        const baseSize = Math.max(24, 140 * scaleRatio);
        ctx.save();
        ctx.globalAlpha = evalTr.opacity;
        ctx.globalCompositeOperation = clip.transform.blendMode || 'source-over';
        ctx.filter = buildCssFilter(clip.effects, scaleRatio);
        ctx.translate(cx, cy);
        ctx.rotate((evalTr.rotation * Math.PI) / 180);
        ctx.scale(evalTr.scaleX, evalTr.scaleY);

        if (!isPerformanceMode) {
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = Math.max(2, 10 * scaleRatio);
          ctx.shadowOffsetY = Math.max(1, 4 * scaleRatio);
        }
        ctx.font = `${baseSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(clip.emoji, 0, 0);
        ctx.restore();

        bounds.push({
          clipId: clip.id,
          cx,
          cy,
          width: baseSize * 1.15 * Math.abs(evalTr.scaleX),
          height: baseSize * 1.15 * Math.abs(evalTr.scaleY),
          rotation: evalTr.rotation,
        });
      }
    }
  }

  return bounds;
}
