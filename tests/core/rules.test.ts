import { beforeEach, describe, expect, it } from 'vitest';
import { collisionRule } from '../../src/core/rules/collision';
import { contrastRule } from '../../src/core/rules/contrast';
import { mediaA11yRule } from '../../src/core/rules/mediaA11y';
import { overflowRule } from '../../src/core/rules/overflow';
import { touchTargetsRule } from '../../src/core/rules/touchTargets';
import { scanDocument } from '../../src/core/scanner';
import type { RuleContext } from '../../src/core/types';

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  };
}

function stubRect(el: Element, rect: DOMRect): void {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => rect,
  });
}

function makeCtx(width = 1280, height = 800): RuleContext {
  return {
    doc: document,
    win: window,
    viewport: { width, height, devicePixelRatio: 1, scrollWidth: width, scrollHeight: height },
    isMobile: width <= 640,
    maxIssuesPerRule: 25,
    includeLowContrastAAA: false,
  };
}

describe('core rule engine', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1280 });
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 800 });
  });

  it('collision: flags overlapping sibling text elements and ignores dialogs', () => {
    document.body.innerHTML = `
      <p id="a">First text block</p>
      <p id="b">Second text block</p>
      <div role="dialog" aria-modal="true">
        <button id="modal-btn">Close modal</button>
      </div>
    `;
    stubRect(document.getElementById('a')!, makeRect(20, 20, 140, 40));
    stubRect(document.getElementById('b')!, makeRect(40, 30, 140, 40));
    stubRect(document.getElementById('modal-btn')!, makeRect(20, 20, 100, 40));

    const issues = collisionRule.run(makeCtx());
    expect(issues).toHaveLength(1);
    expect(issues[0].ruleId).toBe('collision');
    expect(issues[0].severity).toBe('high');
    expect(issues[0].metrics.collidesWith).toBe('#b');
  });

  it('overflow: detects horizontal page overflow and clipped button', () => {
    document.body.innerHTML = `
      <div id="wide">Wide content</div>
      <button id="clipped" style="overflow-x: hidden;">Very long button label</button>
      <p id="ellipsis" style="overflow-x: hidden; text-overflow: ellipsis; white-space: nowrap;">Intentional</p>
    `;
    Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1360 });
    stubRect(document.getElementById('wide')!, makeRect(0, 0, 1360, 40));

    const clipped = document.getElementById('clipped')!;
    stubRect(clipped, makeRect(20, 80, 100, 36));
    Object.defineProperty(clipped, 'scrollWidth', { configurable: true, value: 180 });
    Object.defineProperty(clipped, 'clientWidth', { configurable: true, value: 100 });

    const ellipsis = document.getElementById('ellipsis')!;
    stubRect(ellipsis, makeRect(20, 130, 100, 24));
    Object.defineProperty(ellipsis, 'scrollWidth', { configurable: true, value: 180 });
    Object.defineProperty(ellipsis, 'clientWidth', { configurable: true, value: 100 });

    const issues = overflowRule.run(makeCtx(1280, 800));
    expect(issues).toHaveLength(2);
    expect(issues.map((i) => i.title)).toEqual([
      'Horizontal page overflow',
      'Horizontally clipped content',
    ]);
  });

  it('contrast: flags low-contrast text and passes high-contrast text', () => {
    document.body.innerHTML = `
      <div style="background-color: rgb(255, 255, 255);">
        <p id="bad" style="color: rgb(190, 190, 190); font-size: 14px;">Faint body text</p>
        <p id="good" style="color: rgb(15, 23, 42); font-size: 14px;">Readable body text</p>
      </div>
    `;
    stubRect(document.getElementById('bad')!, makeRect(0, 0, 200, 20));
    stubRect(document.getElementById('good')!, makeRect(0, 24, 200, 20));

    const issues = contrastRule.run(makeCtx());
    expect(issues).toHaveLength(1);
    expect(issues[0].selector).toBe('#bad');
    expect(issues[0].severity).toBe('high');
  });

  it('touch-target: uses 24px on desktop and 44px on mobile, skipping inline paragraph links', () => {
    document.body.innerHTML = `
      <button id="tiny">X</button>
      <button id="desktop-ok">OK</button>
      <p><a id="inline-link" href="https://example.com" style="display: inline;">Read more</a></p>
    `;
    stubRect(document.getElementById('tiny')!, makeRect(10, 10, 14, 14));
    stubRect(document.getElementById('desktop-ok')!, makeRect(40, 10, 32, 32));
    stubRect(document.getElementById('inline-link')!, makeRect(10, 60, 18, 14));

    const desktopIssues = touchTargetsRule.run(makeCtx(1280, 800));
    expect(desktopIssues).toHaveLength(1);
    expect(desktopIssues[0].selector).toBe('#tiny');

    const mobileIssues = touchTargetsRule.run(makeCtx(390, 844));
    expect(mobileIssues).toHaveLength(2);
  });

  it('media-a11y: flags broken image, distortion, and missing alt while ignoring decorative images', () => {
    document.body.innerHTML = `
      <img id="broken" src="https://example.com/missing.png" alt="Broken" />
      <img id="stretched" src="https://example.com/photo.png" alt="Stretched" />
      <img id="no-alt" src="https://example.com/card.png" />
      <img id="decorative" src="https://example.com/dot.png" role="presentation" />
    `;
    const broken = document.getElementById('broken') as HTMLImageElement;
    Object.defineProperty(broken, 'complete', { configurable: true, value: true });
    Object.defineProperty(broken, 'naturalWidth', { configurable: true, value: 0 });
    Object.defineProperty(broken, 'naturalHeight', { configurable: true, value: 0 });
    stubRect(broken, makeRect(0, 0, 120, 80));

    const stretched = document.getElementById('stretched') as HTMLImageElement;
    Object.defineProperty(stretched, 'complete', { configurable: true, value: true });
    Object.defineProperty(stretched, 'naturalWidth', { configurable: true, value: 400 });
    Object.defineProperty(stretched, 'naturalHeight', { configurable: true, value: 200 });
    stubRect(stretched, makeRect(0, 100, 200, 200));

    const noAlt = document.getElementById('no-alt') as HTMLImageElement;
    Object.defineProperty(noAlt, 'complete', { configurable: true, value: true });
    Object.defineProperty(noAlt, 'naturalWidth', { configurable: true, value: 300 });
    Object.defineProperty(noAlt, 'naturalHeight', { configurable: true, value: 300 });
    stubRect(noAlt, makeRect(0, 320, 150, 150));

    const decorative = document.getElementById('decorative') as HTMLImageElement;
    Object.defineProperty(decorative, 'complete', { configurable: true, value: true });
    Object.defineProperty(decorative, 'naturalWidth', { configurable: true, value: 16 });
    Object.defineProperty(decorative, 'naturalHeight', { configurable: true, value: 16 });
    stubRect(decorative, makeRect(0, 500, 16, 16));

    const issues = mediaA11yRule.run(makeCtx());
    expect(issues).toHaveLength(3);
    expect(issues.map((i) => i.title)).toEqual([
      'Broken or empty image',
      'Image aspect-ratio distortion',
      'Missing alt attribute on image',
    ]);
  });

  it('scanner: reports non-DOM surface notices for large canvas and PDF embeds', () => {
    document.body.innerHTML = `
      <canvas id="slides"></canvas>
      <embed type="application/pdf" src="deck.pdf" />
    `;
    stubRect(document.getElementById('slides')!, makeRect(0, 0, 1000, 600));

    const report = scanDocument(document, window);
    expect(report.notices.map((n) => n.kind)).toEqual(['pdf-embed', 'canvas-heavy']);
  });
});
