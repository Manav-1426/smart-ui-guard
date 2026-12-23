import { beforeEach, describe, expect, it } from 'vitest';
import { scanDocument } from '../../src/core/scanner';
import type { RuleId } from '../../src/core/types';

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

function stubScroll(el: Element, sw: number, cw: number, sh: number, ch: number): void {
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: sw });
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: cw });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: sh });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: ch });
}

function stubImg(el: Element, complete: boolean, nw: number, nh: number): void {
  Object.defineProperty(el, 'complete', { configurable: true, value: complete });
  Object.defineProperty(el, 'naturalWidth', { configurable: true, value: nw });
  Object.defineProperty(el, 'naturalHeight', { configurable: true, value: nh });
}

interface BenchmarkCase {
  name: string;
  expectBug: boolean;
  expectedRule?: RuleId;
  viewport?: [number, number];
  setup: () => void;
}

const CASES: BenchmarkCase[] = [
  // --- 15 REAL UI BUGS (3 per rule) ---
  {
    name: 'bug: collision — sibling headings overlap',
    expectBug: true,
    expectedRule: 'collision',
    setup: () => {
      document.body.innerHTML = `<h2 id="h1">Plan A</h2><h2 id="h2">Plan B</h2>`;
      stubRect(document.getElementById('h1')!, makeRect(20, 20, 140, 40));
      stubRect(document.getElementById('h2')!, makeRect(50, 30, 140, 40));
    },
  },
  {
    name: 'bug: collision — button overlaps body copy',
    expectBug: true,
    expectedRule: 'collision',
    setup: () => {
      document.body.innerHTML = `<p id="copy">Important warning</p><button id="cta">Retry</button>`;
      stubRect(document.getElementById('copy')!, makeRect(10, 10, 180, 30));
      stubRect(document.getElementById('cta')!, makeRect(80, 12, 80, 32));
    },
  },
  {
    name: 'bug: collision — badge overlaps card price',
    expectBug: true,
    expectedRule: 'collision',
    setup: () => {
      document.body.innerHTML = `<span id="price" style="display:block;">$49</span><span id="badge" style="display:block;">NEW</span>`;
      stubRect(document.getElementById('price')!, makeRect(20, 40, 80, 32));
      stubRect(document.getElementById('badge')!, makeRect(30, 42, 60, 24));
    },
  },
  {
    name: 'bug: overflow — horizontal page overflow',
    expectBug: true,
    expectedRule: 'overflow',
    setup: () => {
      document.body.innerHTML = `<div id="wide">Wide table</div>`;
      Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1420 });
      stubRect(document.getElementById('wide')!, makeRect(0, 0, 1420, 40));
    },
  },
  {
    name: 'bug: overflow — horizontally clipped button label',
    expectBug: true,
    expectedRule: 'overflow',
    setup: () => {
      document.body.innerHTML = `<button id="btn" style="overflow-x: hidden;">Confirm subscription</button>`;
      const btn = document.getElementById('btn')!;
      stubRect(btn, makeRect(10, 10, 90, 36));
      stubScroll(btn, 180, 90, 36, 36);
    },
  },
  {
    name: 'bug: overflow — vertically clipped fixed-height paragraph',
    expectBug: true,
    expectedRule: 'overflow',
    setup: () => {
      document.body.innerHTML = `<p id="para" style="overflow-y: hidden;">Multi-line clipped note</p>`;
      const p = document.getElementById('para')!;
      stubRect(p, makeRect(10, 10, 200, 24));
      stubScroll(p, 200, 200, 64, 24);
    },
  },
  {
    name: 'bug: contrast — pale gray text on white',
    expectBug: true,
    expectedRule: 'contrast',
    setup: () => {
      document.body.innerHTML = `<div style="background-color: rgb(255,255,255);"><p id="t" style="color: rgb(185,185,185); font-size: 14px;">Low contrast</p></div>`;
      stubRect(document.getElementById('t')!, makeRect(0, 0, 180, 20));
    },
  },
  {
    name: 'bug: contrast — dark slate text on near-black card',
    expectBug: true,
    expectedRule: 'contrast',
    setup: () => {
      document.body.innerHTML = `<div style="background-color: rgb(15,23,42);"><p id="t" style="color: rgb(51,65,85); font-size: 14px;">Hard to read</p></div>`;
      stubRect(document.getElementById('t')!, makeRect(0, 0, 180, 20));
    },
  },
  {
    name: 'bug: contrast — semi-transparent overlay degrades text contrast',
    expectBug: true,
    expectedRule: 'contrast',
    setup: () => {
      document.body.innerHTML = `<div style="background-color: rgb(0,0,0);"><div style="background-color: rgba(255,255,255,0.5);"><span id="t" style="color: rgb(150,150,150); font-size: 14px;">Blended</span></div></div>`;
      stubRect(document.getElementById('t')!, makeRect(0, 0, 120, 20));
    },
  },
  {
    name: 'bug: touch-target — 14x14 close icon button on desktop',
    expectBug: true,
    expectedRule: 'touch-target',
    setup: () => {
      document.body.innerHTML = `<button id="x">×</button>`;
      stubRect(document.getElementById('x')!, makeRect(10, 10, 14, 14));
    },
  },
  {
    name: 'bug: touch-target — 30x30 action button on mobile viewport',
    expectBug: true,
    expectedRule: 'touch-target',
    viewport: [390, 844],
    setup: () => {
      document.body.innerHTML = `<button id="m">Go</button>`;
      stubRect(document.getElementById('m')!, makeRect(10, 10, 30, 30));
    },
  },
  {
    name: 'bug: touch-target — cramped 20x20 role=button control',
    expectBug: true,
    expectedRule: 'touch-target',
    setup: () => {
      document.body.innerHTML = `<div id="rb" role="button">?</div>`;
      stubRect(document.getElementById('rb')!, makeRect(10, 10, 20, 20));
    },
  },
  {
    name: 'bug: media-a11y — broken image with naturalWidth 0',
    expectBug: true,
    expectedRule: 'media-a11y',
    setup: () => {
      document.body.innerHTML = `<img id="im" src="https://example.com/404.png" alt="Logo" />`;
      const im = document.getElementById('im')!;
      stubImg(im, true, 0, 0);
      stubRect(im, makeRect(0, 0, 120, 80));
    },
  },
  {
    name: 'bug: media-a11y — distorted image aspect ratio',
    expectBug: true,
    expectedRule: 'media-a11y',
    setup: () => {
      document.body.innerHTML = `<img id="im" src="https://example.com/pic.png" alt="Photo" />`;
      const im = document.getElementById('im')!;
      stubImg(im, true, 400, 200);
      stubRect(im, makeRect(0, 0, 200, 220));
    },
  },
  {
    name: 'bug: media-a11y — meaningful image missing alt attribute',
    expectBug: true,
    expectedRule: 'media-a11y',
    setup: () => {
      document.body.innerHTML = `<img id="im" src="https://example.com/product.png" />`;
      const im = document.getElementById('im')!;
      stubImg(im, true, 300, 300);
      stubRect(im, makeRect(0, 0, 160, 160));
    },
  },

  // --- 10 HARMLESS / INTENTIONAL PATTERNS ---
  {
    name: 'harmless: modal dialog overlapping page content',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<p id="bg">Page text</p><div role="dialog" aria-modal="true"><p id="fg">Modal text</p></div>`;
      stubRect(document.getElementById('bg')!, makeRect(20, 20, 200, 40));
      stubRect(document.getElementById('fg')!, makeRect(20, 20, 200, 40));
    },
  },
  {
    name: 'harmless: inline wrapped spans inside same block',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<div style="display:block;"><span id="a" style="display:inline;position:static;">Hello </span><span id="b" style="display:inline;position:static;">world</span></div>`;
      stubRect(document.getElementById('a')!, makeRect(0, 0, 160, 20));
      stubRect(document.getElementById('b')!, makeRect(0, 0, 200, 36));
    },
  },
  {
    name: 'harmless: clipped hidden text box above sibling metadata',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<div id="wrap" style="overflow:hidden;"><span id="title" style="display:block;">Long title</span></div><div id="meta" style="display:block;">2h ago</div>`;
      stubRect(document.getElementById('wrap')!, makeRect(0, 0, 200, 44));
      stubRect(document.getElementById('title')!, makeRect(0, 0, 200, 88));
      stubRect(document.getElementById('meta')!, makeRect(0, 50, 100, 18));
    },
  },
  {
    name: 'harmless: intentional -webkit-line-clamp heading',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<h3 id="h" style="display:-webkit-box;-webkit-line-clamp:2;overflow-y:hidden;">Card title</h3>`;
      const h = document.getElementById('h')!;
      stubRect(h, makeRect(0, 0, 200, 44));
      stubScroll(h, 200, 200, 88, 44);
    },
  },
  {
    name: 'harmless: intentional single-line ellipsis',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<span id="s" style="overflow-x:hidden;text-overflow:ellipsis;white-space:nowrap;">Truncated label</span>`;
      const s = document.getElementById('s')!;
      stubRect(s, makeRect(0, 0, 100, 20));
      stubScroll(s, 180, 100, 20, 20);
    },
  },
  {
    name: 'harmless: crisp high-contrast dark mode card',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<div style="background-color: rgb(15,23,42);"><p id="t" style="color: rgb(248,250,252); font-size: 14px;">Readable text</p></div>`;
      stubRect(document.getElementById('t')!, makeRect(0, 0, 160, 20));
    },
  },
  {
    name: 'harmless: text over gradient background image',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<section style="background-image: linear-gradient(#000, #333);"><h1 id="t" style="color: rgb(255,255,255); font-size: 32px;">Hero</h1></section>`;
      stubRect(document.getElementById('t')!, makeRect(0, 0, 200, 40));
    },
  },
  {
    name: 'harmless: inline paragraph link (WCAG 2.2 AA exempt)',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<p><a id="l" href="https://example.com" style="display:inline;">docs</a></p>`;
      stubRect(document.getElementById('l')!, makeRect(10, 10, 28, 16));
    },
  },
  {
    name: 'harmless: visually hidden 1x1 sr-only button',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<button id="sr" style="overflow:hidden;">Skip</button>`;
      stubRect(document.getElementById('sr')!, makeRect(0, 0, 1, 1));
    },
  },
  {
    name: 'harmless: object-fit cover image with descriptive alt',
    expectBug: false,
    setup: () => {
      document.body.innerHTML = `<img id="im" src="https://example.com/ok.png" alt="Cover" style="object-fit: cover;" />`;
      const im = document.getElementById('im')!;
      stubImg(im, true, 400, 200);
      stubRect(im, makeRect(0, 0, 200, 200));
    },
  },
];

describe('benchmark fixture suite (15 bugs + 10 harmless)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1280 });
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 800 });
  });

  it('achieves 100% precision and 100% recall on the 25-case benchmark', () => {
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;

    for (const c of CASES) {
      document.body.innerHTML = '';
      const [w, h] = c.viewport ?? [1280, 800];
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
      Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: w });
      Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: h });

      c.setup();
      const report = scanDocument(document, window);
      const detected = c.expectedRule
        ? report.issues.some((i) => i.ruleId === c.expectedRule)
        : report.issues.length > 0;

      if (c.expectBug) {
        if (detected) tp += 1;
        else fn += 1;
      } else {
        if (detected) fp += 1;
        else tn += 1;
      }
    }

    const precision = tp / Math.max(1, tp + fp);
    const recall = tp / Math.max(1, tp + fn);
    const fpr = fp / Math.max(1, fp + tn);

    expect(tp).toBe(15);
    expect(fp).toBe(0);
    expect(tn).toBe(10);
    expect(fn).toBe(0);
    expect(precision).toBe(1);
    expect(recall).toBe(1);
    expect(fpr).toBe(0);
  });
});
