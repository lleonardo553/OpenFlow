import React from 'react';
import { Monitor, Sliders, X } from 'lucide-react';
import {
  AspectRatioId,
  FpsOption,
  ProjectSettings,
  ResolutionPresetId,
} from '../types/editor';
import {
  ASPECT_RATIOS,
  FPS_OPTIONS,
  getCanvasDimensions,
  RESOLUTION_PRESETS,
} from '../utils/constants';

interface ProjectSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ProjectSettings;
  onChange: (next: ProjectSettings) => void;
}

export const ProjectSettingsModal: React.FC<ProjectSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
}) => {
  if (!isOpen) return null;

  const dims = getCanvasDimensions(settings.resolution, settings.aspectRatio);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#141720] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Configurações do Projeto</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Resolution (140p to 4K) */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Resolução do Projeto (140p até 4K UHD)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {RESOLUTION_PRESETS.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, resolution: res.id as ResolutionPresetId })
                  }
                  className={`px-2 py-2 rounded-lg text-xs font-semibold border transition ${
                    settings.resolution === res.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#1a1e2a] border-white/8 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {res.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Proporção da Tela
            </label>
            <select
              value={settings.aspectRatio}
              onChange={(e) =>
                onChange({ ...settings, aspectRatio: e.target.value as AspectRatioId })
              }
              className="w-full rounded-lg bg-[#1a1e2a] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            >
              {ASPECT_RATIOS.map((ar) => (
                <option key={ar.id} value={ar.id}>
                  {ar.label}
                </option>
              ))}
            </select>
          </div>

          {/* Frame Rate (up to 120 FPS) */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Taxa de Quadros (FPS — até 120 FPS)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {FPS_OPTIONS.map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onChange({ ...settings, fps: fps as FpsOption })}
                  className={`py-2 rounded-lg text-xs font-bold border transition ${
                    settings.fps === fps
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#1a1e2a] border-white/8 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          {/* Canvas Background Color */}
          <div className="flex items-center justify-between bg-[#1a1e2a] border border-white/8 rounded-xl px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-zinc-400" />
              <div>
                <div className="text-xs font-semibold text-white">
                  Dimensão Final: {dims.width} × {dims.height} px
                </div>
                <div className="text-[11px] text-zinc-400">
                  Suporte a projetos de até 3 horas (03:00:00) e 30 camadas
                </div>
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-zinc-300">
              Fundo
              <input
                type="color"
                value={settings.backgroundColor}
                onChange={(e) => onChange({ ...settings, backgroundColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-xs transition"
          >
            Aplicar Configurações
          </button>
        </div>
      </div>
    </div>
  );
};
