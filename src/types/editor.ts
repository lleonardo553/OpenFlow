export type PerformanceMode = 'performance' | 'normal';

export type PreviewQualityOption = 'auto' | '140p' | '240p' | '360p' | '480p' | '720p' | '1080p' | 'original';

export type ResolutionPresetId =
  | '140p'
  | '240p'
  | '360p'
  | '480p'
  | '720p'
  | '1080p'
  | '1440p'
  | '2160p';

export type AspectRatioId = '16:9' | '9:16' | '1:1' | '4:3' | '21:9';

export type FpsOption = 24 | 30 | 60 | 90 | 120;

export type MediaType = 'video' | 'audio' | 'image';

export type ClipType = 'video' | 'audio' | 'image' | 'text' | 'emoji' | 'caption' | 'effect';

export type TrackCategory = 'visual' | 'audio';

export type EasingType = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';

export type AnimatableProperty = 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'volume';

export interface Keyframe {
  id: string;
  /** Time relative to clip start (seconds) */
  time: number;
  property: AnimatableProperty;
  value: number;
  easing: EasingType;
}

export type InAnimationType =
  | 'none'
  | 'fade-in'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'zoom-in'
  | 'spin-in'
  | 'shake-in'
  | 'bounce-in'
  | 'pop-in'
  | 'flip-in';

export type OutAnimationType =
  | 'none'
  | 'fade-out'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'zoom-out'
  | 'spin-out'
  | 'shake-out'
  | 'shrink-out';

export type ComboAnimationType =
  | 'none'
  | 'float'
  | 'pulse'
  | 'shake-loop'
  | 'spin-loop'
  | 'pendulum'
  | 'heartbeat';

export interface AnimationSettings {
  inType: InAnimationType;
  inDuration: number;
  outType: OutAnimationType;
  outDuration: number;
  comboType: ComboAnimationType;
  comboIntensity: number; // 0.1 to 2.0
}

export interface ChromaKeySettings {
  enabled: boolean;
  keyColor: string; // hex e.g. '#00b140'
  similarity: number; // 0 to 100
  smoothness: number; // 0 to 100
  spillReduction: number; // 0 to 100
  edgeChoke: number; // -50 to 50
  invertMask: boolean;
}

export interface CropSettings {
  top: number; // 0 to 45 (%)
  bottom: number; // 0 to 45 (%)
  left: number; // 0 to 45 (%)
  right: number; // 0 to 45 (%)
  flipH: boolean;
  flipV: boolean;
}

export interface EffectsSettings {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  hue: number; // -180 to 180
  blur: number; // 0 to 30 px
  vignette: number; // 0 to 100
  glitch: number; // 0 to 100
  vhs: number; // 0 to 100
  grayscale: number; // 0 to 100
  sepia: number; // 0 to 100
  pixelate: number; // 0 to 50
  neonGlow: number; // 0 to 100
}

export interface TextStyle {
  content: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  backgroundColor: string;
  backgroundOpacity: number;
  borderRadius: number;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  shadow: boolean;
  letterSpacing: number;
}

export type BlendMode =
  | 'source-over'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'lighten'
  | 'darken';

export interface TransformSettings {
  /** Normalized -100 to 100 relative to canvas center (0,0 = center) */
  x: number;
  y: number;
  /** Scale percentage (100 = fit/default) */
  scale: number;
  /** Rotation in degrees */
  rotation: number;
  /** Opacity 0 to 100 */
  opacity: number;
  blendMode: BlendMode;
}

export interface AudioSettings {
  volume: number; // 0 to 200 (%)
  muted: boolean;
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  pan: number; // -1 to 1
}

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaType;
  mimeType: string;
  extension: string;
  size: number;
  url: string;
  duration: number; // seconds
  width?: number;
  height?: number;
  thumbnail?: string;
  waveform?: number[]; // normalized 0..1 amplitude samples
  createdAt: number;
  isDemo?: boolean;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  name: string;
  type: ClipType;
  assetId?: string;
  /** Position on the global timeline (seconds) */
  startTime: number;
  /** Visible duration on timeline (seconds) */
  duration: number;
  /** Offset into the source media (seconds) */
  trimStart: number;
  /** Total source media duration (for video/audio) */
  sourceDuration: number;
  speed: number;
  transform: TransformSettings;
  crop: CropSettings;
  chromaKey: ChromaKeySettings;
  animation: AnimationSettings;
  effects: EffectsSettings;
  audio: AudioSettings;
  textStyle?: TextStyle;
  emoji?: string;
  keyframes: Keyframe[];
  color?: string;
}

export interface TimelineTrack {
  id: string;
  name: string;
  category: TrackCategory;
  muted: boolean;
  hidden: boolean;
  locked: boolean;
  solo: boolean;
  height: number;
}

export interface ProjectSettings {
  name: string;
  resolution: ResolutionPresetId;
  aspectRatio: AspectRatioId;
  fps: FpsOption;
  backgroundColor: string;
  maxDurationSeconds: number; // up to 10800 (3 hours)
}

export interface HardwareDiagnostics {
  cpuCores: number;
  deviceMemoryGb: number | null;
  gpuRenderer: string;
  benchmarkMs: number;
  score: number; // 0 to 100
  recommendedMode: PerformanceMode;
  reason: string;
  checkedAt: number;
}

export interface ExportConfig {
  filename: string;
  resolution: ResolutionPresetId;
  aspectRatio: AspectRatioId;
  fps: FpsOption;
  format: 'webm' | 'mp4';
  quality: 'low' | 'recommended' | 'high' | 'ultra';
  rangeMode: 'full' | 'custom';
  startTime: number;
  endTime: number;
}
