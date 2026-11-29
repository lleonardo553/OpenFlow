import {
  AnimatableProperty,
  EasingType,
  Keyframe,
  TimelineClip,
} from '../types/editor';

export function applyEasing(t: number, easing: EasingType): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in':
      return clamped * clamped * clamped;
    case 'ease-out':
      return 1 - Math.pow(1 - clamped, 3);
    case 'ease-in-out':
      return clamped < 0.5
        ? 4 * clamped * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
    case 'linear':
    default:
      return clamped;
  }
}

export function evaluateKeyframedProperty(
  keyframes: Keyframe[],
  property: AnimatableProperty,
  localTime: number,
  defaultValue: number
): number {
  const list = keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.time - b.time);

  if (list.length === 0) return defaultValue;
  if (localTime <= list[0].time) return list[0].value;
  if (localTime >= list[list.length - 1].time) return list[list.length - 1].value;

  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i];
    const b = list[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const rawT = (localTime - a.time) / span;
      const eased = applyEasing(rawT, b.easing || a.easing || 'ease-in-out');
      return a.value + (b.value - a.value) * eased;
    }
  }

  return defaultValue;
}

export interface EvaluatedTransform {
  x: number; // % offset from center (-100..100)
  y: number;
  scaleX: number; // multiplier (1 = 100%)
  scaleY: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  volume: number; // 0..2
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutBounce(x: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) {
    return n1 * x * x;
  } else if (x < 2 / d1) {
    return n1 * (x -= 1.5 / d1) * x + 0.75;
  } else if (x < 2.5 / d1) {
    return n1 * (x -= 2.25 / d1) * x + 0.9375;
  } else {
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }
}

