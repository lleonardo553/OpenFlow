import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AspectRatioId,
  ComboAnimationType,
  EffectsSettings,
  FpsOption,
  HardwareDiagnostics,
  InAnimationType,
  MediaAsset,
  OutAnimationType,
  PerformanceMode,
  PreviewQualityOption,
  ProjectSettings,
  ResolutionPresetId,
  TextStyle,
  TimelineClip,
  TimelineTrack,
  TrackCategory,
} from './types/editor';
import {
  DEFAULT_ANIMATION,
  DEFAULT_AUDIO,
  DEFAULT_CHROMA_KEY,
  DEFAULT_CROP,
  DEFAULT_EFFECTS,
  DEFAULT_TEXT_STYLE,
  DEFAULT_TRANSFORM,
  FILE_ACCEPT_STRING,
  generateId,
  MAX_EXPORT_DURATION_SECONDS,
  MAX_LAYERS,
} from './utils/constants';
import {
  getSavedPerformanceMode,
  hasCompletedFirstRun,
  savePerformanceSetup,
} from './utils/hardwareCheck';
import { evaluateClipTransform } from './utils/keyframes';
import {
  createInitialMediaAsset,
  enrichMediaAssetMetadata,
} from './utils/mediaLoader';
import {
  buildBlankProject,
  buildTemplateProject,
  BuiltProjectBundle,
} from './utils/templates';
import { MediaElementCache } from './engine/renderer';
import { FirstRunModal } from './components/FirstRunModal';
import { HeaderBar } from './components/HeaderBar';
import { DockTab, MediaDock } from './components/MediaDock';
import { PreviewPlayer } from './components/PreviewPlayer';
import { InspectorPanel } from './components/InspectorPanel';
import {
  TimelineMarker,
  TimelinePanel,
  TimelineTool,
} from './components/TimelinePanel';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ProjectSettingsModal } from './components/ProjectSettingsModal';
import { ExportModal } from './components/ExportModal';
import { ProjectHubModal } from './components/ProjectHubModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { AddToTimelineModal } from './components/AddToTimelineModal';

interface HistorySnapshot {
  tracks: TimelineTrack[];
  clips: TimelineClip[];
}

function createBaseClip(
  partial: Partial<TimelineClip> &
    Pick<TimelineClip, 'trackId' | 'name' | 'type' | 'startTime' | 'duration'>
): TimelineClip {
  return {
    id: generateId('clip'),
    trimStart: 0,
    sourceDuration: partial.duration,
    speed: 1,
    transform: { ...DEFAULT_TRANSFORM },
    crop: { ...DEFAULT_CROP },
    chromaKey: { ...DEFAULT_CHROMA_KEY },
    animation: { ...DEFAULT_ANIMATION },
    effects: { ...DEFAULT_EFFECTS },
    audio: { ...DEFAULT_AUDIO },
    keyframes: [],
    ...partial,
  };
}

