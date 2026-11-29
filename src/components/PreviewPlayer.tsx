import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid,
  Maximize2,
  Pause,
  Pipette,
  Play,
  SkipBack,
  SkipForward,
  Zap,
} from 'lucide-react';
import {
  MediaAsset,
  PerformanceMode,
  PreviewQualityOption,
  ProjectSettings,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';
import { formatTimecode, getCanvasDimensions } from '../utils/constants';
import { resolvePreviewDimensions } from '../utils/hardwareCheck';
import { rgbToHex } from '../utils/chromaKey';
import {
  MediaElementCache,
  RenderedLayerBounds,
  renderFrameToCanvas,
} from '../engine/renderer';

interface PreviewPlayerProps {
  projectSettings: ProjectSettings;
  performanceMode: PerformanceMode;
  previewQuality: PreviewQualityOption;
  onChangePreviewQuality: (q: PreviewQualityOption) => void;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  selectedClipId: string | null;
  onSelectClip: (clipId: string | null) => void;
  onTransformSelectedClip: (
    clipId: string,
    patch: Partial<{ x: number; y: number; scale: number; rotation: number }>
  ) => void;
  eyedropperActive: boolean;
  onPickChromaColor: (hex: string) => void;
  mediaCacheRef: React.MutableRefObject<MediaElementCache>;
  renderTick?: number;
}

export const PreviewPlayer: React.FC<PreviewPlayerProps> = React.memo(({
  projectSettings,
  performanceMode,
  previewQuality,
  onChangePreviewQuality,
  tracks,
  clips,
  assets,
  currentTime,
  duration,
  isPlaying,
  onTogglePlay,
  onSeek,
  selectedClipId,
  onSelectClip,
  onTransformSelectedClip,
  eyedropperActive,
  onPickChromaColor,
  mediaCacheRef,
  renderTick = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const boundsRef = useRef<RenderedLayerBounds[]>([]);
  const [showGrid, setShowGrid] = useState(false);
  const [dragState, setDragState] = useState<{
    clipId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const projectDims = getCanvasDimensions(projectSettings.resolution, projectSettings.aspectRatio);
  const previewDims = resolvePreviewDimensions(
    projectDims.width,
    projectDims.height,
    performanceMode,
    previewQuality
  );

  // Sync canvas render whenever time, clips, tracks, assets, or preview dims change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== previewDims.width || canvas.height !== previewDims.height) {
      canvas.width = previewDims.width;
      canvas.height = previewDims.height;
    }
    // Use hardware-accelerated GPU 2D context (alpha: false, never willReadFrequently on main preview canvas!)
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const assetsById = new Map<string, MediaAsset>();
    assets.forEach((a) => assetsById.set(a.id, a));

    const renderedBounds = renderFrameToCanvas({
      ctx,
      width: previewDims.width,
      height: previewDims.height,
      projectWidth: projectDims.width,
      projectHeight: projectDims.height,
      time: currentTime,
      tracks,
      clips,
      assetsById,
      mediaCache: mediaCacheRef.current,
      projectSettings,
      isPerformanceMode: performanceMode === 'performance',
    });

    boundsRef.current = renderedBounds;

    // Draw safe-zone grid if toggled
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      ctx.lineWidth = Math.max(1, previewDims.height / 540);
      ctx.setLineDash([6, 6]);
      // Rule of thirds
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo((previewDims.width * i) / 3, 0);
        ctx.lineTo((previewDims.width * i) / 3, previewDims.height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, (previewDims.height * i) / 3);
        ctx.lineTo(previewDims.width, (previewDims.height * i) / 3);
        ctx.stroke();
      }
      // Center crosshair
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(previewDims.width / 2 - 12, previewDims.height / 2);
      ctx.lineTo(previewDims.width / 2 + 12, previewDims.height / 2);
      ctx.moveTo(previewDims.width / 2, previewDims.height / 2 - 12);
      ctx.lineTo(previewDims.width / 2, previewDims.height / 2 + 12);
      ctx.stroke();
      ctx.restore();
    }

    // Draw selection bounding box around selected clip
    if (selectedClipId && !eyedropperActive) {
      const b = renderedBounds.find((item) => item.clipId === selectedClipId);
      if (b) {
        ctx.save();
        ctx.translate(b.cx, b.cy);
        ctx.rotate((b.rotation * Math.PI) / 180);
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = Math.max(1.5, previewDims.height / 360);
        ctx.strokeRect(-b.width / 2, -b.height / 2, b.width, b.height);

        // Corner handles
        const r = Math.max(3.5, previewDims.height / 140);
        ctx.fillStyle = '#ffffff';
        const corners = [
          [-b.width / 2, -b.height / 2],
          [b.width / 2, -b.height / 2],
          [b.width / 2, b.height / 2],
          [-b.width / 2, b.height / 2],
        ];
        for (const [hx, hy] of corners) {
          ctx.beginPath();
          ctx.arc(hx, hy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [
    currentTime,
    tracks,
    clips,
    assets,
    previewDims.width,
    previewDims.height,
    projectDims.width,
    projectDims.height,
    projectSettings,
    performanceMode,
    selectedClipId,
    showGrid,
    eyedropperActive,
    mediaCacheRef,
    renderTick,
  ]);

  // Interactive mouse hit-test, eyedropper & drag on canvas
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const canvasX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const canvasY = ((e.clientY - rect.top) / rect.height) * canvas.height;

    if (eyedropperActive) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const px = ctx.getImageData(
          Math.max(0, Math.min(canvas.width - 1, Math.floor(canvasX))),
          Math.max(0, Math.min(canvas.height - 1, Math.floor(canvasY))),
          1,
          1
        ).data;
        onPickChromaColor(rgbToHex(px[0], px[1], px[2]));
      }
      return;
    }

    // Check top-most rendered layer first (reverse order of painter's bounds)
    const hit = boundsRef.current
      .slice()
      .reverse()
      .find(
        (b) =>
          Math.abs(canvasX - b.cx) <= b.width / 2 + 12 &&
          Math.abs(canvasY - b.cy) <= b.height / 2 + 12
      );

    if (hit) {
      onSelectClip(hit.clipId);
      const clip = clips.find((c) => c.id === hit.clipId);
      if (clip) {
        setDragState({
          clipId: clip.id,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origX: clip.transform.x,
          origY: clip.transform.y,
        });
      }
    } else {
      onSelectClip(null);
    }
  };

  useEffect(() => {
    if (!dragState) return;
    const handleMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dxPct = ((e.clientX - dragState.startClientX) / (rect.width / 2)) * 100;
      const dyPct = ((e.clientY - dragState.startClientY) / (rect.height / 2)) * 100;
      onTransformSelectedClip(dragState.clipId, {
        x: Math.round((dragState.origX + dxPct) * 10) / 10,
        y: Math.round((dragState.origY + dyPct) * 10) / 10,
      });
    };
    const handleUp = () => setDragState(null);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [dragState, onTransformSelectedClip]);

  const handleFullscreen = () => {
    if (containerRef.current?.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const frameStep = 1 / projectSettings.fps;

  return (
    <section className="flex-1 min-w-0 bg-[#0f0f11] flex flex-col overflow-hidden">
      {/* Top Preview Telemetry Bar (Minimalist CapCut style) */}
      <div className="h-8 shrink-0 px-3 border-b border-white/[0.06] bg-[#141416] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-zinc-400">Player</span>
          <span className="text-zinc-600">·</span>
          {performanceMode === 'performance' ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-300 truncate">
              <Zap className="w-3 h-3 text-[#00d2d3] shrink-0" />
              Desempenho ({previewDims.width}×{previewDims.height}) · Exportação Original
            </span>
          ) : (
            <span className="text-[10px] font-medium text-zinc-400 truncate">
              Normal ({previewDims.width}×{previewDims.height})
            </span>
          )}
        </div>

        {/* Manual Preview Quality Reducer during editing */}
        <div className="flex items-center gap-1.5 shrink-0">
          <label className="text-[10px] text-zinc-500 hidden sm:inline">
            Prévia:
          </label>
          <select
            value={previewQuality}
            onChange={(e) => onChangePreviewQuality(e.target.value as PreviewQualityOption)}
            title="Reduzir qualidade apenas na visualização durante a edição (não altera o vídeo exportado)"
            className="rounded bg-[#1f1f23] border border-white/[0.08] px-2 py-0.5 text-[11px] text-zinc-200 outline-none focus:border-[#00d2d3]"
          >
            <option value="auto">
              Auto ({performanceMode === 'performance' ? 'Desempenho' : 'Normal'})
            </option>
            <option value="140p">140p</option>
            <option value="240p">240p</option>
            <option value="360p">360p</option>
            <option value="480p">480p</option>
            <option value="720p">720p</option>
            <option value="1080p">1080p</option>
            <option value="original">Original</option>
          </select>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        className="flex-1 min-h-0 flex items-center justify-center p-3 relative overflow-hidden bg-[#0b0b0d]"
      >
        {eyedropperActive && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-md bg-[#00d2d3] text-black text-xs font-bold flex items-center gap-1.5">
            <Pipette className="w-3.5 h-3.5" />
            Clique na cor de fundo no vídeo (Chroma Key)
          </div>
        )}

        <div
          className="relative checker-bg rounded border border-white/[0.08] overflow-hidden flex items-center justify-center"
          style={{
            aspectRatio: `${projectDims.width} / ${projectDims.height}`,
            maxWidth: '100%',
            maxHeight: '100%',
            width: projectDims.width >= projectDims.height ? '100%' : 'auto',
            height: projectDims.height > projectDims.width ? '100%' : 'auto',
          }}
        >
          <canvas
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            className={`w-full h-full object-contain block ${
              eyedropperActive ? 'cursor-crosshair' : 'cursor-move'
            }`}
          />
        </div>
      </div>

      {/* Minimalist Transport Bar */}
      <div className="h-10 shrink-0 px-3 border-t border-white/[0.06] bg-[#141416] flex items-center justify-between gap-3">
        {/* Timecode */}
        <div className="flex items-center gap-1.5 font-mono text-[11px] min-w-[155px]">
          <span className="text-[#00d2d3] font-semibold">
            {formatTimecode(currentTime, projectSettings.fps)}
          </span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-500">
            {formatTimecode(duration, projectSettings.fps)}
          </span>
        </div>

        {/* Center Play / Step Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSeek(0)}
            title="Ir para o início (Home)"
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - frameStep))}
            title="Voltar 1 quadro (←)"
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title="Reproduzir / Pausar (Espaço)"
            className="w-7 h-7 rounded-full bg-zinc-100 hover:bg-[#00d2d3] text-black flex items-center justify-center transition cursor-pointer mx-1"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(duration, currentTime + frameStep))}
            title="Avançar 1 quadro (→)"
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(duration)}
            title="Ir para o final (End)"
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Canvas Tools */}
        <div className="flex items-center gap-1 min-w-[155px] justify-end">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Grade de Enquadramento"
            className={`p-1.5 rounded transition cursor-pointer ${
              showGrid
                ? 'bg-[#00d2d3]/20 text-[#00d2d3]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFullscreen}
            title="Tela Cheia"
            className="p-1.5 rounded text-zinc-400 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
});
