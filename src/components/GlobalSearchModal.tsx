import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileAudio,
  FileImage,
  FileVideo,
  Layers,
  Search,
  Sparkles,
  Subtitles,
  Type,
  X,
} from 'lucide-react';
import { MediaAsset, TimelineClip, TimelineTrack } from '../types/editor';
import { formatShortTime } from '../utils/constants';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: MediaAsset[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  onSelectClip: (clipId: string, jumpToTime: number) => void;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onHighlightTrack: (trackId: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  assets,
  tracks,
  clips,
  onSelectClip,
  onAddAssetToTimeline,
  onHighlightTrack,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'files' | 'layers' | 'clips'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  const q = query.trim().toLowerCase();

  const matchingAssets = useMemo(() => {
    if (filter !== 'all' && filter !== 'files') return [];
    return assets.filter(
      (a) => !q || a.name.toLowerCase().includes(q) || a.extension.toLowerCase().includes(q)
    );
  }, [assets, q, filter]);

  const matchingTracks = useMemo(() => {
    if (filter !== 'all' && filter !== 'layers') return [];
    return tracks.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
    );
  }, [tracks, q, filter]);

  const matchingClips = useMemo(() => {
    if (filter !== 'all' && filter !== 'clips') return [];
    return clips.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q) ||
        (c.textStyle?.content.toLowerCase().includes(q) ?? false) ||
        (c.emoji?.includes(q) ?? false)
    );
  }, [clips, q, filter]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-white/12 bg-[#141720] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-cyan-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Localizar arquivos importados, camadas (1–30), textos, legendas ou clipes..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/8 bg-[#10121a]">
          {(
            [
              ['all', 'Tudo'],
              ['files', `Arquivos (${assets.length})`],
              ['layers', `Camadas (${tracks.length})`],
              ['clips', `Clipes (${clips.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                filter === id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Results */}
        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {matchingAssets.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 px-2 mb-1.5">
                Arquivos Importados
              </div>
              <div className="space-y-1">
                {matchingAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      onAddAssetToTimeline(a);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/8 text-left transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {a.type === 'video' ? (
                        <FileVideo className="w-4 h-4 text-indigo-400 shrink-0" />
                      ) : a.type === 'audio' ? (
                        <FileAudio className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <FileImage className="w-4 h-4 text-pink-400 shrink-0" />
                      )}
                      <span className="text-xs font-medium text-zinc-100 truncate">
                        {a.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-cyan-400 shrink-0 ml-2">
                      + Adicionar à Timeline
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingTracks.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 px-2 mb-1.5">
                Camadas da Timeline
              </div>
              <div className="space-y-1">
                {matchingTracks.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onHighlightTrack(t.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/8 text-left transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <Layers className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs font-medium text-white">
                        {t.name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-zinc-400">
                        Camada #{idx + 1} · {t.category === 'audio' ? 'Áudio' : 'Vídeo/Objeto'}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400">Ir para camada</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingClips.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 px-2 mb-1.5">
                Clipes e Objetos na Timeline
              </div>
              <div className="space-y-1">
                {matchingClips.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelectClip(c.id, c.startTime + 0.05);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/8 text-left transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {c.type === 'text' ? (
                        <Type className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : c.type === 'caption' ? (
                        <Subtitles className="w-4 h-4 text-cyan-400 shrink-0" />
                      ) : c.type === 'effect' ? (
                        <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                      ) : (
                        <Layers className="w-4 h-4 text-indigo-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">
                          {c.emoji ? `${c.emoji} ` : ''}
                          {c.textStyle?.content || c.name}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          Início {formatShortTime(c.startTime)} · Duração {c.duration.toFixed(1)}s
                          {c.keyframes.length > 0 ? ` · ${c.keyframes.length} keyframes` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-cyan-400 shrink-0 ml-2">
                      Selecionar →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingAssets.length === 0 &&
            matchingTracks.length === 0 &&
            matchingClips.length === 0 && (
              <div className="py-10 text-center text-xs text-zinc-500">
                Nenhum arquivo, camada ou clipe encontrado para “{query}”.
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
