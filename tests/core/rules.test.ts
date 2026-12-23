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

  it('collision: ignores inline wrapped spans in same block and clipped hidden overflow', () => {
    document.body.innerHTML = `
      <div id="snippet" style="display: block;">
        <span id="s1" style="display: inline; position: static;">As we know </span>
        <span id="s2" style="display: inline; position: static;">Origin OS</span>
      </div>
      <div id="clamp-box" style="display: block; overflow: hidden;">
        <span id="clamped-title" style="display: block;">Very long clamped title</span>
      </div>
      <div id="meta" style="display: block;">24K views</div>
    `;
    stubRect(document.getElementById('snippet')!, makeRect(0, 0, 300, 40));
    stubRect(document.getElementById('s1')!, makeRect(0, 0, 200, 18));
    stubRect(document.getElementById('s2')!, makeRect(0, 0, 250, 36));
    stubRect(document.getElementById('clamp-box')!, makeRect(0, 100, 200, 44));
    stubRect(document.getElementById('clamped-title')!, makeRect(0, 100, 200, 88));
    stubRect(document.getElementById('meta')!, makeRect(0, 150, 120, 18));

    expect(collisionRule.run(makeCtx())).toHaveLength(0);
  });

  it('overflow: ignores intentional -webkit-line-clamp headings', () => {
    document.body.innerHTML = `
      <h3 id="yt-title" style="display: -webkit-box; -webkit-line-clamp: 2; overflow-y: hidden;">
        Clamped video card title
      </h3>
    `;
    const title = document.getElementById('yt-title')!;
    stubRect(title, makeRect(0, 0, 200, 44));
    Object.defineProperty(title, 'scrollHeight', { configurable: true, value: 88 });
    Object.defineProperty(title, 'clientHeight', { configurable: true, value: 44 });

    expect(overflowRule.run(makeCtx())).toHaveLength(0);
  });

  it('touch-target: ignores sr-only 1x1 buttons and uses child img hit box for inline links', () => {
    document.body.innerHTML = `
      <button id="sr-btn" style="overflow: hidden;">Menu</button>
      <a id="avatar-link" href="/@channel" style="display: inline;">
        <img id="avatar-img" src="https://example.com/avatar.png" alt="Channel" />
      </a>
    `;
    stubRect(document.getElementById('sr-btn')!, makeRect(10, 10, 1, 1));
    stubRect(document.getElementById('avatar-link')!, makeRect(10, 40, 32, 12));
    stubRect(document.getElementById('avatar-img')!, makeRect(10, 34, 24, 24));

    expect(touchTargetsRule.run(makeCtx(1280, 800))).toHaveLength(0);
  });

  it('touch-target: resolves hit rect inside open Shadow DOM custom elements', () => {
    document.body.innerHTML = `
      <a id="wc-link" href="/@channel" style="display: inline;">
        <span id="wc-host"></span>
      </a>
    `;
    const link = document.getElementById('wc-link')!;
    const host = document.getElementById('wc-host')!;
    const shadow = host.attachShadow({ mode: 'open' });
    const innerImg = document.createElement('img');
    innerImg.src = 'https://example.com/avatar.png';
    shadow.appendChild(innerImg);

    stubRect(link, makeRect(10, 40, 32, 12));
    stubRect(host, makeRect(10, 40, 0, 0));
    stubRect(innerImg, makeRect(10, 34, 24, 24));

    expect(touchTargetsRule.run(makeCtx(1280, 800))).toHaveLength(0);
  });

  it('math invariants: overlap area matches rounded sides and contrast fails strictly below threshold', () => {
    document.body.innerHTML = `
      <div id="a">Block A</div>
      <div id="b">Block B</div>
      <div style="background-color: rgb(255, 255, 255);">
        <p id="edge-contrast" style="color: rgb(118, 118, 118); font-size: 14px;">Edge case text</p>
      </div>
    `;
    stubRect(document.getElementById('a')!, makeRect(10.2, 20.4, 150.6, 40.3));
    stubRect(document.getElementById('b')!, makeRect(50.1, 45.7, 150.4, 40.2));
    stubRect(document.getElementById('edge-contrast')!, makeRect(0, 100, 180, 20));

    const collisions = collisionRule.run(makeCtx());
    expect(collisions).toHaveLength(1);
    const w = Number(collisions[0].metrics.overlapWidthPx);
    const h = Number(collisions[0].metrics.overlapHeightPx);
    const area = Number(collisions[0].metrics.overlapAreaPx2);
    expect(w * h).toBe(area);

    const contrasts = contrastRule.run(makeCtx());
    for (const issue of contrasts) {
      expect(Number(issue.metrics.contrastRatio)).toBeLessThan(Number(issue.metrics.requiredRatio));
    }
  });

  it('collision: ignores normal-flow block boxes wrapping around a CSS float sidebar', () => {
    document.body.innerHTML = `
      <aside style="float: right;"><div id="sidebar-title">Part of a series</div></aside>
      <p id="lead-para">Software testing wraps cleanly around the floated sidebar.</p>
    `;
    stubRect(document.getElementById('sidebar-title')!, makeRect(800, 20, 260, 24));
    stubRect(document.getElementById('lead-para')!, makeRect(20, 20, 1040, 80));

    expect(collisionRule.run(makeCtx())).toHaveLength(0);
  });
});
