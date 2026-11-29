import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Copy,
  Diamond,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Layers,
  Lock,
  Magnet,
  Maximize,
  MousePointer2,
  MousePointerClick,
  Music,
  Plus,
  Scissors,
  Search,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  MediaAsset,
  TimelineClip,
  TimelineTrack,
  TrackCategory,
} from '../types/editor';
import {
  formatShortTime,
  MAX_EXPORT_DURATION_SECONDS,
  MAX_LAYERS,
} from '../utils/constants';

export type TimelineTool = 'select' | 'blade';

export interface TimelineMarker {
  id: string;
  time: number;
  label: string;
}

interface TimelinePanelProps {
  height: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  currentTime: number;
  duration: number;
  selectedClipId: string | null;
  highlightedTrackId: string | null;
  activeTool: TimelineTool;
  onChangeTool: (tool: TimelineTool) => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  pxPerSec: number;
  onChangePxPerSec: (val: number) => void;
  onZoomToFit: () => void;
  markers: TimelineMarker[];
  onAddMarker: () => void;
  onRemoveMarker: (id: string) => void;
  placementAsset: MediaAsset | null;
  onCancelPlacement: () => void;
  onDropAssetAt: (asset: MediaAsset, trackId: string | 'NEW_TRACK', time: number) => void;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (time: number) => void;
  onSplitAtPlayhead: () => void;
  onSplitClipAtTime: (clipId: string, time: number) => void;
  onDeleteSelectedClip: () => void;
  onDuplicateSelectedClip: () => void;
  onQuickAddKeyframe: () => void;
  onAddTrack: (category: TrackCategory) => void;
  onUpdateTrack: (trackId: string, patch: Partial<TimelineTrack>) => void;
  onDeleteTrack: (trackId: string) => void;
  onMoveTrack: (trackId: string, dir: 'up' | 'down') => void;
  onReorderTracks: (sourceTrackId: string, targetTrackId: string) => void;
  onUpdateClip: (clipId: string, updater: (c: TimelineClip) => TimelineClip) => void;
}

function getClipColors(type: TimelineClip['type']): string {
  switch (type) {
    case 'video':
      return 'bg-[#263547] border-[#3a526e]';
    case 'audio':
      return 'bg-[#1b3633] border-[#2c5752]';
    case 'image':
      return 'bg-[#243240] border-[#384d63]';
    case 'text':
      return 'bg-[#3b3126] border-[#5c4c3b]';
    case 'caption':
      return 'bg-[#1f3438] border-[#2f545b]';
    case 'emoji':
      return 'bg-[#332a3b] border-[#51425e]';
    case 'effect':
      return 'bg-[#2e2938] border-[#4a4259]';
    default:
      return 'bg-[#27272b] border-[#3f3f46]';
  }
}

