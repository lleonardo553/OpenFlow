import React from 'react';
import {
  Download,
  FilePlus2,
  Gauge,
  Keyboard,
  MonitorPlay,
  Redo2,
  Search,
  Settings,
  Sparkles,
  Undo2,
  Zap,
} from 'lucide-react';
import { PerformanceMode, ProjectSettings } from '../types/editor';
import { APP_VERSION, MAX_LAYERS } from '../utils/constants';

interface HeaderBarProps {
  projectSettings: ProjectSettings;
  onUpdateProjectName: (name: string) => void;
  performanceMode: PerformanceMode;
  onChangePerformanceMode: (mode: PerformanceMode) => void;
  onOpenDiagnostics: () => void;
  onOpenProjectHub: () => void;
  onOpenShortcuts: () => void;
  onOpenSearch: () => void;
  onOpenProjectSettings: () => void;
  onOpenExport: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  trackCount: number;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  projectSettings,
  onUpdateProjectName,
  performanceMode,
  onChangePerformanceMode,
  onOpenDiagnostics,
  onOpenProjectHub,
  onOpenShortcuts,
  onOpenSearch,
  onOpenProjectSettings,
  onOpenExport,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  trackCount,
}) => {
  return (
    <header className="h-12 shrink-0 bg-[#101219] border-b border-white/8 px-3 flex items-center justify-between gap-2">
      {/* Left: Logo + New/Templates + Project Name + Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow shadow-cyan-500/25">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="leading-none">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm tracking-tight text-white">
                OpenFlow
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                v{APP_VERSION}
              </span>
            </div>
            <span className="text-[10px] text-zinc-500 hidden sm:inline">
              PC Video Studio
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenProjectHub}
          title="Criar Novo Projeto ou escolher Template (Ctrl+N)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-indigo-200 text-[11px] font-bold transition shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Novo / Templates</span>
        </button>

        <input
          type="text"
          value={projectSettings.name}
          onChange={(e) => onUpdateProjectName(e.target.value)}
          className="bg-transparent hover:bg-white/5 focus:bg-[#181b26] border border-transparent focus:border-cyan-500/50 rounded-md px-2 py-1 text-xs font-medium text-zinc-200 outline-none w-32 sm:w-44 truncate transition"
          title="Clique para renomear o projeto"
        />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Refazer (Ctrl+Shift+Z ou Ctrl+Y)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Global Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#171a24] hover:bg-[#1e2230] border border-white/8 text-xs text-zinc-400 hover:text-zinc-200 transition w-56 justify-between cursor-pointer"
        title="Localizar arquivos, camadas e clipes (Ctrl+K)"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          Localizar arquivos e camadas...
        </span>
        <kbd className="px-1.5 py-0.5 text-[10px] rounded bg-white/8 text-zinc-400 font-mono">
          Ctrl+K
        </kbd>
      </button>

      {/* Right: Shortcuts + Mode Toggle + Project Specs + Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Atalhos do CapCut PC (Tecla ?)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#171a24] hover:bg-[#1e2230] border border-white/10 text-[11px] font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden md:inline">Atalhos</span>
        </button>

        {/* Performance vs Normal Toggle */}
        <div className="flex items-center bg-[#171a24] border border-white/10 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => onChangePerformanceMode('performance')}
            title="Modo Desempenho: reduz qualidade da visualização durante a edição (não afeta o vídeo exportado)"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
              performanceMode === 'performance'
                ? 'bg-amber-400 text-black shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Zap className="w-3 h-3" />
            Desempenho
          </button>
          <button
            type="button"
            onClick={() => onChangePerformanceMode('normal')}
            title="Modo Normal: configuração padrão de fábrica com qualidade nativa"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
              performanceMode === 'normal'
                ? 'bg-cyan-400 text-black shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <MonitorPlay className="w-3 h-3" />
            Normal
          </button>
          <button
            type="button"
            onClick={onOpenDiagnostics}
            title="Verificar hardware do PC novamente"
            className="p-1 ml-0.5 rounded-md text-zinc-400 hover:text-cyan-300 hover:bg-white/8 transition cursor-pointer"
          >
            <Gauge className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Project Resolution & FPS Button */}
        <button
          type="button"
          onClick={onOpenProjectSettings}
          className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#171a24] hover:bg-[#1e2230] border border-white/10 text-[11px] text-zinc-300 transition cursor-pointer"
          title="Configurações do projeto (140p até 4K, até 120 FPS)"
        >
          <Settings className="w-3.5 h-3.5 text-zinc-400" />
          <span className="font-semibold text-white">
            {projectSettings.resolution === '2160p' ? '4K' : projectSettings.resolution}
          </span>
          <span className="text-zinc-500">·</span>
          <span>{projectSettings.fps} FPS</span>
          <span className="text-zinc-500">·</span>
          <span className="text-cyan-300">
            {trackCount}/{MAX_LAYERS}
          </span>
        </button>

        {/* Export Button */}
        <button
          type="button"
          onClick={onOpenExport}
          title="Exportar Vídeo (Ctrl+E)"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-cyan-500 hover:from-cyan-300 hover:to-cyan-400 text-black font-bold text-xs shadow-md shadow-cyan-500/20 transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar
        </button>
      </div>
    </header>
  );
};
