import React, { useMemo, useState } from 'react';
import {
  FileAudio,
  FileVideo,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  Music,
  Plus,
  Search,
  Smile,
  Sparkles,
  Square,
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

export type DockTab =
  | 'media'
  | 'audio'
  | 'text'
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
  onImportFiles: (files: FileList | File[]) => void;
  onRemoveAsset: (assetId: string) => void;
  onRequestAddAssetToTimeline: (asset: MediaAsset) => void;
  onLoadDemoProject: () => void;
  onAddSynthAsset: (asset: MediaAsset, requestPlacement?: boolean) => void;
  onAddTextClip: (name: string, style: Partial<TextStyle>) => void;
  onAddEmojiClip: (emoji: string, label: string) => void;
  onApplyEffectPreset: (name: string, effects: Partial<EffectsSettings>, asLayer: boolean) => void;
  selectedClip: TimelineClip | null;
  onUpdateClipAnimation: (
    clipId: string,
    patch: Partial<{
      inType: InAnimationType;
      outType: OutAnimationType;
      comboType: ComboAnimationType;
    }>
  ) => void;
}

const TABS: { id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'media', label: 'Mídia', icon: FolderOpen },
  { id: 'audio', label: 'Áudio', icon: Music },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'emojis', label: 'Stickers', icon: Smile },
  { id: 'effects', label: 'Efeitos', icon: Sparkles },
  { id: 'animations', label: 'Animação', icon: Wand2 },
];

