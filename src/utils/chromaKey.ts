import { ChromaKeySettings } from '../types/editor';

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Convert RGB (0..255) to Cb, Cr chroma channels (ignoring luminance variations
 * caused by uneven studio lighting on green/blue screens).
 */
function rgbToCbCr(r: number, g: number, b: number): [number, number] {
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return [cb, cr];
}

/**
 * Applies advanced YCbCr Chroma Key with:
 * - Similarity threshold
 * - Edge Smoothness / Feather ramp
 * - Spill Suppression (despill green/blue reflections on hair & edges)
 * - Alpha Edge Choke / Contrast cleanup
 * - Optional Invert Mask
 */
export function applyChromaKeyToImageData(
  imageData: ImageData,
  settings: ChromaKeySettings
): void {
  if (!settings.enabled) return;

  const [kr, kg, kb] = hexToRgb(settings.keyColor);
  const [keyCb, keyCr] = rgbToCbCr(kr, kg, kb);

  // Map 0..100 UI sliders into YCbCr chroma Euclidean distance thresholds
  const similarityDist = Math.max(1, settings.similarity * 1.45);
  const smoothnessDist = Math.max(1, settings.smoothness * 1.35);
  const spillFactor = Math.max(0, Math.min(1, settings.spillReduction / 100));
  const chokeShift = settings.edgeChoke * 0.008; // -0.4..0.4
  const isGreenDominant = kg >= kr && kg >= kb;
  const isBlueDominant = kb > kr && kb > kg;

  const data = imageData.data;
  const len = data.length;

  for (let i = 0; i < len; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    const [cb, cr] = rgbToCbCr(r, g, b);
    const dCb = cb - keyCb;
    const dCr = cr - keyCr;
    const dist = Math.sqrt(dCb * dCb + dCr * dCr);

    // Compute smooth alpha mask
    let mask: number;
    if (dist < similarityDist) {
      mask = 0;
    } else if (dist < similarityDist + smoothnessDist) {
      const t = (dist - similarityDist) / smoothnessDist;
      // Smoothstep curve for natural edges
      mask = t * t * (3 - 2 * t);
    } else {
      mask = 1;
    }

    // Apply edge choke/contrast adjustment
    if (chokeShift !== 0 && mask > 0 && mask < 1) {
      mask = Math.max(0, Math.min(1, (mask - 0.5 - chokeShift) * 1.6 + 0.5));
    }

    if (settings.invertMask) {
      mask = 1 - mask;
    }

    // Spill suppression on partially transparent and edge pixels
    if (spillFactor > 0 && mask > 0) {
      const spillZone = Math.max(0, 1 - dist / (similarityDist + smoothnessDist * 2.2));
      const strength = spillFactor * (0.35 + 0.65 * spillZone);
      if (isGreenDominant) {
        const avgRB = (r + b) * 0.5;
        if (g > avgRB) {
          g = g - (g - avgRB) * strength;
        }
      } else if (isBlueDominant) {
        const avgRG = (r + g) * 0.5;
        if (b > avgRG) {
          b = b - (b - avgRG) * strength;
        }
      } else {
        const avgGB = (g + b) * 0.5;
        if (r > avgGB) {
          r = r - (r - avgGB) * strength;
        }
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }

    data[i + 3] = Math.round(a * mask);
  }
}
