import {
  AspectRatioId,
  FpsOption,
  MediaAsset,
  ProjectSettings,
  ResolutionPresetId,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';
import {
  DEFAULT_ANIMATION,
  DEFAULT_AUDIO,
  DEFAULT_CHROMA_KEY,
  DEFAULT_CROP,
  DEFAULT_EFFECTS,
  DEFAULT_TEXT_STYLE,
  DEFAULT_TRANSFORM,
  generateId,
  MAX_EXPORT_DURATION_SECONDS,
} from './constants';
import { createDemoVisualAssets, createSynthAudioAsset } from './mediaLoader';

export interface EditorTemplate {
  id: string;
  name: string;
  category: 'Redes Sociais' | 'YouTube' | 'Podcast' | 'Cinema' | 'Chroma Key' | 'Marketing';
  description: string;
  resolution: ResolutionPresetId;
  aspectRatio: AspectRatioId;
  fps: FpsOption;
  durationLabel: string;
  accentGradient: string;
  badge: string;
}

export const EDITOR_TEMPLATES: EditorTemplate[] = [
  {
    id: 'tiktok-viral',
    name: 'TikTok / Reels Viral',
    category: 'Redes Sociais',
    description: 'Vertical 9:16 com gancho animado, legendas estilo CapCut, emojis e batida Synthwave.',
    resolution: '1080p',
    aspectRatio: '9:16',
    fps: 60,
    durationLabel: '12s',
    accentGradient: 'from-pink-500 via-rose-500 to-amber-400',
    badge: '9:16 · 60 FPS',
  },
  {
    id: 'youtube-4k-gamer',
    name: 'Intro YouTube 4K 120FPS',
    category: 'YouTube',
    description: 'Widescreen 4K 120FPS com cenário Cyber, Chroma Key, camada Glitch RGB, título neon e SFX Whoosh.',
    resolution: '2160p',
    aspectRatio: '16:9',
    fps: 120,
    durationLabel: '12s',
    accentGradient: 'from-cyan-400 via-indigo-500 to-purple-600',
    badge: '4K · 120 FPS',
  },
  {
    id: 'podcast-cortes',
    name: 'Cortes de Podcast',
    category: 'Podcast',
    description: 'Formato vertical pronto para cortes com selo AO VIVO, vinheta escura e legendas automáticas.',
    resolution: '1080p',
    aspectRatio: '9:16',
    fps: 60,
    durationLabel: '12s',
    accentGradient: 'from-red-500 via-orange-500 to-zinc-800',
    badge: '9:16 · Legendas',
  },
  {
    id: 'vlog-cinema',
    name: 'Vlog Cinema Ultrawide',
    category: 'Cinema',
    description: 'Proporção 21:9 cinematográfica 24 FPS, color grading quente, zoom suave por keyframes e título minimalista.',
    resolution: '1440p',
    aspectRatio: '21:9',
    fps: 24,
    durationLabel: '12s',
    accentGradient: 'from-amber-600 via-stone-700 to-zinc-900',
    badge: '21:9 · 2K 24 FPS',
  },
  {
    id: 'chroma-studio',
    name: 'Chroma Key Studio Pro',
    category: 'Chroma Key',
    description: 'Cena de estudo pronta com fundo verde já recortado em YCbCr + remoção de reflexo (Despill) e flutuação.',
    resolution: '1080p',
    aspectRatio: '16:9',
    fps: 60,
    durationLabel: '12s',
    accentGradient: 'from-emerald-400 via-teal-500 to-cyan-600',
    badge: '16:9 · Chroma Key',
  },
  {
    id: 'promo-quadrada',
    name: 'Anúncio / Promo Rápida',
    category: 'Marketing',
    description: 'Quadrado 1:1 para Feed com manchete de alto impacto, selo promocional animado e áudio de destaque.',
    resolution: '1080p',
    aspectRatio: '1:1',
    fps: 60,
    durationLabel: '10s',
    accentGradient: 'from-yellow-400 via-orange-500 to-fuchsia-600',
    badge: '1:1 · 60 FPS',
  },
];

function makeClip(
  partial: Partial<TimelineClip> &
    Pick<TimelineClip, 'trackId' | 'name' | 'type' | 'startTime' | 'duration'>
): TimelineClip {
  return {
    id: generateId('clip'),
    trimStart: 0,
    sourceDuration: partial.duration,
    speed: 1,
    transform: { ...DEFAULT_TRANSFORM },
    crop: { ...DEFAULT_CROP },
    chromaKey: { ...DEFAULT_CHROMA_KEY },
    animation: { ...DEFAULT_ANIMATION },
    effects: { ...DEFAULT_EFFECTS },
    audio: { ...DEFAULT_AUDIO },
    keyframes: [],
    ...partial,
  };
}

export interface BuiltProjectBundle {
  settings: ProjectSettings;
  assets: MediaAsset[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  initialTime: number;
}

export function buildBlankProject(params: {
  name: string;
  resolution: ResolutionPresetId;
  aspectRatio: AspectRatioId;
  fps: FpsOption;
  backgroundColor?: string;
}): BuiltProjectBundle {
  return {
    settings: {
      name: params.name.trim() || 'Novo Projeto OpenFlow',
      resolution: params.resolution,
      aspectRatio: params.aspectRatio,
      fps: params.fps,
      backgroundColor: params.backgroundColor || '#000000',
      maxDurationSeconds: MAX_EXPORT_DURATION_SECONDS,
    },
    assets: [],
    tracks: [
      { id: generateId('trk'), name: 'Textos & Legendas', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
      { id: generateId('trk'), name: 'Camada Sobreposição', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 46 },
      { id: generateId('trk'), name: 'Vídeo Principal', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
      { id: generateId('trk'), name: 'Trilha de Áudio 1', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 46 },
    ],
    clips: [],
    initialTime: 0,
  };
}

export function buildTemplateProject(templateId: string): BuiltProjectBundle {
  const tpl = EDITOR_TEMPLATES.find((t) => t.id === templateId) ?? EDITOR_TEMPLATES[4];
  const visuals = createDemoVisualAssets();
  const bgAsset = visuals[0];
  const chromaAsset = visuals[1];

  const tFx = generateId('trk');
  const tOverlay = generateId('trk');
  const tText = generateId('trk');
  const tMain = generateId('trk');
  const tAudio1 = generateId('trk');
  const tAudio2 = generateId('trk');

  const baseSettings: ProjectSettings = {
    name: tpl.name,
    resolution: tpl.resolution,
    aspectRatio: tpl.aspectRatio,
    fps: tpl.fps,
    backgroundColor: '#090b12',
    maxDurationSeconds: MAX_EXPORT_DURATION_SECONDS,
  };

  if (tpl.id === 'tiktok-viral') {
    const synth = createSynthAudioAsset('cyber-synth');
    const pop = createSynthAudioAsset('pop-sfx');
    return {
      settings: baseSettings,
      assets: [bgAsset, synth, pop],
      tracks: [
        { id: tOverlay, name: 'Legendas & Emojis', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tText, name: 'Gancho Viral', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tMain, name: 'Vídeo Vertical', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
        { id: tAudio1, name: 'Música Synthwave', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 44 },
        { id: tAudio2, name: 'SFX Pop', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 40 },
      ],
      clips: [
        makeClip({
          trackId: tMain,
          name: bgAsset.name,
          type: 'image',
          assetId: bgAsset.id,
          startTime: 0,
          duration: 12,
          transform: { ...DEFAULT_TRANSFORM, scale: 185 },
          keyframes: [
            { id: generateId('kf'), time: 0, property: 'scale', value: 180, easing: 'ease-out' },
            { id: generateId('kf'), time: 6, property: 'scale', value: 205, easing: 'ease-in-out' },
            { id: generateId('kf'), time: 12, property: 'scale', value: 185, easing: 'ease-in' },
          ],
        }),
        makeClip({
          trackId: tText,
          name: 'Gancho 3 Segundos',
          type: 'text',
          startTime: 0.2,
          duration: 3.6,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: -38, scale: 100 },
          animation: { inType: 'pop-in', inDuration: 0.45, outType: 'zoom-out', outDuration: 0.4, comboType: 'pulse', comboIntensity: 0.7 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'VOCÊ PRECISA\nVER ISSO! ⚡',
            fontSize: 78,
            color: '#facc15',
            strokeColor: '#000000',
            strokeWidth: 9,
          },
        }),
        makeClip({
          trackId: tOverlay,
          name: 'Emoji Chocado',
          type: 'emoji',
          emoji: '🤯',
          startTime: 0.6,
          duration: 4,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: 10, scale: 95 },
          animation: { inType: 'bounce-in', inDuration: 0.6, outType: 'fade-out', outDuration: 0.4, comboType: 'shake-loop', comboIntensity: 0.5 },
        }),
        makeClip({
          trackId: tOverlay,
          name: 'Legenda Viral 1',
          type: 'caption',
          startTime: 0.4,
          duration: 3.5,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: 58, scale: 100 },
          animation: { ...DEFAULT_ANIMATION, inType: 'pop-in', inDuration: 0.2 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'Edição rápida estilo CapCut no PC',
            fontSize: 48,
            color: '#ffffff',
            backgroundColor: '#000000',
            backgroundOpacity: 75,
            borderRadius: 16,
          },
        }),
        makeClip({
          trackId: tOverlay,
          name: 'Legenda Viral 2',
          type: 'caption',
          startTime: 4.1,
          duration: 4.2,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: 58, scale: 100 },
          animation: { ...DEFAULT_ANIMATION, inType: 'pop-in', inDuration: 0.2 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'Salve e compartilhe com quem edita! 🔥',
            fontSize: 48,
            color: '#00e5ff',
            backgroundColor: '#000000',
            backgroundOpacity: 75,
            borderRadius: 16,
          },
        }),
        makeClip({
          trackId: tAudio1,
          name: synth.name,
          type: 'audio',
          assetId: synth.id,
          startTime: 0,
          duration: synth.duration,
          audio: { ...DEFAULT_AUDIO, volume: 70, fadeIn: 0.3, fadeOut: 0.8 },
        }),
        makeClip({
          trackId: tAudio2,
          name: pop.name,
          type: 'audio',
          assetId: pop.id,
          startTime: 0.4,
          duration: pop.duration,
          audio: { ...DEFAULT_AUDIO, volume: 95 },
        }),
      ],
      initialTime: 1.5,
    };
  }

  if (tpl.id === 'youtube-4k-gamer') {
    const beat = createSynthAudioAsset('lofi-beat');
    const whoosh = createSynthAudioAsset('whoosh-sfx');
    return {
      settings: baseSettings,
      assets: [bgAsset, chromaAsset, beat, whoosh],
      tracks: [
        { id: tFx, name: 'Efeito Glitch RGB', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 40 },
        { id: tText, name: 'Título Gamer 4K', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tOverlay, name: 'Overlay Chroma Key', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 44 },
        { id: tMain, name: 'Fundo Cyber 4K', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 48 },
        { id: tAudio1, name: 'Trilha Intro', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 44 },
        { id: tAudio2, name: 'SFX Transição', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 40 },
      ],
      clips: [
        makeClip({
          trackId: tMain,
          name: bgAsset.name,
          type: 'image',
          assetId: bgAsset.id,
          startTime: 0,
          duration: 12,
          effects: { ...DEFAULT_EFFECTS, contrast: 18, saturation: 25 },
          keyframes: [
            { id: generateId('kf'), time: 0, property: 'scale', value: 118, easing: 'ease-out' },
            { id: generateId('kf'), time: 12, property: 'scale', value: 100, easing: 'ease-in-out' },
          ],
        }),
        makeClip({
          trackId: tOverlay,
          name: 'Selo Chroma Key',
          type: 'image',
          assetId: chromaAsset.id,
          startTime: 1.0,
          duration: 9,
          transform: { ...DEFAULT_TRANSFORM, x: -55, y: 8, scale: 48 },
          chromaKey: { ...DEFAULT_CHROMA_KEY, enabled: true, keyColor: '#00b140', similarity: 42, smoothness: 18, spillReduction: 55 },
          animation: { inType: 'spin-in', inDuration: 0.7, outType: 'fade-out', outDuration: 0.5, comboType: 'float', comboIntensity: 1 },
        }),
        makeClip({
          trackId: tText,
          name: 'SEU CANAL 4K',
          type: 'text',
          startTime: 0.5,
          duration: 6,
          transform: { ...DEFAULT_TRANSFORM, x: 18, y: -6, scale: 100 },
          animation: { inType: 'shake-in', inDuration: 0.7, outType: 'slide-right', outDuration: 0.6, comboType: 'none', comboIntensity: 1 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'SEU CANAL\n4K · 120 FPS',
            fontSize: 150,
            color: '#00e5ff',
            strokeColor: '#090b14',
            strokeWidth: 14,
          },
        }),
        makeClip({
          trackId: tFx,
          name: 'Efeito: Glitch RGB',
          type: 'effect',
          startTime: 0.3,
          duration: 1.6,
          effects: { ...DEFAULT_EFFECTS, glitch: 55, neonGlow: 40 },
        }),
        makeClip({
          trackId: tAudio1,
          name: beat.name,
          type: 'audio',
          assetId: beat.id,
          startTime: 0,
          duration: beat.duration,
          audio: { ...DEFAULT_AUDIO, volume: 80, fadeIn: 0.4, fadeOut: 1 },
        }),
        makeClip({
          trackId: tAudio2,
          name: whoosh.name,
          type: 'audio',
          assetId: whoosh.id,
          startTime: 0.2,
          duration: whoosh.duration,
          audio: { ...DEFAULT_AUDIO, volume: 100 },
        }),
      ],
      initialTime: 1.2,
    };
  }

  if (tpl.id === 'podcast-cortes') {
    const beat = createSynthAudioAsset('lofi-beat');
    return {
      settings: baseSettings,
      assets: [bgAsset, beat],
      tracks: [
        { id: tOverlay, name: 'Selo AO VIVO', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tText, name: 'Legendas Automáticas', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 44 },
        { id: tMain, name: 'Câmera Podcast', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
        { id: tAudio1, name: 'Fundo Podcast Lo-Fi', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 44 },
      ],
      clips: [
        makeClip({
          trackId: tMain,
          name: bgAsset.name,
          type: 'image',
          assetId: bgAsset.id,
          startTime: 0,
          duration: 12,
          transform: { ...DEFAULT_TRANSFORM, scale: 185 },
          effects: { ...DEFAULT_EFFECTS, vignette: 60, contrast: 15, brightness: -10 },
        }),
        makeClip({
          trackId: tOverlay,
          name: 'Selo Cortes',
          type: 'text',
          startTime: 0,
          duration: 12,
          transform: { ...DEFAULT_TRANSFORM, x: -32, y: -74, scale: 100 },
          animation: { ...DEFAULT_ANIMATION, comboType: 'pulse', comboIntensity: 0.5 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: '● CORTES PODCAST',
            fontSize: 38,
            color: '#ffffff',
            strokeWidth: 0,
            backgroundColor: '#ef4444',
            backgroundOpacity: 100,
            borderRadius: 12,
          },
        }),
        makeClip({
          trackId: tText,
          name: 'Legenda Corte 1',
          type: 'caption',
          startTime: 0.4,
          duration: 3.6,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: 45, scale: 100 },
          animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.2 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: '“O segredo de um corte viral\né a retenção nos 3 primeiros segundos.”',
            fontSize: 44,
            color: '#ffffff',
            backgroundColor: '#000000',
            backgroundOpacity: 72,
            borderRadius: 14,
          },
        }),
        makeClip({
          trackId: tText,
          name: 'Legenda Corte 2',
          type: 'caption',
          startTime: 4.2,
          duration: 4.5,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: 45, scale: 100 },
          animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.2 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'Substitua o vídeo abaixo pelo seu episódio!',
            fontSize: 44,
            color: '#facc15',
            backgroundColor: '#000000',
            backgroundOpacity: 72,
            borderRadius: 14,
          },
        }),
        makeClip({
          trackId: tAudio1,
          name: beat.name,
          type: 'audio',
          assetId: beat.id,
          startTime: 0,
          duration: beat.duration,
          audio: { ...DEFAULT_AUDIO, volume: 35, fadeIn: 0.8, fadeOut: 1.2 },
        }),
      ],
      initialTime: 1.6,
    };
  }

  if (tpl.id === 'vlog-cinema') {
    const beat = createSynthAudioAsset('lofi-beat');
    return {
      settings: baseSettings,
      assets: [bgAsset, beat],
      tracks: [
        { id: tText, name: 'Título Cinema', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tMain, name: 'Cena Ultrawide 21:9', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
        { id: tAudio1, name: 'Trilha Atmosférica', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 44 },
      ],
      clips: [
        makeClip({
          trackId: tMain,
          name: bgAsset.name,
          type: 'image',
          assetId: bgAsset.id,
          startTime: 0,
          duration: 12,
          transform: { ...DEFAULT_TRANSFORM, scale: 135 },
          effects: { ...DEFAULT_EFFECTS, sepia: 25, contrast: 20, vignette: 55 },
          keyframes: [
            { id: generateId('kf'), time: 0, property: 'scale', value: 132, easing: 'ease-in-out' },
            { id: generateId('kf'), time: 12, property: 'scale', value: 148, easing: 'ease-in-out' },
          ],
        }),
        makeClip({
          trackId: tText,
          name: 'Capítulo I',
          type: 'text',
          startTime: 1.0,
          duration: 6.5,
          animation: { inType: 'fade-in', inDuration: 1.2, outType: 'fade-out', outDuration: 1.2, comboType: 'none', comboIntensity: 1 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'CAPÍTULO I\nNOITE NA CIDADE',
            fontSize: 92,
            color: '#f4f4f5',
            strokeWidth: 0,
            bold: false,
            letterSpacing: 12,
          },
        }),
        makeClip({
          trackId: tAudio1,
          name: beat.name,
          type: 'audio',
          assetId: beat.id,
          startTime: 0,
          duration: beat.duration,
          audio: { ...DEFAULT_AUDIO, volume: 65, fadeIn: 1.2, fadeOut: 1.5 },
        }),
      ],
      initialTime: 2.5,
    };
  }

  if (tpl.id === 'promo-quadrada') {
    const synth = createSynthAudioAsset('cyber-synth');
    const pop = createSynthAudioAsset('pop-sfx');
    return {
      settings: baseSettings,
      assets: [bgAsset, synth, pop],
      tracks: [
        { id: tOverlay, name: 'Emoji & CTA', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tText, name: 'Manchete Promo', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
        { id: tMain, name: 'Fundo Produto', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
        { id: tAudio1, name: 'Trilha Promo', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 44 },
      ],
      clips: [
        makeClip({
          trackId: tMain,
          name: bgAsset.name,
          type: 'image',
          assetId: bgAsset.id,
          startTime: 0,
          duration: 10,
          transform: { ...DEFAULT_TRANSFORM, scale: 145 },
          effects: { ...DEFAULT_EFFECTS, saturation: 25, contrast: 15 },
        }),
        makeClip({
          trackId: tText,
          name: 'OFERTA RELÂMPAGO',
          type: 'text',
          startTime: 0.3,
          duration: 9.2,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: -22, scale: 100 },
          animation: { inType: 'bounce-in', inDuration: 0.7, outType: 'fade-out', outDuration: 0.5, comboType: 'heartbeat', comboIntensity: 0.7 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'OFERTA\nRELÂMPAGO ⚡',
            fontSize: 96,
            color: '#facc15',
            strokeColor: '#000000',
            strokeWidth: 10,
          },
        }),
        makeClip({
          trackId: tOverlay,
          name: 'CTA Botão',
          type: 'text',
          startTime: 1.2,
          duration: 8.3,
          transform: { ...DEFAULT_TRANSFORM, x: 0, y: 42, scale: 100 },
          animation: { inType: 'slide-up', inDuration: 0.5, outType: 'fade-out', outDuration: 0.5, comboType: 'pulse', comboIntensity: 0.8 },
          textStyle: {
            ...DEFAULT_TEXT_STYLE,
            content: 'CLIQUE NO LINK AGORA 👉',
            fontSize: 48,
            color: '#090b14',
            strokeWidth: 0,
            backgroundColor: '#00e5ff',
            backgroundOpacity: 100,
            borderRadius: 999,
            shadow: false,
          },
        }),
        makeClip({
          trackId: tAudio1,
          name: synth.name,
          type: 'audio',
          assetId: synth.id,
          startTime: 0,
          duration: 10,
          audio: { ...DEFAULT_AUDIO, volume: 75, fadeIn: 0.2, fadeOut: 0.8 },
        }),
      ],
      initialTime: 2.0,
    };
  }

  // Default: Chroma Key Studio Pro
  const beat = createSynthAudioAsset('lofi-beat');
  return {
    settings: baseSettings,
    assets: [bgAsset, chromaAsset, beat],
    tracks: [
      { id: tOverlay, name: 'Legendas & Emojis', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
      { id: tText, name: 'Textos & Títulos', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 42 },
      { id: tFx, name: 'Chroma Key Avançado', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 46 },
      { id: tMain, name: 'Vídeo Principal', category: 'visual', muted: false, hidden: false, locked: false, solo: false, height: 50 },
      { id: tAudio1, name: 'Trilha Musical', category: 'audio', muted: false, hidden: false, locked: false, solo: false, height: 46 },
    ],
    clips: [
      makeClip({
        trackId: tMain,
        name: bgAsset.name,
        type: 'image',
        assetId: bgAsset.id,
        startTime: 0,
        duration: 12,
        animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.7 },
        keyframes: [
          { id: generateId('kf'), time: 0, property: 'scale', value: 100, easing: 'ease-in-out' },
          { id: generateId('kf'), time: 12, property: 'scale', value: 112, easing: 'ease-in-out' },
        ],
      }),
      makeClip({
        trackId: tFx,
        name: 'Chroma Key Pro (Fundo Verde)',
        type: 'image',
        assetId: chromaAsset.id,
        startTime: 1,
        duration: 9,
        transform: { ...DEFAULT_TRANSFORM, x: -45, y: 5, scale: 52 },
        chromaKey: {
          enabled: true,
          keyColor: '#00b140',
          similarity: 42,
          smoothness: 18,
          spillReduction: 55,
          edgeChoke: 4,
          invertMask: false,
        },
        animation: {
          inType: 'pop-in',
          inDuration: 0.7,
          outType: 'fade-out',
          outDuration: 0.6,
          comboType: 'float',
          comboIntensity: 0.9,
        },
      }),
      makeClip({
        trackId: tText,
        name: 'Título OpenFlow v1.0',
        type: 'text',
        startTime: 0.4,
        duration: 5.5,
        transform: { ...DEFAULT_TRANSFORM, x: 22, y: -15, scale: 100 },
        animation: {
          inType: 'slide-left',
          inDuration: 0.8,
          outType: 'fade-out',
          outDuration: 0.6,
          comboType: 'none',
          comboIntensity: 1,
        },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: 'OPENFLOW v1.0',
          fontSize: 82,
          color: '#00e5ff',
          strokeColor: '#090b14',
          strokeWidth: 8,
        },
      }),
      makeClip({
        trackId: tOverlay,
        name: 'Emoji Fogo',
        type: 'emoji',
        emoji: '🔥',
        startTime: 1.8,
        duration: 6,
        transform: { ...DEFAULT_TRANSFORM, x: 65, y: -45, scale: 75 },
        animation: {
          inType: 'spin-in',
          inDuration: 0.6,
          outType: 'zoom-out',
          outDuration: 0.5,
          comboType: 'pulse',
          comboIntensity: 1.1,
        },
      }),
      makeClip({
        trackId: tOverlay,
        name: 'Legenda 1',
        type: 'caption',
        startTime: 0.5,
        duration: 4,
        transform: { ...DEFAULT_TRANSFORM, x: 0, y: 74, scale: 100 },
        animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.25 },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: 'Edite vídeos de 140p até 4K e 120 FPS!',
          fontSize: 44,
          color: '#ffffff',
          strokeColor: '#000000',
          strokeWidth: 4,
          backgroundColor: '#000000',
          backgroundOpacity: 70,
          borderRadius: 14,
        },
      }),
      makeClip({
        trackId: tOverlay,
        name: 'Legenda 2',
        type: 'caption',
        startTime: 4.8,
        duration: 4.5,
        transform: { ...DEFAULT_TRANSFORM, x: 0, y: 74, scale: 100 },
        animation: { ...DEFAULT_ANIMATION, inType: 'fade-in', inDuration: 0.25 },
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          content: 'Chroma Key Avançado + até 30 camadas + Keyframes',
          fontSize: 44,
          color: '#facc15',
          strokeColor: '#000000',
          strokeWidth: 4,
          backgroundColor: '#000000',
          backgroundOpacity: 70,
          borderRadius: 14,
        },
      }),
      makeClip({
        trackId: tAudio1,
        name: beat.name,
        type: 'audio',
        assetId: beat.id,
        startTime: 0,
        duration: beat.duration,
        sourceDuration: beat.duration,
        audio: { ...DEFAULT_AUDIO, volume: 75, fadeIn: 0.5, fadeOut: 1.0 },
      }),
    ],
    initialTime: 2.2,
  };
}
