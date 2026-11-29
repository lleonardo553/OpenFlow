import { HardwareDiagnostics, PerformanceMode, PreviewQualityOption } from '../types/editor';

const STORAGE_SETUP_KEY = 'openflow_v1_setup_completed';
const STORAGE_MODE_KEY = 'openflow_v1_performance_mode';
const STORAGE_DIAG_KEY = 'openflow_v1_hardware_diag';

export function hasCompletedFirstRun(): boolean {
  try {
    return localStorage.getItem(STORAGE_SETUP_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getSavedPerformanceMode(): PerformanceMode {
  try {
    const v = localStorage.getItem(STORAGE_MODE_KEY);
    return v === 'performance' ? 'performance' : 'normal';
  } catch {
    return 'normal';
  }
}

export function getSavedDiagnostics(): HardwareDiagnostics | null {
  try {
    const raw = localStorage.getItem(STORAGE_DIAG_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as HardwareDiagnostics;
  } catch {
    return null;
  }
}

export function savePerformanceSetup(mode: PerformanceMode, diag?: HardwareDiagnostics): void {
  try {
    localStorage.setItem(STORAGE_SETUP_KEY, 'true');
    localStorage.setItem(STORAGE_MODE_KEY, mode);
    if (diag) {
      localStorage.setItem(STORAGE_DIAG_KEY, JSON.stringify(diag));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function detectGpuRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return 'Renderizador de Software (Sem WebGL)';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
      if (typeof renderer === 'string' && renderer.trim().length > 0) {
        return renderer.trim();
      }
    }
    return String(gl.getParameter(gl.RENDERER) || 'GPU WebGL Padrão');
  } catch {
    return 'GPU Não Identificada';
  }
}

/**
 * Runs a quick real offscreen Canvas 2D compositing & pixel-manipulation micro-benchmark
 * to measure the PC's actual video editing preview throughput.
 */
function runCanvasBenchmark(): number {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 120;

    const start = performance.now();
    // Simulate multi-layer compositing + pixel pass
    for (let i = 0; i < 12; i++) {
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, `hsl(${(i * 30) % 360}, 70%, 40%)`);
      grad.addColorStop(1, '#111827');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.translate(480, 270);
      ctx.rotate(i * 0.2);
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(-180, -100, 360, 200);
      ctx.restore();
    }
    // One pixel buffer read (similar to chroma key frame cost)
    const img = ctx.getImageData(0, 0, 320, 180);
    const d = img.data;
    for (let p = 0; p < d.length; p += 4) {
      d[p] = (d[p] + 10) & 255;
    }
    ctx.putImageData(img, 0, 0);

    return Math.max(1, Math.round(performance.now() - start));
  } catch {
    return 80;
  }
}

export async function runHardwareDiagnostics(): Promise<HardwareDiagnostics> {
  // Small yield so UI shows scanning state smoothly
  await new Promise((r) => setTimeout(r, 420));

  const cpuCores = navigator.hardwareConcurrency || 4;
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  const deviceMemoryGb = typeof navWithMem.deviceMemory === 'number' ? navWithMem.deviceMemory : null;
  const gpuRenderer = detectGpuRenderer();
  const benchmarkMs = runCanvasBenchmark();

  const lowerGpu = gpuRenderer.toLowerCase();
  const isSoftwareGpu =
    lowerGpu.includes('swiftshader') ||
    lowerGpu.includes('llvmpipe') ||
    lowerGpu.includes('software') ||
    lowerGpu.includes('microsoft basic');

  let score = 50;

  // CPU score
  if (cpuCores >= 12) score += 24;
  else if (cpuCores >= 8) score += 18;
  else if (cpuCores >= 6) score += 10;
  else if (cpuCores <= 4) score -= 12;

  // RAM score
  if (deviceMemoryGb !== null) {
    if (deviceMemoryGb >= 16) score += 18;
    else if (deviceMemoryGb >= 8) score += 10;
    else if (deviceMemoryGb <= 4) score -= 18;
  }

  // GPU check
  if (isSoftwareGpu) {
    score -= 25;
  } else if (
    lowerGpu.includes('rtx') ||
    lowerGpu.includes('rx 6') ||
    lowerGpu.includes('rx 7') ||
    lowerGpu.includes('apple m') ||
    lowerGpu.includes('gtx 16') ||
    lowerGpu.includes('radeon pro')
  ) {
    score += 18;
  }

  // Canvas benchmark timing
  if (benchmarkMs <= 20) score += 16;
  else if (benchmarkMs <= 45) score += 8;
  else if (benchmarkMs >= 95) score -= 20;
  else if (benchmarkMs >= 65) score -= 10;

  score = Math.max(10, Math.min(100, Math.round(score)));

  const recommendedMode: PerformanceMode = score >= 62 ? 'normal' : 'performance';

  let reason = '';
  if (recommendedMode === 'normal') {
    reason = `Seu PC obteve pontuação ${score}/100 (${cpuCores} núcleos${
      deviceMemoryGb ? `, ~${deviceMemoryGb} GB RAM` : ''
    }, teste de quadro em ${benchmarkMs} ms). O Modo Normal entrega visualização nativa sem perda durante a edição.`;
  } else {
    reason = `Detectamos pontuação ${score}/100 (${cpuCores} núcleos${
      deviceMemoryGb ? `, ~${deviceMemoryGb} GB RAM` : ''
    }, teste em ${benchmarkMs} ms${
      isSoftwareGpu ? ', aceleração GPU limitada' : ''
    }). Recomendamos o Modo Desempenho para edição fluida — a qualidade da exportação final continua 100% original!`;
  }

  return {
    cpuCores,
    deviceMemoryGb,
    gpuRenderer,
    benchmarkMs,
    score,
    recommendedMode,
    reason,
    checkedAt: Date.now(),
  };
}

/**
 * Resolves the effective backing canvas resolution scale for LIVE PREVIEW.
 * Export ALWAYS ignores this and uses full project/export dimensions.
 */
export function resolvePreviewDimensions(
  projectWidth: number,
  projectHeight: number,
  performanceMode: PerformanceMode,
  previewQuality: PreviewQualityOption
): { width: number; height: number; scale: number; label: string } {
  const aspect = projectWidth / Math.max(1, projectHeight);

  if (previewQuality !== 'auto' && previewQuality !== 'original') {
    const targetH = parseInt(previewQuality.replace('p', ''), 10);
    if (!Number.isNaN(targetH)) {
      const clampedH = Math.min(projectHeight, targetH);
      const clampedW = Math.max(2, Math.round((clampedH * aspect) / 2) * 2);
      return {
        width: clampedW,
        height: Math.max(2, Math.round(clampedH / 2) * 2),
        scale: clampedH / projectHeight,
        label: `${clampedH}p`,
      };
    }
  }

  if (previewQuality === 'original') {
    return {
      width: projectWidth,
      height: projectHeight,
      scale: 1,
      label: `Original (${projectHeight}p)`,
    };
  }

  // Auto mode depends on PerformanceMode!
  if (performanceMode === 'performance') {
    // Cap preview height to max 480p (or half of project if smaller, min 140p)
    const maxPerfH = projectHeight > 720 ? 480 : Math.max(140, Math.round(projectHeight * 0.55));
    const h = Math.min(projectHeight, maxPerfH);
    const w = Math.max(2, Math.round((h * aspect) / 2) * 2);
    return {
      width: w,
      height: Math.max(2, Math.round(h / 2) * 2),
      scale: h / projectHeight,
      label: `Desempenho (${h}p)`,
    };
  }

  // Normal mode (Fábrica): preserves full native preview resolution up to 1080p or original
  return {
    width: projectWidth,
    height: projectHeight,
    scale: 1,
    label: `Normal (${projectHeight}p)`,
  };
}