function buildWaveformPolyline(waveform: number[]): string {
  const len = Math.min(waveform.length, 48);
  if (len < 2) return '0,100 100,100';
  const pts: string[] = [];
  for (let i = 0; i < len; i++) {
    const x = ((i / (len - 1)) * 100).toFixed(1);
    const y = (100 - Math.max(10, Math.min(95, waveform[i] * 92))).toFixed(1);
    pts.push(`${x},${y}`);
  }
  return `0,100 ${pts.join(' ')} 100,100`;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = React.memo(({
  height,
  tracks,
  clips,
  assets,
  currentTime,
  duration,
  selectedClipId,
  highlightedTrackId,
  activeTool,
  onChangeTool,
  snapEnabled,
  onToggleSnap,
  pxPerSec,
  onChangePxPerSec,
  onZoomToFit,
  markers,
  onAddMarker,
  onRemoveMarker,
  placementAsset,
  onCancelPlacement,
  onDropAssetAt,
  onSelectClip,
  onSeek,
  onSplitAtPlayhead,
  onSplitClipAtTime,
  onDeleteSelectedClip,
  onDuplicateSelectedClip,
  onQuickAddKeyframe,
  onAddTrack,
  onUpdateTrack,
  onDeleteTrack,
  onMoveTrack,
  onReorderTracks,
  onUpdateClip,
}) => {
  const [layerQuery, setLayerQuery] = useState('');
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const trackHeadersScrollRef = useRef<HTMLDivElement>(null);
  const trackRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Track Drag-and-Drop Reorder State
  const [draggingTrackId, setDraggingTrackId] = useState<string | null>(null);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);

  // Clip Move / Trim State (tracks target layer smoothly!)
  const [dragOp, setDragOp] = useState<{
    mode: 'move' | 'trim-left' | 'trim-right';
    clipId: string;
    startClientX: number;
    origStart: number;
    origDuration: number;
    origTrimStart: number;
    origTrackId: string;
  } | null>(null);
  const [clipHoverTrackId, setClipHoverTrackId] = useState<string | null>(null);
  const currentTargetTrackRef = useRef<string | null>(null);

  // Mouse Placement Ghost (works for BOTH "Onde está o mouse" click-mode AND drag-from-MediaDock!)
  const [hoverGhost, setHoverGhost] = useState<{
    trackId: string;
    time: number;
    duration: number;
    label: string;
  } | null>(null);

  const [scrubbing, setScrubbing] = useState(false);
  const [viewportScroll, setViewportScroll] = useState({ left: 0, width: 1400 });

  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const syncViewport = () => {
      setViewportScroll((prev) =>
        Math.abs(prev.left - el.scrollLeft) > 80 || Math.abs(prev.width - el.clientWidth) > 40
          ? { left: el.scrollLeft, width: el.clientWidth || 1400 }
          : prev
      );
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const assetsById = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  // Cancel mouse placement mode on Escape
  useEffect(() => {
    if (!placementAsset) {
      setHoverGhost(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelPlacement();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placementAsset, onCancelPlacement]);

  useEffect(() => {
    if (highlightedTrackId) {
      const el = trackRefs.current.get(highlightedTrackId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedTrackId]);

  const timelineTotalSec = Math.min(
    MAX_EXPORT_DURATION_SECONDS,
    Math.max(30, Math.ceil(duration + 15))
  );
  const totalWidthPx = Math.max(900, Math.round(timelineTotalSec * pxPerSec));

  const tickIntervalSec = useMemo(() => {
    if (pxPerSec >= 90) return 1;
    if (pxPerSec >= 40) return 2;
    if (pxPerSec >= 18) return 5;
    if (pxPerSec >= 8) return 10;
    if (pxPerSec >= 3) return 30;
    if (pxPerSec >= 1) return 60;
    return 300;
  }, [pxPerSec]);

  // Virtualized ruler ticks: only render ticks near the visible scroll viewport (prevents 10,000+ DOM nodes on long 3h videos!)
  const rulerTicks = useMemo(() => {
    const minVisibleSec = Math.max(0, (viewportScroll.left - 300) / pxPerSec);
    const maxVisibleSec = Math.min(
      timelineTotalSec,
      (viewportScroll.left + viewportScroll.width + 300) / pxPerSec
    );
    const firstTick = Math.floor(minVisibleSec / tickIntervalSec) * tickIntervalSec;
    const ticks: number[] = [];
    for (let t = firstTick; t <= maxVisibleSec + tickIntervalSec && ticks.length < 160; t += tickIntervalSec) {
      if (t >= 0 && t <= timelineTotalSec) {
        ticks.push(t);
      }
    }
    return ticks;
  }, [timelineTotalSec, tickIntervalSec, viewportScroll.left, viewportScroll.width, pxPerSec]);

  const q = layerQuery.trim().toLowerCase();
  const visibleTracks = useMemo(() => {
    if (!q) return tracks;
    return tracks.filter((t) => {
      if (t.name.toLowerCase().includes(q)) return true;
      return clips.some(
        (c) =>
          c.trackId === t.id &&
          (c.name.toLowerCase().includes(q) ||
            (c.textStyle?.content.toLowerCase().includes(q) ?? false) ||
            (c.emoji?.includes(q) ?? false))
      );
    });
  }, [tracks, clips, q]);

  const clientXToTime = (clientX: number): number => {
    const container = timelineScrollRef.current;
    if (!container) return 0;
    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left + container.scrollLeft;
    return Math.max(0, Math.min(MAX_EXPORT_DURATION_SECONDS, x / pxPerSec));
  };

  // Sync vertical scroll between lanes and track headers + update virtualized ruler window
  const handleLanesScroll = () => {
    const el = timelineScrollRef.current;
    if (!el) return;
    if (trackHeadersScrollRef.current) {
      trackHeadersScrollRef.current.scrollTop = el.scrollTop;
    }
    setViewportScroll((prev) =>
      Math.abs(prev.left - el.scrollLeft) > 80
        ? { left: el.scrollLeft, width: el.clientWidth || prev.width }
        : prev
    );
  };

  const handleHeadersScroll = () => {
    if (timelineScrollRef.current && trackHeadersScrollRef.current) {
      timelineScrollRef.current.scrollTop = trackHeadersScrollRef.current.scrollTop;
    }
  };

  useEffect(() => {
    if (!scrubbing) return;
    const onMove = (e: MouseEvent) => {
      onSeek(clientXToTime(e.clientX));
    };
    const onUp = () => setScrubbing(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [scrubbing, pxPerSec]);

  // Smooth Clip Dragging (Horizontal across timeline + Vertical across ANY compatible layer!)
  useEffect(() => {
    if (!dragOp) return;

    const snapTime = (t: number, ignoreClipId: string): number => {
      if (!snapEnabled) return t;
      const thresholdSec = 10 / pxPerSec;
      const candidates: number[] = [0, currentTime, ...markers.map((m) => m.time)];
      for (const c of clips) {
        if (c.id === ignoreClipId) continue;
        candidates.push(c.startTime, c.startTime + c.duration);
      }
      for (const cand of candidates) {
        if (Math.abs(t - cand) <= thresholdSec) return cand;
      }
      return t;
    };

    const onMove = (e: MouseEvent) => {
      const dxPx = e.clientX - dragOp.startClientX;
      const dtSec = dxPx / pxPerSec;

      if (dragOp.mode === 'move') {
        const rawStart = Math.max(0, dragOp.origStart + dtSec);
        const snapped = snapTime(rawStart, dragOp.clipId);

        let targetTrackId = currentTargetTrackRef.current || dragOp.origTrackId;
        const draggedClip = clips.find((c) => c.id === dragOp.clipId);
        if (draggedClip) {
          const wantedCat: TrackCategory = draggedClip.type === 'audio' ? 'audio' : 'visual';
          for (const tr of visibleTracks) {
            if (tr.category !== wantedCat || tr.locked) continue;
            const el = trackRefs.current.get(tr.id);
            if (!el) continue;
            const r = el.getBoundingClientRect();
            if (e.clientY >= r.top && e.clientY <= r.bottom) {
              targetTrackId = tr.id;
              currentTargetTrackRef.current = tr.id;
              break;
            }
          }
        }
        setClipHoverTrackId(targetTrackId);

        onUpdateClip(dragOp.clipId, (c) => ({
          ...c,
          startTime: Number(
            Math.min(MAX_EXPORT_DURATION_SECONDS - c.duration, snapped).toFixed(3)
          ),
          trackId: targetTrackId,
        }));
      } else if (dragOp.mode === 'trim-left') {
        const delta = Math.max(
          -dragOp.origTrimStart,
          Math.min(dragOp.origDuration - 0.2, dtSec)
        );
        const nextStart = Math.max(0, dragOp.origStart + delta);
        const actualDelta = nextStart - dragOp.origStart;
        onUpdateClip(dragOp.clipId, (c) => ({
          ...c,
          startTime: Number(nextStart.toFixed(3)),
          duration: Number(Math.max(0.2, dragOp.origDuration - actualDelta).toFixed(3)),
          trimStart: Number(Math.max(0, dragOp.origTrimStart + actualDelta).toFixed(3)),
        }));
      } else if (dragOp.mode === 'trim-right') {
        onUpdateClip(dragOp.clipId, (c) => {
          const maxDur =
            c.type === 'video' || c.type === 'audio'
              ? Math.max(0.2, (c.sourceDuration - c.trimStart) / Math.max(0.25, c.speed))
              : MAX_EXPORT_DURATION_SECONDS;
          const nextDur = Math.max(0.2, Math.min(maxDur, dragOp.origDuration + dtSec));
          return {
            ...c,
            duration: Number(nextDur.toFixed(3)),
          };
        });
      }
    };

    const onUp = () => {
      setDragOp(null);
      setClipHoverTrackId(null);
      currentTargetTrackRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragOp, pxPerSec, snapEnabled, currentTime, clips, visibleTracks, markers, onUpdateClip]);

  const canAddMoreLayers = tracks.length < MAX_LAYERS;

  const isTrackCompatibleWithAsset = (track: TimelineTrack, asset: MediaAsset) => {
    const wanted: TrackCategory = asset.type === 'audio' ? 'audio' : 'visual';
    return track.category === wanted && !track.locked;
  };

  return (
    <section
      style={{ height }}
      className="shrink-0 bg-[#161618] rounded-lg border border-white/[0.06] flex flex-col overflow-hidden"
    >
      {/* Active Mouse Placement Mode Banner ("Onde está o mouse") */}
      {placementAsset && (
        <div className="h-8 shrink-0 px-3 bg-[#1b292a] border-b border-[#00d2d3]/40 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-zinc-100 font-medium truncate">
            <MousePointerClick className="w-3.5 h-3.5 text-[#00d2d3] shrink-0" />
            <span className="truncate">
              Clique na camada e instante da timeline para soltar{' '}
              <span className="text-[#00d2d3] font-semibold">"{placementAsset.name}"</span>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canAddMoreLayers && (
              <button
                type="button"
                onClick={() => onDropAssetAt(placementAsset, 'NEW_TRACK', currentTime)}
                className="px-2 py-0.5 rounded bg-[#00d2d3] hover:bg-[#19e3e4] text-black text-[11px] font-bold transition cursor-pointer"
              >
                + Nova Camada
              </button>
            )}
            <button
              type="button"
              onClick={onCancelPlacement}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-zinc-200 text-[11px] transition cursor-pointer"
            >
              <X className="w-3 h-3" />
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Timeline Toolbar (Minimalist CapCut PC Tools) */}
      <div className="h-9 shrink-0 px-3 border-b border-white/[0.06] bg-[#161618] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {/* Select (A) vs Blade (B) Tool Switcher */}
          <div className="flex items-center bg-[#101012] border border-white/[0.07] rounded-md p-0.5 mr-1">
            <button
              type="button"
              onClick={() => onChangeTool('select')}
              title="Ferramenta Selecionar (Tecla A)"
              className={`p-1 rounded transition cursor-pointer ${
                activeTool === 'select'
                  ? 'bg-[#2a2a30] text-[#00d2d3]'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeTool('blade')}
              title="Ferramenta Lâmina / Cortar (Tecla B)"
              className={`p-1 rounded transition cursor-pointer ${
                activeTool === 'blade'
                  ? 'bg-[#2a2a30] text-[#00d2d3]'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            disabled={!selectedClipId}
            title="Dividir clipe na agulha (Ctrl+B ou S)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2c2c31] disabled:opacity-35 border border-white/[0.07] text-zinc-200 text-[11px] font-medium transition cursor-pointer"
          >
            <Scissors className="w-3 h-3 text-[#00d2d3]" />
            Dividir
          </button>

          <button
            type="button"
            onClick={onDuplicateSelectedClip}
            disabled={!selectedClipId}
            title="Duplicar clipe (Ctrl+D)"
            className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 transition cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onDeleteSelectedClip}
            disabled={!selectedClipId}
            title="Excluir clipe selecionado (Delete / Backspace)"
            className="p-1.5 rounded-md text-zinc-300 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-30 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <button
            type="button"
            onClick={onQuickAddKeyframe}
            disabled={!selectedClipId}
            title="Adicionar Keyframe (Shift+K)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/6 hover:bg-white/12 disabled:opacity-30 text-zinc-200 text-[11px] font-medium transition cursor-pointer"
          >
            <Diamond className="w-3 h-3 text-cyan-400" />
            Keyframe
          </button>

          <button
            type="button"
            onClick={onAddMarker}
            title="Adicionar Marcador na Timeline (Tecla M)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-amber-300 hover:bg-white/8 transition cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleSnap}
            title="Alinhamento Magnético / Ímã (Tecla N)"
            className={`p-1.5 rounded-md transition cursor-pointer ${
              snapEnabled
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-zinc-500 hover:text-white hover:bg-white/8'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <button
            type="button"
            disabled={!canAddMoreLayers}
            onClick={() => onAddTrack('visual')}
            title="Adicionar camada de Vídeo / Texto (até 30 camadas)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2c2c31] disabled:opacity-35 text-zinc-300 text-[11px] font-medium transition cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <Film className="w-3 h-3 text-zinc-400" />
            Vídeo
          </button>
          <button
            type="button"
            disabled={!canAddMoreLayers}
            onClick={() => onAddTrack('audio')}
            title="Adicionar camada de Áudio (até 30 camadas)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2c2c31] disabled:opacity-35 text-zinc-300 text-[11px] font-medium transition cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <Music className="w-3 h-3 text-zinc-400" />
            Áudio
          </button>

          <span className="px-2 py-0.5 rounded bg-white/[0.05] text-zinc-400 text-[10px] font-medium flex items-center gap-1">
            <Layers className="w-3 h-3" />
            {tracks.length}/{MAX_LAYERS}
          </span>
        </div>

        {/* Right: Locate Layer/Clip Search + Zoom */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={layerQuery}
              onChange={(e) => setLayerQuery(e.target.value)}
              placeholder="Localizar camada / clipe..."
              className="w-36 rounded-md bg-[#0c0e14] border border-white/10 pl-6 pr-2 py-1 text-[11px] text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400"
            />
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onZoomToFit}
              title="Ajustar Timeline à Tela (Shift+Z)"
              className="p-1 text-zinc-400 hover:text-cyan-300 transition cursor-pointer"
            >
              <Maximize className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangePxPerSec(Math.max(0.5, pxPerSec / 1.4))}
              title="Reduzir Zoom (Ctrl+-)"
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={150}
              step={1}
              value={Math.min(150, Math.max(1, pxPerSec))}
              onChange={(e) => onChangePxPerSec(Number(e.target.value))}
              className="w-20 studio-slider"
              title="Zoom da Timeline"
            />
            <button
              type="button"
              onClick={() => onChangePxPerSec(Math.min(160, pxPerSec * 1.4))}
              title="Aumentar Zoom (Ctrl++)"
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Timeline Grid */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Track Headers (with Drag-and-Drop Reorder between layers!) */}
        <div className="w-56 shrink-0 bg-[#161618] border-r border-white/[0.07] flex flex-col overflow-hidden">
          <div className="h-7 shrink-0 border-b border-white/[0.06] px-2.5 flex items-center justify-between text-[10px] font-medium uppercase text-zinc-500">
            <span>Camadas (arraste ⋮⋮)</span>
            <span>{tracks.length}/30</span>
          </div>
          <div
            ref={trackHeadersScrollRef}
            onScroll={handleHeadersScroll}
            className="flex-1 overflow-y-auto divide-y divide-white/6"
          >
            {visibleTracks.map((track, idx) => {
              const isHighlighted =
                highlightedTrackId === track.id || clipHoverTrackId === track.id;
              const isDropTarget =
                dragOverTrackId === track.id && draggingTrackId !== track.id;

              return (
                <div
                  key={track.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggingTrackId(track.id);
                    e.dataTransfer.setData('application/x-openflow-track-id', track.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (draggingTrackId) {
                      e.preventDefault();
                      setDragOverTrackId(track.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverTrackId === track.id) setDragOverTrackId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const srcId =
                      draggingTrackId ||
                      e.dataTransfer.getData('application/x-openflow-track-id');
                    if (srcId && srcId !== track.id) {
                      onReorderTracks(srcId, track.id);
                    }
                    setDraggingTrackId(null);
                    setDragOverTrackId(null);
                  }}
                  onDragEnd={() => {
                    setDraggingTrackId(null);
                    setDragOverTrackId(null);
                  }}
                  style={{ height: track.height }}
                  className={`px-1.5 flex items-center justify-between gap-1 transition relative ${
                    draggingTrackId === track.id ? 'opacity-45 bg-cyan-500/10' : ''
                  } ${isDropTarget ? 'border-t-2 border-t-cyan-400 bg-cyan-500/15' : ''} ${
                    isHighlighted ? 'bg-cyan-500/20' : 'hover:bg-white/4'
                  }`}
                >
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    <span
                      title="Arraste para reordenar esta camada acima ou abaixo das outras"
                      className="text-zinc-500 hover:text-cyan-300 cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                    <span
                      className={`w-5 h-5 rounded text-[9px] font-bold flex items-center justify-center shrink-0 ${
                        track.category === 'audio'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-indigo-500/20 text-indigo-300'
                      }`}
                    >
                      {track.category === 'audio' ? 'A' : 'V'}
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={track.name}
                      onChange={(e) => onUpdateTrack(track.id, { name: e.target.value })}
                      className="bg-transparent text-[11px] font-medium text-zinc-200 outline-none focus:text-cyan-300 w-full truncate"
                    />
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {track.category === 'visual' ? (
                      <button
                        type="button"
                        onClick={() => onUpdateTrack(track.id, { hidden: !track.hidden })}
                        title={track.hidden ? 'Mostrar camada' : 'Ocultar camada'}
                        className={`p-1 rounded ${
                          track.hidden ? 'text-rose-400' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {track.hidden ? (
                          <EyeOff className="w-3 h-3" />
                        ) : (
                          <Eye className="w-3 h-3" />
                        )}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => onUpdateTrack(track.id, { muted: !track.muted })}
                      title={track.muted ? 'Ativar som' : 'Silenciar camada'}
                      className={`p-1 rounded ${
                        track.muted ? 'text-rose-400' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {track.muted ? (
                        <VolumeX className="w-3 h-3" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateTrack(track.id, { locked: !track.locked })}
                      title={track.locked ? 'Desbloquear' : 'Bloquear camada'}
                      className={`p-1 rounded ${
                        track.locked ? 'text-amber-400' : 'text-zinc-500 hover:text-white'
                      }`}
                    >
                      {track.locked ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onMoveTrack(track.id, 'up')}
                      disabled={idx === 0}
                      title="Mover camada para cima"
                      className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveTrack(track.id, 'down')}
                      disabled={idx === visibleTracks.length - 1}
                      title="Mover camada para baixo"
                      className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    {tracks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteTrack(track.id)}
                        title="Remover camada"
                        className="p-0.5 text-zinc-600 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Scrollable Ruler + Tracks Area */}
        <div
          ref={timelineScrollRef}
          onScroll={handleLanesScroll}
          onMouseLeave={() => {
            if (placementAsset) setHoverGhost(null);
          }}
          className="flex-1 overflow-auto relative bg-[#0b0d13]"
        >
          <div style={{ width: totalWidthPx }} className="relative min-h-full">
            {/* Time Ruler + Markers */}
            <div
              onMouseDown={(e) => {
                setScrubbing(true);
                onSeek(clientXToTime(e.clientX));
              }}
              className="sticky top-0 z-20 h-7 bg-[#12151f] border-b border-white/10 cursor-pointer select-none"
            >
              {rulerTicks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: sec * pxPerSec }}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center"
                >
                  <span className="text-[10px] font-mono text-zinc-400">
                    {formatShortTime(sec)}
                  </span>
                </div>
              ))}

              {markers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={`${m.label} (${formatShortTime(m.time)}) — Clique para ir / Duplo clique para remover`}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onSeek(m.time);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onRemoveMarker(m.id);
                  }}
                  style={{ left: m.time * pxPerSec }}
                  className="absolute bottom-0 -translate-x-1/2 w-2.5 h-3 bg-amber-400 hover:bg-amber-300 rounded-t-sm z-30 shadow cursor-pointer"
                />
              ))}
            </div>

            {/* Track Lanes */}
            <div className="divide-y divide-white/6 relative">
              {visibleTracks.map((track) => {
                const trackClips = clips.filter((c) => c.trackId === track.id);
                const isHighlighted =
                  highlightedTrackId === track.id || clipHoverTrackId === track.id;
                const isPlacementTarget =
                  placementAsset && isTrackCompatibleWithAsset(track, placementAsset);

                return (
                  <div
                    key={track.id}
                    ref={(el) => {
                      if (el) trackRefs.current.set(track.id, el);
                      else trackRefs.current.delete(track.id);
                    }}
                    style={{ height: track.height }}
                    onMouseMove={(e) => {
                      if (placementAsset && isPlacementTarget) {
                        const t = clientXToTime(e.clientX);
                        setHoverGhost({
                          trackId: track.id,
                          time: t,
                          duration: placementAsset.duration,
                          label: placementAsset.name,
                        });
                      }
                    }}
                    onClick={(e) => {
                      if (placementAsset) {
                        if (isPlacementTarget) {
                          const t = clientXToTime(e.clientX);
                          onDropAssetAt(placementAsset, track.id, t);
                          setHoverGhost(null);
                        }
                        return;
                      }
                      if (e.target === e.currentTarget) {
                        onSelectClip(null);
                      }
                    }}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes('application/x-openflow-asset-id')) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        const t = clientXToTime(e.clientX);
                        setHoverGhost({
                          trackId: track.id,
                          time: t,
                          duration: 4,
                          label: 'Soltar arquivo aqui',
                        });
                      }
                    }}
                    onDragLeave={() => {
                      if (!placementAsset && hoverGhost?.trackId === track.id) {
                        setHoverGhost(null);
                      }
                    }}
                    onDrop={(e) => {
                      const assetId = e.dataTransfer.getData('application/x-openflow-asset-id');
                      if (assetId) {
                        e.preventDefault();
                        setHoverGhost(null);
                        const droppedAsset = assetsById.get(assetId);
                        if (droppedAsset) {
                          const t = clientXToTime(e.clientX);
                          if (isTrackCompatibleWithAsset(track, droppedAsset)) {
                            onDropAssetAt(droppedAsset, track.id, t);
                          } else {
                            onDropAssetAt(droppedAsset, 'NEW_TRACK', t);
                          }
                        }
                      }
                    }}
                    className={`relative transition ${
                      track.locked ? 'opacity-65' : ''
                    } ${isHighlighted ? 'bg-cyan-500/15' : ''} ${
                      isPlacementTarget ? 'cursor-crosshair hover:bg-cyan-500/10' : ''
                    }`}
                  >
                    {/* Live Mouse Ghost Preview when placing/dragging an asset */}
                    {hoverGhost && hoverGhost.trackId === track.id && (
                      <div
                        style={{
                          left: hoverGhost.time * pxPerSec,
                          width: Math.max(24, hoverGhost.duration * pxPerSec),
                          top: 4,
                          bottom: 4,
                        }}
                        className="absolute rounded-lg border-2 border-dashed border-cyan-300 bg-cyan-400/25 pointer-events-none z-20 px-2 py-0.5 flex items-center text-[10px] font-bold text-cyan-100 truncate"
                      >
                        {hoverGhost.label} ({formatShortTime(hoverGhost.time)})
                      </div>
                    )}

                    {trackClips.map((clip) => {
                      const leftPx = clip.startTime * pxPerSec;
                      const widthPx = Math.max(18, clip.duration * pxPerSec);
                      const isSelected = clip.id === selectedClipId;
                      const asset = clip.assetId ? assetsById.get(clip.assetId) : undefined;
                      const matchesSearch =
                        q.length > 0 &&
                        (clip.name.toLowerCase().includes(q) ||
                          (clip.textStyle?.content.toLowerCase().includes(q) ?? false));
                      const isDisabled = clip.transform.opacity === 0;

                      return (
                        <div
                          key={clip.id}
                          style={{
                            left: leftPx,
                            width: widthPx,
                            top: 4,
                            bottom: 4,
                          }}
                          onMouseDown={(e) => {
                            if (placementAsset) return; // let click fall through to place asset
                            e.stopPropagation();
                            onSelectClip(clip.id);
                            if (track.locked) return;

                            if (activeTool === 'blade') {
                              const clickTime = clientXToTime(e.clientX);
                              onSplitClipAtTime(clip.id, clickTime);
                              return;
                            }

                            currentTargetTrackRef.current = clip.trackId;
                            setClipHoverTrackId(clip.trackId);
                            setDragOp({
                              mode: 'move',
                              clipId: clip.id,
                              startClientX: e.clientX,
                              origStart: clip.startTime,
                              origDuration: clip.duration,
                              origTrimStart: clip.trimStart,
                              origTrackId: clip.trackId,
                            });
                          }}
                          className={`absolute rounded-md border overflow-hidden select-none group ${
                            placementAsset
                              ? 'pointer-events-none opacity-75'
                              : activeTool === 'blade'
                              ? 'cursor-crosshair'
                              : 'cursor-grab active:cursor-grabbing'
                          } ${getClipColors(clip.type)} ${
                            isDisabled ? 'opacity-35 grayscale' : ''
                          } ${
                            isSelected
                              ? 'ring-2 ring-white z-10'
                              : matchesSearch
                              ? 'ring-1 ring-[#00d2d3]'
                              : 'hover:brightness-110'
                          }`}
                        >
                          {asset?.thumbnail && (clip.type === 'video' || clip.type === 'image') && (
                            <div
                              className="absolute inset-0 opacity-40 pointer-events-none"
                              style={{
                                backgroundImage: `url(${asset.thumbnail})`,
                                backgroundRepeat: 'repeat-x',
                                backgroundSize: 'auto 100%',
                              }}
                            />
                          )}

                          {asset?.waveform && (clip.type === 'audio' || clip.type === 'video') && (
                            <svg
                              viewBox="0 0 100 100"
                              preserveAspectRatio="none"
                              className="absolute inset-x-0 bottom-0 top-4 w-full h-[calc(100%-16px)] opacity-25 pointer-events-none"
                            >
                              <polygon
                                points={buildWaveformPolyline(asset.waveform)}
                                fill="currentColor"
                                className="text-white"
                              />
                            </svg>
                          )}

                          <div className="relative z-10 px-2 py-0.5 flex items-center justify-between gap-1 text-[10px] font-semibold text-white truncate pointer-events-none">
                            <span className="truncate">
                              {clip.emoji ? `${clip.emoji} ` : ''}
                              {clip.textStyle?.content || clip.name}
                            </span>
                            {clip.chromaKey.enabled && (
                              <span className="px-1 rounded bg-emerald-400 text-black text-[8px] font-extrabold shrink-0">
                                CK
                              </span>
                            )}
                          </div>

                          {clip.keyframes.map((kf) => (
                            <button
                              key={kf.id}
                              type="button"
                              title={`Keyframe ${kf.property} @ ${kf.time.toFixed(2)}s`}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                onSelectClip(clip.id);
                                onSeek(clip.startTime + kf.time);
                              }}
                              style={{ left: Math.max(4, Math.min(widthPx - 8, kf.time * pxPerSec)) }}
                              className="absolute bottom-1 w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-cyan-300 border border-black shadow z-20 cursor-pointer hover:scale-125 transition"
                            />
                          ))}

                          {!track.locked && activeTool === 'select' && !placementAsset && (
                            <>
                              <div
                                onMouseDown={(e) => {
                                  e.stopPropagation();
                                  onSelectClip(clip.id);
                                  setDragOp({
                                    mode: 'trim-left',
                                    clipId: clip.id,
                                    startClientX: e.clientX,
                                    origStart: clip.startTime,
                                    origDuration: clip.duration,
                                    origTrimStart: clip.trimStart,
                                    origTrackId: clip.trackId,
                                  });
                                }}
                                title="Arraste para recortar início (ou atalho Q)"
                                className="absolute left-0 top-0 bottom-0 w-2 bg-white/0 hover:bg-cyan-300/80 cursor-ew-resize z-20"
                              />
                              <div
                                onMouseDown={(e) => {
                                  e.stopPropagation();
                                  onSelectClip(clip.id);
                                  setDragOp({
                                    mode: 'trim-right',
                                    clipId: clip.id,
                                    startClientX: e.clientX,
                                    origStart: clip.startTime,
                                    origDuration: clip.duration,
                                    origTrimStart: clip.trimStart,
                                    origTrackId: clip.trackId,
                                  });
                                }}
                                title="Arraste para recortar final (ou atalho W)"
                                className="absolute right-0 top-0 bottom-0 w-2 bg-white/0 hover:bg-cyan-300/80 cursor-ew-resize z-20"
                              />
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Playhead Needle (Minimalist CapCut white/cyan needle) */}
            <div
              style={{ left: currentTime * pxPerSec }}
              className="absolute top-0 bottom-0 w-px bg-white z-30 pointer-events-none"
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] bg-[#00d2d3] rotate-45 rounded-xs" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
