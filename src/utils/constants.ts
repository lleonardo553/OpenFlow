import {
  AnimationSettings,
  AspectRatioId,
  AudioSettings,
  ChromaKeySettings,
  ComboAnimationType,
  CropSettings,
  EffectsSettings,
  FpsOption,
  InAnimationType,
  OutAnimationType,
  ResolutionPresetId,
  TextStyle,
  TransformSettings,
} from '../types/editor';

export const APP_VERSION = '1.0';
export const MAX_LAYERS = 30;
/** 3 Hours in seconds (3 * 60 * 60) */
export const MAX_EXPORT_DURATION_SECONDS = 10800;

export const SUPPORTED_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.webm',
  '.mp3',
  '.wav',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
];

export const FILE_ACCEPT_STRING =
  'video/mp4,video/quicktime,video/webm,audio/mpeg,audio/mp3,audio/wav,audio/x-wav,image/png,image/jpeg,image/webp,image/gif,.mp4,.mov,.webm,.mp3,.wav,.png,.jpg,.jpeg,.webp,.gif';

export interface ResolutionPreset {
  id: ResolutionPresetId;
  label: string;
  shortLabel: string;
  height: number;
  bitrateMbps: number;
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { id: '140p', label: '140p (Ultra Leve)', shortLabel: '140p', height: 140, bitrateMbps: 0.35 },
  { id: '240p', label: '240p (Leve)', shortLabel: '240p', height: 240, bitrateMbps: 0.7 },
  { id: '360p', label: '360p (SD Baixo)', shortLabel: '360p', height: 360, bitrateMbps: 1.4 },
  { id: '480p', label: '480p (SD Padrão)', shortLabel: '480p', height: 480, bitrateMbps: 2.5 },
  { id: '720p', label: '720p (HD)', shortLabel: '720p HD', height: 720, bitrateMbps: 5.5 },
  { id: '1080p', label: '1080p (Full HD)', shortLabel: '1080p FHD', height: 1080, bitrateMbps: 10 },
  { id: '1440p', label: '1440p (2K QHD)', shortLabel: '2K QHD', height: 1440, bitrateMbps: 20 },
  { id: '2160p', label: '2160p (4K UHD)', shortLabel: '4K UHD', height: 2160, bitrateMbps: 42 },
];

export const ASPECT_RATIOS: { id: AspectRatioId; label: string; ratio: number }[] = [
  { id: '16:9', label: '16:9 Widescreen (YouTube / PC)', ratio: 16 / 9 },
  { id: '9:16', label: '9:16 Vertical (TikTok / Reels / Shorts)', ratio: 9 / 16 },
  { id: '1:1', label: '1:1 Quadrado (Feed)', ratio: 1 },
  { id: '4:3', label: '4:3 Clássico', ratio: 4 / 3 },
  { id: '21:9', label: '21:9 Cinema Ultrawide', ratio: 21 / 9 },
];

export const FPS_OPTIONS: FpsOption[] = [24, 30, 60, 90, 120];

export function getCanvasDimensions(
  resolution: ResolutionPresetId,
  aspectRatio: AspectRatioId
): { width: number; height: number } {
  const preset = RESOLUTION_PRESETS.find((r) => r.id === resolution) ?? RESOLUTION_PRESETS[5];
  const ar = ASPECT_RATIOS.find((a) => a.id === aspectRatio) ?? ASPECT_RATIOS[0];
  const baseH = preset.height;
  if (ar.ratio >= 1) {
    const height = baseH;
    const width = Math.round((height * ar.ratio) / 2) * 2;
    return { width, height };
  } else {
    // Portrait: use baseH as width so 1080p 9:16 is 1080x1920 and 140p 9:16 is 140x248
    const width = baseH;
    const height = Math.round((width / ar.ratio) / 2) * 2;
    return { width, height };
  }
}

export const DEFAULT_TRANSFORM: TransformSettings = {
  x: 0,
  y: 0,
  scale: 100,
  rotation: 0,
  opacity: 100,
  blendMode: 'source-over',
};

