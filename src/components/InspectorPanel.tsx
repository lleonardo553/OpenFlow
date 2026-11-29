import React, { useMemo, useState } from 'react';
import {
  Crop,
  Diamond,
  Film,
  Pipette,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  AnimatableProperty,
  BlendMode,
  EasingType,
  Keyframe,
  TimelineClip,
} from '../types/editor';
import {
  COMBO_ANIMATIONS,
  DEFAULT_CHROMA_KEY,
  DEFAULT_CROP,
  DEFAULT_EFFECTS,
  DEFAULT_TRANSFORM,
  generateId,
  IN_ANIMATIONS,
  OUT_ANIMATIONS,
} from '../utils/constants';
import { evaluateKeyframedProperty } from '../utils/keyframes';

type InspectorTab =
  | 'basic'
  | 'crop'
  | 'chroma'
  | 'animation'
  | 'effects'
  | 'text'
  | 'audio';

interface InspectorPanelProps {
  clip: TimelineClip | null;
  currentTime: number;
  onUpdateClip: (clipId: string, updater: (c: TimelineClip) => TimelineClip) => void;
  onSeek: (time: number) => void;
  eyedropperActive: boolean;
  onToggleEyedropper: (active: boolean) => void;
}

const PROPERTY_LABELS: Record<AnimatableProperty, string> = {
  x: 'Posição X',
  y: 'Posição Y',
  scale: 'Escala (%)',
  rotation: 'Rotação (°)',
  opacity: 'Opacidade (%)',
  volume: 'Volume (%)',
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  clip,
  currentTime,
  onUpdateClip,
  onSeek,
  eyedropperActive,
  onToggleEyedropper,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('basic');
  const [defaultEasing, setDefaultEasing] = useState<EasingType>('ease-in-out');

  const availableTabs = useMemo<{ id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }[]>(() => {
    if (!clip) return [];
    if (clip.type === 'audio') {
      return [{ id: 'audio', label: 'Áudio', icon: Volume2 }];
    }
    if (clip.type === 'effect') {
      return [
        { id: 'effects', label: 'Efeitos', icon: Sparkles },
        { id: 'basic', label: 'Básico', icon: Sliders },
      ];
    }
    const tabs: { id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
      { id: 'basic', label: 'Básico', icon: Sliders },
    ];
    if (clip.type === 'text' || clip.type === 'caption') {
      tabs.push({ id: 'text', label: 'Texto', icon: Type });
    }
    if (clip.type === 'video' || clip.type === 'image') {
      tabs.push({ id: 'crop', label: 'Recorte', icon: Crop });
      tabs.push({ id: 'chroma', label: 'Chroma', icon: Pipette });
    }
    tabs.push({ id: 'animation', label: 'Animação', icon: Wand2 });
    tabs.push({ id: 'effects', label: 'Efeitos', icon: Sparkles });
    if (clip.type === 'video') {
      tabs.push({ id: 'audio', label: 'Áudio', icon: Volume2 });
    }
    return tabs;
  }, [clip]);

  const effectiveTab: InspectorTab =
    availableTabs.some((t) => t.id === activeTab)
      ? activeTab
      : availableTabs[0]?.id || 'basic';

  if (!clip) {
    return (
      <aside className="w-[310px] shrink-0 bg-[#12141c] border-l border-white/8 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#181b26] border border-white/8 flex items-center justify-center mb-3">
          <Film className="w-5 h-5 text-zinc-500" />
        </div>
        <h3 className="text-xs font-bold text-zinc-300">Nenhuma Camada Selecionada</h3>
        <p className="text-[11px] text-zinc-500 mt-1.5 leading-relaxed">
          Clique em qualquer clipe na timeline ou diretamente na tela de prévia para ajustar Transformação, Keyframes, Recorte, Chroma Key Avançado, Animações, Efeitos e Áudio.
        </p>
      </aside>
    );
  }

  const localTime = Math.max(0, Math.min(clip.duration, currentTime - clip.startTime));

  const getCurrentPropValue = (prop: AnimatableProperty): number => {
    const base =
      prop === 'volume'
        ? clip.audio.volume
        : (clip.transform[prop] as number);
    return Number(evaluateKeyframedProperty(clip.keyframes, prop, localTime, base).toFixed(1));
  };

  const hasKeyframeAtNow = (prop: AnimatableProperty): Keyframe | undefined => {
    return clip.keyframes.find(
      (k) => k.property === prop && Math.abs(k.time - localTime) < 0.08
    );
  };

  const toggleKeyframe = (prop: AnimatableProperty) => {
    onUpdateClip(clip.id, (c) => {
      const existing = c.keyframes.find(
        (k) => k.property === prop && Math.abs(k.time - localTime) < 0.08
      );
      if (existing) {
        return {
          ...c,
          keyframes: c.keyframes.filter((k) => k.id !== existing.id),
        };
      }
      const val = getCurrentPropValue(prop);
      return {
        ...c,
        keyframes: [
          ...c.keyframes,
          {
            id: generateId('kf'),
            time: Number(localTime.toFixed(2)),
            property: prop,
            value: val,
            easing: defaultEasing,
          },
        ],
      };
    });
  };

  const setAnimatedProperty = (prop: AnimatableProperty, value: number) => {
    onUpdateClip(clip.id, (c) => {
      const hasAnyKfForProp = c.keyframes.some((k) => k.property === prop);
      let nextKeyframes = c.keyframes;
      if (hasAnyKfForProp) {
        const existing = c.keyframes.find(
          (k) => k.property === prop && Math.abs(k.time - localTime) < 0.08
        );
        if (existing) {
          nextKeyframes = c.keyframes.map((k) =>
            k.id === existing.id ? { ...k, value } : k
          );
        } else {
          nextKeyframes = [
            ...c.keyframes,
            {
              id: generateId('kf'),
              time: Number(localTime.toFixed(2)),
              property: prop,
              value,
              easing: defaultEasing,
            },
          ];
        }
      }
      if (prop === 'volume') {
        return {
          ...c,
          audio: { ...c.audio, volume: value },
          keyframes: nextKeyframes,
        };
      }
      return {
        ...c,
        transform: { ...c.transform, [prop]: value },
        keyframes: nextKeyframes,
      };
    });
  };

  const renderKeyframeSlider = (
    prop: AnimatableProperty,
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string
  ) => {
    const val = getCurrentPropValue(prop);
    const activeKf = hasKeyframeAtNow(prop);
    const totalPropKfs = clip.keyframes.filter((k) => k.property === prop).length;

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleKeyframe(prop)}
              title={
                activeKf
                  ? `Remover Keyframe de ${label} neste tempo`
                  : `Adicionar Keyframe de ${label} em ${localTime.toFixed(2)}s`
              }
              className={`p-0.5 rounded transition cursor-pointer ${
                activeKf
                  ? 'text-cyan-300 bg-cyan-500/20'
                  : totalPropKfs > 0
                  ? 'text-amber-300 hover:bg-white/10'
                  : 'text-zinc-500 hover:text-cyan-300 hover:bg-white/10'
              }`}
            >
              <Diamond className={`w-3 h-3 ${activeKf ? 'fill-cyan-400' : ''}`} />
            </button>
            <span className="text-zinc-300 font-medium">{label}</span>
          </div>
          <span className="font-mono text-zinc-200">
            {val}
            {unit}
          </span>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          onChange={(e) => setAnimatedProperty(prop, Number(e.target.value))}
          className="w-full studio-slider"
        />
      </div>
    );
  };

  return (
    <aside className="w-[310px] shrink-0 bg-[#12141c] border-l border-white/8 flex flex-col overflow-hidden">
      {/* Clip Title Header */}
      <div className="px-3 py-2.5 border-b border-white/8 bg-[#0f1118] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-cyan-400 font-bold">
            Propriedades · {clip.type}
          </div>
          <input
            type="text"
            value={clip.name}
            onChange={(e) =>
              onUpdateClip(clip.id, (c) => ({ ...c, name: e.target.value }))
            }
            className="w-full bg-transparent text-xs font-semibold text-white outline-none focus:text-cyan-200 truncate"
          />
        </div>
        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
          {clip.duration.toFixed(1)}s
        </span>
      </div>

      {/* Contextual Tabs */}
      <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-white/8 bg-[#0e1017] overflow-x-auto">
        {availableTabs.map((t) => {
          const Icon = t.icon;
          const active = effectiveTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold shrink-0 transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className="w-3 h-3" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* BASIC + KEYFRAMES */}
        {effectiveTab === 'basic' && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-white">
                Transformação & Keyframes
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    transform: { ...DEFAULT_TRANSFORM },
                  }))
                }
                className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Resetar
              </button>
            </div>

            <div className="space-y-3 bg-[#171a24] border border-white/8 rounded-xl p-3">
              {renderKeyframeSlider('x', 'Posição X', -100, 100, 0.5, '%')}
              {renderKeyframeSlider('y', 'Posição Y', -100, 100, 0.5, '%')}
              {renderKeyframeSlider('scale', 'Escala', 10, 400, 1, '%')}
              {renderKeyframeSlider('rotation', 'Rotação', -360, 360, 1, '°')}
              {renderKeyframeSlider('opacity', 'Opacidade', 0, 100, 1, '%')}
            </div>

            {/* Blend Mode */}
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Modo de Mesclagem (Blend)
              </label>
              <select
                value={clip.transform.blendMode}
                onChange={(e) =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    transform: { ...c.transform, blendMode: e.target.value as BlendMode },
                  }))
                }
                className="w-full rounded-lg bg-[#171a24] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none"
              >
                <option value="source-over">Normal</option>
                <option value="screen">Tela (Screen)</option>
                <option value="multiply">Multiplicar (Multiply)</option>
                <option value="overlay">Sobrepor (Overlay)</option>
                <option value="lighten">Clarear (Lighten)</option>
                <option value="darken">Escurecer (Darken)</option>
              </select>
            </div>

            {/* Keyframe Manager */}
            <div className="pt-2 border-t border-white/8 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                  <Diamond className="w-3.5 h-3.5 fill-cyan-400" />
                  Keyframes ({clip.keyframes.length})
                </span>
                <select
                  value={defaultEasing}
                  onChange={(e) => setDefaultEasing(e.target.value as EasingType)}
                  title="Curva de suavização para novos keyframes"
                  className="rounded bg-[#171a24] border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300 outline-none"
                >
                  <option value="linear">Linear</option>
                  <option value="ease-in">Ease In</option>
                  <option value="ease-out">Ease Out</option>
                  <option value="ease-in-out">Suave (Ease In-Out)</option>
                </select>
              </div>
              <p className="text-[10px] text-zinc-500">
                Clique no losango <strong className="text-cyan-300">◆</strong> ao lado de qualquer propriedade para criar keyframes animados ao longo do tempo.
              </p>

              {clip.keyframes.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {clip.keyframes
                    .slice()
                    .sort((a, b) => a.time - b.time)
                    .map((kf) => (
                      <div
                        key={kf.id}
                        className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#171a24] border border-white/6 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => onSeek(clip.startTime + kf.time)}
                          className="text-left flex-1 truncate text-zinc-200 hover:text-cyan-300 cursor-pointer"
                        >
                          <span className="font-mono text-cyan-400 mr-1.5">
                            {kf.time.toFixed(2)}s
                          </span>
                          <span>{PROPERTY_LABELS[kf.property]}</span>
                          <span className="text-zinc-400 ml-1">= {kf.value}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(clip.id, (c) => ({
                              ...c,
                              keyframes: c.keyframes.filter((k) => k.id !== kf.id),
                            }))
                          }
                          className="p-1 text-zinc-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* CROP & SPEED */}
        {effectiveTab === 'crop' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-white">
                Recorte de Quadro (Crop) & Velocidade
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    crop: { ...DEFAULT_CROP },
                    speed: 1,
                  }))
                }
                className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Resetar
              </button>
            </div>

            <div className="space-y-3 bg-[#171a24] border border-white/8 rounded-xl p-3">
              {(
                [
                  ['top', 'Recortar Topo'],
                  ['bottom', 'Recortar Base'],
                  ['left', 'Recortar Esquerda'],
                  ['right', 'Recortar Direita'],
                ] as const
              ).map(([side, lbl]) => (
                <div key={side} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-300">{lbl}</span>
                    <span className="font-mono text-zinc-200">{clip.crop[side]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    step={1}
                    value={clip.crop[side]}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        crop: { ...c.crop, [side]: Number(e.target.value) },
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    crop: { ...c.crop, flipH: !c.crop.flipH },
                  }))
                }
                className={`py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  clip.crop.flipH
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#171a24] border-white/10 text-zinc-300'
                }`}
              >
                Espelhar Horizontal
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    crop: { ...c.crop, flipV: !c.crop.flipV },
                  }))
                }
                className={`py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  clip.crop.flipV
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#171a24] border-white/10 text-zinc-300'
                }`}
              >
                Espelhar Vertical
              </button>
            </div>

            {clip.type === 'video' && (
              <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300 font-semibold">Velocidade de Reprodução</span>
                  <span className="font-mono text-cyan-300">{clip.speed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={clip.speed}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      speed: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            )}
          </div>
        )}

        {/* CHROMA KEY AVANÇADO */}
        {effectiveTab === 'chroma' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-white">Chroma Key Avançado</span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <span className="text-[11px] text-zinc-400">
                  {clip.chromaKey.enabled ? 'Ativo' : 'Desligado'}
                </span>
                <input
                  type="checkbox"
                  checked={clip.chromaKey.enabled}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      chromaKey: { ...c.chromaKey, enabled: e.target.checked },
                    }))
                  }
                  className="accent-cyan-400 w-4 h-4"
                />
              </label>
            </div>

            {/* Color Picker + Eyedropper */}
            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-300 font-semibold">Cor Chave (Fundo)</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={clip.chromaKey.keyColor}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        chromaKey: { ...c.chromaKey, enabled: true, keyColor: e.target.value },
                      }))
                    }
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                  <button
                    type="button"
                    onClick={() => onToggleEyedropper(!eyedropperActive)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                      eyedropperActive
                        ? 'bg-emerald-400 text-black'
                        : 'bg-white/8 hover:bg-white/15 text-zinc-200'
                    }`}
                  >
                    <Pipette className="w-3.5 h-3.5" />
                    Conta-Gotas
                  </button>
                </div>
              </div>

              {/* Studio Presets */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  ['#00b140', 'Verde Estúdio'],
                  ['#00ff00', 'Verde Neon'],
                  ['#0047bb', 'Azul Chroma'],
                ].map(([hex, lbl]) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        chromaKey: { ...c.chromaKey, enabled: true, keyColor: hex },
                      }))
                    }
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#10121a] hover:bg-white/10 border border-white/8 text-[10px] text-zinc-300 cursor-pointer"
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="truncate">{lbl}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Advanced Sliders */}
            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Intensidade / Similaridade</span>
                  <span className="font-mono text-cyan-300">{clip.chromaKey.similarity}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={clip.chromaKey.similarity}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      chromaKey: { ...c.chromaKey, similarity: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Suavidade de Borda (Feather)</span>
                  <span className="font-mono text-cyan-300">{clip.chromaKey.smoothness}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={clip.chromaKey.smoothness}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      chromaKey: { ...c.chromaKey, smoothness: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Remoção de Reflexo (Despill)</span>
                  <span className="font-mono text-cyan-300">
                    {clip.chromaKey.spillReduction}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={clip.chromaKey.spillReduction}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      chromaKey: { ...c.chromaKey, spillReduction: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Contração de Borda (Edge Choke)</span>
                  <span className="font-mono text-cyan-300">{clip.chromaKey.edgeChoke}</span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={clip.chromaKey.edgeChoke}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      chromaKey: { ...c.chromaKey, edgeChoke: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clip.chromaKey.invertMask}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        chromaKey: { ...c.chromaKey, invertMask: e.target.checked },
                      }))
                    }
                    className="accent-cyan-400"
                  />
                  Inverter Máscara
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      chromaKey: { ...DEFAULT_CHROMA_KEY },
                    }))
                  }
                  className="text-[10px] text-zinc-400 hover:text-white"
                >
                  Resetar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ANIMATION */}
        {effectiveTab === 'animation' && (
          <div className="space-y-3.5">
            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-2.5">
              <div className="text-[11px] font-bold text-cyan-300">Animação de Entrada</div>
              <select
                value={clip.animation.inType}
                onChange={(e) =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    animation: { ...c.animation, inType: e.target.value as TimelineClip['animation']['inType'] },
                  }))
                }
                className="w-full rounded-lg bg-[#10121a] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none"
              >
                {IN_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Duração Entrada</span>
                  <span className="font-mono text-zinc-200">
                    {clip.animation.inDuration.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={4}
                  step={0.1}
                  value={clip.animation.inDuration}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      animation: { ...c.animation, inDuration: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>

            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-2.5">
              <div className="text-[11px] font-bold text-indigo-300">Animação de Saída</div>
              <select
                value={clip.animation.outType}
                onChange={(e) =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    animation: { ...c.animation, outType: e.target.value as TimelineClip['animation']['outType'] },
                  }))
                }
                className="w-full rounded-lg bg-[#10121a] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none"
              >
                {OUT_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Duração Saída</span>
                  <span className="font-mono text-zinc-200">
                    {clip.animation.outDuration.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={4}
                  step={0.1}
                  value={clip.animation.outDuration}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      animation: { ...c.animation, outDuration: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>

            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-2.5">
              <div className="text-[11px] font-bold text-pink-300">
                Animação de Objeto / Loop Contínuo
              </div>
              <select
                value={clip.animation.comboType}
                onChange={(e) =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    animation: { ...c.animation, comboType: e.target.value as TimelineClip['animation']['comboType'] },
                  }))
                }
                className="w-full rounded-lg bg-[#10121a] border border-white/10 px-2.5 py-1.5 text-xs text-white outline-none"
              >
                {COMBO_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Intensidade</span>
                  <span className="font-mono text-zinc-200">
                    {Math.round(clip.animation.comboIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2}
                  step={0.1}
                  value={clip.animation.comboIntensity}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      animation: { ...c.animation, comboIntensity: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          </div>
        )}

        {/* EFFECTS & COLOR */}
        {effectiveTab === 'effects' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-white">Cor & Efeitos Visuais</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    effects: { ...DEFAULT_EFFECTS },
                  }))
                }
                className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Resetar
              </button>
            </div>

            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-2.5">
              {(
                [
                  ['brightness', 'Brilho', -100, 100],
                  ['contrast', 'Contraste', -100, 100],
                  ['saturation', 'Saturação', -100, 100],
                  ['hue', 'Matiz (Hue)', -180, 180],
                  ['blur', 'Desfoque (Blur)', 0, 25],
                  ['vignette', 'Vinheta', 0, 100],
                  ['glitch', 'Glitch RGB', 0, 100],
                  ['vhs', 'VHS Retrô', 0, 100],
                  ['neonGlow', 'Brilho Neon', 0, 100],
                  ['grayscale', 'Preto & Branco', 0, 100],
                  ['sepia', 'Sépia', 0, 100],
                  ['pixelate', 'Pixelado', 0, 40],
                ] as const
              ).map(([key, label, min, max]) => (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-300">{label}</span>
                    <span className="font-mono text-zinc-200">{clip.effects[key]}</span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={clip.effects[key]}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        effects: { ...c.effects, [key]: Number(e.target.value) },
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TEXT / CAPTION */}
        {effectiveTab === 'text' && clip.textStyle && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Conteúdo do Texto / Legenda
              </label>
              <textarea
                rows={3}
                value={clip.textStyle.content}
                onChange={(e) =>
                  onUpdateClip(clip.id, (c) => ({
                    ...c,
                    name: e.target.value.slice(0, 28) || c.name,
                    textStyle: c.textStyle ? { ...c.textStyle, content: e.target.value } : undefined,
                  }))
                }
                className="w-full rounded-lg bg-[#171a24] border border-white/10 p-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-2.5">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Tamanho da Fonte</span>
                  <span className="font-mono text-zinc-200">{clip.textStyle.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={160}
                  value={clip.textStyle.fontSize}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: c.textStyle
                        ? { ...c.textStyle, fontSize: Number(e.target.value) }
                        : undefined,
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                  Cor Texto
                  <input
                    type="color"
                    value={clip.textStyle.color}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        textStyle: c.textStyle
                          ? { ...c.textStyle, color: e.target.value }
                          : undefined,
                      }))
                    }
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                  Contorno
                  <input
                    type="color"
                    value={clip.textStyle.strokeColor}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        textStyle: c.textStyle
                          ? { ...c.textStyle, strokeColor: e.target.value }
                          : undefined,
                      }))
                    }
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="text-[10px] text-zinc-400 flex flex-col gap-1">
                  Fundo
                  <input
                    type="color"
                    value={clip.textStyle.backgroundColor}
                    onChange={(e) =>
                      onUpdateClip(clip.id, (c) => ({
                        ...c,
                        textStyle: c.textStyle
                          ? { ...c.textStyle, backgroundColor: e.target.value }
                          : undefined,
                      }))
                    }
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Espessura Contorno</span>
                  <span className="font-mono">{clip.textStyle.strokeWidth}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={16}
                  value={clip.textStyle.strokeWidth}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: c.textStyle
                        ? { ...c.textStyle, strokeWidth: Number(e.target.value) }
                        : undefined,
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Opacidade do Fundo</span>
                  <span className="font-mono">{clip.textStyle.backgroundOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={clip.textStyle.backgroundOpacity}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: c.textStyle
                        ? { ...c.textStyle, backgroundOpacity: Number(e.target.value) }
                        : undefined,
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: c.textStyle ? { ...c.textStyle, bold: !c.textStyle.bold } : undefined,
                    }))
                  }
                  className={`px-3 py-1 rounded text-xs font-bold border ${
                    clip.textStyle.bold
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#10121a] border-white/10 text-zinc-400'
                  }`}
                >
                  Negrito
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: c.textStyle ? { ...c.textStyle, italic: !c.textStyle.italic } : undefined,
                    }))
                  }
                  className={`px-3 py-1 rounded text-xs italic border ${
                    clip.textStyle.italic
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#10121a] border-white/10 text-zinc-400'
                  }`}
                >
                  Itálico
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: c.textStyle ? { ...c.textStyle, shadow: !c.textStyle.shadow } : undefined,
                    }))
                  }
                  className={`px-3 py-1 rounded text-xs border ${
                    clip.textStyle.shadow
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#10121a] border-white/10 text-zinc-400'
                  }`}
                >
                  Sombra
                </button>
              </div>
            </div>
          </div>
        )}

        {/* AUDIO */}
        {effectiveTab === 'audio' && (
          <div className="space-y-3">
            <div className="bg-[#171a24] border border-white/8 rounded-xl p-3 space-y-3">
              {renderKeyframeSlider('volume', 'Volume', 0, 200, 1, '%')}

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Fade In de Áudio</span>
                  <span className="font-mono">{clip.audio.fadeIn.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  value={clip.audio.fadeIn}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      audio: { ...c.audio, fadeIn: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-300">Fade Out de Áudio</span>
                  <span className="font-mono">{clip.audio.fadeOut.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  value={clip.audio.fadeOut}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      audio: { ...c.audio, fadeOut: Number(e.target.value) },
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={clip.audio.muted}
                  onChange={(e) =>
                    onUpdateClip(clip.id, (c) => ({
                      ...c,
                      audio: { ...c.audio, muted: e.target.checked },
                    }))
                  }
                  className="accent-rose-400"
                />
                Silenciar este clipe
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
