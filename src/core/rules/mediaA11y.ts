import {
  buildSelector,
  isElementVisible,
  makeIssueId,
  toRectInfo,
  truncateHtmlSnippet,
} from '../domUtils';
import type { GuardRule, Issue, RuleContext } from '../types';

const DISTORTION_THRESHOLD = 0.35;
const PRESERVING_OBJECT_FIT = new Set(['cover', 'contain', 'scale-down', 'none']);

function isDecorativeImage(img: HTMLImageElement, rect: DOMRect): boolean {
  const role = img.getAttribute('role')?.toLowerCase();
  if (role === 'presentation' || role === 'none') return true;
  if (img.getAttribute('aria-hidden') === 'true') return true;
  // Tiny spacer/icon images are commonly decorative.
  return rect.width <= 20 && rect.height <= 20;
}

export const mediaA11yRule: GuardRule = {
  id: 'media-a11y',
  name: 'Media & Basic A11y',
  run(ctx: RuleContext): Issue[] {
    if (!ctx.doc.body) return [];

    const issues: Issue[] = [];
    const images = Array.from(ctx.doc.body.querySelectorAll('img'));

    for (const img of images) {
      if (issues.length >= ctx.maxIssuesPerRule) break;
      if (!isElementVisible(img, ctx.win)) continue;

      const rect = img.getBoundingClientRect();
      const selector = buildSelector(img);
      const rawSrc = img.getAttribute('src')?.trim() ?? '';

      if (rawSrc.length === 0 || (img.complete && img.naturalWidth === 0)) {
        issues.push({
          id: makeIssueId('media-a11y', issues.length, `broken:${selector}`),
          ruleId: 'media-a11y',
          severity: 'high',
          title: 'Broken or empty image',
          summary:
            rawSrc.length === 0
              ? 'Image element has an empty or missing src attribute.'
              : `Image failed to load (naturalWidth: 0) for src "${rawSrc.slice(0, 80)}".`,
          selector,
          htmlSnippet: truncateHtmlSnippet(img),
          metrics: {
            src: rawSrc.slice(0, 120) || '(empty)',
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            renderedWidth: Math.round(rect.width),
            renderedHeight: Math.round(rect.height),
          },
          fixDirection:
            'Verify the image URL, asset path, or CORS policy, and provide a fallback state if the remote image is unavailable.',
          rect: toRectInfo(rect),
        });
        continue;
      }

      if (img.naturalWidth > 0 && img.naturalHeight > 0 && rect.width >= 32 && rect.height >= 32) {
        const objectFit = ctx.win.getComputedStyle(img).objectFit || 'fill';
        if (!PRESERVING_OBJECT_FIT.has(objectFit)) {
          const naturalRatio = img.naturalWidth / img.naturalHeight;
          const renderedRatio = rect.width / rect.height;
          const distortion = Math.abs(renderedRatio - naturalRatio) / naturalRatio;

          if (distortion > DISTORTION_THRESHOLD) {
            issues.push({
              id: makeIssueId('media-a11y', issues.length, `ratio:${selector}`),
              ruleId: 'media-a11y',
              severity: 'medium',
              title: 'Image aspect-ratio distortion',
              summary: `Image renders at ${Math.round(renderedRatio * 100) / 100}:1 vs natural ${Math.round(naturalRatio * 100) / 100}:1 (${Math.round(distortion * 100)}% stretched).`,
              selector,
              htmlSnippet: truncateHtmlSnippet(img),
              metrics: {
                naturalSize: `${img.naturalWidth}×${img.naturalHeight}`,
                renderedSize: `${Math.round(rect.width)}×${Math.round(rect.height)}`,
                distortionPercent: Math.round(distortion * 100),
                objectFit,
              },
              fixDirection:
                'Add object-fit: cover or contain, or remove the conflicting fixed width/height so height: auto preserves the natural aspect ratio.',
              rect: toRectInfo(rect),
            });
          }
        }
      }

      if (issues.length < ctx.maxIssuesPerRule && !img.hasAttribute('alt') && !isDecorativeImage(img, rect)) {
        issues.push({
          id: makeIssueId('media-a11y', issues.length, `alt:${selector}`),
          ruleId: 'media-a11y',
          severity: 'low',
          title: 'Missing alt attribute on image',
          summary: `Meaningful image (${Math.round(rect.width)}×${Math.round(rect.height)}px) has no alt attribute for screen readers.`,
          selector,
          htmlSnippet: truncateHtmlSnippet(img),
          metrics: {
            renderedSize: `${Math.round(rect.width)}×${Math.round(rect.height)}`,
            src: rawSrc.slice(0, 120),
          },
          fixDirection:
            'Add a concise, descriptive alt attribute, or set alt="" with role="presentation" if the image is purely decorative.',
          rect: toRectInfo(rect),
        });
      }
    }

    return issues;
  },
};
