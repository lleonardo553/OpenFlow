import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Gauge,
  HardDrive,
  MonitorPlay,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { HardwareDiagnostics, PerformanceMode } from '../types/editor';
import { APP_VERSION } from '../utils/constants';
import { runHardwareDiagnostics } from '../utils/hardwareCheck';

interface FirstRunModalProps {
  isOpen: boolean;
  initialMode: PerformanceMode;
  onConfirm: (mode: PerformanceMode, diagnostics: HardwareDiagnostics) => void;
  canClose?: boolean;
  onClose?: () => void;
}

export const FirstRunModal: React.FC<FirstRunModalProps> = ({
  isOpen,
  initialMode,
  onConfirm,
  canClose = false,
  onClose,
}) => {
  const [scanning, setScanning] = useState(true);
  const [diagnostics, setDiagnostics] = useState<HardwareDiagnostics | null>(null);
  const [selectedMode, setSelectedMode] = useState<PerformanceMode>(initialMode);

  const performScan = async () => {
    setScanning(true);
    const diag = await runHardwareDiagnostics();
    setDiagnostics(diag);
    setSelectedMode(diag.recommendedMode);
    setScanning(false);
  };

  useEffect(() => {
    if (isOpen) {
      performScan();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#12141c] shadow-2xl overflow-hidden">
        {/* Top Banner */}
        <div className="relative px-6 pt-6 pb-5 bg-gradient-to-r from-[#0e1525] via-[#13182b] to-[#1a142d] border-b border-white/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
                <MonitorPlay className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-white">
                    Bem-vindo ao OpenFlow
                  </h2>
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                    v{APP_VERSION}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Verificação automática de hardware para escolher o melhor modo de edição no seu PC
                </p>
              </div>
            </div>
            {canClose && onClose && (
              <button
                onClick={onClose}
                className="text-xs text-zinc-400 hover:text-white px-2.5 py-1 rounded-lg hover:bg-white/10 transition"
              >
                Fechar
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {scanning ? (
            <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin" />
                <Cpu className="w-7 h-7 text-cyan-300 absolute inset-0 m-auto" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Analisando CPU, Memória RAM, GPU e taxa de renderização...
                </p>
                <p className="text-xs text-zinc-400 mt-1">
                  Testando composição em tempo real para definir entre Modo Desempenho e Modo Normal
                </p>
              </div>
            </div>
          ) : (
            diagnostics && (
              <>
                {/* Hardware Telemetry Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-[#181b26] border border-white/8 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                      Processador
                    </div>
                    <div className="text-sm font-bold text-white mt-1">
                      {diagnostics.cpuCores} Núcleos
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#181b26] border border-white/8 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <HardDrive className="w-3.5 h-3.5 text-indigo-400" />
                      Memória RAM
                    </div>
                    <div className="text-sm font-bold text-white mt-1">
                      {diagnostics.deviceMemoryGb ? `${diagnostics.deviceMemoryGb} GB+` : 'Auto'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#181b26] border border-white/8 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <Gauge className="w-3.5 h-3.5 text-emerald-400" />
                      Benchmark
                    </div>
                    <div className="text-sm font-bold text-white mt-1">
                      {diagnostics.benchmarkMs} ms ({diagnostics.score}/100)
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#181b26] border border-white/8 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      GPU WebGL
                    </div>
                    <div
                      className="text-xs font-semibold text-white mt-1 truncate"
                      title={diagnostics.gpuRenderer}
                    >
                      {diagnostics.gpuRenderer}
                    </div>
                  </div>
                </div>

                {/* Recommendation Box */}
                <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/25 px-4 py-3 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-cyan-100 leading-relaxed">
                    <span className="font-bold text-cyan-300">
                      Recomendação Automática:{' '}
                      {diagnostics.recommendedMode === 'performance'
                        ? 'Modo Desempenho'
                        : 'Modo Normal (Fábrica)'}
                    </span>
                    <p className="text-zinc-300 mt-0.5">{diagnostics.reason}</p>
                  </div>
                </div>

                {/* Mode Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Desempenho */}
                  <button
                    type="button"
                    onClick={() => setSelectedMode('performance')}
                    className={`text-left rounded-xl p-4 border-2 transition-all relative ${
                      selectedMode === 'performance'
                        ? 'border-amber-400 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                        : 'border-white/10 bg-[#181b26] hover:border-white/25'
                    }`}
                  >
                    {diagnostics.recommendedMode === 'performance' && (
                      <span className="absolute top-3 right-3 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-full bg-amber-400 text-black">
                        Recomendado
                      </span>
                    )}
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                        <Zap className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-sm">Modo Desempenho</h3>
                        <p className="text-[11px] text-amber-300/90">Edição ultra fluida</p>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      Reduz a qualidade da <strong>visualização durante a edição</strong> (proxy até 480p) para manter 60–120 FPS suaves mesmo com 30 camadas e Chroma Key.
                    </p>
                    <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Não altera a qualidade do vídeo exportado!
                    </div>
                  </button>

                  {/* Normal */}
                  <button
                    type="button"
                    onClick={() => setSelectedMode('normal')}
                    className={`text-left rounded-xl p-4 border-2 transition-all relative ${
                      selectedMode === 'normal'
                        ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/10'
                        : 'border-white/10 bg-[#181b26] hover:border-white/25'
                    }`}
                  >
                    {diagnostics.recommendedMode === 'normal' && (
                      <span className="absolute top-3 right-3 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-full bg-cyan-400 text-black">
                        Recomendado
                      </span>
                    )}
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="w-9 h-9 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                        <MonitorPlay className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-sm">Modo Normal</h3>
                        <p className="text-[11px] text-cyan-300/90">Padrão de fábrica</p>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      Não muda nada — mantém o OpenFlow como vem de fábrica, com pré-visualização em resolução nativa total e sombras/efeitos completos no player.
                    </p>
                    <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-cyan-300 font-medium">
                      <Sparkles className="w-3.5 h-3.5" />
                      Fidelidade visual máxima 1:1 (até 4K)
                    </div>
                  </button>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={performScan}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white px-3 py-2 rounded-lg hover:bg-white/5 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reavaliar PC
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirm(selectedMode, diagnostics)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 hover:from-cyan-300 hover:to-indigo-400 text-black font-bold text-sm shadow-lg shadow-cyan-500/25 transition cursor-pointer"
                  >
                    Iniciar no {selectedMode === 'performance' ? 'Modo Desempenho' : 'Modo Normal'}
                  </button>
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
};