export function evaluateClipTransform(
  clip: TimelineClip,
  globalTime: number
): EvaluatedTransform {
  const localTime = Math.max(0, globalTime - clip.startTime);
  const duration = Math.max(0.05, clip.duration);

  // 1. Base + Keyframes
  let x = evaluateKeyframedProperty(clip.keyframes, 'x', localTime, clip.transform.x);
  let y = evaluateKeyframedProperty(clip.keyframes, 'y', localTime, clip.transform.y);
  const scalePct = evaluateKeyframedProperty(
    clip.keyframes,
    'scale',
    localTime,
    clip.transform.scale
  );
  let scaleX = scalePct / 100;
  let scaleY = scalePct / 100;
  let rotation = evaluateKeyframedProperty(
    clip.keyframes,
    'rotation',
    localTime,
    clip.transform.rotation
  );
  let opacity =
    evaluateKeyframedProperty(
      clip.keyframes,
      'opacity',
      localTime,
      clip.transform.opacity
    ) / 100;
  let volume =
    evaluateKeyframedProperty(
      clip.keyframes,
      'volume',
      localTime,
      clip.audio.volume
    ) / 100;

  // Audio Fade In / Fade Out
  if (clip.audio.fadeIn > 0 && localTime < clip.audio.fadeIn) {
    volume *= Math.max(0, localTime / clip.audio.fadeIn);
  }
  if (clip.audio.fadeOut > 0 && localTime > duration - clip.audio.fadeOut) {
    volume *= Math.max(0, (duration - localTime) / clip.audio.fadeOut);
  }

  // 2. Entry Animation (Entrada)
  const inDur = Math.min(clip.animation.inDuration, duration * 0.9);
  if (clip.animation.inType !== 'none' && inDur > 0 && localTime < inDur) {
    const t = Math.max(0, Math.min(1, localTime / inDur));
    const eased = applyEasing(t, 'ease-out');

    switch (clip.animation.inType) {
      case 'fade-in':
        opacity *= eased;
        break;
      case 'slide-left':
        x += (1 - eased) * 110;
        opacity *= Math.min(1, t * 2.5);
        break;
      case 'slide-right':
        x -= (1 - eased) * 110;
        opacity *= Math.min(1, t * 2.5);
        break;
      case 'slide-up':
        y += (1 - eased) * 110;
        opacity *= Math.min(1, t * 2.5);
        break;
      case 'slide-down':
        y -= (1 - eased) * 110;
        opacity *= Math.min(1, t * 2.5);
        break;
      case 'zoom-in': {
        const s = 0.15 + 0.85 * eased;
        scaleX *= s;
        scaleY *= s;
        opacity *= Math.min(1, t * 2);
        break;
      }
      case 'spin-in':
        rotation += (1 - eased) * -360;
        scaleX *= 0.25 + 0.75 * eased;
        scaleY *= 0.25 + 0.75 * eased;
        opacity *= eased;
        break;
      case 'shake-in': {
        const decay = 1 - t;
        x += Math.sin(t * Math.PI * 10) * 10 * decay;
        y += Math.cos(t * Math.PI * 8) * 6 * decay;
        rotation += Math.sin(t * Math.PI * 12) * 8 * decay;
        opacity *= Math.min(1, t * 3);
        break;
      }
      case 'bounce-in': {
        const b = easeOutBounce(t);
        y -= (1 - b) * 75;
        scaleX *= 0.6 + 0.4 * b;
        scaleY *= 0.6 + 0.4 * b;
        break;
      }
      case 'pop-in': {
        const pop = Math.max(0.01, easeOutBack(t));
        scaleX *= pop;
        scaleY *= pop;
        opacity *= Math.min(1, t * 3);
        break;
      }
      case 'flip-in':
        scaleX *= Math.max(0.02, Math.cos((1 - eased) * (Math.PI / 2)));
        opacity *= eased;
        break;
    }
  }

  // 3. Exit Animation (Saída)
  const outDur = Math.min(clip.animation.outDuration, duration * 0.9);
  const timeFromEnd = duration - localTime;
  if (clip.animation.outType !== 'none' && outDur > 0 && timeFromEnd < outDur) {
    const t = Math.max(0, Math.min(1, 1 - timeFromEnd / outDur)); // 0 -> 1 as clip exits
    const eased = applyEasing(t, 'ease-in');

    switch (clip.animation.outType) {
      case 'fade-out':
        opacity *= 1 - eased;
        break;
      case 'slide-left':
        x -= eased * 110;
        opacity *= 1 - eased * 0.7;
        break;
      case 'slide-right':
        x += eased * 110;
        opacity *= 1 - eased * 0.7;
        break;
      case 'slide-up':
        y -= eased * 110;
        opacity *= 1 - eased * 0.7;
        break;
      case 'slide-down':
        y += eased * 110;
        opacity *= 1 - eased * 0.7;
        break;
      case 'zoom-out': {
        const s = 1 + eased * 0.9;
        scaleX *= s;
        scaleY *= s;
        opacity *= 1 - eased;
        break;
      }
      case 'spin-out':
        rotation += eased * 360;
        scaleX *= Math.max(0.05, 1 - eased * 0.85);
        scaleY *= Math.max(0.05, 1 - eased * 0.85);
        opacity *= 1 - eased;
        break;
      case 'shake-out':
        x += Math.sin(t * Math.PI * 12) * 10 * t;
        rotation += Math.cos(t * Math.PI * 10) * 10 * t;
        opacity *= 1 - eased;
        break;
      case 'shrink-out': {
        const s = Math.max(0.02, 1 - eased);
        scaleX *= s;
        scaleY *= s;
        opacity *= 1 - eased;
        break;
      }
    }
  }

  // 4. Combo / Continuous Object Animation
  const intensity = clip.animation.comboIntensity || 1;
  switch (clip.animation.comboType) {
    case 'float':
      y += Math.sin(localTime * 2.6) * 4.5 * intensity;
      break;
    case 'pulse': {
      const p = 1 + Math.sin(localTime * 4.5) * 0.08 * intensity;
      scaleX *= p;
      scaleY *= p;
      break;
    }
    case 'shake-loop':
      x += Math.sin(localTime * 34) * 2.2 * intensity;
      y += Math.cos(localTime * 29) * 1.8 * intensity;
      rotation += Math.sin(localTime * 25) * 2.5 * intensity;
      break;
    case 'spin-loop':
      rotation += localTime * 90 * intensity;
      break;
    case 'pendulum':
      rotation += Math.sin(localTime * 3.2) * 14 * intensity;
      break;
    case 'heartbeat': {
      const beat = Math.pow(Math.max(0, Math.sin(localTime * Math.PI * 2.4)), 6);
      const s = 1 + beat * 0.16 * intensity;
      scaleX *= s;
      scaleY *= s;
      break;
    }
  }

  return {
    x,
    y,
    scaleX,
    scaleY,
    rotation,
    opacity: Math.max(0, Math.min(1, opacity)),
    volume: Math.max(0, Math.min(2, volume)),
  };
}