export function App() {
  // Performance Mode & First-Run Diagnostics
  const [performanceMode, setPerformanceMode] = useState<PerformanceMode>(() =>
    getSavedPerformanceMode()
  );
  const [showFirstRunModal, setShowFirstRunModal] = useState<boolean>(
    () => !hasCompletedFirstRun()
  );
  const [canCloseDiagnostics, setCanCloseDiagnostics] = useState<boolean>(() =>
    hasCompletedFirstRun()
  );
  const [previewQuality, setPreviewQuality] = useState<PreviewQualityOption>('auto');

  // Project Settings
  const [projectSettings, setProjectSettings] = useState<ProjectSettings>({
    name: 'Projeto OpenFlow 1.0',
    resolution: '1080p',
    aspectRatio: '16:9',
    fps: 60,
    backgroundColor: '#000000',
    maxDurationSeconds: MAX_EXPORT_DURATION_SECONDS,
  });

  // Editor Core State
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [tracks, setTracks] = useState<TimelineTrack[]>([
    { id: 'trk_v4', name: 'Camada Legendas / Emoji', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
    { id: 'trk_v3', name: 'Camada Texto / Título', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
    { id: 'trk_v2', name: 'Camada Sobreposição (Chroma)', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 46 },
    { id: 'trk_v1', name: 'Vídeo Principal', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
    { id: 'trk_a1', name: 'Trilha de Áudio 1', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 46 },
  ]);
  const [clips, setClips] = useState<TimelineClip[]>([]);

  // Timeline Tools, Zoom, Snap, Markers & Clipboard (CapCut PC workflow)
  const [activeTool, setActiveTool] = useState<TimelineTool>('select');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(48);
  const [markers, setMarkers] = useState<TimelineMarker[]>([]);
  const [clipboardClip, setClipboardClip] = useState<TimelineClip | null>(null);

  // Selection, Playback & Modals
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [highlightedTrackId, setHighlightedTrackId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>('media');
  const [eyedropperActive, setEyedropperActive] = useState(false);

  const [showProjectHubModal, setShowProjectHubModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showProjectSettingsModal, setShowProjectSettingsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [pendingAddAsset, setPendingAddAsset] = useState<MediaAsset | null>(null);
  const [placementAsset, setPlacementAsset] = useState<MediaAsset | null>(null);
  const [mediaDockWidth, setMediaDockWidth] = useState(400);
  const [timelineHeight, setTimelineHeight] = useState(305);
  const [resizingPanel, setResizingPanel] = useState<'media' | 'timeline' | null>(null);
  const [windowFileDragOver, setWindowFileDragOver] = useState(false);
  const [mediaRenderTick, setMediaRenderTick] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Media Caches & Global Import Picker (Ctrl+I)
  const mediaCacheRef = useRef<MediaElementCache>({
    videos: new Map(),
    images: new Map(),
  });
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const quickImportInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const pushHistory = useCallback(() => {
    setUndoStack((prev) => [...prev.slice(-29), { tracks, clips }]);
    setRedoStack([]);
  }, [tracks, clips]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-29), { tracks, clips }]);
      setTracks(last.tracks);
      setClips(last.clips);
      showToast('Desfeito (Ctrl+Z)');
      return prev.slice(0, -1);
    });
  }, [tracks, clips, showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-29), { tracks, clips }]);
      setTracks(next.tracks);
      setClips(next.clips);
      showToast('Refeito');
      return prev.slice(0, -1);
    });
  }, [tracks, clips, showToast]);

  // Apply a newly built blank project or template cleanly
  const applyProjectBundle = useCallback(
    (bundle: BuiltProjectBundle, message: string) => {
      setIsPlaying(false);
      // Pause any currently playing media
      mediaCacheRef.current.videos.forEach((v) => v.pause());
      audioElementsRef.current.forEach((a) => a.pause());

      setProjectSettings(bundle.settings);
      setAssets(bundle.assets);
      setTracks(bundle.tracks);
      setClips(bundle.clips);
      setMarkers([]);
      setUndoStack([]);
      setRedoStack([]);
      setCurrentTime(bundle.initialTime);
      setSelectedClipId(bundle.clips[1]?.id || bundle.clips[0]?.id || null);
      showToast(message);
    },
    [showToast]
  );

  const handleCreateBlankProject = useCallback(
    (params: {
      name: string;
      resolution: ResolutionPresetId;
      aspectRatio: AspectRatioId;
      fps: FpsOption;
      backgroundColor: string;
    }) => {
      const bundle = buildBlankProject(params);
      applyProjectBundle(
        bundle,
        `Novo projeto "${bundle.settings.name}" (${params.resolution} · ${params.fps} FPS) criado!`
      );
    },
    [applyProjectBundle]
  );

  const handleUseTemplate = useCallback(
    (templateId: string) => {
      const bundle = buildTemplateProject(templateId);
      applyProjectBundle(
        bundle,
        `Template "${bundle.settings.name}" carregado e pronto para editar!`
      );
    },
    [applyProjectBundle]
  );

  const loadDemoProject = useCallback(() => {
    handleUseTemplate('chroma-studio');
  }, [handleUseTemplate]);

  // Start clean & lightweight like CapCut Desktop PC (Templates / Demo remain 1 click away)
  const demoLoadedRef = useRef(false);
  useEffect(() => {
    if (!demoLoadedRef.current) {
      demoLoadedRef.current = true;
      const bundle = buildBlankProject({
        name: 'Projeto Sem Título',
        resolution: '1080p',
        aspectRatio: '16:9',
        fps: 60,
      });
      setProjectSettings(bundle.settings);
      setAssets(bundle.assets);
      setTracks(bundle.tracks);
      setClips(bundle.clips);
      setCurrentTime(0);
      setSelectedClipId(null);
    }
  }, []);

  const renderTickRafRef = useRef<number | null>(null);
  const scheduleMediaRender = useCallback(() => {
    if (renderTickRafRef.current !== null) return;
    renderTickRafRef.current = requestAnimationFrame(() => {
      renderTickRafRef.current = null;
      setMediaRenderTick((n) => n + 1);
    });
  }, []);

  // Keep DOM video/image/audio elements synchronized with imported assets (and dispose removed ones)
  useEffect(() => {
    const cache = mediaCacheRef.current;
    const audioMap = audioElementsRef.current;
    const activeIds = new Set(assets.map((a) => a.id));

    // Dispose removed media elements to free RAM & decoder slots
    cache.videos.forEach((vid, id) => {
      if (!activeIds.has(id)) {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
        cache.videos.delete(id);
      }
    });
    cache.images.forEach((_, id) => {
      if (!activeIds.has(id)) cache.images.delete(id);
    });
    audioMap.forEach((aud, id) => {
      if (!activeIds.has(id)) {
        aud.pause();
        aud.removeAttribute('src');
        audioMap.delete(id);
      }
    });

    for (const asset of assets) {
      if (asset.type === 'image' && !cache.images.has(asset.id)) {
        const img = new Image();
        img.onload = () => scheduleMediaRender();
        img.src = asset.url;
        cache.images.set(asset.id, img);
      } else if (asset.type === 'video' && !cache.videos.has(asset.id)) {
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        vid.playsInline = true;
        if (asset.url.startsWith('http://') || asset.url.startsWith('https://')) {
          vid.crossOrigin = 'anonymous';
        }
        vid.onloadeddata = () => scheduleMediaRender();
        vid.onseeked = () => {
          if (!playStateRef.current.isPlaying) {
            scheduleMediaRender();
          }
        };
        vid.src = asset.url;
        cache.videos.set(asset.id, vid);
      } else if (asset.type === 'audio' && !audioMap.has(asset.id)) {
        try {
          const aud = new Audio(asset.url);
          aud.preload = 'metadata';
          audioMap.set(asset.id, aud);
        } catch {
          // ignore
        }
      }
    }
  }, [assets, scheduleMediaRender]);

  // Compute total timeline content duration
  const timelineDuration = useMemo(() => {
    const maxEnd = clips.reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
    return Math.min(MAX_EXPORT_DURATION_SECONDS, Math.max(10, maxEnd));
  }, [clips]);

  // Playback Clock & Real Video/Audio Synchronization
  const playStateRef = useRef({
    isPlaying,
    currentTime,
    timelineDuration,
    tracks,
    clips,
  });
  playStateRef.current = { isPlaying, currentTime, timelineDuration, tracks, clips };

  const getCurrentTime = useCallback(() => playStateRef.current.currentTime, []);

  const syncMediaElementsAtTime = useCallback((time: number, playing: boolean) => {
    const { tracks: curTracks, clips: curClips } = playStateRef.current;
    const trackById = new Map(curTracks.map((t) => [t.id, t]));
    const soloIds = new Set(curTracks.filter((t) => t.solo).map((t) => t.id));

    const activeVideoAssetIds = new Set<string>();
    const activeAudioAssetIds = new Set<string>();

    for (const clip of curClips) {
      if (!clip.assetId) continue;
      const isActive = time >= clip.startTime && time <= clip.startTime + clip.duration;
      if (!isActive) continue;

      const track = trackById.get(clip.trackId);
      const isMuted =
        clip.audio.muted ||
        track?.muted ||
        (soloIds.size > 0 && track && !soloIds.has(track.id));
      const evalTr = evaluateClipTransform(clip, time);
      const effectiveVol = isMuted ? 0 : Math.min(1, Math.max(0, evalTr.volume));
      const mediaTargetTime = Math.max(
        0,
        clip.trimStart + (time - clip.startTime) * (clip.speed || 1)
      );

      if (clip.type === 'video') {
        activeVideoAssetIds.add(clip.assetId);
        const vid = mediaCacheRef.current.videos.get(clip.assetId);
        if (vid) {
          vid.volume = effectiveVol;
          vid.muted = effectiveVol === 0;
          vid.playbackRate = Math.max(0.25, Math.min(4, clip.speed || 1));
          const safeDur =
            Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : null;
          const clampedTarget =
            safeDur !== null ? Math.min(mediaTargetTime, Math.max(0, safeDur - 0.05)) : mediaTargetTime;

          if (playing) {
            if (
              vid.readyState >= 1 &&
              !vid.seeking &&
              Math.abs(vid.currentTime - clampedTarget) > 0.35
            ) {
              try {
                vid.currentTime = clampedTarget;
              } catch {
                // ignore seek error before metadata ready
              }
            }
            if (vid.paused) vid.play().catch(() => {});
          } else {
            if (!vid.paused) vid.pause();
            if (
              vid.readyState >= 1 &&
              !vid.seeking &&
              Math.abs(vid.currentTime - clampedTarget) > 0.08
            ) {
              try {
                vid.currentTime = clampedTarget;
              } catch {
                // ignore seek error
              }
            }
          }
        }
      } else if (clip.type === 'audio') {
        activeAudioAssetIds.add(clip.assetId);
        const aud = audioElementsRef.current.get(clip.assetId);
        if (aud) {
          aud.volume = effectiveVol;
          aud.muted = effectiveVol === 0;
          aud.playbackRate = Math.max(0.25, Math.min(4, clip.speed || 1));
          const safeDur =
            Number.isFinite(aud.duration) && aud.duration > 0 ? aud.duration : null;
          const clampedTarget =
            safeDur !== null ? Math.min(mediaTargetTime, Math.max(0, safeDur - 0.05)) : mediaTargetTime;
          if (playing) {
            if (aud.readyState >= 1 && Math.abs(aud.currentTime - clampedTarget) > 0.35) {
              try {
                aud.currentTime = clampedTarget;
              } catch {
                // ignore
              }
            }
            if (aud.paused) aud.play().catch(() => {});
          } else {
            if (!aud.paused) aud.pause();
          }
        }
      }
    }

    mediaCacheRef.current.videos.forEach((vid, id) => {
      if (!activeVideoAssetIds.has(id) && !vid.paused) vid.pause();
    });
    audioElementsRef.current.forEach((aud, id) => {
      if (!activeAudioAssetIds.has(id) && !aud.paused) aud.pause();
    });
  }, []);

  useEffect(() => {
    syncMediaElementsAtTime(currentTime, isPlaying);
  }, [currentTime, isPlaying, clips, tracks, syncMediaElementsAtTime]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastCommitTs = lastTs;
    // Smooth, stable React clock updates (24fps in performance mode, 30fps in normal) while native <video> plays at full hardware fps
    const minFrameIntervalMs = performanceMode === 'performance' ? 42 : 33;

    const loop = (now: number) => {
      const elapsedSinceCommit = now - lastCommitTs;
      if (elapsedSinceCommit >= minFrameIntervalMs) {
        const dt = Math.min(0.15, (now - lastTs) / 1000);
        lastTs = now;
        lastCommitTs = now;
        setCurrentTime((prev) => {
          const next = prev + dt;
          if (next >= playStateRef.current.timelineDuration) {
            setIsPlaying(false);
            return 0;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, performanceMode]);

  // Handlers
  const handleConfirmFirstRun = (mode: PerformanceMode, diag: HardwareDiagnostics) => {
    setPerformanceMode(mode);
    savePerformanceSetup(mode, diag);
    setShowFirstRunModal(false);
    setCanCloseDiagnostics(true);
    showToast(
      mode === 'performance'
        ? 'Modo Desempenho ativado (prévia otimizada · exportação 100% original).'
        : 'Modo Normal (fábrica) ativado com fidelidade visual total.'
    );
  };

  const handleChangePerformanceMode = (mode: PerformanceMode) => {
    setPerformanceMode(mode);
    savePerformanceSetup(mode);
    showToast(
      mode === 'performance'
        ? 'Modo Desempenho ativado — visualização otimizada sem afetar o vídeo exportado.'
        : 'Modo Normal ativado — visualização padrão de fábrica.'
    );
  };

  const handleImportFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      // 1. Add ALL files IMMEDIATELY (0ms delay!) so user sees them right away
      const pairs = files.map((file) => ({
        file,
        asset: createInitialMediaAsset(file),
      }));
      const initialAssets = pairs.map((p) => p.asset);

      setAssets((prev) => [...initialAssets, ...prev]);
      setDockTab('media');
      showToast(
        `${initialAssets.length} arquivo(s) importado(s): ${initialAssets
          .map((a) => a.name)
          .slice(0, 2)
          .join(', ')}${initialAssets.length > 2 ? '...' : ''}`
      );

      // 2. Enrich real duration, dimensions, thumbnail & waveform asynchronously (non-blocking)
      pairs.forEach(({ file, asset }) => {
        enrichMediaAssetMetadata(file, asset)
          .then((patch) => {
            setAssets((prev) =>
              prev.map((a) => (a.id === asset.id ? { ...a, ...patch } : a))
            );
            // If user already dropped the clip before metadata finished, sync its real duration
            if (typeof patch.duration === 'number' && patch.duration > 0) {
              setClips((prev) =>
                prev.map((c) =>
                  c.assetId === asset.id && c.sourceDuration === asset.duration
                    ? {
                        ...c,
                        duration: Number(patch.duration!.toFixed(2)),
                        sourceDuration: patch.duration!,
                      }
                    : c
                )
              );
            }
          })
          .catch(() => {
            // Keep initial asset intact on any metadata error
          });
      });
    },
    [showToast]
  );

  // Global window Drag & Drop so dragging files from PC anywhere onto OpenFlow imports them immediately
  useEffect(() => {
    let dragCounter = 0;
    const isFileDrag = (e: DragEvent) =>
      Boolean(e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files'));

    const onDragEnter = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragCounter++;
      setWindowFileDragOver(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setWindowFileDragOver(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragCounter = 0;
      setWindowFileDragOver(false);
      const dropped = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      if (dropped.length > 0) {
        handleImportFiles(dropped);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleImportFiles]);

  const findOrCreateTrack = useCallback(
    (category: TrackCategory, preferredName: string): string | null => {
      const existing = tracks.find((t) => t.category === category && !t.locked);
      if (existing) return existing.id;
      if (tracks.length >= MAX_LAYERS) {
        showToast(`Limite máximo de ${MAX_LAYERS} camadas atingido!`);
        return null;
      }
      const newTrack: TimelineTrack = {
        id: generateId('trk'),
        name: preferredName,
        category,
        muted: false,
        hidden: false,
        locked: false,
        solo: false,
        height: 46,
      };
      setTracks((prev) => (category === 'audio' ? [...prev, newTrack] : [newTrack, ...prev]));
      return newTrack.id;
    },
    [tracks, showToast]
  );

  const handleAddAssetToTimeline = useCallback(
    (asset: MediaAsset) => {
      pushHistory();
      const category: TrackCategory = asset.type === 'audio' ? 'audio' : 'visual';
      const matchingTracks = tracks.filter((t) => t.category === category && !t.locked);
      let trackId: string | null = null;
      if (matchingTracks.length > 0) {
        trackId =
          category === 'visual'
            ? matchingTracks[matchingTracks.length - 1].id
            : matchingTracks[0].id;
      } else {
        trackId = findOrCreateTrack(
          category,
          category === 'audio' ? 'Camada Áudio' : 'Camada Vídeo'
        );
      }
      if (!trackId) return;

      const dur = Math.min(MAX_EXPORT_DURATION_SECONDS - currentTime, Math.max(0.5, asset.duration));
      const newClip = createBaseClip({
        trackId,
        name: asset.name,
        type: asset.type,
        assetId: asset.id,
        startTime: Number(currentTime.toFixed(2)),
        duration: Number(dur.toFixed(2)),
        sourceDuration: asset.duration,
      });

      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
      showToast(`"${asset.name}" adicionado na timeline!`);
    },
    [pushHistory, tracks, findOrCreateTrack, currentTime, showToast]
  );

  const handleAddTextClip = (name: string, style: Partial<TextStyle>) => {
    pushHistory();
    const visualTracks = tracks.filter((t) => t.category === 'visual' && !t.locked);
    const trackId = visualTracks[0]?.id || findOrCreateTrack('visual', 'Camada Texto');
    if (!trackId) return;

    const clip = createBaseClip({
      trackId,
      name,
      type: 'text',
      startTime: Number(currentTime.toFixed(2)),
      duration: 4,
      animation: { ...DEFAULT_ANIMATION, inType: 'pop-in', inDuration: 0.5, outType: 'fade-out', outDuration: 0.4 },
      textStyle: { ...DEFAULT_TEXT_STYLE, ...style },
    });
    setClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    showToast(`Texto "${name}" adicionado!`);
  };

  const handleAddEmojiClip = (emoji: string, label: string) => {
    pushHistory();
    const visualTracks = tracks.filter((t) => t.category === 'visual' && !t.locked);
    const trackId = visualTracks[0]?.id || findOrCreateTrack('visual', 'Camada Emoji');
    if (!trackId) return;

    const clip = createBaseClip({
      trackId,
      name: `Emoji ${label}`,
      type: 'emoji',
      emoji,
      startTime: Number(currentTime.toFixed(2)),
      duration: 3.5,
      transform: { ...DEFAULT_TRANSFORM, scale: 85 },
      animation: { ...DEFAULT_ANIMATION, inType: 'bounce-in', inDuration: 0.6, comboType: 'float', comboIntensity: 0.8 },
    });
    setClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    showToast(`Emoji ${emoji} adicionado na camada!`);
  };

  const handleApplyEffectPreset = (
    name: string,
    effects: Partial<EffectsSettings>,
    asLayer: boolean
  ) => {
    pushHistory();
    if (!asLayer && selectedClipId) {
      setClips((prev) =>
        prev.map((c) =>
          c.id === selectedClipId
            ? { ...c, effects: { ...DEFAULT_EFFECTS, ...effects } }
            : c
        )
      );
      showToast(`Efeito "${name}" aplicado ao clipe selecionado!`);
      return;
    }

    const visualTracks = tracks.filter((t) => t.category === 'visual' && !t.locked);
    const trackId = visualTracks[0]?.id || findOrCreateTrack('visual', 'Camada Efeito');
    if (!trackId) return;

    const effectClip = createBaseClip({
      trackId,
      name: `Efeito: ${name}`,
      type: 'effect',
      startTime: Number(currentTime.toFixed(2)),
      duration: 4,
      effects: { ...DEFAULT_EFFECTS, ...effects },
    });
    setClips((prev) => [...prev, effectClip]);
    setSelectedClipId(effectClip.id);
    showToast(`Camada de efeito "${name}" adicionada!`);
  };

  const handleGenerateAutoCaptions = (
    segments: { start: number; duration: number; text: string }[]
  ) => {
    pushHistory();
    const visualTracks = tracks.filter((t) => t.category === 'visual' && !t.locked);
    const trackId = visualTracks[0]?.id || findOrCreateTrack('visual', 'Legendas Automáticas');
    if (!trackId) return;

    const newClips = segments.map((seg, idx) =>
      createBaseClip({
        trackId,
        name: `Legenda ${idx + 1}`,
        type: 'caption',
        startTime: seg.start,
        duration: seg.duration,
        transform: { ...DEFAULT_TRANSFORM, x: 0, y: 74, scale: 100 },
        animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.2 },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: seg.text,
          fontSize: 44,
          color: '#ffffff',
          strokeColor: '#000000',
          strokeWidth: 4,
          backgroundColor: '#000000',
          backgroundOpacity: 72,
          borderRadius: 14,
        },
      })
    );
    setClips((prev) => [...prev, ...newClips]);
    if (newClips[0]) setSelectedClipId(newClips[0].id);
    showToast(`${newClips.length} legenda(s) automática(s) inserida(s)!`);
  };

  const handleUpdateClip = useCallback(
    (clipId: string, updater: (c: TimelineClip) => TimelineClip) => {
      setClips((prev) => prev.map((c) => (c.id === clipId ? updater(c) : c)));
    },
    []
  );

  // Split single clip at explicit timestamp (used by Ctrl+B, S, and Blade tool B!)
  const handleSplitClipAtTime = useCallback(
    (clipId: string, splitPoint: number) => {
      const clip = clips.find((c) => c.id === clipId);
      if (!clip) return;
      if (splitPoint <= clip.startTime + 0.1 || splitPoint >= clip.startTime + clip.duration - 0.1) {
        showToast('Posicione a agulha dentro do clipe para dividir!');
        return;
      }

      pushHistory();
      const firstDur = Number((splitPoint - clip.startTime).toFixed(3));
      const secondDur = Number((clip.duration - firstDur).toFixed(3));

      const firstClip: TimelineClip = {
        ...clip,
        duration: firstDur,
        keyframes: clip.keyframes.filter((k) => k.time <= firstDur),
      };

      const secondClip: TimelineClip = {
        ...clip,
        id: generateId('clip'),
        name: `${clip.name} (2)`,
        startTime: Number(splitPoint.toFixed(3)),
        duration: secondDur,
        trimStart: Number((clip.trimStart + firstDur * (clip.speed || 1)).toFixed(3)),
        keyframes: clip.keyframes
          .filter((k) => k.time >= firstDur)
          .map((k) => ({ ...k, id: generateId('kf'), time: Number((k.time - firstDur).toFixed(3)) })),
      };

      setClips((prev) =>
        prev.flatMap((c) => (c.id === clip.id ? [firstClip, secondClip] : [c]))
      );
      setSelectedClipId(secondClip.id);
      showToast('Clipe dividido com sucesso! (Ctrl+B)');
    },
    [clips, pushHistory, showToast]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    if (!selectedClipId) return;
    handleSplitClipAtTime(selectedClipId, currentTime);
  }, [selectedClipId, currentTime, handleSplitClipAtTime]);

  // CapCut Ctrl+Shift+B: Split ALL unlocked clips intersecting the playhead
  const handleSplitAllAtPlayhead = useCallback(() => {
    const lockedIds = new Set(tracks.filter((t) => t.locked).map((t) => t.id));
    const candidates = clips.filter(
      (c) =>
        !lockedIds.has(c.trackId) &&
        currentTime > c.startTime + 0.1 &&
        currentTime < c.startTime + c.duration - 0.1
    );
    if (candidates.length === 0) {
      showToast('Nenhum clipe sob a agulha para dividir.');
      return;
    }

    pushHistory();
    const candidateIds = new Set(candidates.map((c) => c.id));
    setClips((prev) =>
      prev.flatMap((clip) => {
        if (!candidateIds.has(clip.id)) return [clip];
        const firstDur = Number((currentTime - clip.startTime).toFixed(3));
        const secondDur = Number((clip.duration - firstDur).toFixed(3));
        const firstClip: TimelineClip = {
          ...clip,
          duration: firstDur,
          keyframes: clip.keyframes.filter((k) => k.time <= firstDur),
        };
        const secondClip: TimelineClip = {
          ...clip,
          id: generateId('clip'),
          name: `${clip.name} (2)`,
          startTime: Number(currentTime.toFixed(3)),
          duration: secondDur,
          trimStart: Number((clip.trimStart + firstDur * (clip.speed || 1)).toFixed(3)),
          keyframes: clip.keyframes
            .filter((k) => k.time >= firstDur)
            .map((k) => ({ ...k, id: generateId('kf'), time: Number((k.time - firstDur).toFixed(3)) })),
        };
        return [firstClip, secondClip];
      })
    );
    showToast(`${candidates.length} camada(s) dividida(s) na agulha! (Ctrl+Shift+B)`);
  }, [tracks, clips, currentTime, pushHistory, showToast]);

  // CapCut Q: Trim Left (remove everything before playhead on selected clip)
  const handleTrimLeftToPlayhead = useCallback(() => {
    if (!selectedClipId) return;
    const clip = clips.find((c) => c.id === selectedClipId);
    if (!clip) return;
    if (currentTime <= clip.startTime + 0.05 || currentTime >= clip.startTime + clip.duration - 0.1) {
      showToast('Posicione a agulha dentro do clipe para usar Recortar Esquerda (Q).');
      return;
    }
    pushHistory();
    const cutAmt = currentTime - clip.startTime;
    setClips((prev) =>
      prev.map((c) =>
        c.id === clip.id
          ? {
              ...c,
              startTime: Number(currentTime.toFixed(3)),
              duration: Number((c.duration - cutAmt).toFixed(3)),
              trimStart: Number((c.trimStart + cutAmt * (c.speed || 1)).toFixed(3)),
              keyframes: c.keyframes
                .filter((k) => k.time >= cutAmt)
                .map((k) => ({ ...k, time: Number((k.time - cutAmt).toFixed(3)) })),
            }
          : c
      )
    );
    showToast('Início do clipe recortado até a agulha! (Q)');
  }, [selectedClipId, clips, currentTime, pushHistory, showToast]);

  // CapCut W: Trim Right (remove everything after playhead on selected clip)
  const handleTrimRightToPlayhead = useCallback(() => {
    if (!selectedClipId) return;
    const clip = clips.find((c) => c.id === selectedClipId);
    if (!clip) return;
    if (currentTime <= clip.startTime + 0.1 || currentTime >= clip.startTime + clip.duration - 0.05) {
      showToast('Posicione a agulha dentro do clipe para usar Recortar Direita (W).');
      return;
    }
    pushHistory();
    const nextDur = currentTime - clip.startTime;
    setClips((prev) =>
      prev.map((c) =>
        c.id === clip.id
          ? {
              ...c,
              duration: Number(nextDur.toFixed(3)),
              keyframes: c.keyframes.filter((k) => k.time <= nextDur),
            }
          : c
      )
    );
    showToast('Final do clipe recortado até a agulha! (W)');
  }, [selectedClipId, clips, currentTime, pushHistory, showToast]);

  // CapCut V: Toggle selected clip visibility (opacity 0 <-> 100)
  const handleToggleClipVisibility = useCallback(() => {
    if (!selectedClipId) return;
    pushHistory();
    setClips((prev) =>
      prev.map((c) =>
        c.id === selectedClipId
          ? {
              ...c,
              transform: {
                ...c.transform,
                opacity: c.transform.opacity > 0 ? 0 : 100,
              },
            }
          : c
      )
    );
    showToast('Visibilidade do clipe alternada (V)');
  }, [selectedClipId, pushHistory, showToast]);

  // CapCut M: Add Marker
  const handleAddMarker = useCallback(() => {
    const newMarker: TimelineMarker = {
      id: generateId('mk'),
      time: Number(currentTime.toFixed(2)),
      label: `Marcador ${markers.length + 1}`,
    };
    setMarkers((prev) => [...prev, newMarker]);
    showToast(`Marcador adicionado em ${currentTime.toFixed(1)}s (M)`);
  }, [currentTime, markers.length, showToast]);

  // CapCut Shift+Z: Zoom to Fit Timeline
  const handleZoomToFit = useCallback(() => {
    const fitPx = Math.max(2, Math.min(120, Math.round(780 / Math.max(8, timelineDuration))));
    setPxPerSec(fitPx);
    showToast('Timeline ajustada à tela (Shift+Z)');
  }, [timelineDuration, showToast]);

  // CapCut ↑ / ↓: Jump to previous / next clip cut edge
  const handleJumpCut = useCallback(
    (direction: 'prev' | 'next') => {
      const points = new Set<number>([0, timelineDuration]);
      clips.forEach((c) => {
        points.add(Number(c.startTime.toFixed(3)));
        points.add(Number((c.startTime + c.duration).toFixed(3)));
      });
      markers.forEach((m) => points.add(m.time));
      const sorted = Array.from(points).sort((a, b) => a - b);

      if (direction === 'prev') {
        const prev = sorted.filter((p) => p < currentTime - 0.05).pop();
        if (prev !== undefined) setCurrentTime(prev);
      } else {
        const next = sorted.find((p) => p > currentTime + 0.05);
        if (next !== undefined) setCurrentTime(next);
      }
    },
    [clips, markers, currentTime, timelineDuration]
  );

  const handleDeleteSelectedClip = useCallback(() => {
    if (!selectedClipId) return;
    pushHistory();
    setClips((prev) => prev.filter((c) => c.id !== selectedClipId));
    setSelectedClipId(null);
    showToast('Clipe removido.');
  }, [selectedClipId, pushHistory, showToast]);

  const handleCopySelectedClip = useCallback(() => {
    if (!selectedClipId) return;
    const orig = clips.find((c) => c.id === selectedClipId);
    if (!orig) return;
    setClipboardClip(structuredClone(orig));
    showToast(`"${orig.name}" copiado (Ctrl+C)`);
  }, [selectedClipId, clips, showToast]);

  const handlePasteClipboardClip = useCallback(() => {
    if (!clipboardClip) return;
    pushHistory();
    const pasted: TimelineClip = {
      ...structuredClone(clipboardClip),
      id: generateId('clip'),
      name: `${clipboardClip.name} (colado)`,
      startTime: Number(currentTime.toFixed(2)),
    };
    setClips((prev) => [...prev, pasted]);
    setSelectedClipId(pasted.id);
    showToast('Clipe colado na agulha! (Ctrl+V)');
  }, [clipboardClip, currentTime, pushHistory, showToast]);

  const handleDuplicateSelectedClip = useCallback(() => {
    if (!selectedClipId) return;
    const orig = clips.find((c) => c.id === selectedClipId);
    if (!orig) return;
    pushHistory();
    const dup: TimelineClip = {
      ...structuredClone(orig),
      id: generateId('clip'),
      name: `${orig.name} (cópia)`,
      startTime: Number((orig.startTime + orig.duration + 0.2).toFixed(2)),
    };
    setClips((prev) => [...prev, dup]);
    setSelectedClipId(dup.id);
    showToast('Clipe duplicado! (Ctrl+D)');
  }, [selectedClipId, clips, pushHistory, showToast]);

  const handleQuickAddKeyframe = useCallback(() => {
    if (!selectedClipId) return;
    const clip = clips.find((c) => c.id === selectedClipId);
    if (!clip) return;
    const localTime = Number(
      Math.max(0, Math.min(clip.duration, currentTime - clip.startTime)).toFixed(2)
    );
    pushHistory();
    setClips((prev) =>
      prev.map((c) => {
        if (c.id !== clip.id) return c;
        const evalTr = evaluateClipTransform(c, currentTime);
        const newKfs = [
          { id: generateId('kf'), time: localTime, property: 'x' as const, value: Number(evalTr.x.toFixed(1)), easing: 'ease-in-out' as const },
          { id: generateId('kf'), time: localTime, property: 'y' as const, value: Number(evalTr.y.toFixed(1)), easing: 'ease-in-out' as const },
          { id: generateId('kf'), time: localTime, property: 'scale' as const, value: Math.round(evalTr.scaleX * 100), easing: 'ease-in-out' as const },
        ];
        return {
          ...c,
          keyframes: [
            ...c.keyframes.filter((k) => Math.abs(k.time - localTime) > 0.06),
            ...newKfs,
          ],
        };
      })
    );
    showToast(`Keyframes criados em ${localTime.toFixed(2)}s!`);
  }, [selectedClipId, clips, currentTime, pushHistory, showToast]);

  const handleAddTrack = (category: TrackCategory) => {
    if (tracks.length >= MAX_LAYERS) {
      showToast(`Limite máximo de ${MAX_LAYERS} camadas atingido!`);
      return;
    }
    pushHistory();
    const countOfCat = tracks.filter((t) => t.category === category).length + 1;
    const newTrack: TimelineTrack = {
      id: generateId('trk'),
      name: category === 'audio' ? `Camada Áudio ${countOfCat}` : `Camada Vídeo ${countOfCat}`,
      category,
      muted: false,
      hidden: false,
      locked: false,
      solo: false,
      height: 44,
    };
    setTracks((prev) => (category === 'audio' ? [...prev, newTrack] : [newTrack, ...prev]));
    showToast(`Camada adicionada (${tracks.length + 1}/${MAX_LAYERS})!`);
  };

  const handleUpdateTrack = (trackId: string, patch: Partial<TimelineTrack>) => {
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
  };

  const handleDeleteTrack = (trackId: string) => {
    if (tracks.length <= 1) return;
    pushHistory();
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
    setClips((prev) => prev.filter((c) => c.trackId !== trackId));
  };

  const handleMoveTrack = (trackId: string, dir: 'up' | 'down') => {
    pushHistory();
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === trackId);
      if (idx === -1) return prev;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  // Drag & Drop Reorder Tracks between themselves
  const handleReorderTracks = useCallback(
    (sourceTrackId: string, targetTrackId: string) => {
      if (sourceTrackId === targetTrackId) return;
      pushHistory();
      setTracks((prev) => {
        const srcIdx = prev.findIndex((t) => t.id === sourceTrackId);
        const dstIdx = prev.findIndex((t) => t.id === targetTrackId);
        if (srcIdx === -1 || dstIdx === -1) return prev;
        const next = prev.slice();
        const [moved] = next.splice(srcIdx, 1);
        next.splice(dstIdx, 0, moved);
        return next;
      });
      showToast('Ordem das camadas atualizada!');
    },
    [pushHistory, showToast]
  );

  // Drop or Place an imported asset at an explicit track (or brand new layer) and timestamp
  const handleDropAssetAt = useCallback(
    (asset: MediaAsset, trackId: string | 'NEW_TRACK', time: number) => {
      pushHistory();
      let resolvedTrackId = trackId;

      if (trackId === 'NEW_TRACK') {
        if (tracks.length >= MAX_LAYERS) {
          showToast(`Limite máximo de ${MAX_LAYERS} camadas atingido!`);
          setPlacementAsset(null);
          return;
        }
        const cat: TrackCategory = asset.type === 'audio' ? 'audio' : 'visual';
        const countOfCat = tracks.filter((t) => t.category === cat).length + 1;
        const newTrack: TimelineTrack = {
          id: generateId('trk'),
          name: cat === 'audio' ? `Camada Áudio ${countOfCat}` : `Camada ${asset.name.slice(0, 14)}`,
          category: cat,
          muted: false,
          hidden: false,
          locked: false,
          solo: false,
          height: 46,
        };
        setTracks((prev) => (cat === 'audio' ? [...prev, newTrack] : [newTrack, ...prev]));
        resolvedTrackId = newTrack.id;
      }

      const safeStart = Math.max(0, Math.min(MAX_EXPORT_DURATION_SECONDS - 0.5, time));
      const dur = Math.min(MAX_EXPORT_DURATION_SECONDS - safeStart, Math.max(0.5, asset.duration));
      const newClip = createBaseClip({
        trackId: resolvedTrackId,
        name: asset.name,
        type: asset.type,
        assetId: asset.id,
        startTime: Number(safeStart.toFixed(2)),
        duration: Number(dur.toFixed(2)),
        sourceDuration: asset.duration,
      });

      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
      setPlacementAsset(null);
      showToast(
        trackId === 'NEW_TRACK'
          ? `"${asset.name}" adicionado em uma nova camada!`
          : `"${asset.name}" posicionado em ${safeStart.toFixed(1)}s!`
      );
    },
    [pushHistory, tracks, showToast]
  );

  // Panel resize mouse listeners (Media Dock width & Timeline height)
  useEffect(() => {
    if (!resizingPanel) return;
    const onMove = (e: MouseEvent) => {
      if (resizingPanel === 'media') {
        const nextW = Math.max(300, Math.min(680, e.clientX));
        setMediaDockWidth(nextW);
      } else if (resizingPanel === 'timeline') {
        const nextH = Math.max(200, Math.min(520, window.innerHeight - e.clientY));
        setTimelineHeight(nextH);
      }
    };
    const onUp = () => setResizingPanel(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingPanel]);

  // Full CapCut Desktop PC Keyboard Shortcuts Engine
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Always-available system shortcuts
      if (mod && key === 'k') {
        e.preventDefault();
        setShowSearchModal((v) => !v);
        return;
      }
      if (mod && key === 'e') {
        e.preventDefault();
        setIsPlaying(false);
        setShowExportModal(true);
        return;
      }
      if (mod && key === 'n') {
        e.preventDefault();
        setShowProjectHubModal(true);
        return;
      }
      if (mod && key === 'i') {
        e.preventDefault();
        quickImportInputRef.current?.click();
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
        return;
      }

      if (isInput) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (mod && e.shiftKey && key === 'b') {
        e.preventDefault();
        handleSplitAllAtPlayhead();
      } else if ((mod && key === 'b') || (!mod && key === 's')) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (!mod && key === 'q') {
        e.preventDefault();
        handleTrimLeftToPlayhead();
      } else if (!mod && key === 'w') {
        e.preventDefault();
        handleTrimRightToPlayhead();
      } else if (!mod && key === 'a') {
        e.preventDefault();
        setActiveTool('select');
        showToast('Ferramenta Selecionar ativada (A)');
      } else if (!mod && key === 'b') {
        e.preventDefault();
        setActiveTool('blade');
        showToast('Ferramenta Lâmina ativada (B) — clique no clipe para dividir');
      } else if (!mod && key === 'v') {
        e.preventDefault();
        handleToggleClipVisibility();
      } else if (!mod && key === 'm') {
        e.preventDefault();
        handleAddMarker();
      } else if (!mod && key === 'n') {
        e.preventDefault();
        setSnapEnabled((prev) => {
          showToast(!prev ? 'Ímã da Timeline ativado (N)' : 'Ímã da Timeline desativado (N)');
          return !prev;
        });
      } else if (!mod && key === 'j') {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 2));
      } else if (!mod && key === 'l') {
        e.preventDefault();
        setCurrentTime((t) => Math.min(timelineDuration, t + 2));
      } else if (!mod && e.shiftKey && key === 'k') {
        e.preventDefault();
        handleQuickAddKeyframe();
      } else if (!mod && key === 'k') {
        e.preventDefault();
        if (isPlaying) {
          setIsPlaying(false);
        } else {
          handleQuickAddKeyframe();
        }
      } else if (!mod && e.shiftKey && key === 'z') {
        e.preventDefault();
        handleZoomToFit();
      } else if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setPxPerSec((z) => Math.min(160, z * 1.35));
      } else if (mod && e.key === '-') {
        e.preventDefault();
        setPxPerSec((z) => Math.max(0.5, z / 1.35));
      } else if (mod && key === 'c') {
        e.preventDefault();
        handleCopySelectedClip();
      } else if (mod && key === 'v') {
        e.preventDefault();
        handlePasteClipboardClip();
      } else if (mod && key === 'd') {
        e.preventDefault();
        handleDuplicateSelectedClip();
      } else if (mod && e.shiftKey && key === 'z') {
        e.preventDefault();
        handleRedo();
      } else if (mod && key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelectedClip();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const mult = e.shiftKey ? 10 : 1;
        setCurrentTime((t) => Math.max(0, t - mult / projectSettings.fps));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const mult = e.shiftKey ? 10 : 1;
        setCurrentTime((t) => Math.min(timelineDuration, t + mult / projectSettings.fps));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleJumpCut('prev');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleJumpCut('next');
      } else if (e.key === 'Home') {
        setCurrentTime(0);
      } else if (e.key === 'End') {
        setCurrentTime(timelineDuration);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isPlaying,
    handleSplitAtPlayhead,
    handleSplitAllAtPlayhead,
    handleTrimLeftToPlayhead,
    handleTrimRightToPlayhead,
    handleToggleClipVisibility,
    handleAddMarker,
    handleQuickAddKeyframe,
    handleZoomToFit,
    handleCopySelectedClip,
    handlePasteClipboardClip,
    handleDuplicateSelectedClip,
    handleDeleteSelectedClip,
    handleUndo,
    handleRedo,
    handleJumpCut,
    projectSettings.fps,
    timelineDuration,
    showToast,
  ]);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) || null,
    [clips, selectedClipId]
  );

  const handleTransformSelectedClip = useCallback(
    (
      clipId: string,
      patch: Partial<{ x: number; y: number; scale: number; rotation: number }>
    ) => {
      setClips((prev) =>
        prev.map((c) =>
          c.id === clipId ? { ...c, transform: { ...c.transform, ...patch } } : c
        )
      );
    },
    []
  );

  const handlePickChromaColor = (hex: string) => {
    if (selectedClipId) {
      handleUpdateClip(selectedClipId, (c) => ({
        ...c,
        chromaKey: { ...c.chromaKey, enabled: true, keyColor: hex },
      }));
      showToast(`Cor Chroma Key capturada: ${hex}`);
    }
    setEyedropperActive(false);
  };

  const handleUpdateClipAnimation = (
    clipId: string,
    patch: Partial<{
      inType: InAnimationType;
      outType: OutAnimationType;
      comboType: ComboAnimationType;
    }>
  ) => {
    pushHistory();
    handleUpdateClip(clipId, (c) => ({
      ...c,
      animation: { ...c.animation, ...patch },
    }));
  };

  return (
    <div className="w-screen h-screen bg-[#0f0f11] text-zinc-100 flex flex-col overflow-hidden select-none">
      {/* Hidden Global Import File Input for Ctrl+I */}
      <input
        ref={quickImportInputRef}
        type="file"
        multiple
        accept={FILE_ACCEPT_STRING}
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (picked.length > 0) {
            handleImportFiles(picked);
          }
        }}
        className="sr-only"
      />

      {/* Global Window Drag-and-Drop Overlay for PC Files */}
      {windowFileDragOver && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center pointer-events-none p-6">
          <div className="rounded-xl border border-dashed border-[#00d2d3] bg-[#161618] px-10 py-8 text-center">
            <div className="text-sm font-bold text-[#00d2d3]">
              Solte aqui para importar no OpenFlow 1.0
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              MP4 · MOV · WebM · MP3 · WAV · PNG · JPG
            </p>
          </div>
        </div>
      )}

      {/* Top Studio Header */}
      <HeaderBar
        projectSettings={projectSettings}
        onUpdateProjectName={(name) => setProjectSettings((s) => ({ ...s, name }))}
        performanceMode={performanceMode}
        onChangePerformanceMode={handleChangePerformanceMode}
        onOpenDiagnostics={() => {
          setCanCloseDiagnostics(true);
          setShowFirstRunModal(true);
        }}
        onOpenProjectHub={() => setShowProjectHubModal(true)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenSearch={() => setShowSearchModal(true)}
        onOpenProjectSettings={() => setShowProjectSettingsModal(true)}
        onOpenExport={() => {
          setIsPlaying(false);
          setShowExportModal(true);
        }}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        trackCount={tracks.length}
      />

      {/* Upper 3-Column Studio Area with Resizable Media Panel */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        <MediaDock
          width={mediaDockWidth}
          isExpanded={mediaDockWidth >= 520}
          onToggleExpand={() =>
            setMediaDockWidth((w) => (w >= 520 ? 400 : 580))
          }
          activeTab={dockTab}
          onChangeTab={setDockTab}
          assets={assets}
          clips={clips}
          onImportFiles={handleImportFiles}
          onRemoveAsset={(id) => setAssets((prev) => prev.filter((a) => a.id !== id))}
          onRequestAddAssetToTimeline={(asset) => setPendingAddAsset(asset)}
          onLoadDemoProject={loadDemoProject}
          onAddSynthAsset={(asset, requestPlacement) => {
            setAssets((prev) => [asset, ...prev]);
            if (requestPlacement) setPendingAddAsset(asset);
          }}
          onAddTextClip={handleAddTextClip}
          onAddEmojiClip={handleAddEmojiClip}
          onApplyEffectPreset={handleApplyEffectPreset}
          onGenerateAutoCaptions={handleGenerateAutoCaptions}
          selectedClip={selectedClip}
          onUpdateClipAnimation={handleUpdateClipAnimation}
          getCurrentTime={getCurrentTime}
        />

        {/* Drag Handle to Resize Media Library Width */}
        <div
          onMouseDown={() => setResizingPanel('media')}
          title="Arraste para ajustar largura da biblioteca"
          className={`w-1 shrink-0 cursor-col-resize transition ${
            resizingPanel === 'media'
              ? 'bg-[#00d2d3]'
              : 'bg-transparent hover:bg-[#00d2d3]/50'
          }`}
        />

        <PreviewPlayer
          projectSettings={projectSettings}
          performanceMode={performanceMode}
          previewQuality={previewQuality}
          onChangePreviewQuality={setPreviewQuality}
          tracks={tracks}
          clips={clips}
          assets={assets}
          currentTime={currentTime}
          duration={timelineDuration}
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onSeek={(t) => setCurrentTime(Math.max(0, Math.min(MAX_EXPORT_DURATION_SECONDS, t)))}
          selectedClipId={selectedClipId}
          onSelectClip={setSelectedClipId}
          onTransformSelectedClip={handleTransformSelectedClip}
          eyedropperActive={eyedropperActive}
          onPickChromaColor={handlePickChromaColor}
          mediaCacheRef={mediaCacheRef}
          renderTick={mediaRenderTick}
        />

        <InspectorPanel
          clip={selectedClip}
          currentTime={currentTime}
          onUpdateClip={handleUpdateClip}
          onSeek={(t) => setCurrentTime(Math.max(0, t))}
          eyedropperActive={eyedropperActive}
          onToggleEyedropper={setEyedropperActive}
        />
      </main>

      {/* Drag Handle to Resize Timeline Height */}
      <div
        onMouseDown={() => setResizingPanel('timeline')}
        title="Arraste para ajustar altura da Timeline"
        className={`h-1 shrink-0 cursor-row-resize transition ${
          resizingPanel === 'timeline'
            ? 'bg-[#00d2d3]'
            : 'bg-transparent hover:bg-[#00d2d3]/50'
        }`}
      />

      {/* Bottom Multi-Track Timeline */}
      <TimelinePanel
        height={timelineHeight}
        tracks={tracks}
        clips={clips}
        assets={assets}
        currentTime={currentTime}
        duration={timelineDuration}
        selectedClipId={selectedClipId}
        highlightedTrackId={highlightedTrackId}
        activeTool={activeTool}
        onChangeTool={setActiveTool}
        snapEnabled={snapEnabled}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        pxPerSec={pxPerSec}
        onChangePxPerSec={setPxPerSec}
        onZoomToFit={handleZoomToFit}
        markers={markers}
        onAddMarker={handleAddMarker}
        onRemoveMarker={(id) => setMarkers((prev) => prev.filter((m) => m.id !== id))}
        placementAsset={placementAsset}
        onCancelPlacement={() => setPlacementAsset(null)}
        onDropAssetAt={handleDropAssetAt}
        onSelectClip={setSelectedClipId}
        onSeek={(t) => setCurrentTime(Math.max(0, Math.min(MAX_EXPORT_DURATION_SECONDS, t)))}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        onSplitClipAtTime={handleSplitClipAtTime}
        onDeleteSelectedClip={handleDeleteSelectedClip}
        onDuplicateSelectedClip={handleDuplicateSelectedClip}
        onQuickAddKeyframe={handleQuickAddKeyframe}
        onAddTrack={handleAddTrack}
        onUpdateTrack={handleUpdateTrack}
        onDeleteTrack={handleDeleteTrack}
        onMoveTrack={handleMoveTrack}
        onReorderTracks={handleReorderTracks}
        onUpdateClip={handleUpdateClip}
      />

      {/* Ask Where to Place Imported File on Timeline (Mouse Position vs New Layer vs Track) */}
      <AddToTimelineModal
        asset={pendingAddAsset}
        tracks={tracks}
        currentTime={currentTime}
        onClose={() => setPendingAddAsset(null)}
        onPlaceAtMouse={(asset) => {
          setPlacementAsset(asset);
          showToast(
            `Mova o mouse na timeline e clique onde deseja colocar "${asset.name}" (Esc para cancelar)`
          );
        }}
        onPlaceInNewLayer={(asset, atPlayhead) =>
          handleDropAssetAt(asset, 'NEW_TRACK', atPlayhead ? currentTime : 0)
        }
        onPlaceInTrackAtPlayhead={(asset, trackId) =>
          handleDropAssetAt(asset, trackId, currentTime)
        }
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#161a26] border border-cyan-400/40 text-xs font-semibold text-cyan-100 shadow-2xl shadow-cyan-500/20">
          {toast}
        </div>
      )}

      {/* First-Run Hardware Verification & Performance Mode Modal */}
      <FirstRunModal
        isOpen={showFirstRunModal}
        initialMode={performanceMode}
        onConfirm={handleConfirmFirstRun}
        canClose={canCloseDiagnostics}
        onClose={() => setShowFirstRunModal(false)}
      />

      {/* New Project & Templates Hub Modal (Ctrl+N) */}
      <ProjectHubModal
        isOpen={showProjectHubModal}
        onClose={() => setShowProjectHubModal(false)}
        onCreateBlankProject={handleCreateBlankProject}
        onUseTemplate={handleUseTemplate}
      />

      {/* CapCut Keyboard Shortcuts Modal (?) */}
      <ShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />

      {/* Global Search / Locate Files & Layers (Ctrl+K) */}
      <GlobalSearchModal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        assets={assets}
        tracks={tracks}
        clips={clips}
        onSelectClip={(clipId, jumpToTime) => {
          setSelectedClipId(clipId);
          setCurrentTime(jumpToTime);
        }}
        onAddAssetToTimeline={(asset) => setPendingAddAsset(asset)}
        onHighlightTrack={(trackId) => {
          setHighlightedTrackId(trackId);
          window.setTimeout(() => setHighlightedTrackId(null), 2600);
        }}
      />

      {/* Project Resolution & FPS Settings */}
      <ProjectSettingsModal
        isOpen={showProjectSettingsModal}
        onClose={() => setShowProjectSettingsModal(false)}
        settings={projectSettings}
        onChange={setProjectSettings}
      />

      {/* Video Export Studio */}
      <ExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        projectSettings={projectSettings}
        performanceMode={performanceMode}
        tracks={tracks}
        clips={clips}
        assets={assets}
        timelineDuration={timelineDuration}
      />
    </div>
  );
}

export default App;