export const DEFAULT_CROP: CropSettings = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
  flipH: false,
  flipV: false,
};

export const DEFAULT_CHROMA_KEY: ChromaKeySettings = {
  enabled: false,
  keyColor: '#00b140',
  similarity: 38,
  smoothness: 18,
  spillReduction: 45,
  edgeChoke: 0,
  invertMask: false,
};

export const DEFAULT_ANIMATION: AnimationSettings = {
  inType: 'none',
  inDuration: 0.6,
  outType: 'none',
  outDuration: 0.6,
  comboType: 'none',
  comboIntensity: 1,
};

export const DEFAULT_EFFECTS: EffectsSettings = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  blur: 0,
  vignette: 0,
  glitch: 0,
  vhs: 0,
  grayscale: 0,
  sepia: 0,
  pixelate: 0,
  neonGlow: 0,
};

export const DEFAULT_AUDIO: AudioSettings = {
  volume: 100,
  muted: false,
  fadeIn: 0,
  fadeOut: 0,
  pan: 0,
};

export const DEFAULT_TEXT_STYLE: TextStyle = {
  content: 'Novo Texto OpenFlow',
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 64,
  color: '#ffffff',
  strokeColor: '#000000',
  strokeWidth: 4,
  backgroundColor: '#000000',
  backgroundOpacity: 0,
  borderRadius: 12,
  bold: true,
  italic: false,
  align: 'center',
  shadow: true,
  letterSpacing: 0,
};

export const IN_ANIMATIONS: { id: InAnimationType; label: string; badge: string }[] = [
  { id: 'none', label: 'Nenhuma', badge: '—' },
  { id: 'fade-in', label: 'Fade In (Aparecer)', badge: '◐' },
  { id: 'slide-left', label: 'Deslizar Esquerda', badge: '←' },
  { id: 'slide-right', label: 'Deslizar Direita', badge: '→' },
  { id: 'slide-up', label: 'Deslizar Cima', badge: '↑' },
  { id: 'slide-down', label: 'Deslizar Baixo', badge: '↓' },
  { id: 'zoom-in', label: 'Zoom In', badge: '⊕' },
  { id: 'spin-in', label: 'Girar (Spin)', badge: '↻' },
  { id: 'shake-in', label: 'Sacudir (Shake)', badge: '⚡' },
  { id: 'bounce-in', label: 'Elástico (Bounce)', badge: '⤴' },
  { id: 'pop-in', label: 'Pop Dinâmico', badge: '✦' },
  { id: 'flip-in', label: 'Virar 3D (Flip)', badge: '⇄' },
];

export const OUT_ANIMATIONS: { id: OutAnimationType; label: string; badge: string }[] = [
  { id: 'none', label: 'Nenhuma', badge: '—' },
  { id: 'fade-out', label: 'Fade Out (Sumir)', badge: '◑' },
  { id: 'slide-left', label: 'Deslizar Esquerda', badge: '←' },
  { id: 'slide-right', label: 'Deslizar Direita', badge: '→' },
  { id: 'slide-up', label: 'Deslizar Cima', badge: '↑' },
  { id: 'slide-down', label: 'Deslizar Baixo', badge: '↓' },
  { id: 'zoom-out', label: 'Zoom Out', badge: '⊖' },
  { id: 'spin-out', label: 'Girar Saída', badge: '↺' },
  { id: 'shake-out', label: 'Sacudir Saída', badge: '⚡' },
  { id: 'shrink-out', label: 'Encolher', badge: '⤢' },
];

export const COMBO_ANIMATIONS: { id: ComboAnimationType; label: string; badge: string }[] = [
  { id: 'none', label: 'Nenhuma', badge: '—' },
  { id: 'float', label: 'Flutuar Suave', badge: '〰' },
  { id: 'pulse', label: 'Pulsar', badge: '◎' },
  { id: 'shake-loop', label: 'Sacudir Contínuo', badge: '⚡' },
  { id: 'spin-loop', label: 'Girar Contínuo', badge: '⟳' },
  { id: 'pendulum', label: 'Balanço (Pêndulo)', badge: '↔' },
  { id: 'heartbeat', label: 'Batida (Heartbeat)', badge: '♥' },
];

