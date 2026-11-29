import React from 'react';
import {
  Download,
  FolderPlus,
  Gauge,
  HelpCircle,
  Keyboard,
  Redo2,
  Search,
  Settings,
  Sparkles,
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
    <header className="h-11 shrink-0 bg-[#141416] border-b border-white/[0.07] px-3 flex items-center justify-between gap-2 select-none">
      {/* Left: Minimalist Brand + Project + New/Templates */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0 pr-1">
          <div className="w-6 h-6 rounded-md bg-[#00d2d3] flex items-center justify-center font-black text-[11px] text-black">
            OF
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-bold tracking-tight text-zinc-100">
              OpenFlow
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-400">
              {APP_VERSION}
            </span>
          </div>
        </div>

        <div className="h-4 w-px bg-white/[0.08] shrink-0" />

        <button
          type="button"
          onClick={onOpenProjectHub}
          title="Criar Novo Projeto ou Abrir Templates (Ctrl+N)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#222226] hover:bg-[#2c2c31] border border-white/[0.07] text-[11px] font-medium text-zinc-200 transition shrink-0 cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 text-[#00d2d3]" />
          <span className="hidden sm:inline">Novo / Templates</span>
        </button>

        <input
          type="text"
          value={projectSettings.name}
          onChange={(e) => onUpdateProjectName(e.target.value)}
          aria-label="Nome do projeto"
          className="bg-transparent hover:bg-white/[0.04] focus:bg-[#1e1e22] border border-transparent focus:border-white/15 rounded-md px-2 py-1 text-xs font-medium text-zinc-200 w-32 sm:w-44 truncate outline-none transition"
        />

        <div className="flex items-center gap-0.5 ml-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Desfazer (Ctrl+Z)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.07] disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Refazer (Ctrl+Y)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.07] disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Compact Specs + Minimalist Performance Toggle */}
      <div className="hidden lg:flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenProjectSettings}
          title="Configurações do projeto (Resolução 140p–4K, até 120 FPS)"
          className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] text-[11px] text-zinc-300 transition cursor-pointer"
        >
          <span className="font-semibold text-zinc-100">{resMeta?.shortLabel || '1080p'}</span>
          <span className="text-zinc-600">·</span>
          <span>{projectSettings.fps} FPS</span>
          <span className="text-zinc-600">·</span>
          <span>{projectSettings.aspectRatio}</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-400">
            {trackCount}/{MAX_LAYERS}
          </span>
        </button>

        {/* Minimalist Segmented Control: Normal vs Desempenho */}
        <div className="flex items-center bg-[#1c1c20] border border-white/[0.07] rounded-md p-0.5">
          <button
            type="button"
            onClick={() => onChangePerformanceMode('normal')}
            title="Modo Normal (padrão de fábrica)"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition cursor-pointer ${
              performanceMode === 'normal'
                ? 'bg-[#2e2e34] text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Normal
          </button>
          <button
            type="button"
            onClick={() => onChangePerformanceMode('performance')}
            title="Modo Desempenho (reduz prévia na edição sem afetar a exportação)"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition cursor-pointer ${
              performanceMode === 'performance'
                ? 'bg-[#00d2d3]/20 text-[#00d2d3]'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Zap className="w-3 h-3" />
            Desempenho
          </button>
          <button
            type="button"
            onClick={onOpenDiagnostics}
            title={
              diagnostics
                ? `Diagnóstico de Hardware (${diagnostics.score}/100)`
                : 'Verificação automática de hardware'
            }
            className="px-1.5 py-0.5 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
          >
            <Gauge className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Right: Search, Shortcuts, Settings, Single CapCut Cyan Export Button */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          title="Localizar arquivos e camadas (Ctrl+K)"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] text-[11px] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Localizar</span>
          <kbd className="hidden xl:inline text-[9px] px-1 py-0.5 rounded bg-black/40 text-zinc-500">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Atalhos de Teclado estilo CapCut (? ou F1)"
          className="p-1.5 rounded-md bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenProjectSettings}
          title="Configurações do Projeto"
          className="p-1.5 rounded-md bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenDiagnostics}
          title="Modo Desempenho & Diagnóstico"
          className="lg:hidden p-1.5 rounded-md bg-[#1d1d21] hover:bg-[#26262b] border border-white/[0.07] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="Exportar Vídeo (Ctrl+E)"
          className="flex items-center gap-1.5 px-3.5 py-1 rounded-md bg-[#00d2d3] hover:bg-[#19e3e4] text-black font-bold text-xs transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar
        </button>
      </div>
    </header>
  );
});
