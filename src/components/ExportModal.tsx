import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Film,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AspectRatioId,
  ExportConfig,
  FpsOption,
  MediaAsset,
  PerformanceMode,
  ProjectSettings,
  ResolutionPresetId,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';
import {
  ASPECT_RATIOS,
  formatFileSize,
  formatShortTime,
  FPS_OPTIONS,
  getCanvasDimensions,
  MAX_EXPORT_DURATION_SECONDS,
  RESOLUTION_PRESETS,
} from '../utils/constants';
import { ExportProgress, exportTimelineVideo } from '../engine/exportEngine';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectSettings: ProjectSettings;
  performanceMode: PerformanceMode;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  timelineDuration: number;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  projectSettings,
  performanceMode,
  tracks,
  clips,
  assets,
  timelineDuration,
}) => {
  const safeDuration = Math.min(
    MAX_EXPORT_DURATION_SECONDS,
    Math.max(1, Number(timelineDuration.toFixed(1)))
  );

  const [config, setConfig] = useState<ExportConfig>({
    filename: projectSettings.name || 'OpenFlow_Video',
    resolution: projectSettings.resolution,
    aspectRatio: projectSettings.aspectRatio,
    fps: projectSettings.fps,
    format: 'mp4',
    quality: 'recommended',
    rangeMode: 'full',
    startTime: 0,
    endTime: safeDuration,
  });

  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFilename, setResultFilename] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      setConfig((prev) => ({
        ...prev,
        filename: projectSettings.name || 'OpenFlow_Video',
        resolution: projectSettings.resolution,
        aspectRatio: projectSettings.aspectRatio,
        fps: projectSettings.fps,
        startTime: 0,
        endTime: Math.min(MAX_EXPORT_DURATION_SECONDS, Math.max(1, Number(timelineDuration.toFixed(1)))),
      }));
      setErrorMsg(null);
      if (!exporting) {
        setProgress(null);
      }
    }
  }, [isOpen, projectSettings, timelineDuration]);

  const dims = getCanvasDimensions(config.resolution, config.aspectRatio);
  const exportDuration = Math.min(
    MAX_EXPORT_DURATION_SECONDS,
    Math.max(0.5, (config.rangeMode === 'full' ? safeDuration : config.endTime - config.startTime))
  );

  const estimatedBytes = useMemo(() => {
    const preset = RESOLUTION_PRESETS.find((r) => r.id === config.resolution) ?? RESOLUTION_PRESETS[5];
    const qMult =
      config.quality === 'low'
        ? 0.55
        : config.quality === 'high'
        ? 1.45
        : config.quality === 'ultra'
        ? 2.1
        : 1.0;
    const fpsMult = config.fps > 60 ? 1.45 : config.fps >= 60 ? 1.25 : 1.0;
    const bytesPerSec = ((preset.bitrateMbps * qMult * fpsMult + 0.192) * 1_000_000) / 8;
    return Math.round(bytesPerSec * exportDuration);
  }, [config.resolution, config.quality, config.fps, exportDuration]);

  const handleStartExport = async () => {
    setErrorMsg(null);
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);

    const runConfig: ExportConfig = {
      ...config,
      startTime: config.rangeMode === 'full' ? 0 : Math.max(0, config.startTime),
      endTime:
        config.rangeMode === 'full'
          ? safeDuration
          : Math.min(MAX_EXPORT_DURATION_SECONDS, Math.max(config.startTime + 0.5, config.endTime)),
    };

    try {
      const { blob, filename } = await exportTimelineVideo({
        config: runConfig,
        tracks,
        clips,
        assets,
        projectSettings,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });

      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setResultFilename(filename);

      // Auto trigger download
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        setProgress({
          percent: 0,
          currentTime: 0,
          totalDuration: exportDuration,
          renderedFrames: 0,
          totalFrames: 0,
          phase: 'cancelled',
          message: 'Exportação cancelada pelo usuário.',
        });
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao exportar vídeo.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={() => !exporting && onClose()}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-white/12 bg-[#131620] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#10131c]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Exportar Vídeo — OpenFlow v1.0</h3>
              <p className="text-[11px] text-zinc-400">
                140p até 4K UHD · Até 120 FPS · Suporte até 3 horas (03:00:00)
              </p>
            </div>
          </div>
          {!exporting && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {performanceMode === 'performance' && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-200">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Modo Desempenho ativo na edição:</strong> sua exportação ignora a redução de prévia e renderiza 100% na resolução escolhida abaixo ({dims.width}×{dims.height}).
              </span>
            </div>
          )}

          {/* Filename & Format */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Nome do Arquivo
              </label>
              <input
                type="text"
                disabled={exporting}
                value={config.filename}
                onChange={(e) => setConfig({ ...config, filename: e.target.value })}
                className="w-full rounded-lg bg-[#1a1e2a] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Formato
              </label>
              <select
                disabled={exporting}
                value={config.format}
                onChange={(e) =>
                  setConfig({ ...config, format: e.target.value as 'mp4' | 'webm' })
                }
                className="w-full rounded-lg bg-[#1a1e2a] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                <option value="mp4">MP4 (H.264 / compatível)</option>
                <option value="webm">WebM (VP9 + Opus)</option>
              </select>
            </div>
          </div>

          {/* Resolution (140p to 4K) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold text-zinc-400">
                Resolução de Saída (140p até 4K)
              </label>
              <span className="text-[11px] font-mono text-cyan-300">
                {dims.width} × {dims.height} px
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {RESOLUTION_PRESETS.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  disabled={exporting}
                  onClick={() =>
                    setConfig({ ...config, resolution: res.id as ResolutionPresetId })
                  }
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border transition ${
                    config.resolution === res.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#1a1e2a] border-white/8 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {res.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio + FPS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Proporção
              </label>
              <select
                disabled={exporting}
                value={config.aspectRatio}
                onChange={(e) =>
                  setConfig({ ...config, aspectRatio: e.target.value as AspectRatioId })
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

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Taxa de Quadros (até 120 FPS)
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {FPS_OPTIONS.map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    disabled={exporting}
                    onClick={() => setConfig({ ...config, fps: fps as FpsOption })}
                    className={`py-2 rounded-lg text-[11px] font-bold border transition ${
                      config.fps === fps
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-[#1a1e2a] border-white/8 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {fps}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quality & Duration Range (up to 3 hours) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Taxa de Bits / Qualidade
              </label>
              <select
                disabled={exporting}
                value={config.quality}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    quality: e.target.value as ExportConfig['quality'],
                  })
                }
                className="w-full rounded-lg bg-[#1a1e2a] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                <option value="low">Baixa (Arquivo menor)</option>
                <option value="recommended">Recomendada (Equilibrada)</option>
                <option value="high">Alta (Qualidade YouTube/Pro)</option>
                <option value="ultra">Ultra Master (Bitrate Máximo)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Intervalo de Exportação (máx. 03:00:00)
              </label>
              <div className="flex items-center gap-2">
                <select
                  disabled={exporting}
                  value={config.rangeMode}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rangeMode: e.target.value as 'full' | 'custom',
                    })
                  }
                  className="flex-1 rounded-lg bg-[#1a1e2a] border border-white/10 px-2.5 py-2 text-xs text-white outline-none"
                >
                  <option value="full">
                    Timeline Completa ({formatShortTime(safeDuration)})
                  </option>
                  <option value="custom">Personalizado (até 3 horas)</option>
                </select>
              </div>
            </div>
          </div>

          {config.rangeMode === 'custom' && (
            <div className="grid grid-cols-2 gap-3 bg-[#181b26] border border-white/8 rounded-xl p-3">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Início (segundos)
                </label>
                <input
                  type="number"
                  min={0}
                  max={MAX_EXPORT_DURATION_SECONDS - 1}
                  step={0.5}
                  disabled={exporting}
                  value={config.startTime}
                  onChange={(e) =>
                    setConfig({ ...config, startTime: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full rounded-lg bg-[#10121a] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Fim (segundos — máx. 10800s = 3h)
                </label>
                <input
                  type="number"
                  min={1}
                  max={MAX_EXPORT_DURATION_SECONDS}
                  step={0.5}
                  disabled={exporting}
                  value={config.endTime}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      endTime: Math.min(
                        MAX_EXPORT_DURATION_SECONDS,
                        Math.max(1, Number(e.target.value))
                      ),
                    })
                  }
                  className="w-full rounded-lg bg-[#10121a] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          )}

          {/* Summary Strip */}
          <div className="rounded-xl bg-[#181b26] border border-white/8 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-zinc-300">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>
                Duração: <strong className="text-white">{formatShortTime(exportDuration)}</strong>
              </span>
            </div>
            <div className="text-zinc-300">
              Tamanho estimado: <strong className="text-white">~{formatFileSize(estimatedBytes)}</strong>
            </div>
            <div className="text-zinc-300">
              Limite OpenFlow: <strong className="text-cyan-300">3h · 4K · 120 FPS</strong>
            </div>
          </div>

          {/* Progress Display */}
          {progress && (
            <div className="rounded-xl bg-[#10121a] border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-2">
                  {progress.phase === 'done' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                  {progress.message}
                </span>
                <span className="font-mono font-bold text-cyan-300">
                  {progress.percent}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              {resultUrl && progress.phase === 'done' && (
                <div className="pt-1 flex items-center justify-between">
                  <span className="text-[11px] text-emerald-300">
                    Arquivo salvo: {resultFilename}
                  </span>
                  <a
                    href={resultUrl}
                    download={resultFilename}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:text-cyan-200 underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar novamente
                  </a>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 flex items-center gap-2 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 bg-[#10131c] flex items-center justify-between">
          {exporting ? (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-xs font-bold transition"
            >
              Cancelar Exportação
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/8 text-xs font-semibold transition"
            >
              Fechar
            </button>
          )}

          <button
            type="button"
            disabled={exporting || clips.length === 0}
            onClick={handleStartExport}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 hover:from-cyan-300 hover:to-indigo-400 disabled:opacity-40 text-black font-bold text-xs shadow-lg shadow-cyan-500/20 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Exportando Vídeo...' : `Exportar ${config.resolution === '2160p' ? '4K' : config.resolution} (${config.fps} FPS)`}
          </button>
        </div>
      </div>
    </div>
  );
};
