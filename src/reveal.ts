import { readSlideAreas } from './details.ts';
import { parseMarkdown, protectedMarkdown, type SourceRange } from './markdown-blocks.ts';
import { headingSlots, replaceRanges } from './slide-headings.ts';

const STEP = '<!-- just-simple-slides:step -->';
export interface RevealBlock { from: number; label: string; markers: SourceRange[] }

/** A marker applies at the next visible body block. Source offsets include indent and preserve line endings. */
export function revealBlocks(markdown: string): RevealBlock[] {
  const tree = parseMarkdown(markdown);
  const protectedRanges = protectedMarkdown(markdown);
  const privateAreas = readSlideAreas(markdown);
  const headings = headingSlots(markdown);
  const blocks: RevealBlock[] = [];
  let markers: SourceRange[] = [];
  let inMath = false;
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    const raw = markdown.slice(node.from, node.to).trim();
    if (inMath) {
      if (raw.endsWith('$$')) inMath = false;
      continue;
    }
    if (protectedRanges.some(range => range.from < node.from && range.to > node.from)) continue;
    const from = Math.max(markdown.lastIndexOf('\n', node.from - 1), markdown.lastIndexOf('\r', node.from - 1)) + 1;
    if (['CommentBlock', 'HTMLBlock'].includes(node.name) && raw === STEP) {
      const end = node.from + markdown.slice(node.from, node.to).lastIndexOf(STEP) + STEP.length;
      const lineEnd = markdown.slice(end).match(/^[ \t]*(?:\r\n|\r|\n|$)(?:[ \t]*(?:\r\n|\r|\n))?/)?.[0];
      if (lineEnd !== undefined) markers.push({ from, to: end + lineEnd.length });
      continue;
    }
    if (node.name === 'CommentBlock' || node.name === 'LinkReference'
      || headings.some(heading => heading.from === node.from)
      || privateAreas.some(area => area.start === from && area.end >= node.to)
      || raw.startsWith('<!--') || (raw.startsWith('%%') && !raw.replace(/%%[\s\S]*?%%/g, '').trim())) continue;
    if (node.name === 'Paragraph' && raw.startsWith('$$')) inMath = raw.length === 2 || !raw.endsWith('$$');
    const firstLine = raw.split(/\r\n|\r|\n/, 1)[0]!;
    const label = firstLine.replace(/^!?\[\[([^|\]]+).*?\]\]$/, '$1').replace(/^>\s*\[![\w-]+\][+-]?\s*/, '');
    blocks.push({ from, label: label.length > 54 ? label.slice(0, 51) + '…' : label || 'Markdown block', markers });
    markers = [];
  }
  return blocks;
}

export function toggleRevealStep(markdown: string, block: RevealBlock, eol: string): string {
  if (block.markers.length) return replaceRanges(markdown, block.markers.map(marker => ({ ...marker, text: '' })));
  return replaceRanges(markdown, [{ from: block.from, to: block.from, text: STEP + eol + eol }]);
}

export function prepareRevealSteps(markdown: string, blocks: RevealBlock[], token: string): string {
  const eol = markdown.match(/\r\n|\r|\n/)?.[0] ?? '\n';
  let step = 0;
  return replaceRanges(markdown, blocks.flatMap(({ markers }) => markers.map((range, index) => ({
    ...range, text: index === markers.length - 1 ? `<div data-jss-step="${token}-${++step}"></div>${eol}${eol}` : '',
  }))));
}
