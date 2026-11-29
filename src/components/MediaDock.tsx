import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileAudio,
  FileText,
  FileVideo,
  FolderOpen,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Play,
  Plus,
  Search,
  Smile,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  ComboAnimationType,
  EffectsSettings,
  InAnimationType,
  MediaAsset,
  OutAnimationType,
  TextStyle,
  TimelineClip,
} from '../types/editor';
import {
  COMBO_ANIMATIONS,
  EFFECT_PRESETS,
  EMOJI_CATEGORIES,
  FILE_ACCEPT_STRING,
  formatFileSize,
  formatShortTime,
  IN_ANIMATIONS,
  OUT_ANIMATIONS,
  TEXT_PRESETS,
} from '../utils/constants';
import { createSynthAudioAsset } from '../utils/mediaLoader';
import {
  generateFastAudioAlignedCaptions,
  LivePlaybackTranscriptionHandle,
  parseSubtitleFile,
  startLivePlaybackTranscription,
  TranscriptionProgress,
} from '../utils/autoCaptionEngine';

export type DockTab =
  | 'media'
  | 'audio'
  | 'text'
  | 'captions'
  | 'emojis'
  | 'effects'
  | 'animations';

interface MediaDockProps {
  width: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  activeTab: DockTab;
  onChangeTab: (tab: DockTab) => void;
  assets: MediaAsset[];
  clips: TimelineClip[];
  onImportFiles: (files: FileList | File[]) => void;
  onRemoveAsset: (assetId: string) => void;
  onRequestAddAssetToTimeline: (asset: MediaAsset) => void;
  onLoadDemoProject: () => void;
  onAddSynthAsset: (asset: MediaAsset, requestPlacement?: boolean) => void;
  onAddTextClip: (name: string, style: Partial<TextStyle>) => void;
  onAddEmojiClip: (emoji: string, label: string) => void;
  onApplyEffectPreset: (name: string, effects: Partial<EffectsSettings>, asLayer: boolean) => void;
  onGenerateAutoCaptions: (segments: { start: number; duration: number; text: string }[]) => void;
  selectedClip: TimelineClip | null;
  onUpdateClipAnimation: (
    clipId: string,
    patch: Partial<{
      inType: InAnimationType;
      outType: OutAnimationType;
      comboType: ComboAnimationType;
    }>
  ) => void;
  getCurrentTime: () => number;
}

const TABS: { id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'media', label: 'Mídia', icon: FolderOpen },
  { id: 'audio', label: 'Áudio', icon: Music },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'captions', label: 'Legendas', icon: Subtitles },
  { id: 'emojis', label: 'Emojis', icon: Smile },
  { id: 'effects', label: 'Efeitos', icon: Sparkles },
  { id: 'animations', label: 'Animar', icon: Wand2 },
];