export const TEXT_PRESETS: { name: string; preview: string; style: Partial<TextStyle> }[] = [
  {
    name: 'Título Neon Cyan',
    preview: 'OPENFLOW',
    style: {
      content: 'OPENFLOW PRO',
      fontSize: 78,
      color: '#00e5ff',
      strokeColor: '#0b0c10',
      strokeWidth: 6,
      shadow: true,
      bold: true,
    },
  },
  {
    name: 'Manchete Impacto',
    preview: 'DESTAQUE',
    style: {
      content: 'MOMENTO ÉPICO!',
      fontSize: 72,
      color: '#facc15',
      strokeColor: '#000000',
      strokeWidth: 8,
      shadow: true,
      bold: true,
    },
  },
  {
    name: 'Legenda CapCut',
    preview: 'Legenda limpa',
    style: {
      content: 'Legenda automática aqui',
      fontSize: 48,
      color: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 5,
      backgroundColor: '#000000',
      backgroundOpacity: 65,
      borderRadius: 14,
      bold: true,
    },
  },
  {
    name: 'Etiqueta Vlog',
    preview: 'SÃO PAULO • BR',
    style: {
      content: 'SÃO PAULO • 2026',
      fontSize: 44,
      color: '#111827',
      strokeWidth: 0,
      backgroundColor: '#ffffff',
      backgroundOpacity: 95,
      borderRadius: 999,
      bold: true,
      shadow: false,
    },
  },
  {
    name: 'Cinema Minimal',
    preview: 'CAPÍTULO UM',
    style: {
      content: 'CAPÍTULO I',
      fontSize: 58,
      color: '#f4f4f5',
      strokeWidth: 0,
      letterSpacing: 8,
      bold: false,
      italic: false,
      shadow: true,
    },
  },
  {
    name: 'Alerta Vermelho',
    preview: 'AO VIVO',
    style: {
      content: '● AO VIVO',
      fontSize: 44,
      color: '#ffffff',
      strokeWidth: 0,
      backgroundColor: '#ef4444',
      backgroundOpacity: 100,
      borderRadius: 10,
      bold: true,
    },
  },
];

export const EFFECT_PRESETS: {
  id: string;
  name: string;
  description: string;
  gradient: string;
  effects: Partial<EffectsSettings>;
}[] = [
  {
    id: 'glitch-rgb',
    name: 'Glitch RGB',
    description: 'Aberração cromática e cortes digitais',
    gradient: 'from-cyan-500 via-fuchsia-500 to-rose-500',
    effects: { glitch: 65, contrast: 15, saturation: 20 },
  },
  {
    id: 'vhs-retro',
    name: 'VHS Retrô 90s',
    description: 'Scanlines, granulado e cor vintage',
    gradient: 'from-amber-500 via-orange-600 to-purple-700',
    effects: { vhs: 75, vignette: 40, saturation: -15, contrast: 12 },
  },
  {
    id: 'cinema-dark',
    name: 'Cinema Sombrio',
    description: 'Alto contraste com vinheta dramática',
    gradient: 'from-slate-700 via-zinc-900 to-indigo-950',
    effects: { contrast: 25, brightness: -10, vignette: 65, saturation: -20 },
  },
  {
    id: 'neon-cyber',
    name: 'Brilho Neon',
    description: 'Realce luminoso estilo Cyberpunk',
    gradient: 'from-cyan-400 via-indigo-500 to-pink-500',
    effects: { neonGlow: 70, saturation: 45, contrast: 20 },
  },
  {
    id: 'blur-dream',
    name: 'Desfoque Sonho',
    description: 'Blur suave para fundos e transições',
    gradient: 'from-sky-400 to-blue-700',
    effects: { blur: 10, brightness: 8 },
  },
  {
    id: 'noir-bw',
    name: 'Preto & Branco Noir',
    description: 'Monocromático clássico contrastado',
    gradient: 'from-zinc-300 via-zinc-600 to-black',
    effects: { grayscale: 100, contrast: 30, vignette: 45 },
  },
  {
    id: 'sepia-gold',
    name: 'Sépia Dourado',
    description: 'Tom nostálgico quente',
    gradient: 'from-yellow-700 via-amber-800 to-stone-900',
    effects: { sepia: 85, vignette: 30 },
  },
  {
    id: 'pixel-8bit',
    name: 'Pixelado 8-Bit',
    description: 'Mosaico estilo retrô / censura',
    gradient: 'from-emerald-400 to-teal-700',
    effects: { pixelate: 18 },
  },
];

