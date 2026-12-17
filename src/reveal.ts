import { readSlideAreas } from './details.ts';
import { parseMarkdown, protectedMarkdown, type SourceRange } from './markdown-blocks.ts';
import { headingSlots, replaceRanges } from './slide-headings.ts';

const STEP = '<!-- just-simple-slides:step -->';
const HIGHLIGHT = '<!-- just-simple-slides:highlight -->';
/**
 * A body block of a slide. markers: reveal steps before it. highlights: zoom
 * markers before it. media: an image, an image gallery, a diagram or a figure,
 * the blocks that can be highlighted.
 */
export interface RevealBlock { from: number; label: string; markers: SourceRange[]; highlights: SourceRange[]; media: boolean }

const IMAGE = String.raw`!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]*\)`;
const IMAGES_ONLY = new RegExp(`^(?:\\s*(?:${IMAGE}))+\\s*$`);

/** A marker applies at the next visible body block. Source offsets include indent and preserve line endings. */
export function revealBlocks(markdown: string): RevealBlock[] {
  const tree = parseMarkdown(markdown);
  const protectedRanges = protectedMarkdown(markdown);
  const privateAreas = readSlideAreas(markdown);
  const headings = headingSlots(markdown);
  const blocks: RevealBlock[] = [];
  let markers: SourceRange[] = [], highlights: SourceRange[] = [];
  let inMath = false;
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    const raw = markdown.slice(node.from, node.to).trim();
    if (inMath) {
      if (raw.endsWith('$$')) inMath = false;
      continue;
    }
    if (protectedRanges.some(range => range.from < node.from && range.to > node.from)) continue;
    const from = Math.max(markdown.lastIndexOf('\n', node.from - 1), markdown.lastIndexOf('\r', node.from - 1)) + 1;
    if (['CommentBlock', 'HTMLBlock'].includes(node.name) && (raw === STEP || raw === HIGHLIGHT)) {
      const end = node.from + markdown.slice(node.from, node.to).lastIndexOf(raw) + raw.length;
      const lineEnd = markdown.slice(end).match(/^[ \t]*(?:\r\n|\r|\n|$)(?:[ \t]*(?:\r\n|\r|\n))?/)?.[0];
      if (lineEnd !== undefined) (raw === STEP ? markers : highlights).push({ from, to: end + lineEnd.length });
      continue;
    }
    if (node.name === 'CommentBlock' || node.name === 'LinkReference'
      || headings.some(heading => heading.from === node.from)
      || privateAreas.some(area => area.start === from && area.end >= node.to)
      || raw.startsWith('<!--') || (raw.startsWith('%%') && !raw.replace(/%%[\s\S]*?%%/g, '').trim())) continue;
    if (node.name === 'Paragraph' && raw.startsWith('$$')) inMath = raw.length === 2 || !raw.endsWith('$$');
    const firstLine = raw.split(/\r\n|\r|\n/, 1)[0]!;
    const label = firstLine.replace(/^!?\[\[([^|\]]+).*?\]\]$/, '$1').replace(/^>\s*\[![\w-]+\][+-]?\s*/, '')
      .replace(/\*\*|__|`/g, '');
    const info = node.name === 'FencedCode' ? node.node.getChild('CodeInfo') : null;
    const media = node.name === 'Paragraph' && IMAGES_ONLY.test(raw)
      || !!info && /^mermaid(?:\s|$)/i.test(markdown.slice(info.from, info.to).trim())
      || node.name === 'Blockquote' && /^>\s*\[!slide-figure\]/i.test(raw);
    const name = info ? 'Diagram' : label;
    blocks.push({ from, label: name.length > 54 ? name.slice(0, 51) + '…' : name || 'Markdown block', markers, highlights, media });
    markers = [];
    highlights = [];
  }
  return blocks;
}

export function toggleRevealStep(markdown: string, block: RevealBlock, eol: string): string {
  if (block.markers.length) return replaceRanges(markdown, block.markers.map(marker => ({ ...marker, text: '' })));
  return replaceRanges(markdown, [{ from: block.from, to: block.from, text: STEP + eol + eol }]);
}

/** Add or remove the highlight (zoom on click) marker of an image or diagram block. */
export function toggleHighlight(markdown: string, block: RevealBlock, eol: string): string {
  if (block.highlights.length) return replaceRanges(markdown, block.highlights.map(marker => ({ ...marker, text: '' })));
  if (!block.media) return markdown;
  // Right before the block, after any reveal step marker.
  return replaceRanges(markdown, [{ from: block.from, to: block.from, text: HIGHLIGHT + eol + eol }]);
}

/** Replace our markers with empty elements that survive Markdown rendering. */
export function prepareRevealSteps(markdown: string, blocks: RevealBlock[], token: string): string {
  const eol = markdown.match(/\r\n|\r|\n/)?.[0] ?? '\n';
  let step = 0;
  return replaceRanges(markdown, blocks.flatMap(({ markers, highlights }) => [
    ...markers.map((range, index) => ({
      ...range, text: index === markers.length - 1 ? `<div data-jss-step="${token}-${++step}"></div>${eol}${eol}` : '',
    })),
    ...highlights.map((range, index) => ({
      ...range, text: index === highlights.length - 1 ? `<div data-jss-highlight="${token}"></div>${eol}${eol}` : '',
    })),
  ]));
}

export const hasSlideMarkers = (markdown: string): boolean => /just-simple-slides:(?:step|highlight)/.test(markdown);