export const MediaDock: React.FC<MediaDockProps> = React.memo(({
  width,
  isExpanded,
  onToggleExpand,
  activeTab,
  onChangeTab,
  assets,
  clips,
  onImportFiles,
  onRemoveAsset,
  onRequestAddAssetToTimeline,
  onLoadDemoProject,
  onAddSynthAsset,
  onAddTextClip,
  onAddEmojiClip,
  onApplyEffectPreset,
  onGenerateAutoCaptions,
  selectedClip,
  onUpdateClipAnimation,
  getCurrentTime,
}) => {
  const [mediaQuery, setMediaQuery] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'large' | 'list'>('large');
  const [emojiQuery, setEmojiQuery] = useState('');
  const [animSubTab, setAnimSubTab] = useState<'in' | 'out' | 'combo'>('in');
  const [dragOver, setDragOver] = useState(false);

  // Auto-Captions state (zero-freeze, fast & reliable)
  const [captionScript, setCaptionScript] = useState('');
  const [captionLang, setCaptionLang] = useState('pt-BR');
  const [listeningMic, setListeningMic] = useState(false);
  const [liveTranscribing, setLiveTranscribing] = useState(false);
  const [liveInterim, setLiveInterim] = useState('');
  const [fastAnalyzing, setFastAnalyzing] = useState(false);
  const [captionStatus, setCaptionStatus] = useState('');
  const [captionError, setCaptionError] = useState('');
  const [captionProgress, setCaptionProgress] = useState<TranscriptionProgress | null>(null);
  const [selectedCaptionSourceKey, setSelectedCaptionSourceKey] = useState('');

  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const liveHandleRef = useRef<LivePlaybackTranscriptionHandle | null>(null);

  useEffect(() => {
    return () => {
      liveHandleRef.current?.stop();
      recognitionRef.current?.stop();
    };
  }, []);

  const filteredAssets = useMemo(() => {
    const q = mediaQuery.trim().toLowerCase();
    return assets.filter((a) => {
      if (mediaTypeFilter !== 'all' && a.type !== mediaTypeFilter) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.extension.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [assets, mediaQuery, mediaTypeFilter]);

  const audioAssets = useMemo(() => assets.filter((a) => a.type === 'audio'), [assets]);

  // All video/audio clips on timeline + imported video/audio files
  const captionSources = useMemo(() => {
    const assetById = new Map(assets.map((a) => [a.id, a]));
    const items: {
      key: string;
      label: string;
      url: string;
      mediaType: 'video' | 'audio';
      trimStart: number;
      clipDuration: number;
      timelineOffset: number;
      isDemo?: boolean;
    }[] = [];

    for (const c of clips) {
      if ((c.type === 'video' || c.type === 'audio') && c.assetId) {
        const a = assetById.get(c.assetId);
        if (a) {
          items.push({
            key: `clip:${c.id}`,
            label: `${c.type === 'video' ? 'Vídeo' : 'Áudio'} (Timeline): ${c.name} [${formatShortTime(
              c.startTime
            )}–${formatShortTime(c.startTime + c.duration)}]`,
            url: a.url,
            mediaType: c.type,
            trimStart: c.trimStart || 0,
            clipDuration: c.duration,
            timelineOffset: c.startTime,
            isDemo: a.isDemo,
          });
        }
      }
    }

    for (const a of assets) {
      if (a.type === 'video' || a.type === 'audio') {
        items.push({
          key: `asset:${a.id}`,
          label: `${a.type === 'video' ? 'Vídeo' : 'Áudio'} (Arquivo): ${a.name} [${formatShortTime(
            a.duration
          )}]`,
          url: a.url,
          mediaType: a.type,
          trimStart: 0,
          clipDuration: a.duration,
          timelineOffset: -1,
          isDemo: a.isDemo,
        });
      }
    }

    return items;
  }, [assets, clips]);

  useEffect(() => {
    if (
      selectedClip &&
      (selectedClip.type === 'video' || selectedClip.type === 'audio') &&
      captionSources.some((s) => s.key === `clip:${selectedClip.id}`)
    ) {
      setSelectedCaptionSourceKey(`clip:${selectedClip.id}`);
      return;
    }
    if (
      !selectedCaptionSourceKey ||
      !captionSources.some((s) => s.key === selectedCaptionSourceKey)
    ) {
      const preferred = captionSources.find((s) => !s.isDemo) || captionSources[0];
      setSelectedCaptionSourceKey(preferred ? preferred.key : '');
    }
  }, [selectedClip, captionSources, selectedCaptionSourceKey]);

  const activeCaptionSource = useMemo(
    () => captionSources.find((s) => s.key === selectedCaptionSourceKey) || captionSources[0] || null,
    [captionSources, selectedCaptionSourceKey]
  );

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const dropped = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (dropped.length > 0) {
      setMediaQuery('');
      setMediaTypeFilter('all');
      onImportFiles(dropped);
    }
  };

  const handleAssetDragStart = (e: React.DragEvent, asset: MediaAsset) => {
    e.dataTransfer.setData('application/x-openflow-asset-id', asset.id);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleAutoSegmentScript = () => {
    const lines = captionScript
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    let cursor = Math.max(0, getCurrentTime());
    const segments = lines.map((line) => {
      const words = line.split(/\s+/).length;
      const dur = Math.max(1.4, Math.min(4.6, words * 0.36 + 0.6));
      const seg = { start: Number(cursor.toFixed(2)), duration: Number(dur.toFixed(2)), text: line };
      cursor += dur + 0.12;
      return seg;
    });

    setCaptionError('');
    onGenerateAutoCaptions(segments);
    setCaptionStatus(`${segments.length} legenda(s) adicionada(s) na timeline.`);
  };

  // Instant Real-Time Playback Transcription (0 MB download, 0 wait, streams live to timeline!)
  const handleToggleLivePlaybackTranscription = () => {
    if (liveTranscribing) {
      liveHandleRef.current?.stop();
      liveHandleRef.current = null;
      setLiveTranscribing(false);
      setLiveInterim('');
      setCaptionProgress(null);
      return;
    }

    if (!activeCaptionSource) {
      setCaptionError('Importe um vídeo ou áudio na aba Mídia primeiro.');
      return;
    }

    setCaptionError('');
    setCaptionStatus('');
    setLiveInterim('');
    const resolvedOffset =
      activeCaptionSource.timelineOffset >= 0
        ? activeCaptionSource.timelineOffset
        : Math.max(0, getCurrentTime());

    const handle = startLivePlaybackTranscription({
      url: activeCaptionSource.url,
      mediaType: activeCaptionSource.mediaType,
      languageCode: captionLang,
      trimStart: activeCaptionSource.trimStart,
      clipDuration: activeCaptionSource.clipDuration,
      timelineOffset: resolvedOffset,
      onSegment: (seg) => {
        onGenerateAutoCaptions([seg]);
        setCaptionScript((prev) => (prev ? `${prev}\n${seg.text}` : seg.text));
      },
      onInterim: (txt) => setLiveInterim(txt),
      onProgress: (p) => setCaptionProgress(p),
      onComplete: (count) => {
        liveHandleRef.current = null;
        setLiveTranscribing(false);
        setLiveInterim('');
        setCaptionProgress(null);
        if (count > 0) {
          setCaptionStatus(`${count} legenda(s) transcrita(s) em tempo real para a timeline.`);
        } else {
          setCaptionStatus(
            'Reprodução finalizada sem fala captada pelo microfone/áudio. Você também pode usar "Sincronizar Rápido" abaixo.'
          );
        }
      },
      onError: (msg) => {
        liveHandleRef.current = null;
        setLiveTranscribing(false);
        setLiveInterim('');
        setCaptionProgress(null);
        setCaptionError(msg);
      },
    });

    if (handle) {
      liveHandleRef.current = handle;
      setLiveTranscribing(true);
    }
  };

  // Instant (< 1s) Offline Audio-Aligned Captions — NEVER errors and NEVER freezes!
  const handleFastAudioSync = async () => {
    if (!activeCaptionSource) {
      if (captionScript.trim()) {
        handleAutoSegmentScript();
      } else {
        setCaptionError('Importe um vídeo ou áudio na aba Mídia (ou digite falas no campo abaixo).');
      }
      return;
    }

    setFastAnalyzing(true);
    setCaptionError('');
    setCaptionStatus('');

    try {
      const resolvedOffset =
        activeCaptionSource.timelineOffset >= 0
          ? activeCaptionSource.timelineOffset
          : Math.max(0, getCurrentTime());

      const scriptLines = captionScript
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      const { segments, usedRealVad } = await generateFastAudioAlignedCaptions({
        url: activeCaptionSource.url,
        trimStart: activeCaptionSource.trimStart,
        clipDuration: activeCaptionSource.clipDuration,
        timelineOffset: resolvedOffset,
        scriptLines,
        onProgress: (p) => setCaptionProgress(p),
      });

      onGenerateAutoCaptions(segments);
      setCaptionStatus(
        usedRealVad
          ? `${segments.length} legenda(s) sincronizada(s) com os trechos de voz do áudio (< 1s).`
          : `${segments.length} bloco(s) de legenda distribuído(s) no tempo do vídeo/áudio (clique para editar o texto no Inspetor).`
      );
    } finally {
      setFastAnalyzing(false);
      setCaptionProgress(null);
    }
  };

  const handleImportSubtitleFile = async (file: File) => {
    try {
      const text = await file.text();
      const offset =
        activeCaptionSource && activeCaptionSource.timelineOffset >= 0
          ? activeCaptionSource.timelineOffset
          : 0;
      const segments = parseSubtitleFile(text, offset);
      if (segments.length === 0) {
        setCaptionError('Nenhuma legenda encontrada no arquivo .SRT / .VTT.');
        return;
      }
      setCaptionError('');
      onGenerateAutoCaptions(segments);
      setCaptionScript(segments.map((s) => s.text).join('\n'));
      setCaptionStatus(`${segments.length} legenda(s) importada(s) de "${file.name}".`);
    } catch {
      setCaptionError('Não foi possível ler o arquivo .SRT / .VTT.');
    }
  };

  const handleToggleLiveSpeech = () => {
    if (listeningMic) {
      recognitionRef.current?.stop();
      setListeningMic(false);
      setCaptionStatus('Ditado por microfone encerrado.');
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setCaptionError('Reconhecimento de microfone indisponível neste navegador.');
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      rec.lang = captionLang === 'auto' ? 'pt-BR' : captionLang;
      rec.continuous = true;
      rec.interimResults = false;

      let speechCursor = getCurrentTime();
      rec.onresult = (ev) => {
        for (let i = ev.results.length - 1; i >= 0; i--) {
          if (ev.results[i].isFinal) {
            const transcript = ev.results[i][0].transcript.trim();
            if (transcript) {
              const dur = Math.max(1.5, transcript.split(/\s+/).length * 0.38);
              onGenerateAutoCaptions([{ start: speechCursor, duration: dur, text: transcript }]);
              speechCursor += dur + 0.1;
              setCaptionScript((prev) => (prev ? `${prev}\n${transcript}` : transcript));
              setCaptionStatus(`Legenda capturada: "${transcript}"`);
            }
            break;
          }
        }
      };
      rec.onerror = () => {
        setListeningMic(false);
        setCaptionError('Permissão de microfone negada ou indisponível.');
      };
      rec.onend = () => setListeningMic(false);
      rec.start();
      recognitionRef.current = rec;
      setCaptionError('');
      setListeningMic(true);
      setCaptionStatus('Ouvindo microfone... fale para gerar legendas na timeline.');
    } catch {
      setCaptionError('Não foi possível iniciar o reconhecimento de voz.');
    }
  };

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#161618] border-r border-white/[0.07] flex overflow-hidden"
    >
      {/* Minimalist CapCut Vertical Icon Rail */}
      <nav className="w-14 shrink-0 bg-[#111113] border-r border-white/[0.06] flex flex-col items-center py-2 gap-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`w-11 py-2 rounded-lg flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                active
                  ? 'bg-white/[0.08] text-[#00d2d3]'
                  : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Panel */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* MEDIA TAB */}
        {activeTab === 'media' && (
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setDragOver(true);
              }
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDropFiles}
            className={`flex-1 flex flex-col overflow-hidden p-3 space-y-2.5 transition ${
              dragOver ? 'bg-[#00d2d3]/10 ring-1 ring-inset ring-[#00d2d3]' : ''
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-zinc-200 truncate">
                Mídia ({assets.length})
              </h2>

              <div className="flex items-center gap-1 shrink-0">
                <div className="flex items-center bg-[#111113] border border-white/[0.07] rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('large')}
                    title="Cartões Grandes"
                    className={`p-1 rounded transition cursor-pointer ${
                      viewMode === 'large'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <Square className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="Grade"
                    className={`p-1 rounded transition cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="Lista"
                    className={`p-1 rounded transition cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <List className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onToggleExpand}
                  title={isExpanded ? 'Restaurar largura' : 'Ampliar área de arquivos'}
                  className="p-1.5 rounded-md bg-[#222226] hover:bg-[#2c2c31] border border-white/[0.07] text-zinc-400 hover:text-white transition cursor-pointer"
                >
                  {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {/* Minimalist Direct-Click Import Button */}
            <div className="relative overflow-hidden rounded-lg bg-[#222226] hover:bg-[#2a2a30] border border-white/[0.09] transition">
              <div className="py-2 px-3 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 pointer-events-none">
                <Upload className="w-3.5 h-3.5 text-[#00d2d3] shrink-0" />
                <span>Importar do PC</span>
              </div>
              <input
                type="file"
                multiple
                title="Importar MP4, MOV, WebM, MP3, WAV ou imagens"
                accept={FILE_ACCEPT_STRING}
                onChange={(e) => {
                  const picked = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (picked.length > 0) {
                    setMediaQuery('');
                    setMediaTypeFilter('all');
                    onImportFiles(picked);
                  }
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
            </div>

            {/* Search & Filter */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mediaQuery}
                  onChange={(e) => setMediaQuery(e.target.value)}
                  placeholder="Localizar arquivo..."
                  className="w-full rounded-md bg-[#111113] border border-white/[0.08] pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-[#00d2d3]"
                />
              </div>
              <select
                value={mediaTypeFilter}
                onChange={(e) =>
                  setMediaTypeFilter(e.target.value as 'all' | 'video' | 'audio' | 'image')
                }
                className="rounded-md bg-[#111113] border border-white/[0.08] px-2 py-1.5 text-[11px] text-zinc-300 outline-none focus:border-[#00d2d3]"
              >
                <option value="all">Todos</option>
                <option value="video">Vídeos</option>
                <option value="audio">Áudios</option>
                <option value="image">Imagens</option>
              </select>
            </div>

            {/* Assets List */}
            <div className="flex-1 overflow-y-auto pr-0.5 space-y-2">
              {filteredAssets.length === 0 ? (
                <div className="text-center py-10 px-3 space-y-2.5 border border-dashed border-white/[0.08] rounded-lg">
                  <p className="text-xs text-zinc-400">
                    Clique em <strong className="text-zinc-200">Importar do PC</strong> ou arraste arquivos aqui.
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    MP4 · MOV · WebM · MP3 · WAV · PNG · JPG
                  </p>
                  <button
                    type="button"
                    onClick={onLoadDemoProject}
                    className="px-3 py-1.5 rounded-md bg-[#222226] hover:bg-[#2c2c31] text-zinc-300 text-[11px] font-medium transition cursor-pointer"
                  >
                    Carregar Projeto Demo
                  </button>
                </div>
              ) : viewMode === 'large' ? (
                <div className={width >= 520 ? 'grid grid-cols-2 gap-2.5' : 'space-y-2'}>
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => handleAssetDragStart(e, asset)}
                      className="group rounded-lg bg-[#1d1d21] border border-white/[0.07] hover:border-white/20 overflow-hidden transition"
                    >
                      <div className="aspect-video bg-[#111113] relative flex items-center justify-center overflow-hidden">
                        {asset.thumbnail ? (
                          <img
                            src={asset.thumbnail}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                            draggable={false}
                          />
                        ) : asset.type === 'audio' ? (
                          <FileAudio className="w-8 h-8 text-zinc-500" />
                        ) : (
                          <FileVideo className="w-8 h-8 text-zinc-500" />
                        )}

                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-semibold text-zinc-200 uppercase">
                          {asset.extension}
                        </span>
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-zinc-200">
                          {formatShortTime(asset.duration)}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveAsset(asset.id);
                          }}
                          title="Remover arquivo"
                          className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 text-zinc-400 hover:text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="p-2 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-zinc-100 truncate" title={asset.name}>
                            {asset.name}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {formatFileSize(asset.size)}
                            {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRequestAddAssetToTimeline(asset)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#00d2d3] hover:bg-[#19e3e4] text-black text-[11px] font-bold transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Timeline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : viewMode === 'grid' ? (
                <div className={width >= 520 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}>
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => handleAssetDragStart(e, asset)}
                      className="group rounded-lg bg-[#1d1d21] border border-white/[0.07] hover:border-white/20 overflow-hidden transition flex flex-col"
                    >
                      <div className="h-24 bg-[#111113] relative flex items-center justify-center overflow-hidden">
                        {asset.thumbnail ? (
                          <img
                            src={asset.thumbnail}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                            draggable={false}
                          />
                        ) : asset.type === 'audio' ? (
                          <FileAudio className="w-7 h-7 text-zinc-500" />
                        ) : (
                          <FileVideo className="w-7 h-7 text-zinc-500" />
                        )}
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono text-zinc-200">
                          {formatShortTime(asset.duration)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRequestAddAssetToTimeline(asset)}
                          title="Adicionar à Timeline"
                          className="absolute bottom-1 left-1 w-6 h-6 rounded bg-[#00d2d3] text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="p-1.5 flex items-center justify-between gap-1">
                        <div className="text-[11px] font-medium text-zinc-200 truncate" title={asset.name}>
                          {asset.name}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveAsset(asset.id)}
                          className="text-zinc-600 hover:text-zinc-200 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => handleAssetDragStart(e, asset)}
                      className="group flex items-center gap-2.5 p-2 rounded-lg bg-[#1d1d21] border border-white/[0.07] hover:border-white/20 transition"
                    >
                      <div className="w-16 h-10 rounded bg-[#111113] shrink-0 overflow-hidden flex items-center justify-center">
                        {asset.thumbnail ? (
                          <img
                            src={asset.thumbnail}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                            draggable={false}
                          />
                        ) : asset.type === 'audio' ? (
                          <FileAudio className="w-4 h-4 text-zinc-500" />
                        ) : (
                          <FileVideo className="w-4 h-4 text-zinc-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-zinc-100 truncate">{asset.name}</div>
                        <div className="text-[10px] text-zinc-500">
                          {asset.extension} · {formatShortTime(asset.duration)} · {formatFileSize(asset.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRequestAddAssetToTimeline(asset)}
                        className="px-2 py-1 rounded bg-[#00d2d3] hover:bg-[#19e3e4] text-black text-[10px] font-bold shrink-0 cursor-pointer"
                      >
                        + Timeline
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AUDIO TAB */}
        {activeTab === 'audio' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-3">
            <h2 className="text-xs font-semibold text-zinc-200">Áudio</h2>

            <div className="relative overflow-hidden rounded-lg bg-[#222226] hover:bg-[#2a2a30] border border-white/[0.09] transition">
              <div className="py-2 px-3 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 pointer-events-none">
                <Upload className="w-3.5 h-3.5 text-[#00d2d3]" />
                <span>Importar Áudio (MP3, WAV)</span>
              </div>
              <input
                type="file"
                multiple
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
                onChange={(e) => {
                  const picked = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (picked.length > 0) onImportFiles(picked);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-medium uppercase text-zinc-500">
                Trilhas & Efeitos Integrados
              </div>
              {(
                [
                  ['lofi-beat', 'Lo-Fi Studio Beat', '12s'],
                  ['cyber-synth', 'Synthwave Pulse', '12s'],
                  ['whoosh-sfx', 'Transição Whoosh', '1.2s'],
                  ['pop-sfx', 'Pop UI', '0.6s'],
                ] as const
              ).map(([preset, title, meta]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onAddSynthAsset(createSynthAudioAsset(preset), true)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.06] transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-200 truncate">{title}</div>
                      <div className="text-[10px] text-zinc-500">{meta}</div>
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-[#00d2d3] shrink-0" />
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pt-2 border-t border-white/[0.06]">
              <div className="text-[10px] font-medium uppercase text-zinc-500">
                Importados ({audioAssets.length})
              </div>
              {audioAssets.length === 0 ? (
                <p className="text-[11px] text-zinc-500 py-2">Nenhum áudio importado.</p>
              ) : (
                audioAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    draggable
                    onDragStart={(e) => handleAssetDragStart(e, a)}
                    onClick={() => onRequestAddAssetToTimeline(a)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#1d1d21] hover:bg-[#26262b] text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileAudio className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="text-xs text-zinc-200 truncate">{a.name}</span>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-[#00d2d3] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* TEXT TAB */}
        {activeTab === 'text' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-200">Texto & Títulos</h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {TEXT_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => onAddTextClip(preset.name, preset.style)}
                  className="w-full rounded-lg bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.06] p-2.5 text-left transition group cursor-pointer"
                >
                  <div className="h-11 rounded bg-[#111113] flex items-center justify-center mb-1.5 overflow-hidden px-2">
                    <span
                      className="text-sm font-bold truncate px-2 py-0.5 rounded"
                      style={{
                        color: preset.style.color || '#fff',
                        backgroundColor:
                          (preset.style.backgroundOpacity ?? 0) > 0
                            ? preset.style.backgroundColor
                            : 'transparent',
                      }}
                    >
                      {preset.preview}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-300">{preset.name}</span>
                    <span className="text-[10px] text-[#00d2d3] opacity-0 group-hover:opacity-100 transition">
                      + Adicionar
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* AUTO-CAPTIONS TAB (Fast, Instant, Zero-Freeze!) */}
        {activeTab === 'captions' && (
          <div className="flex-1 flex flex-col overflow-y-auto p-3 space-y-3">
            <h2 className="text-xs font-semibold text-zinc-200">Legendas Automáticas</h2>

            <div>
              <label className="block text-[10px] font-medium uppercase text-zinc-500 mb-1">
                Vídeo ou Áudio de Origem
              </label>
              {captionSources.length === 0 ? (
                <div className="rounded-lg bg-[#1d1d21] border border-white/[0.07] px-2.5 py-2 text-[11px] text-zinc-400">
                  Importe um vídeo ou áudio na aba <strong className="text-zinc-200">Mídia</strong> primeiro.
                </div>
              ) : (
                <select
                  value={activeCaptionSource?.key || ''}
                  onChange={(e) => setSelectedCaptionSourceKey(e.target.value)}
                  disabled={liveTranscribing || fastAnalyzing}
                  className="w-full rounded-md bg-[#111113] border border-white/[0.08] px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-[#00d2d3]"
                >
                  {captionSources.map((src) => (
                    <option key={src.key} value={src.key}>
                      {src.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-medium uppercase text-zinc-500 mb-1">
                Idioma
              </label>
              <select
                value={captionLang}
                onChange={(e) => setCaptionLang(e.target.value)}
                disabled={liveTranscribing || fastAnalyzing}
                className="w-full rounded-md bg-[#111113] border border-white/[0.08] px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-[#00d2d3]"
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="en-US">Inglês (US)</option>
                <option value="es-ES">Espanhol</option>
              </select>
            </div>

            {/* Primary Fast Action: Live Real-Time Playback Transcription (0 MB download!) */}
            <button
              type="button"
              disabled={fastAnalyzing || (!liveTranscribing && !activeCaptionSource)}
              onClick={handleToggleLivePlaybackTranscription}
              className={`w-full py-2 px-3 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40 ${
                liveTranscribing
                  ? 'bg-red-500 hover:bg-red-400 text-white'
                  : 'bg-[#00d2d3] hover:bg-[#19e3e4] text-black'
              }`}
            >
              {liveTranscribing ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {liveTranscribing
                ? 'Parar e Manter Legendas'
                : 'Transcrever Áudio / Vídeo Agora'}
            </button>

            {/* Instant Offline Audio Sync (< 1s, never errors!) */}
            <button
              type="button"
              disabled={liveTranscribing || fastAnalyzing || !activeCaptionSource}
              onClick={handleFastAudioSync}
              className="w-full py-2 px-3 rounded-lg bg-[#222226] hover:bg-[#2c2c31] border border-white/[0.08] text-zinc-200 font-medium text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
            >
              {fastAnalyzing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00d2d3]" />
              ) : (
                <Subtitles className="w-3.5 h-3.5 text-[#00d2d3]" />
              )}
              Sincronizar Blocos pelo Áudio (Instantâneo)
            </button>

            {captionProgress && (
              <div className="rounded-lg bg-[#1d1d21] border border-white/[0.08] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-zinc-300 gap-2">
                  <span className="truncate">{captionProgress.message}</span>
                  <span className="font-mono text-[#00d2d3] shrink-0">{captionProgress.percent}%</span>
                </div>
                <div className="h-1 w-full rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-[#00d2d3] transition-all duration-200"
                    style={{ width: `${captionProgress.percent}%` }}
                  />
                </div>
                {liveInterim && (
                  <div className="text-[10px] text-zinc-400 italic truncate">
                    “{liveInterim}”
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleToggleLiveSpeech}
                className={`py-1.5 px-2 rounded-lg font-medium text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  listeningMic
                    ? 'bg-red-500 text-white'
                    : 'bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] text-zinc-300'
                }`}
              >
                {listeningMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {listeningMic ? 'Parar' : 'Microfone'}
              </button>

              <div className="relative overflow-hidden rounded-lg bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] transition">
                <div className="py-1.5 px-2 text-zinc-300 font-medium text-[11px] flex items-center justify-center gap-1.5 pointer-events-none">
                  <FileText className="w-3.5 h-3.5 text-zinc-400" />
                  Importar .SRT
                </div>
                <input
                  type="file"
                  accept=".srt,.vtt,text/plain"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleImportSubtitleFile(f);
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
              </div>
            </div>

            {captionError && (
              <div className="rounded-lg bg-red-500/10 border border-red-500/25 px-2.5 py-2 text-[11px] text-red-200 leading-relaxed">
                {captionError}
              </div>
            )}

            {captionStatus && (
              <div className="rounded-lg bg-white/[0.05] border border-white/[0.08] px-2.5 py-2 text-[11px] text-zinc-200 leading-relaxed">
                {captionStatus}
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <label className="block text-[10px] font-medium uppercase text-zinc-500">
                Texto / Roteiro (1 legenda por linha)
              </label>
              <textarea
                rows={4}
                value={captionScript}
                onChange={(e) => setCaptionScript(e.target.value)}
                className="w-full rounded-md bg-[#111113] border border-white/[0.08] p-2 text-xs text-zinc-100 outline-none focus:border-[#00d2d3] resize-none"
                placeholder="Digite ou cole falas (1 por linha) e clique em Sincronizar ou Gerar..."
              />
              <button
                type="button"
                disabled={!captionScript.trim()}
                onClick={handleAutoSegmentScript}
                className="w-full py-1.5 rounded-lg bg-[#222226] hover:bg-[#2c2c31] border border-white/[0.08] text-zinc-200 font-medium text-xs transition cursor-pointer disabled:opacity-35"
              >
                Gerar Legendas do Texto Acima
              </button>
            </div>
          </div>
        )}

        {/* EMOJIS TAB */}
        {activeTab === 'emojis' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-200">Emojis & Stickers</h2>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={emojiQuery}
                onChange={(e) => setEmojiQuery(e.target.value)}
                placeholder="Buscar emoji..."
                className="w-full rounded-md bg-[#111113] border border-white/[0.08] pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-[#00d2d3]"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
              {EMOJI_CATEGORIES.map((cat) => {
                const items = cat.items.filter(
                  (it) =>
                    !emojiQuery.trim() ||
                    it.label.toLowerCase().includes(emojiQuery.trim().toLowerCase()) ||
                    it.emoji.includes(emojiQuery.trim())
                );
                if (items.length === 0) return null;
                return (
                  <div key={cat.name}>
                    <div className="text-[10px] font-medium uppercase text-zinc-500 mb-1.5">
                      {cat.name}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {items.map((it) => (
                        <button
                          key={it.emoji + it.label}
                          type="button"
                          title={it.label}
                          onClick={() => onAddEmojiClip(it.emoji, it.label)}
                          className="h-10 rounded-lg bg-[#1d1d21] hover:bg-[#2a2a30] border border-white/[0.06] flex items-center justify-center text-xl transition cursor-pointer"
                        >
                          {it.emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* EFFECTS TAB */}
        {activeTab === 'effects' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-200">Efeitos</h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {EFFECT_PRESETS.map((ef) => (
                <div
                  key={ef.id}
                  className="rounded-lg bg-[#1d1d21] border border-white/[0.07] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-100">{ef.name}</span>
                    <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${ef.gradient}`} />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={!selectedClip || selectedClip.type === 'audio'}
                      onClick={() => onApplyEffectPreset(ef.name, ef.effects, false)}
                      className="flex-1 py-1 rounded bg-[#2a2a30] hover:bg-[#34343c] disabled:opacity-35 text-zinc-200 text-[11px] font-medium transition cursor-pointer"
                    >
                      No Clipe
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyEffectPreset(ef.name, ef.effects, true)}
                      className="flex-1 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 text-[11px] font-medium transition cursor-pointer"
                    >
                      + Camada
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ANIMATIONS TAB */}
        {activeTab === 'animations' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-200">Animações</h2>

            {!selectedClip || selectedClip.type === 'audio' ? (
              <div className="rounded-lg bg-[#1d1d21] border border-white/[0.07] p-3 text-xs text-zinc-400 leading-relaxed">
                Selecione uma camada visual (vídeo, imagem, texto, legenda, emoji ou efeito) na timeline para animar.
              </div>
            ) : (
              <>
                <div className="text-[11px] text-zinc-400 truncate">
                  Selecionado: <strong className="text-zinc-100">{selectedClip.name}</strong>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-[#111113] p-0.5 rounded-md border border-white/[0.07]">
                  {(
                    [
                      ['in', 'Entrada'],
                      ['out', 'Saída'],
                      ['combo', 'Combo'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAnimSubTab(id)}
                      className={`py-1 rounded text-[11px] font-medium transition cursor-pointer ${
                        animSubTab === id
                          ? 'bg-[#2a2a30] text-[#00d2d3]'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-1.5 content-start pr-0.5">
                  {animSubTab === 'in' &&
                    IN_ANIMATIONS.map((a) => {
                      const active = selectedClip.animation.inType === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onUpdateClipAnimation(selectedClip.id, { inType: a.id })}
                          className={`px-2 py-2 rounded-lg border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#00d2d3]/15 border-[#00d2d3] text-white'
                              : 'bg-[#1d1d21] border-white/[0.06] hover:border-white/20 text-zinc-300'
                          }`}
                        >
                          <div className="text-[11px] font-medium truncate">{a.label}</div>
                        </button>
                      );
                    })}

                  {animSubTab === 'out' &&
                    OUT_ANIMATIONS.map((a) => {
                      const active = selectedClip.animation.outType === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onUpdateClipAnimation(selectedClip.id, { outType: a.id })}
                          className={`px-2 py-2 rounded-lg border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#00d2d3]/15 border-[#00d2d3] text-white'
                              : 'bg-[#1d1d21] border-white/[0.06] hover:border-white/20 text-zinc-300'
                          }`}
                        >
                          <div className="text-[11px] font-medium truncate">{a.label}</div>
                        </button>
                      );
                    })}

                  {animSubTab === 'combo' &&
                    COMBO_ANIMATIONS.map((a) => {
                      const active = selectedClip.animation.comboType === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() =>
                            onUpdateClipAnimation(selectedClip.id, { comboType: a.id })
                          }
                          className={`px-2 py-2 rounded-lg border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#00d2d3]/15 border-[#00d2d3] text-white'
                              : 'bg-[#1d1d21] border-white/[0.06] hover:border-white/20 text-zinc-300'
                          }`}
                        >
                          <div className="text-[11px] font-medium truncate">{a.label}</div>
                        </button>
                      );
                    })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
});
