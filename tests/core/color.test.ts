import { describe, expect, it } from 'vitest';
import {
  blendColors,
  contrastRatio,
  formatColor,
  parseColor,
  relativeLuminance,
  resolveEffectiveBackground,
} from '../../src/core/color';

describe('color utilities', () => {
  it('parses rgb, rgba, hex, and transparent values', () => {
    expect(parseColor('rgb(17, 24, 39)')).toEqual({ r: 17, g: 24, b: 39, a: 1 });
    expect(parseColor('rgba(255, 0, 0, 0.5)')).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(parseColor('#0f0')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(parseColor('#112233')).toEqual({ r: 17, g: 34, b: 51, a: 1 });
    expect(parseColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseColor('not-a-color')).toBeNull();
  });

  it('computes exact WCAG contrast ratios for black/white and grays', () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    expect(relativeLuminance(black)).toBeCloseTo(0, 5);
    expect(relativeLuminance(white)).toBeCloseTo(1, 5);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 2);
    expect(contrastRatio(white, white)).toBeCloseTo(1, 2);
  });

  it('alpha-blends semi-transparent foreground over opaque background', () => {
    const blended = blendColors(
      { r: 0, g: 0, b: 0, a: 0.5 },
      { r: 255, g: 255, b: 255, a: 1 },
    );
    expect(blended.r).toBe(128);
    expect(blended.g).toBe(128);
    expect(blended.b).toBe(128);
    expect(blended.a).toBe(1);
    expect(formatColor(blended)).toBe('#808080');
  });

  it('walks ancestor backgrounds and composites translucent layers', () => {
    document.body.innerHTML = `
      <div id="outer" style="background-color: rgb(0, 0, 0);">
        <div id="mid" style="background-color: rgba(255, 255, 255, 0.5);">
          <span id="leaf">Hello</span>
        </div>
      </div>
    `;
    const leaf = document.getElementById('leaf') as HTMLElement;
    const bg = resolveEffectiveBackground(leaf, window);
    expect(bg.isAssumedCanvasDefault).toBe(false);
    expect(bg.hasBackgroundImage).toBe(false);
    expect(bg.color.r).toBe(128);
    expect(bg.color.g).toBe(128);
    expect(bg.color.b).toBe(128);
  });

  it('flags ancestor background images to prevent false contrast positives', () => {
    document.body.innerHTML = `
      <section style="background-image: linear-gradient(#000, #333);">
        <p id="hero-text">Headline</p>
      </section>
    `;
    const heroText = document.getElementById('hero-text') as HTMLElement;
    const bg = resolveEffectiveBackground(heroText, window);
    expect(bg.hasBackgroundImage).toBe(true);
  });
});
