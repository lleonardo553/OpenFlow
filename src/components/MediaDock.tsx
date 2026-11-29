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
  cancelActiveTranscription,
  detectRealSpeechIntervalsFromAudio,
  parseSubtitleFile,
  transcribeMediaWithWhisperAI,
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
  currentTime: number;
}

const TABS: { id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'media', label: 'Mídia', icon: FolderOpen },
  { id: 'audio', label: 'Áudio', icon: Music },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'captions', label: 'Legendas', icon: Subtitles },
  { id: 'emojis', label: 'Emojis', icon: Smile },
  { id: 'effects', label: 'Efeitos', icon: Sparkles },
  { id: 'animations', label: 'Animações', icon: Wand2 },
];

export const MediaDock: React.FC<MediaDockProps> = ({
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
  currentTime,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mediaQuery, setMediaQuery] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'large' | 'list'>('large');
  const [emojiQuery, setEmojiQuery] = useState('');
  const [animSubTab, setAnimSubTab] = useState<'in' | 'out' | 'combo'>('in');
  const [dragOver, setDragOver] = useState(false);

  // Auto-Captions state
  const [captionScript, setCaptionScript] = useState('');
  const [captionLang, setCaptionLang] = useState('pt-BR');
  const [listeningMic, setListeningMic] = useState(false);
  const [captionStatus, setCaptionStatus] = useState<string>('');
  const [captionError, setCaptionError] = useState<string>('');
  const [captionProgress, setCaptionProgress] = useState<TranscriptionProgress | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [selectedCaptionSourceKey, setSelectedCaptionSourceKey] = useState<string>('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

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

  // All available audio/video sources for real auto-captioning (timeline clips first, then imported files)
  const captionSources = useMemo(() => {
    const assetById = new Map(assets.map((a) => [a.id, a]));
    const items: {
      key: string;
      label: string;
      url: string;
      trimStart: number;
      clipDuration?: number;
      timelineOffset: number;
      kind: 'clip-video' | 'clip-audio' | 'asset-video' | 'asset-audio';
      isDemo?: boolean;
    }[] = [];

    for (const c of clips) {
      if ((c.type === 'video' || c.type === 'audio') && c.assetId) {
        const a = assetById.get(c.assetId);
        if (a) {
          items.push({
            key: `clip:${c.id}`,
            label: `${c.type === 'video' ? '🎬 Vídeo' : '🎵 Áudio'} na Timeline: ${c.name} (${formatShortTime(
              c.startTime
            )}–${formatShortTime(c.startTime + c.duration)})`,
            url: a.url,
            trimStart: c.trimStart || 0,
            clipDuration: c.duration,
            timelineOffset: c.startTime,
            kind: c.type === 'video' ? 'clip-video' : 'clip-audio',
            isDemo: a.isDemo,
          });
        }
      }
    }

    for (const a of assets) {
      if (a.type === 'video' || a.type === 'audio') {
        items.push({
          key: `asset:${a.id}`,
          label: `${a.type === 'video' ? '📹 Vídeo Importado' : '🔊 Áudio Importado'}: ${a.name} (${formatShortTime(
            a.duration
          )})`,
          url: a.url,
          trimStart: 0,
          clipDuration: a.duration,
          timelineOffset: -1, // resolved from currentTimeRef on click
          kind: a.type === 'video' ? 'asset-video' : 'asset-audio',
          isDemo: a.isDemo,
        });
      }
    }

    return items;
  }, [assets, clips]);

  // Keep selected caption source synced to selected clip or first real user media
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
      const preferred =
        captionSources.find((s) => !s.isDemo) || captionSources[0];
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

    let cursor = Math.max(0, currentTime);
    const segments = lines.map((line) => {
      const words = line.split(/\s+/).length;
      const dur = Math.max(1.4, Math.min(4.8, words * 0.36 + 0.6));
      const seg = { start: Number(cursor.toFixed(2)), duration: Number(dur.toFixed(2)), text: line };
      cursor += dur + 0.15;
      return seg;
    });

    onGenerateAutoCaptions(segments);
    setCaptionStatus(`${segments.length} legendas sincronizadas adicionadas na timeline!`);
  };

  const handleTranscribeMediaAI = async () => {
    if (!activeCaptionSource) {
      setCaptionError(
        'Importe um vídeo (MP4, MOV, WebM) ou áudio (MP3, WAV) primeiro na aba Mídia.'
      );
      return;
    }

    setIsTranscribing(true);
    setCaptionError('');
    setCaptionStatus('');
    setCaptionProgress({
      stage: 'decoding',
      percent: 5,
      message: 'Preparando extração de áudio...',
    });

    try {
      const resolvedOffset =
        activeCaptionSource.timelineOffset >= 0
          ? activeCaptionSource.timelineOffset
          : Math.max(0, currentTimeRef.current);

      const segments = await transcribeMediaWithWhisperAI({
        url: activeCaptionSource.url,
        languageCode: captionLang,
        trimStart: activeCaptionSource.trimStart,
        clipDuration: activeCaptionSource.clipDuration,
        timelineOffset: resolvedOffset,
        onProgress: (p) => setCaptionProgress(p),
      });

      if (segments.length === 0) {
        setCaptionError(
          'Nenhuma fala clara foi reconhecida neste áudio. Verifique se o vídeo/áudio contém voz falada ou tente "Detectar Trechos de Fala (VAD)".'
        );
      } else {
        onGenerateAutoCaptions(segments);
        setCaptionScript(segments.map((s) => s.text).join('\n'));
        setCaptionStatus(
          `✓ ${segments.length} legenda(s) gerada(s) diretamente do áudio com IA e sincronizadas na timeline!`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao transcrever o áudio do vídeo.';
      setCaptionError(msg);
    } finally {
      setIsTranscribing(false);
      setCaptionProgress(null);
    }
  };

  const handleAutoAnalyzeAudioTrack = async () => {
    if (!activeCaptionSource) {
      if (captionScript.trim()) {
        handleAutoSegmentScript();
      } else {
        setCaptionError(
          'Importe um vídeo ou áudio na aba Mídia (ou digite um roteiro abaixo).'
        );
      }
      return;
    }

    setIsTranscribing(true);
    setCaptionError('');
    setCaptionStatus('');
    setCaptionProgress({
      stage: 'decoding',
      percent: 15,
      message: 'Analisando áudio real (VAD)...',
    });

    try {
      const scriptLines = captionScript
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      const resolvedOffset =
        activeCaptionSource.timelineOffset >= 0
          ? activeCaptionSource.timelineOffset
          : Math.max(0, currentTimeRef.current);

      const segments = await detectRealSpeechIntervalsFromAudio({
        url: activeCaptionSource.url,
        trimStart: activeCaptionSource.trimStart,
        clipDuration: activeCaptionSource.clipDuration,
        timelineOffset: resolvedOffset,
        scriptLines,
        onProgress: (p) => setCaptionProgress(p),
      });

      if (segments.length === 0) {
        setCaptionError('Nenhum trecho de som detectado neste áudio.');
      } else {
        onGenerateAutoCaptions(segments);
        setCaptionStatus(
          `✓ ${segments.length} legenda(s) alinhada(s) aos trechos reais de fala do áudio!`
        );
      }
    } catch (err) {
      setCaptionError(
        err instanceof Error ? err.message : 'Não foi possível analisar este áudio.'
      );
    } finally {
      setIsTranscribing(false);
      setCaptionProgress(null);
    }
  };

  const handleImportSubtitleFile = async (file: File) => {
    try {
      const text = await file.text();
      const offset = activeCaptionSource ? activeCaptionSource.timelineOffset : 0;
      const segments = parseSubtitleFile(text, offset);
      if (segments.length === 0) {
        setCaptionError('Nenhuma legenda válida encontrada no arquivo .SRT / .VTT.');
        return;
      }
      setCaptionError('');
      onGenerateAutoCaptions(segments);
      setCaptionScript(segments.map((s) => s.text).join('\n'));
      setCaptionStatus(
        `✓ ${segments.length} legendas importadas de "${file.name}" para a timeline!`
      );
    } catch {
      setCaptionError('Não foi possível ler o arquivo de legendas.');
    }
  };

  const handleToggleLiveSpeech = () => {
    if (listeningMic) {
      recognitionRef.current?.stop();
      setListeningMic(false);
      setCaptionStatus('Ditado por voz encerrado.');
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setCaptionStatus(
        'Reconhecimento de microfone indisponível neste navegador — use a Geração Automática por Áudio/Texto abaixo.'
      );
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
      rec.lang = captionLang;
      rec.continuous = true;
      rec.interimResults = false;

      let speechCursor = currentTime;
      rec.onresult = (ev) => {
        for (let i = ev.results.length - 1; i >= 0; i--) {
          if (ev.results[i].isFinal) {
            const transcript = ev.results[i][0].transcript.trim();
            if (transcript) {
              const dur = Math.max(1.6, transcript.split(/\s+/).length * 0.4);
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
        setCaptionStatus('Permissão de microfone negada ou indisponível.');
      };
      rec.onend = () => setListeningMic(false);
      rec.start();
      recognitionRef.current = rec;
      setListeningMic(true);
      setCaptionStatus('Ouvindo microfone... fale para gerar legendas automáticas na timeline.');
    } catch {
      setCaptionStatus('Não foi possível iniciar o reconhecimento de voz.');
    }
  };

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#12141c] border-r border-white/8 flex overflow-hidden"
    >
      {/* Vertical Icon Rail (CapCut style) */}
      <nav className="w-15 shrink-0 bg-[#0e1017] border-r border-white/8 flex flex-col items-center py-2 gap-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                  : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Drawer Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* MEDIA TAB (Spacious, Resizable, Multiple View Modes + Drag to Timeline) */}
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
              dragOver ? 'bg-cyan-500/10 ring-2 ring-inset ring-cyan-400' : ''
            }`}
          >
            {/* Header Row with Import + View Mode + Expand Panel */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-xs font-bold text-white uppercase tracking-wider truncate">
                  Arquivos ({assets.length})
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {/* View mode switcher */}
                <div className="flex items-center bg-[#0c0e14] border border-white/10 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('large')}
                    title="Visualização Grande (Cartões Amplos)"
                    className={`p-1 rounded transition cursor-pointer ${
                      viewMode === 'large'
                        ? 'bg-cyan-500/25 text-cyan-300'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <Square className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="Grade (2 colunas)"
                    className={`p-1 rounded transition cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-cyan-500/25 text-cyan-300'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="Lista Detalhada"
                    className={`p-1 rounded transition cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-cyan-500/25 text-cyan-300'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onToggleExpand}
                  title={isExpanded ? 'Restaurar largura do painel' : 'Ampliar área de arquivos importados'}
                  className="p-1.5 rounded-lg bg-[#181b26] hover:bg-white/12 border border-white/10 text-zinc-300 hover:text-cyan-300 transition cursor-pointer"
                >
                  {isExpanded ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Direct-click native <input type="file"> overlay — 100% reliable on Chrome, Edge, Firefox, Safari, Electron & iframes */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 hover:from-cyan-500/35 hover:to-indigo-500/35 border border-cyan-400/45 transition">
                <div className="py-2.5 px-3 text-cyan-100 text-xs font-bold flex items-center justify-center gap-2 pointer-events-none">
                  <Upload className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span>Importar do PC (MP4, MOV, WebM, MP3, WAV)</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  title="Clique para escolher arquivos de vídeo, áudio ou imagem do seu computador"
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
            </div>

            {/* Search & Filter */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mediaQuery}
                  onChange={(e) => setMediaQuery(e.target.value)}
                  placeholder="Localizar arquivo importado..."
                  className="w-full rounded-lg bg-[#181b26] border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400"
                />
              </div>
              <select
                value={mediaTypeFilter}
                onChange={(e) =>
                  setMediaTypeFilter(e.target.value as 'all' | 'video' | 'audio' | 'image')
                }
                className="rounded-lg bg-[#181b26] border border-white/10 px-2 py-1.5 text-[11px] text-zinc-200 outline-none focus:border-cyan-400"
              >
                <option value="all">Todos</option>
                <option value="video">Vídeos</option>
                <option value="audio">Áudios</option>
                <option value="image">Imagens</option>
              </select>
            </div>

            {/* Hint strip */}
            <div className="text-[10px] text-zinc-500 flex items-center justify-between px-0.5">
              <span>Arraste o arquivo direto para a timeline ou clique em + Timeline</span>
            </div>

            {/* Spacious Scrollable Assets View */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2">
              {filteredAssets.length === 0 ? (
                <div className="py-10 text-center space-y-3 border-2 border-dashed border-white/10 rounded-2xl px-4">
                  <Upload className="w-7 h-7 text-zinc-500 mx-auto" />
                  <p className="text-xs text-zinc-400">
                    {assets.length === 0
                      ? 'Arraste arquivos do seu PC para cá ou clique em Importar Mídia.'
                      : 'Nenhum arquivo encontrado com esse filtro.'}
                  </p>
                  {assets.length === 0 && (
                    <button
                      type="button"
                      onClick={onLoadDemoProject}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 text-xs font-semibold transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Carregar Mídia Demo (Chroma Key)
                    </button>
                  )}
                </div>
              ) : viewMode === 'list' ? (
                <div className="space-y-1.5">
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => handleAssetDragStart(e, asset)}
                      className="group rounded-xl bg-[#181b26] hover:bg-[#1e2230] border border-white/8 hover:border-cyan-400/50 p-2 flex items-center gap-2.5 transition cursor-grab active:cursor-grabbing"
                    >
                      <div className="w-16 h-11 rounded-lg bg-[#0c0e14] overflow-hidden flex items-center justify-center shrink-0 relative">
                        {asset.thumbnail ? (
                          <img
                            src={asset.thumbnail}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                          />
                        ) : asset.type === 'audio' ? (
                          <FileAudio className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <FileVideo className="w-5 h-5 text-indigo-400" />
                        )}
                        <span className="absolute bottom-0.5 right-0.5 px-1 text-[8px] font-mono rounded bg-black/80 text-white">
                          {formatShortTime(asset.duration)}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-white truncate" title={asset.name}>
                          {asset.name}
                        </div>
                        <div className="text-[10px] text-zinc-400 flex items-center gap-2 mt-0.5">
                          <span className="px-1 py-0.2 rounded bg-white/8 text-zinc-200 font-bold text-[9px]">
                            {asset.extension}
                          </span>
                          <span>{asset.width ? `${asset.width}×${asset.height}` : 'Áudio'}</span>
                          <span>{formatFileSize(asset.size)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRequestAddAssetToTimeline(asset)}
                          title="Adicionar à Timeline (escolher posição ou nova camada)"
                          className="px-2 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-[10px] inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Timeline
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveAsset(asset.id)}
                          title="Remover arquivo"
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={
                    viewMode === 'large'
                      ? isExpanded
                        ? 'grid grid-cols-2 gap-2.5'
                        : 'grid grid-cols-1 gap-2.5'
                      : isExpanded
                      ? 'grid grid-cols-3 gap-2'
                      : 'grid grid-cols-2 gap-2'
                  }
                >
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => handleAssetDragStart(e, asset)}
                      className="group rounded-xl bg-[#181b26] border border-white/8 hover:border-cyan-400/60 overflow-hidden flex flex-col transition cursor-grab active:cursor-grabbing"
                    >
                      <div
                        className={`relative bg-[#0c0e14] flex items-center justify-center overflow-hidden ${
                          viewMode === 'large' ? 'h-32' : 'h-24'
                        }`}
                      >
                        {asset.thumbnail ? (
                          <img
                            src={asset.thumbnail}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                          />
                        ) : asset.type === 'audio' ? (
                          <div className="flex items-end gap-1 h-14 px-3 w-full justify-center">
                            {(asset.waveform || [0.3, 0.7, 0.5, 0.9, 0.4, 0.8, 0.5])
                              .slice(0, 26)
                              .map((v, idx) => (
                                <div
                                  key={idx}
                                  className="flex-1 max-w-[4px] rounded-full bg-emerald-400/85"
                                  style={{ height: `${Math.max(15, v * 100)}%` }}
                                />
                              ))}
                          </div>
                        ) : (
                          <FileVideo className="w-8 h-8 text-indigo-400" />
                        )}

                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-black/75 text-zinc-100">
                          {asset.extension}
                        </span>
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 text-[10px] font-mono rounded bg-black/80 text-white">
                          {formatShortTime(asset.duration)}
                        </span>
                      </div>

                      <div className="p-2 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="text-xs font-semibold text-white truncate"
                              title={asset.name}
                            >
                              {asset.name}
                            </div>
                            <div className="text-[10px] text-zinc-400 flex items-center gap-2 mt-0.5">
                              <span>
                                {asset.width ? `${asset.width}×${asset.height}` : 'Áudio'}
                              </span>
                              <span>·</span>
                              <span>{formatFileSize(asset.size)}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveAsset(asset.id)}
                            title="Remover da biblioteca"
                            className="p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRequestAddAssetToTimeline(asset)}
                          className="w-full py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-400 text-cyan-200 hover:text-black border border-cyan-500/30 font-bold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Adicionar à Timeline
                        </button>
                      </div>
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
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Trilhas & Efeitos Sonoros
            </h2>
            <div className="relative overflow-hidden rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 transition">
              <div className="py-2 px-3 text-emerald-100 text-xs font-bold flex items-center justify-center gap-2 pointer-events-none">
                <Upload className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Importar Áudio do PC (MP3, WAV, M4A, OGG)</span>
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
              <div className="text-[10px] font-semibold uppercase text-zinc-500">
                Biblioteca Integrada (WAV Real)
              </div>
              {(
                [
                  ['lofi-beat', 'Lo-Fi Studio Beat', '12s · Trilha'],
                  ['cyber-synth', 'Cyberpunk Synthwave', '12s · Eletrônica'],
                  ['whoosh-sfx', 'Transição Whoosh', '1.2s · SFX'],
                  ['pop-sfx', 'Efeito Pop UI', '0.6s · SFX'],
                ] as const
              ).map(([preset, title, meta]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onAddSynthAsset(createSynthAudioAsset(preset), true)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-[#181b26] hover:bg-[#1f2433] border border-white/8 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <Music className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{title}</div>
                      <div className="text-[10px] text-zinc-400">{meta}</div>
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-cyan-400 shrink-0" />
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pt-2 border-t border-white/8">
              <div className="text-[10px] font-semibold uppercase text-zinc-500">
                Seus Áudios Importados ({audioAssets.length})
              </div>
              {audioAssets.length === 0 ? (
                <p className="text-[11px] text-zinc-500 py-3">
                  Nenhum MP3 ou WAV importado.
                </p>
              ) : (
                audioAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    draggable
                    onDragStart={(e) => handleAssetDragStart(e, a)}
                    onClick={() => onRequestAddAssetToTimeline(a)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#181b26] hover:bg-[#222638] text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileAudio className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs text-zinc-200 truncate">{a.name}</span>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* TEXT TAB */}
        {activeTab === 'text' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-3">
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Textos & Títulos
            </h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {TEXT_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => onAddTextClip(preset.name, preset.style)}
                  className="w-full rounded-xl bg-[#181b26] hover:bg-[#202536] border border-white/8 hover:border-cyan-400/50 p-3 text-left transition group cursor-pointer"
                >
                  <div className="h-12 rounded-lg bg-[#0c0e14] flex items-center justify-center mb-2 overflow-hidden px-2">
                    <span
                      className="text-sm font-extrabold truncate px-2 py-0.5 rounded"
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
                    <span className="text-xs font-semibold text-zinc-200">{preset.name}</span>
                    <span className="text-[10px] text-cyan-400 opacity-0 group-hover:opacity-100 transition">
                      + Adicionar
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* AUTO-CAPTIONS TAB (Real AI Whisper transcription from Video Audio & Audio files!) */}
        {activeTab === 'captions' && (
          <div className="flex-1 flex flex-col overflow-y-auto p-3 space-y-3">
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Legendas Automáticas (IA)
            </h2>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Transcreva automaticamente a fala real do <strong className="text-zinc-200">áudio de qualquer vídeo (MP4, MOV, WebM)</strong> ou <strong className="text-zinc-200">arquivo de áudio (MP3, WAV)</strong> direto para uma camada sincronizada na timeline.
            </p>

            {/* Video / Audio Source Picker */}
            <div>
              <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                Vídeo ou Áudio para Legendar
              </label>
              {captionSources.length === 0 ? (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-2 text-[11px] text-amber-200">
                  Importe um vídeo ou áudio na aba <strong>Mídia</strong> primeiro para gerar legendas automáticas a partir dele.
                </div>
              ) : (
                <div className="space-y-1.5">
                  <select
                    value={activeCaptionSource?.key || ''}
                    onChange={(e) => setSelectedCaptionSourceKey(e.target.value)}
                    disabled={isTranscribing}
                    className="w-full rounded-lg bg-[#181b26] border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                  >
                    {captionSources.map((src) => (
                      <option key={src.key} value={src.key}>
                        {src.label}
                      </option>
                    ))}
                  </select>
                  {activeCaptionSource?.isDemo && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[10px] text-amber-200 leading-snug">
                      ⚠️ Este item é uma trilha instrumental de demonstração (sem voz falada). Selecione ou importe um vídeo/áudio com voz para a IA transcrever!
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                Idioma Falado no Vídeo / Áudio
              </label>
              <select
                value={captionLang}
                onChange={(e) => setCaptionLang(e.target.value)}
                disabled={isTranscribing}
                className="w-full rounded-lg bg-[#181b26] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="en-US">Inglês (US)</option>
                <option value="es-ES">Espanhol</option>
                <option value="fr-FR">Francês</option>
                <option value="de-DE">Alemão</option>
                <option value="it-IT">Italiano</option>
                <option value="ja-JP">Japonês</option>
                <option value="auto">Detectar Idioma Automaticamente</option>
              </select>
            </div>

            {/* Primary Real AI Transcription Button */}
            <button
              type="button"
              disabled={isTranscribing || !activeCaptionSource}
              onClick={handleTranscribeMediaAI}
              className="w-full py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer bg-gradient-to-r from-cyan-400 to-indigo-500 hover:from-cyan-300 hover:to-indigo-400 text-black disabled:opacity-45 disabled:cursor-not-allowed shadow-md shadow-cyan-500/20"
            >
              {isTranscribing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {isTranscribing
                ? 'Transcrevendo Áudio...'
                : 'Gerar Legendas do Vídeo / Áudio (IA)'}
            </button>

            {/* Live Progress Bar with Cancel button */}
            {captionProgress && (
              <div className="rounded-xl bg-[#181b26] border border-cyan-500/30 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-cyan-200 gap-2">
                  <span className="truncate">{captionProgress.message}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold">{captionProgress.percent}%</span>
                    <button
                      type="button"
                      onClick={() => cancelActiveTranscription()}
                      className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 text-[10px] font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all duration-300"
                    style={{ width: `${captionProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Secondary: Offline Real Audio VAD & Mic & SRT Import */}
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                disabled={isTranscribing || !activeCaptionSource}
                onClick={handleAutoAnalyzeAudioTrack}
                className="w-full py-2 px-3 rounded-xl bg-[#181b26] hover:bg-[#222738] border border-cyan-500/30 text-cyan-300 font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-45"
              >
                <Subtitles className="w-3.5 h-3.5" />
                Detectar Trechos de Fala no Áudio Real (Offline)
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleLiveSpeech}
                  className={`py-2 px-2 rounded-xl font-semibold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    listeningMic
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-[#181b26] hover:bg-white/10 border border-white/10 text-zinc-200'
                  }`}
                >
                  {listeningMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {listeningMic ? 'Parar Mic' : 'Microfone'}
                </button>

                <div className="relative overflow-hidden rounded-xl bg-[#181b26] hover:bg-white/10 border border-white/10 transition">
                  <div className="py-2 px-2 text-zinc-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 pointer-events-none">
                    <FileText className="w-3.5 h-3.5 text-amber-300" />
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
            </div>

            {captionError && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-2.5 py-2 text-[11px] text-rose-200 leading-relaxed space-y-2">
                <div>{captionError}</div>
                {activeCaptionSource && !isTranscribing && (
                  <button
                    type="button"
                    onClick={handleAutoAnalyzeAudioTrack}
                    className="w-full py-1.5 px-2 rounded-md bg-white/10 hover:bg-white/15 text-white font-semibold text-[11px] transition cursor-pointer"
                  >
                    Usar Detecção de Fala Offline (VAD) neste áudio
                  </button>
                )}
              </div>
            )}

            {captionStatus && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-2 text-[11px] text-emerald-200 leading-relaxed">
                {captionStatus}
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-white/8">
              <label className="block text-[10px] font-semibold uppercase text-zinc-500">
                Roteiro / Texto Transcrito (1 legenda por linha)
              </label>
              <textarea
                rows={4}
                value={captionScript}
                onChange={(e) => setCaptionScript(e.target.value)}
                className="w-full rounded-lg bg-[#181b26] border border-white/10 p-2 text-xs text-zinc-100 outline-none focus:border-cyan-400 resize-none"
                placeholder="As falas transcritas aparecem aqui, ou digite 1 legenda por linha para sincronizar..."
              />
              <button
                type="button"
                disabled={!captionScript.trim()}
                onClick={handleAutoSegmentScript}
                className="w-full py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-200 font-semibold text-xs transition cursor-pointer disabled:opacity-40"
              >
                Gerar Legendas a partir do Texto Acima
              </button>
            </div>
          </div>
        )}

        {/* EMOJIS & STICKERS TAB */}
        {activeTab === 'emojis' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Emojis & Stickers
            </h2>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={emojiQuery}
                onChange={(e) => setEmojiQuery(e.target.value)}
                placeholder="Buscar emoji (fogo, like, seta...)"
                className="w-full rounded-lg bg-[#181b26] border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400"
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
                    <div className="text-[10px] font-semibold uppercase text-zinc-500 mb-1.5">
                      {cat.name}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {items.map((it) => (
                        <button
                          key={it.emoji + it.label}
                          type="button"
                          title={`Adicionar ${it.label}`}
                          onClick={() => onAddEmojiClip(it.emoji, it.label)}
                          className="h-11 rounded-xl bg-[#181b26] hover:bg-[#23283a] border border-white/6 hover:border-cyan-400/50 flex items-center justify-center text-2xl transition hover:scale-105 cursor-pointer"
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
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Efeitos Visuais
            </h2>
            <p className="text-[11px] text-zinc-400">
              Aplique diretamente ao clipe selecionado ou crie uma camada de ajuste de efeito na timeline.
            </p>
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {EFFECT_PRESETS.map((ef) => (
                <div
                  key={ef.id}
                  className="rounded-xl bg-[#181b26] border border-white/8 overflow-hidden"
                >
                  <div className={`h-11 bg-gradient-to-r ${ef.gradient} p-2 flex items-end`}>
                    <span className="text-xs font-extrabold text-white drop-shadow">
                      {ef.name}
                    </span>
                  </div>
                  <div className="p-2 space-y-2">
                    <p className="text-[10px] text-zinc-400">{ef.description}</p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={!selectedClip || selectedClip.type === 'audio'}
                        onClick={() => onApplyEffectPreset(ef.name, ef.effects, false)}
                        className="flex-1 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-35 text-cyan-200 text-[10px] font-semibold transition cursor-pointer"
                      >
                        No Clipe
                      </button>
                      <button
                        type="button"
                        onClick={() => onApplyEffectPreset(ef.name, ef.effects, true)}
                        className="flex-1 py-1 rounded-md bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 text-[10px] font-semibold transition cursor-pointer"
                      >
                        + Camada Efeito
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ANIMATIONS TAB */}
        {activeTab === 'animations' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Animações de Camada
            </h2>
            {!selectedClip || selectedClip.type === 'audio' ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-200">
                Selecione um vídeo, imagem, texto, legenda ou emoji na timeline para aplicar animações de Entrada, Saída ou Movimento Contínuo.
              </div>
            ) : (
              <div className="text-[11px] text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 truncate">
                Editando: <strong>{selectedClip.name}</strong>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1 bg-[#0e1017] p-1 rounded-lg">
              {(
                [
                  ['in', 'Entrada'],
                  ['out', 'Saída'],
                  ['combo', 'Objetos/Loop'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAnimSubTab(id)}
                  className={`py-1.5 rounded-md text-[11px] font-semibold transition ${
                    animSubTab === id
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-1.5 content-start pr-0.5">
              {animSubTab === 'in' &&
                IN_ANIMATIONS.map((anim) => {
                  const active = selectedClip?.animation.inType === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      disabled={!selectedClip || selectedClip.type === 'audio'}
                      onClick={() =>
                        selectedClip && onUpdateClipAnimation(selectedClip.id, { inType: anim.id })
                      }
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-[#181b26] border-white/8 hover:border-white/25 text-zinc-300'
                      }`}
                    >
                      <div className="text-lg mb-1">{anim.badge}</div>
                      <div className="text-[11px] font-semibold leading-tight">{anim.label}</div>
                    </button>
                  );
                })}

              {animSubTab === 'out' &&
                OUT_ANIMATIONS.map((anim) => {
                  const active = selectedClip?.animation.outType === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      disabled={!selectedClip || selectedClip.type === 'audio'}
                      onClick={() =>
                        selectedClip && onUpdateClipAnimation(selectedClip.id, { outType: anim.id })
                      }
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'bg-indigo-500/20 border-indigo-400 text-white'
                          : 'bg-[#181b26] border-white/8 hover:border-white/25 text-zinc-300'
                      }`}
                    >
                      <div className="text-lg mb-1">{anim.badge}</div>
                      <div className="text-[11px] font-semibold leading-tight">{anim.label}</div>
                    </button>
                  );
                })}

              {animSubTab === 'combo' &&
                COMBO_ANIMATIONS.map((anim) => {
                  const active = selectedClip?.animation.comboType === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      disabled={!selectedClip || selectedClip.type === 'audio'}
                      onClick={() =>
                        selectedClip &&
                        onUpdateClipAnimation(selectedClip.id, { comboType: anim.id })
                      }
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'bg-pink-500/20 border-pink-400 text-white'
                          : 'bg-[#181b26] border-white/8 hover:border-white/25 text-zinc-300'
                      }`}
                    >
                      <div className="text-lg mb-1">{anim.badge}</div>
                      <div className="text-[11px] font-semibold leading-tight">{anim.label}</div>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
