import React, { useState } from 'react';
import {
  FileAudio,
  FileImage,
  FileVideo,
  Layers,
  MousePointerClick,
  PlusSquare,
  X,
} from 'lucide-react';
import { MediaAsset, TimelineTrack } from '../types/editor';
import { formatShortTime, MAX_LAYERS } from '../utils/constants';

interface AddToTimelineModalProps {
  asset: MediaAsset | null;
  tracks: TimelineTrack[];
  currentTime: number;
  onClose: () => void;
  onPlaceAtMouse: (asset: MediaAsset) => void;
  onPlaceInNewLayer: (asset: MediaAsset, atPlayhead: boolean) => void;
  onPlaceInTrackAtPlayhead: (asset: MediaAsset, trackId: string) => void;
}

export const AddToTimelineModal: React.FC<AddToTimelineModalProps> = ({
  asset,
  tracks,
  currentTime,
  onClose,
  onPlaceAtMouse,
  onPlaceInNewLayer,
  onPlaceInTrackAtPlayhead,
}) => {
  const compatibleTracks = asset
    ? tracks.filter(
        (t) =>
          t.category === (asset.type === 'audio' ? 'audio' : 'visual') && !t.locked
      )
    : [];

  const [selectedTrackId, setSelectedTrackId] = useState<string>('');
  const [newLayerAtPlayhead, setNewLayerAtPlayhead] = useState(true);

  if (!asset) return null;

  const effectiveTrackId =
    compatibleTracks.some((t) => t.id === selectedTrackId)
      ? selectedTrackId
      : compatibleTracks[compatibleTracks.length - 1]?.id || '';

  const canCreateNewLayer = tracks.length < MAX_LAYERS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/12 bg-[#131620] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Asset Preview */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#0f121a] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-9 rounded-lg bg-[#1a1e2b] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
              {asset.thumbnail ? (
                <img
                  src={asset.thumbnail}
                  alt={asset.name}
                  className="w-full h-full object-cover"
                />
              ) : asset.type === 'audio' ? (
                <FileAudio className="w-5 h-5 text-emerald-400" />
              ) : asset.type === 'video' ? (
                <FileVideo className="w-5 h-5 text-indigo-400" />
              ) : (
                <FileImage className="w-5 h-5 text-pink-400" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-white">
                Onde deseja adicionar na Timeline?
              </h3>
              <p className="text-[11px] text-zinc-400 truncate" title={asset.name}>
                {asset.name} · {formatShortTime(asset.duration)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options */}
        <div className="p-5 space-y-3">
          {/* Option 1: Where the mouse is (Interactive placement on timeline) */}
          <button
            type="button"
            onClick={() => {
              onPlaceAtMouse(asset);
              onClose();
            }}
            className="w-full text-left p-3.5 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/22 border border-cyan-400/40 hover:border-cyan-400 transition flex items-start gap-3 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-cyan-400/20 text-cyan-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <MousePointerClick className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                Onde está o mouse (Escolher na Timeline)
                <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-black text-[9px] font-extrabold">
                  PRECISO
                </span>
              </div>
              <p className="text-[11px] text-zinc-300 mt-0.5 leading-relaxed">
                Mova o mouse sobre qualquer camada e instante da timeline e clique para posicionar exatamente lá.
              </p>
            </div>
          </button>

          {/* Option 2: In a New Layer */}
          <div className="rounded-xl bg-[#181c28] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                <PlusSquare className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-white flex items-center justify-between">
                  <span>Em uma Nova Camada</span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {tracks.length}/{MAX_LAYERS}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Cria automaticamente uma nova camada de{' '}
                  {asset.type === 'audio' ? 'Áudio' : 'Vídeo/Sobreposição'} para este arquivo.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1 bg-[#0f121a] rounded-lg p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setNewLayerAtPlayhead(true)}
                  className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                    newLayerAtPlayhead
                      ? 'bg-indigo-500/30 text-indigo-200'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Na agulha ({formatShortTime(currentTime)})
                </button>
                <button
                  type="button"
                  onClick={() => setNewLayerAtPlayhead(false)}
                  className={`px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                    !newLayerAtPlayhead
                      ? 'bg-indigo-500/30 text-indigo-200'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  No início (00:00)
                </button>
              </div>
              <button
                type="button"
                disabled={!canCreateNewLayer}
                onClick={() => {
                  onPlaceInNewLayer(asset, newLayerAtPlayhead);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-bold text-[11px] transition cursor-pointer shrink-0"
              >
                + Nova Camada
              </button>
            </div>
          </div>

          {/* Option 3: Existing Layer at Playhead */}
          {compatibleTracks.length > 0 && (
            <div className="rounded-xl bg-[#181c28] border border-white/8 p-3 space-y-2">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-300">
                <Layers className="w-3.5 h-3.5 text-zinc-400" />
                Ou adicionar direto em uma camada existente (em {formatShortTime(currentTime)}):
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={effectiveTrackId}
                  onChange={(e) => setSelectedTrackId(e.target.value)}
                  className="flex-1 rounded-lg bg-[#0f121a] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                >
                  {compatibleTracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveTrackId) {
                      onPlaceInTrackAtPlayhead(asset, effectiveTrackId);
                      onClose();
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-[11px] transition cursor-pointer shrink-0"
                >
                  Inserir
                </button>
              </div>
            </div>
          )}

          <p className="text-[10px] text-zinc-500 text-center pt-1">
            Dica: você também pode <strong>arrastar</strong> qualquer arquivo direto da biblioteca e soltar em cima da timeline!
          </p>
        </div>
      </div>
    </div>
  );
};