export const MediaDock: React.FC<MediaDockProps> = React.memo(({
  width,
  isExpanded,
  onToggleExpand,
  activeTab,
  onChangeTab,
  assets,
  onImportFiles,
  onRemoveAsset,
  onRequestAddAssetToTimeline,
  onLoadDemoProject,
  onAddSynthAsset,
  onAddTextClip,
  onAddEmojiClip,
  onApplyEffectPreset,
  selectedClip,
  onUpdateClipAnimation,
}) => {
  const [mediaQuery, setMediaQuery] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'large' | 'list'>('grid');
  const [emojiQuery, setEmojiQuery] = useState('');
  const [animSubTab, setAnimSubTab] = useState<'in' | 'out' | 'combo'>('in');
  const [dragOver, setDragOver] = useState(false);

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

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#161618] rounded-lg border border-white/[0.06] flex flex-col overflow-hidden"
    >
      {/* CapCut-Style Horizontal Top Icon Tab Bar */}
      <nav className="h-12 shrink-0 bg-[#141416] border-b border-white/[0.06] px-1.5 flex items-center justify-between gap-0.5 overflow-x-auto">
        <div className="flex items-center gap-0.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`px-2.5 py-1.5 rounded-md flex flex-col items-center justify-center gap-1 transition cursor-pointer shrink-0 ${
                  active
                    ? 'text-[#00c4cc] bg-white/[0.05]'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="text-[10px] font-medium leading-none">{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          title={isExpanded ? 'Restaurar largura' : 'Ampliar área de arquivos'}
          className="p-1.5 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer shrink-0"
        >
          {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </nav>

      {/* Active Tab Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* MEDIA TAB (CapCut 2-column sub-sidebar + media grid/large/list canvas) */}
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
            className={`flex-1 flex min-w-0 overflow-hidden transition ${
              dragOver ? 'ring-1 ring-inset ring-[#00c4cc] bg-[#00c4cc]/5' : ''
            }`}
          >
            {/* Slim CapCut Left Sub-menu */}
            <div className="w-24 shrink-0 bg-[#141416] border-r border-white/[0.06] py-2 px-1.5 flex flex-col gap-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMediaTypeFilter('all')}
                className={`w-full px-2 py-1.5 rounded text-left flex items-center gap-1.5 transition cursor-pointer ${
                  mediaTypeFilter === 'all'
                    ? 'bg-white/[0.08] text-[#00c4cc] font-medium'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                <FolderOpen className="w-3 h-3 shrink-0" />
                <span className="truncate">Todos</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaTypeFilter('video')}
                className={`w-full px-2 py-1.5 rounded text-left flex items-center gap-1.5 transition cursor-pointer ${
                  mediaTypeFilter === 'video'
                    ? 'bg-white/[0.08] text-[#00c4cc] font-medium'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                <Film className="w-3 h-3 shrink-0" />
                <span className="truncate">Vídeos</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaTypeFilter('audio')}
                className={`w-full px-2 py-1.5 rounded text-left flex items-center gap-1.5 transition cursor-pointer ${
                  mediaTypeFilter === 'audio'
                    ? 'bg-white/[0.08] text-[#00c4cc] font-medium'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                <Music className="w-3 h-3 shrink-0" />
                <span className="truncate">Áudios</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaTypeFilter('image')}
                className={`w-full px-2 py-1.5 rounded text-left flex items-center gap-1.5 transition cursor-pointer ${
                  mediaTypeFilter === 'image'
                    ? 'bg-white/[0.08] text-[#00c4cc] font-medium'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                <ImageIcon className="w-3 h-3 shrink-0" />
                <span className="truncate">Imagens</span>
              </button>

              <div className="my-1.5 h-px bg-white/[0.06]" />

              <button
                type="button"
                onClick={onLoadDemoProject}
                className="w-full px-2 py-1.5 rounded text-left text-[10px] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04] transition cursor-pointer truncate"
              >
                Projeto Demo
              </button>
            </div>

            {/* Right Spacious Media Library Area */}
            <div className="flex-1 flex flex-col min-w-0 p-2.5 space-y-2 overflow-hidden">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mediaQuery}
                  onChange={(e) => setMediaQuery(e.target.value)}
                  placeholder="Localizar mídia importada..."
                  className="w-full rounded bg-[#101012] border border-white/[0.07] pl-8 pr-2.5 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-[#00c4cc]"
                />
              </div>

              {/* CapCut-style Action Strip: + Importar | View Modes */}
              <div className="flex items-center justify-between gap-2">
                <div className="relative overflow-hidden rounded bg-[#232327] hover:bg-[#2c2c31] border border-white/[0.08] transition">
                  <div className="px-2.5 py-1 text-zinc-100 text-[11px] font-medium flex items-center gap-1.5 pointer-events-none">
                    <Upload className="w-3 h-3 text-[#00c4cc]" />
                    <span>Importar</span>
                  </div>
                  <input
                    type="file"
                    multiple
                    title="Importar MP4, MOV, WebM, MP3, WAV ou imagens do PC"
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

                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-zinc-500 mr-1">{filteredAssets.length}</span>
                  <div className="flex items-center bg-[#101012] border border-white/[0.06] rounded p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('large')}
                      title="Grande"
                      className={`p-1 rounded cursor-pointer ${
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
                      className={`p-1 rounded cursor-pointer ${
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
                      className={`p-1 rounded cursor-pointer ${
                        viewMode === 'list'
                          ? 'bg-white/[0.12] text-white'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <List className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Media Grid / Cards */}
              <div className="flex-1 overflow-y-auto pr-0.5">
                {filteredAssets.length === 0 ? (
                  <div className="h-full min-h-[150px] flex flex-col items-center justify-center text-center px-4 border border-dashed border-white/[0.08] rounded-lg relative">
                    <div className="w-9 h-9 rounded-full bg-[#222226] flex items-center justify-center mb-2">
                      <Plus className="w-4 h-4 text-[#00c4cc]" />
                    </div>
                    <p className="text-xs font-medium text-zinc-200">Importar mídia</p>
                    <p className="text-[10px] text-zinc-500 mt-1">
                      Clique aqui ou arraste MP4, MOV, WebM, MP3, WAV
                    </p>
                    <input
                      type="file"
                      multiple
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
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                ) : viewMode === 'large' ? (
                  <div className={width >= 540 ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
                    {filteredAssets.map((asset) => (
                      <div
                        key={asset.id}
                        draggable
                        onDragStart={(e) => handleAssetDragStart(e, asset)}
                        className="group rounded-md bg-[#1d1d21] border border-white/[0.06] hover:border-white/20 overflow-hidden transition"
                      >
                        <div className="aspect-video bg-[#0f0f11] relative flex items-center justify-center overflow-hidden">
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
                          <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-zinc-200">
                            {formatShortTime(asset.duration)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveAsset(asset.id);
                            }}
                            title="Remover"
                            className="absolute top-1 left-1 p-1 rounded bg-black/75 text-zinc-400 hover:text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestAddAssetToTimeline(asset)}
                            title="Adicionar à Timeline"
                            className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-[#00c4cc] hover:bg-[#19d6de] text-black flex items-center justify-center shadow transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="px-2 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-zinc-200 truncate" title={asset.name}>
                              {asset.name}
                            </div>
                            <div className="text-[9px] text-zinc-500">
                              {asset.extension} · {formatFileSize(asset.size)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : viewMode === 'grid' ? (
                  <div className={width >= 540 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}>
                    {filteredAssets.map((asset) => (
                      <div
                        key={asset.id}
                        draggable
                        onDragStart={(e) => handleAssetDragStart(e, asset)}
                        className="group flex flex-col"
                      >
                        <div className="aspect-video rounded bg-[#0f0f11] border border-white/[0.07] group-hover:border-[#00c4cc]/70 relative flex items-center justify-center overflow-hidden transition">
                          {asset.thumbnail ? (
                            <img
                              src={asset.thumbnail}
                              alt={asset.name}
                              className="w-full h-full object-cover"
                              draggable={false}
                            />
                          ) : asset.type === 'audio' ? (
                            <FileAudio className="w-6 h-6 text-zinc-500" />
                          ) : (
                            <FileVideo className="w-6 h-6 text-zinc-500" />
                          )}
                          <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono text-zinc-200">
                            {formatShortTime(asset.duration)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRequestAddAssetToTimeline(asset)}
                            title="Adicionar à Timeline"
                            className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-[#00c4cc] text-black flex items-center justify-center opacity-90 group-hover:opacity-100 transition cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveAsset(asset.id);
                            }}
                            title="Remover"
                            className="absolute top-1 left-1 p-0.5 rounded bg-black/75 text-zinc-400 hover:text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                        <div className="mt-1 text-[10px] text-zinc-300 truncate px-0.5" title={asset.name}>
                          {asset.name}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredAssets.map((asset) => (
                      <div
                        key={asset.id}
                        draggable
                        onDragStart={(e) => handleAssetDragStart(e, asset)}
                        className="group flex items-center gap-2 p-1.5 rounded bg-[#1d1d21] border border-white/[0.06] hover:border-white/20 transition"
                      >
                        <div className="w-12 h-8 rounded bg-[#0f0f11] shrink-0 overflow-hidden flex items-center justify-center">
                          {asset.thumbnail ? (
                            <img
                              src={asset.thumbnail}
                              alt={asset.name}
                              className="w-full h-full object-cover"
                              draggable={false}
                            />
                          ) : asset.type === 'audio' ? (
                            <FileAudio className="w-3.5 h-3.5 text-zinc-500" />
                          ) : (
                            <FileVideo className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-medium text-zinc-200 truncate">
                            {asset.name}
                          </div>
                          <div className="text-[9px] text-zinc-500">
                            {asset.extension} · {formatShortTime(asset.duration)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRequestAddAssetToTimeline(asset)}
                          className="w-6 h-6 rounded-full bg-[#00c4cc] text-black flex items-center justify-center shrink-0 cursor-pointer"
                          title="Adicionar à Timeline"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* AUDIO TAB */}
        {activeTab === 'audio' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2.5">
            <div className="relative overflow-hidden rounded bg-[#232327] hover:bg-[#2c2c31] border border-white/[0.08] transition">
              <div className="py-1.5 px-3 text-zinc-100 text-xs font-medium flex items-center justify-center gap-2 pointer-events-none">
                <Upload className="w-3.5 h-3.5 text-[#00c4cc]" />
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

            <div className="space-y-1">
              <div className="text-[10px] font-medium uppercase text-zinc-500">
                Biblioteca Integrada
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
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.05] transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-200 truncate">{title}</div>
                      <div className="text-[10px] text-zinc-500">{meta}</div>
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-[#00c4cc] shrink-0" />
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 pt-2 border-t border-white/[0.06]">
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
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded bg-[#1d1d21] hover:bg-[#26262b] text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileAudio className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="text-xs text-zinc-200 truncate">{a.name}</span>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-[#00c4cc] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* TEXT TAB */}
        {activeTab === 'text' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2">
            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-2 content-start pr-0.5">
              {TEXT_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => onAddTextClip(preset.name, preset.style)}
                  className="rounded bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.06] hover:border-[#00c4cc]/60 p-2 text-left transition group cursor-pointer"
                >
                  <div className="h-12 rounded bg-[#101012] flex items-center justify-center mb-1.5 overflow-hidden px-1">
                    <span
                      className="text-xs font-bold truncate px-1.5 py-0.5 rounded"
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
                  <div className="text-[10px] font-medium text-zinc-300 truncate">
                    {preset.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* EMOJIS / STICKERS TAB */}
        {activeTab === 'emojis' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={emojiQuery}
                onChange={(e) => setEmojiQuery(e.target.value)}
                placeholder="Buscar sticker ou emoji..."
                className="w-full rounded bg-[#101012] border border-white/[0.07] pl-8 pr-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-[#00c4cc]"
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
                          className="h-10 rounded bg-[#1d1d21] hover:bg-[#2a2a30] border border-white/[0.05] flex items-center justify-center text-xl transition cursor-pointer"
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
          <div className="flex-1 flex flex-col overflow-hidden p-3 space-y-2">
            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-2 content-start pr-0.5">
              {EFFECT_PRESETS.map((ef) => (
                <div
                  key={ef.id}
                  className="rounded bg-[#1d1d21] border border-white/[0.06] p-2 space-y-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-zinc-200 truncate">{ef.name}</span>
                    <span className={`w-2 h-2 rounded-full shrink-0 bg-gradient-to-r ${ef.gradient}`} />
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={!selectedClip || selectedClip.type === 'audio'}
                      onClick={() => onApplyEffectPreset(ef.name, ef.effects, false)}
                      className="flex-1 py-1 rounded bg-[#2a2a30] hover:bg-[#34343c] disabled:opacity-35 text-zinc-200 text-[10px] font-medium cursor-pointer"
                    >
                      Clipe
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyEffectPreset(ef.name, ef.effects, true)}
                      className="flex-1 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 text-[10px] font-medium cursor-pointer"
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
            {!selectedClip || selectedClip.type === 'audio' ? (
              <div className="rounded bg-[#1d1d21] border border-white/[0.06] p-3 text-xs text-zinc-400 leading-relaxed">
                Selecione um clipe visual na timeline para aplicar animações de entrada, saída ou combo.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1 bg-[#101012] p-0.5 rounded border border-white/[0.06]">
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
                          ? 'bg-[#2a2a30] text-[#00c4cc]'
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
                          className={`px-2 py-2 rounded border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#00c4cc]/15 border-[#00c4cc] text-white'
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
                          className={`px-2 py-2 rounded border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#00c4cc]/15 border-[#00c4cc] text-white'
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
                          className={`px-2 py-2 rounded border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#00c4cc]/15 border-[#00c4cc] text-white'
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
