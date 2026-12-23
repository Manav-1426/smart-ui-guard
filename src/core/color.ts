export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface EffectiveBackground {
  color: RgbaColor;
  hasBackgroundImage: boolean;
  isAssumedCanvasDefault: boolean;
}

const WHITE: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };

function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clampAlpha(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

export function parseColor(raw: string): RgbaColor | null {
  const input = raw.trim().toLowerCase();
  if (!input || input === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const rgbMatch = input.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/,
  );
  if (rgbMatch) {
    const r = clampByte(Number(rgbMatch[1]));
    const g = clampByte(Number(rgbMatch[2]));
    const b = clampByte(Number(rgbMatch[3]));
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      a = rgbMatch[4].endsWith('%')
        ? clampAlpha(Number(rgbMatch[4].slice(0, -1)) / 100)
        : clampAlpha(Number(rgbMatch[4]));
    }
    return { r, g, b, a };
  }

  if (input.startsWith('#')) {
    const hex = input.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a: clampAlpha(a) };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a: clampAlpha(a) };
    }
  }

  return null;
}

/** Source-over Porter-Duff alpha compositing. */
export function blendColors(foreground: RgbaColor, background: RgbaColor): RgbaColor {
  const outA = foreground.a + background.a * (1 - foreground.a);
  if (outA <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: clampByte((foreground.r * foreground.a + background.r * background.a * (1 - foreground.a)) / outA),
    g: clampByte((foreground.g * foreground.a + background.g * background.a * (1 - foreground.a)) / outA),
    b: clampByte((foreground.b * foreground.a + background.b * background.a * (1 - foreground.a)) / outA),
    a: clampAlpha(outA),
  };
}

function linearizeChannel(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/** Relative luminance per WCAG 2.1. */
export function relativeLuminance(color: RgbaColor): number {
  const r = linearizeChannel(color.r);
  const g = linearizeChannel(color.g);
  const b = linearizeChannel(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio in [1, 21]. */
export function contrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  const compositedFg = foreground.a < 1 ? blendColors(foreground, background) : foreground;
  const lum1 = relativeLuminance(compositedFg);
  const lum2 = relativeLuminance(background);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function formatColor(color: RgbaColor): string {
  if (color.a >= 0.999) {
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
  }
  const roundedA = Math.round(color.a * 100) / 100;
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${roundedA})`;
}

export function resolveEffectiveBackground(el: Element, win: Window): EffectiveBackground {
  const layers: RgbaColor[] = [];
  let hasBackgroundImage = false;
  let current: Element | null = el;

  while (current) {
    const style = win.getComputedStyle(current);
    if (style.backgroundImage && style.backgroundImage !== 'none') {
      hasBackgroundImage = true;
    }
    const parsed = parseColor(style.backgroundColor);
    if (parsed && parsed.a > 0) {
      layers.push(parsed);
      if (parsed.a >= 0.999) {
        break;
      }
    }
    current = current.parentElement;
  }

  let base: RgbaColor = WHITE;
  let isAssumedCanvasDefault = true;

  if (layers.length > 0 && layers[layers.length - 1].a >= 0.999) {
    isAssumedCanvasDefault = false;
    base = layers[layers.length - 1];
    for (let i = layers.length - 2; i >= 0; i--) {
      base = blendColors(layers[i], base);
    }
  } else {
    for (let i = layers.length - 1; i >= 0; i--) {
      base = blendColors(layers[i], base);
      isAssumedCanvasDefault = false;
    }
  }

  return {
    color: { r: base.r, g: base.g, b: base.b, a: 1 },
    hasBackgroundImage,
    isAssumedCanvasDefault,
  };
}
