import React, { useState } from 'react';
import {
  Clapperboard,
  FilePlus2,
  LayoutTemplate,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AspectRatioId,
  FpsOption,
  ResolutionPresetId,
} from '../types/editor';
import {
  ASPECT_RATIOS,
  FPS_OPTIONS,
  getCanvasDimensions,
  RESOLUTION_PRESETS,
} from '../utils/constants';
import { EDITOR_TEMPLATES, EditorTemplate } from '../utils/templates';

interface ProjectHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateBlankProject: (params: {
    name: string;
    resolution: ResolutionPresetId;
    aspectRatio: AspectRatioId;
    fps: FpsOption;
    backgroundColor: string;
  }) => void;
  onUseTemplate: (templateId: string) => void;
}

const CATEGORIES: ('Todos' | EditorTemplate['category'])[] = [
  'Todos',
  'Redes Sociais',
  'YouTube',
  'Podcast',
  'Cinema',
  'Chroma Key',
  'Marketing',
];

export const ProjectHubModal: React.FC<ProjectHubModalProps> = ({
  isOpen,
  onClose,
  onCreateBlankProject,
  onUseTemplate,
}) => {
  const [tab, setTab] = useState<'new' | 'templates'>('templates');
  const [category, setCategory] = useState<'Todos' | EditorTemplate['category']>('Todos');

  // New blank project form state
  const [name, setName] = useState('Novo Projeto OpenFlow');
  const [resolution, setResolution] = useState<ResolutionPresetId>('1080p');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('16:9');
  const [fps, setFps] = useState<FpsOption>(60);
  const [backgroundColor, setBackgroundColor] = useState('#000000');

  if (!isOpen) return null;

  const dims = getCanvasDimensions(resolution, aspectRatio);
  const filteredTemplates =
    category === 'Todos'
      ? EDITOR_TEMPLATES
      : EDITOR_TEMPLATES.filter((t) => t.category === category);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateBlankProject({ name, resolution, aspectRatio, fps, backgroundColor });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-white/12 bg-[#12151f] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 bg-[#0e111a] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow">
              <Clapperboard className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Novo Projeto & Templates OpenFlow
              </h2>
              <p className="text-[11px] text-zinc-400">
                Crie um projeto do zero (140p até 4K · 120 FPS) ou comece com um template pronto estilo CapCut
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-white/8 bg-[#10131d] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === 'new'
                ? 'bg-cyan-400 text-black shadow'
                : 'bg-[#181c28] text-zinc-300 hover:text-white'
            }`}
          >
            <FilePlus2 className="w-4 h-4" />
            Criar Novo Projeto em Branco
          </button>
          <button
            type="button"
            onClick={() => setTab('templates')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === 'templates'
                ? 'bg-cyan-400 text-black shadow'
                : 'bg-[#181c28] text-zinc-300 hover:text-white'
            }`}
          >
            <LayoutTemplate className="w-4 h-4" />
            Templates do Editor ({EDITOR_TEMPLATES.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'new' ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                    Nome do Projeto
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Meu Vídeo 4K"
                    className="w-full rounded-xl bg-[#181c28] border border-white/10 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                    Proporção da Tela
                  </label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatioId)}
                    className="w-full rounded-xl bg-[#181c28] border border-white/10 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  >
                    {ASPECT_RATIOS.map((ar) => (
                      <option key={ar.id} value={ar.id}>
                        {ar.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-zinc-400">
                    Resolução (140p até 4K UHD)
                  </label>
                  <span className="text-[11px] font-mono text-cyan-300">
                    {dims.width} × {dims.height} px
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {RESOLUTION_PRESETS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setResolution(r.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        resolution === r.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#181c28] border-white/8 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      {r.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1.5">
                    Taxa de Quadros (FPS — até 120 FPS)
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {FPS_OPTIONS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFps(f)}
                        className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          fps === f
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-[#181c28] border-white/8 text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-end">
                  <div className="w-full rounded-xl bg-[#181c28] border border-white/8 px-3.5 py-2 flex items-center justify-between">
                    <span className="text-xs text-zinc-300 font-medium">
                      Cor de Fundo do Canvas
                    </span>
                    <input
                      type="color"
                      value={backgroundColor}
                      onChange={(e) => setBackgroundColor(e.target.value)}
                      className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-between border-t border-white/10">
                <span className="text-[11px] text-zinc-500">
                  Começa limpo com 4 camadas prontas (expansível até 30 camadas).
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 hover:from-cyan-300 hover:to-indigo-400 text-black font-bold text-xs shadow-lg shadow-cyan-500/20 transition cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  Criar Projeto Agora
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Category Filter */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                      category === cat
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
                        : 'bg-[#181c28] text-zinc-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Templates Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="group rounded-2xl bg-[#181c28] border border-white/8 hover:border-cyan-400/60 overflow-hidden flex flex-col transition"
                  >
                    <div
                      className={`h-28 bg-gradient-to-br ${tpl.accentGradient} p-3 flex flex-col justify-between relative`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-[10px] font-bold text-white">
                          {tpl.badge}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/55 text-[10px] font-mono text-zinc-200">
                          {tpl.durationLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-white/90 drop-shadow">
                          {tpl.category}
                        </span>
                        <Sparkles className="w-4 h-4 text-white/90 drop-shadow" />
                      </div>
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <h3 className="text-xs font-bold text-white">{tpl.name}</h3>
                        <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUseTemplate(tpl.id);
                          onClose();
                        }}
                        className="w-full py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-400 text-cyan-200 hover:text-black border border-cyan-500/30 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Usar Template
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