export const EMOJI_CATEGORIES: { name: string; items: { emoji: string; label: string }[] }[] = [
  {
    name: 'Reações & Viral',
    items: [
      { emoji: '🔥', label: 'Fogo' },
      { emoji: '😂', label: 'Rindo' },
      { emoji: '😱', label: 'Chocado' },
      { emoji: '🤯', label: 'Mente Explodindo' },
      { emoji: '😎', label: 'Estiloso' },
      { emoji: '😍', label: 'Apaixonado' },
      { emoji: '🤩', label: 'Estrela' },
      { emoji: '😭', label: 'Chorando' },
      { emoji: '💀', label: 'Caveira' },
      { emoji: '👏', label: 'Palmas' },
      { emoji: '💯', label: 'Cem' },
      { emoji: '⚡', label: 'Raio' },
    ],
  },
  {
    name: 'Redes Sociais & CTA',
    items: [
      { emoji: '👍', label: 'Like' },
      { emoji: '❤️', label: 'Coração' },
      { emoji: '🔔', label: 'Sino' },
      { emoji: '📢', label: 'Megafone' },
      { emoji: '💬', label: 'Comentário' },
      { emoji: '📌', label: 'Fixar' },
      { emoji: '🚀', label: 'Foguete' },
      { emoji: '👑', label: 'Coroa' },
      { emoji: '⭐', label: 'Favorito' },
      { emoji: '✅', label: 'Confirmado' },
      { emoji: '❌', label: 'Erro' },
      { emoji: '⚠️', label: 'Alerta' },
    ],
  },
  {
    name: 'Setas & Destaque',
    items: [
      { emoji: '➡️', label: 'Seta Direita' },
      { emoji: '⬅️', label: 'Seta Esquerda' },
      { emoji: '⬆️', label: 'Seta Cima' },
      { emoji: '⬇️', label: 'Seta Baixo' },
      { emoji: '👉', label: 'Apontar Direita' },
      { emoji: '👇', label: 'Apontar Baixo' },
      { emoji: '🎯', label: 'Alvo' },
      { emoji: '✨', label: 'Brilho' },
      { emoji: '💥', label: 'Explosão' },
      { emoji: '💫', label: 'Estrela Girando' },
      { emoji: '🎉', label: 'Festa' },
      { emoji: '🏆', label: 'Troféu' },
    ],
  },
  {
    name: 'Música & Vídeo',
    items: [
      { emoji: '🎬', label: 'Claquete' },
      { emoji: '🎥', label: 'Câmera' },
      { emoji: '🎵', label: 'Nota Musical' },
      { emoji: '🎧', label: 'Fone' },
      { emoji: '🎤', label: 'Microfone' },
      { emoji: '🔊', label: 'Som Alto' },
      { emoji: '🎮', label: 'Controle' },
      { emoji: '💻', label: 'PC' },
      { emoji: '📱', label: 'Celular' },
      { emoji: '⏱️', label: 'Cronômetro' },
      { emoji: '💰', label: 'Dinheiro' },
      { emoji: '🇧🇷', label: 'Brasil' },
    ],
  },
];

export function formatTimecode(seconds: number, fps: number = 30): string {
  const safe = Math.max(0, Math.min(seconds, MAX_EXPORT_DURATION_SECONDS));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe % 1) * fps);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

export function formatShortTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
