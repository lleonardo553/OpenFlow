import React from 'react';
import {
  Download,
  FolderPlus,
  Gauge,
  Keyboard,
  Redo2,
  Search,
  Settings,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  HardwareDiagnostics,
  PerformanceMode,
  ProjectSettings,
} from '../types/editor';
import { APP_VERSION, MAX_LAYERS, RESOLUTION_PRESETS } from '../utils/constants';

interface HeaderBarProps {
  projectSettings: ProjectSettings;
  onUpdateProjectName: (name: string) => void;
  performanceMode: PerformanceMode;
  onChangePerformanceMode: (mode: PerformanceMode) => void;
  diagnostics?: HardwareDiagnostics | null;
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

export const HeaderBar: React.FC<HeaderBarProps> = React.memo(({
  projectSettings,
  onUpdateProjectName,
  performanceMode,
  onChangePerformanceMode,
  diagnostics = null,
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
  const resMeta = RESOLUTION_PRESETS.find((r) => r.id === projectSettings.resolution);

  return (
    <header className="h-10 shrink-0 bg-[#0d0d0f] px-3 flex items-center justify-between gap-2 select-none">
      {/* Left: Menu / Brand + New/Templates + Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-5 h-5 rounded bg-white text-black flex items-center justify-center font-black text-[10px] tracking-tighter">
            OF
          </div>
          <span className="text-xs font-semibold text-zinc-200">OpenFlow</span>
          <span className="text-[10px] text-zinc-500 font-medium">{APP_VERSION}</span>
        </div>

        <div className="h-3.5 w-px bg-white/[0.08]" />

        <button
          type="button"
          onClick={onOpenProjectHub}
          title="Novo Projeto ou Templates (Ctrl+N)"
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#1b1b1e] hover:bg-[#252529] text-[11px] font-medium text-zinc-300 hover:text-white transition cursor-pointer shrink-0"
        >
          <FolderPlus className="w-3.5 h-3.5 text-[#00c4cc]" />
          <span className="hidden sm:inline">Novo / Templates</span>
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Desfazer (Ctrl+Z)"
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 transition cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Refazer (Ctrl+Y)"
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 transition cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Project Name (just like CapCut Desktop PC centered title) + Specs */}
      <div className="flex items-center gap-2 min-w-0">
        <input
          type="text"
          value={projectSettings.name}
          onChange={(e) => onUpdateProjectName(e.target.value)}
          aria-label="Nome do projeto"
          className="bg-transparent hover:bg-white/[0.04] focus:bg-[#1a1a1e] rounded px-2 py-0.5 text-xs font-medium text-zinc-200 text-center w-36 sm:w-48 truncate outline-none transition"
        />
        <button
          type="button"
          onClick={onOpenProjectSettings}
          title="Resolução (140p–4K) · FPS (até 120) · Camadas (até 30)"
          className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1a1a1d] hover:bg-[#242428] text-[10px] text-zinc-400 hover:text-zinc-200 transition cursor-pointer shrink-0"
        >
          <span>{resMeta?.shortLabel || '1080p'}</span>
          <span className="text-zinc-600">·</span>
          <span>{projectSettings.fps}fps</span>
          <span className="text-zinc-600">·</span>
          <span>
            {trackCount}/{MAX_LAYERS}
          </span>
        </button>
      </div>

      {/* Right: Mode Toggle, Search, Shortcuts, Settings, CapCut Cyan Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden lg:flex items-center bg-[#18181b] rounded p-0.5 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => onChangePerformanceMode('normal')}
            title="Modo Normal (padrão de fábrica)"
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${
              performanceMode === 'normal'
                ? 'bg-[#2a2a30] text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Normal
          </button>
          <button
            type="button"
            onClick={() => onChangePerformanceMode('performance')}
            title="Modo Desempenho (reduz prévia na edição sem afetar a exportação)"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${
              performanceMode === 'performance'
                ? 'bg-[#00c4cc]/20 text-[#00c4cc]'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Zap className="w-2.5 h-2.5" />
            Desempenho
          </button>
          <button
            type="button"
            onClick={onOpenDiagnostics}
            title={
              diagnostics
                ? `Diagnóstico de Hardware (${diagnostics.score}/100)`
                : 'Diagnóstico de Hardware'
            }
            className="px-1 py-0.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            <Gauge className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          title="Localizar arquivos e camadas (Ctrl+K)"
          className="p-1.5 rounded bg-[#1a1a1d] hover:bg-[#252529] text-zinc-400 hover:text-white transition cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Atalhos estilo CapCut (? ou F1)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1a1a1d] hover:bg-[#252529] text-[11px] text-zinc-300 hover:text-white transition cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5 text-zinc-400" />
          <span className="hidden xl:inline">Atalhos</span>
        </button>

        <button
          type="button"
          onClick={onOpenProjectSettings}
          title="Configurações do Projeto"
          className="p-1.5 rounded bg-[#1a1a1d] hover:bg-[#252529] text-zinc-400 hover:text-white transition cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="Exportar Vídeo (Ctrl+E)"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#00c4cc] hover:bg-[#19d6de] text-black font-semibold text-xs transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar
        </button>
      </div>
    </header>
  );
});
