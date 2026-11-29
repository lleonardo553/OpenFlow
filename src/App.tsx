import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ComboAnimationType,
  EffectsSettings,
  HardwareDiagnostics,
  InAnimationType,
  MediaAsset,
  OutAnimationType,
  PerformanceMode,
  PreviewQualityOption,
  ProjectSettings,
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
  createDemoVisualAssets,
  createSynthAudioAsset,
  importMediaFile,
} from './utils/mediaLoader';
import { MediaElementCache } from './engine/renderer';
import { FirstRunModal } from './components/FirstRunModal';
import { HeaderBar } from './components/HeaderBar';
import { DockTab, MediaDock } from './components/MediaDock';
import { PreviewPlayer } from './components/PreviewPlayer';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ProjectSettingsModal } from './components/ProjectSettingsModal';
import { ExportModal } from './components/ExportModal';

interface HistorySnapshot {
  tracks: TimelineTrack[];
  clips: TimelineClip[];
}

function createBaseClip(
  partial: Partial<TimelineClip> & Pick<TimelineClip, 'trackId' | 'name' | 'type' | 'startTime' | 'duration'>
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

  // Project Settings (140p to 4K, 24 to 120 FPS, up to 3 Hours)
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

  // Selection, Playback & Modals
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [highlightedTrackId, setHighlightedTrackId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>('media');
  const [eyedropperActive, setEyedropperActive] = useState(false);

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showProjectSettingsModal, setShowProjectSettingsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Media Caches for Canvas Rendering & Audio Sync
  const mediaCacheRef = useRef<MediaElementCache>({
    videos: new Map(),
    images: new Map(),
  });
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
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
      return prev.slice(0, -1);
    });
  }, [tracks, clips]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-29), { tracks, clips }]);
      setTracks(next.tracks);
      setClips(next.clips);
      return prev.slice(0, -1);
    });
  }, [tracks, clips]);

  // Keep DOM video/image/audio elements synchronized with imported assets
  useEffect(() => {
    const cache = mediaCacheRef.current;
    const audioMap = audioElementsRef.current;

    for (const asset of assets) {
      if (asset.type === 'image' && !cache.images.has(asset.id)) {
        const img = new Image();
        img.src = asset.url;
        cache.images.set(asset.id, img);
      } else if (asset.type === 'video' && !cache.videos.has(asset.id)) {
        const vid = document.createElement('video');
        vid.src = asset.url;
        vid.preload = 'auto';
        vid.playsInline = true;
        vid.crossOrigin = 'anonymous';
        cache.videos.set(asset.id, vid);
      } else if (asset.type === 'audio' && !audioMap.has(asset.id)) {
        const aud = new Audio(asset.url);
        aud.preload = 'auto';
        audioMap.set(asset.id, aud);
      }
    }
  }, [assets]);

  // Load interactive Starter Demo Project on first mount so preview & timeline are immediately rich
  const loadDemoProject = useCallback(() => {
    const visuals = createDemoVisualAssets();
    const beat = createSynthAudioAsset('lofi-beat');
    const demoAssets = [...visuals, beat];

    setAssets((prev) => {
      const nonDemo = prev.filter((a) => !a.isDemo);
      return [...demoAssets, ...nonDemo];
    });

    const bgAsset = visuals[0];
    const chromaAsset = visuals[1];

    const demoTracks: TimelineTrack[] = [
      { id: 'trk_v4', name: 'Legendas & Emojis', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
      { id: 'trk_v3', name: 'Textos & Títulos', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
      { id: 'trk_v2', name: 'Chroma Key Avançado', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 46 },
      { id: 'trk_v1', name: 'Vídeo Principal', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
      { id: 'trk_a1', name: 'Trilha Musical', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 46 },
    ];

    const demoClips: TimelineClip[] = [];

    if (bgAsset) {
      demoClips.push(
        createBaseClip({
          trackId: 'trk_v1',
          name: bgAsset.name,
          type: 'image',
          assetId: bgAsset.id,
          startTime: 0,
          duration: 12,
          animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.7 },
          keyframes: [
            { id: generateId('kf'), time: 0, property: 'scale', value: 100, easing: 'ease-in-out' },
            { id: generateId('kf'), time: 12, property: 'scale', value: 112, easing: 'ease-in-out' },
          ],
        })
      );
    }

    if (chromaAsset) {
      demoClips.push(
        createBaseClip({
          trackId: 'trk_v2',
          name: 'Chroma Key Pro (Fundo Verde)',
          type: 'image',
          assetId: chromaAsset.id,
          startTime: 1,
          duration: 9,
          transform: { ...DEFAULT_TRANSFORM, x: -45, y: 5, scale: 52 },
          chromaKey: {
            enabled: true,
            keyColor: '#00b140',
            similarity: 42,
            smoothness: 18,
            spillReduction: 55,
            edgeChoke: 4,
            invertMask: false,
          },
          animation: {
            inType: 'pop-in',
            inDuration: 0.7,
            outType: 'fade-out',
            outDuration: 0.6,
            comboType: 'float',
            comboIntensity: 0.9,
          },
        })
      );
    }

    // Animated Title
    demoClips.push(
      createBaseClip({
        trackId: 'trk_v3',
        name: 'Título OpenFlow v1.0',
        type: 'text',
        startTime: 0.4,
        duration: 5.5,
        transform: { ...DEFAULT_TRANSFORM, x: 22, y: -15, scale: 100 },
        animation: {
          inType: 'slide-left',
          inDuration: 0.8,
          outType: 'fade-out',
          outDuration: 0.6,
          comboType: 'none',
          comboIntensity: 1,
        },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: 'OPENFLOW v1.0',
          fontSize: 82,
          color: '#00e5ff',
          strokeColor: '#090b14',
          strokeWidth: 8,
        },
      })
    );

    // Animated Emoji
    demoClips.push(
      createBaseClip({
        trackId: 'trk_v4',
        name: 'Emoji Fogo',
        type: 'emoji',
        emoji: '🔥',
        startTime: 1.8,
        duration: 6,
        transform: { ...DEFAULT_TRANSFORM, x: 65, y: -45, scale: 75 },
        animation: {
          inType: 'spin-in',
          inDuration: 0.6,
          outType: 'zoom-out',
          outDuration: 0.5,
          comboType: 'pulse',
          comboIntensity: 1.1,
        },
      })
    );

    // Auto-Caption Samples
    demoClips.push(
      createBaseClip({
        trackId: 'trk_v4',
        name: 'Legenda 1',
        type: 'caption',
        startTime: 0.5,
        duration: 4,
        transform: { ...DEFAULT_TRANSFORM, x: 0, y: 74, scale: 100 },
        animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.25 },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: 'Edite vídeos de 140p até 4K e 120 FPS!',
          fontSize: 44,
          color: '#ffffff',
          strokeColor: '#000000',
          strokeWidth: 4,
          backgroundColor: '#000000',
          backgroundOpacity: 70,
          borderRadius: 14,
        },
      }),
      createBaseClip({
        trackId: 'trk_v4',
        name: 'Legenda 2',
        type: 'caption',
        startTime: 4.8,
        duration: 4.5,
        transform: { ...DEFAULT_TRANSFORM, x: 0, y: 74, scale: 100 },
        animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.25 },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: 'Chroma Key Avançado + até 30 camadas + Keyframes',
          fontSize: 44,
          color: '#facc15',
          strokeColor: '#000000',
          strokeWidth: 4,
          backgroundColor: '#000000',
          backgroundOpacity: 70,
          borderRadius: 14,
        },
      })
    );

    // Real Playable Audio Track
    demoClips.push(
      createBaseClip({
        trackId: 'trk_a1',
        name: beat.name,
        type: 'audio',
        assetId: beat.id,
        startTime: 0,
        duration: beat.duration,
        sourceDuration: beat.duration,
        audio: { ...DEFAULT_AUDIO, volume: 75, fadeIn: 0.5, fadeOut: 1.0 },
      })
    );

    setTracks(demoTracks);
    setClips(demoClips);
    setCurrentTime(2.2);
    setSelectedClipId(demoClips[1]?.id || demoClips[0]?.id || null);
    showToast('Projeto Demo carregado com Chroma Key, Keyframes, Legendas e Áudio WAV!');
  }, [showToast]);

  const demoLoadedRef = useRef(false);
  useEffect(() => {
    if (!demoLoadedRef.current) {
      demoLoadedRef.current = true;
      loadDemoProject();
    }
  }, [loadDemoProject]);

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
          if (playing) {
            if (Math.abs(vid.currentTime - mediaTargetTime) > 0.25) {
              vid.currentTime = Math.min(mediaTargetTime, vid.duration || mediaTargetTime);
            }
            if (vid.paused) vid.play().catch(() => {});
          } else {
            if (!vid.paused) vid.pause();
            if (Math.abs(vid.currentTime - mediaTargetTime) > 0.04) {
              vid.currentTime = Math.min(mediaTargetTime, vid.duration || mediaTargetTime);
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
          if (playing) {
            if (Math.abs(aud.currentTime - mediaTargetTime) > 0.25) {
              aud.currentTime = Math.min(mediaTargetTime, aud.duration || mediaTargetTime);
            }
            if (aud.paused) aud.play().catch(() => {});
          } else {
            if (!aud.paused) aud.pause();
          }
        }
      }
    }

    // Pause inactive media elements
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

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= playStateRef.current.timelineDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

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

  const handleImportFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    showToast(`Importando ${files.length} arquivo(s)...`);
    const loaded: MediaAsset[] = [];
    for (const file of files) {
      try {
        const asset = await importMediaFile(file);
        loaded.push(asset);
      } catch {
        // Skip corrupt files
      }
    }
    if (loaded.length > 0) {
      setAssets((prev) => [...loaded, ...prev]);
      showToast(`${loaded.length} arquivo(s) importado(s) com sucesso!`);
    }
  };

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
      // Prefer main bottom visual track for video, or first available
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

  // Split / Recortar selected clip at current playhead
  const handleSplitAtPlayhead = useCallback(() => {
    if (!selectedClipId) return;
    const clip = clips.find((c) => c.id === selectedClipId);
    if (!clip) return;
    const splitPoint = currentTime;
    if (splitPoint <= clip.startTime + 0.1 || splitPoint >= clip.startTime + clip.duration - 0.1) {
      showToast('Posicione a agulha dentro do clipe selecionado para recortar!');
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
    showToast('Clipe recortado na posição da agulha!');
  }, [selectedClipId, clips, currentTime, pushHistory, showToast]);

  const handleDeleteSelectedClip = useCallback(() => {
    if (!selectedClipId) return;
    pushHistory();
    setClips((prev) => prev.filter((c) => c.id !== selectedClipId));
    setSelectedClipId(null);
    showToast('Clipe removido.');
  }, [selectedClipId, pushHistory, showToast]);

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
    showToast('Clipe duplicado!');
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
    showToast(`Keyframes de Posição & Escala criados em ${localTime.toFixed(2)}s!`);
  }, [selectedClipId, clips, currentTime, pushHistory, showToast]);

  // Add Track (up to 30 layers)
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

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal((v) => !v);
        return;
      }

      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 's' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b')) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelectedClip();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelectedClip();
      } else if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleQuickAddKeyframe();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 1 / projectSettings.fps));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime((t) => Math.min(timelineDuration, t + 1 / projectSettings.fps));
      } else if (e.key === 'Home') {
        setCurrentTime(0);
      } else if (e.key === 'End') {
        setCurrentTime(timelineDuration);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSplitAtPlayhead,
    handleDeleteSelectedClip,
    handleDuplicateSelectedClip,
    handleQuickAddKeyframe,
    handleUndo,
    handleRedo,
    projectSettings.fps,
    timelineDuration,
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
    <div className="w-screen h-screen bg-[#0b0c10] text-zinc-100 flex flex-col overflow-hidden select-none">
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

      {/* Upper 3-Column Studio Area: Media Dock | Live Preview | Inspector */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        <MediaDock
          activeTab={dockTab}
          onChangeTab={setDockTab}
          assets={assets}
          onImportFiles={handleImportFiles}
          onRemoveAsset={(id) => setAssets((prev) => prev.filter((a) => a.id !== id))}
          onAddAssetToTimeline={handleAddAssetToTimeline}
          onLoadDemoProject={loadDemoProject}
          onAddSynthAsset={(asset, addNow) => {
            setAssets((prev) => [asset, ...prev]);
            if (addNow) handleAddAssetToTimeline(asset);
          }}
          onAddTextClip={handleAddTextClip}
          onAddEmojiClip={handleAddEmojiClip}
          onApplyEffectPreset={handleApplyEffectPreset}
          onGenerateAutoCaptions={handleGenerateAutoCaptions}
          selectedClip={selectedClip}
          onUpdateClipAnimation={handleUpdateClipAnimation}
          currentTime={currentTime}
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

      {/* Bottom Multi-Track Timeline (up to 30 layers) */}
      <TimelinePanel
        tracks={tracks}
        clips={clips}
        assets={assets}
        currentTime={currentTime}
        duration={timelineDuration}
        selectedClipId={selectedClipId}
        highlightedTrackId={highlightedTrackId}
        onSelectClip={setSelectedClipId}
        onSeek={(t) => setCurrentTime(Math.max(0, Math.min(MAX_EXPORT_DURATION_SECONDS, t)))}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        onDeleteSelectedClip={handleDeleteSelectedClip}
        onDuplicateSelectedClip={handleDuplicateSelectedClip}
        onQuickAddKeyframe={handleQuickAddKeyframe}
        onAddTrack={handleAddTrack}
        onUpdateTrack={handleUpdateTrack}
        onDeleteTrack={handleDeleteTrack}
        onMoveTrack={handleMoveTrack}
        onUpdateClip={handleUpdateClip}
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
        onAddAssetToTimeline={handleAddAssetToTimeline}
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

      {/* Video Export Studio (140p to 4K, up to 120 FPS, up to 3 hours) */}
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
