import type { ChangeDesc } from '@codemirror/state';
import { parseDeck, replaceSlide, type Deck, type Slide } from './deck.ts';
import { slideBodyStart } from './sections.ts';

interface HiddenBlock { at: number; raw: string }
export interface SlideBody {
  text: string;
  prefix: string;
  suffix: string;
  blocks: HiddenBlock[];
}

const blankLines = /^(?:[ \t]*(?:\r\n|\n|\r))*/;
const endings = /[\r\n][\r\n \t]*$/;
const logical = (s: string) => s.replace(/\r\n|\r/g, '\n');

/** Only the visible fragment goes into CodeMirror, even for Select All and Copy.
 * Keep private data verbatim, including folded, unnamed and nested callouts. */
export function slideBody(slide: Slide): SlideBody {
  const md = slide.markdown;
  let start = slideBodyStart(md), end = md.length;
  const ranges: { from: number; to: number }[] = [];
  for (const { start: from, end: to } of slide.areas) {
    if (from < start || from < (ranges.at(-1)?.to ?? 0)) continue;
    if (from === start) start = to + md.slice(to).match(blankLines)![0].length;
    else ranges.push({ from, to });
  }
  while (ranges.length && !md.slice(ranges.at(-1)!.to, end).trim()) end = ranges.pop()!.from;
  end -= md.slice(start, end).match(endings)?.[0].length ?? 0;
  let text = '', offset = start;
  const blocks: HiddenBlock[] = [];
  for (const { from, to } of ranges) {
    text += logical(md.slice(offset, from));
    // Keep a single paragraph gap in the editor when notes separate two paragraphs.
    const extra = /\n\n$/.test(text) ? md.slice(to).match(/^[ \t]*(?:\r\n|\n|\r)/)?.[0] ?? '' : '';
    offset = to + extra.length;
    blocks.push({ at: text.length, raw: md.slice(from, offset) });
  }
  text += logical(md.slice(offset, end));
  return { text, prefix: md.slice(0, start), suffix: md.slice(end), blocks };
}

/** Track private blocks across edits on both sides. A replacement spanning a
 * block may consume its boundary, but must never insert it inside a word. */
export function moveBlocks(blocks: HiddenBlock[], changes: ChangeDesc): HiddenBlock[] {
  return blocks.map(({ at, raw }) => ({ at: changes.mapPos(at, -1), raw }));
}

function restoreBody(body: SlideBody, text: string, blocks: HiddenBlock[], eol: string): string {
  let result = body.prefix, offset = 0;
  // A notes-only slide may end immediately after the final callout line.
  if (!body.text && text && result.trim() && !/\n[ \t]*\n$/.test(logical(result))) {
    result += /[\r\n]$/.test(result) ? eol : eol + eol;
  }
  for (const block of blocks) {
    let pos = block.at;
    if (pos && text[pos - 1] !== '\n') {
      const newline = text.indexOf('\n', pos);
      pos = newline < 0 ? text.length : newline + 1;
    }
    pos = Math.max(offset, pos);
    result += text.slice(offset, pos).replace(/\n/g, eol);
    if (result && !/[\r\n]$/.test(result)) result += eol + eol;
    result += block.raw;
    offset = pos;
  }
  return result + text.slice(offset).replace(/\n/g, eol) + body.suffix;
}

/** Reparse before accepting a change. A pasted separator, unclosed fence or
 * lazy blockquote must not turn a neighbour or private notes into slide text. */
export function changeSlideBody(source: string, deck: Deck, index: number, body: SlideBody,
  text: string, blocks: HiddenBlock[]): { source: string; deck: Deck } | null {
  const slide = deck.slides[index]!;
  const markdown = restoreBody(body, text, blocks, deck.eol);
  const next = replaceSlide(source, slide, markdown);
  const parsed = parseDeck(next, deck);
  const edited = parsed.slides[index];
  if (!edited || parsed.slides.length !== deck.slides.length || parsed.prefixEnd !== deck.prefixEnd
    || edited.start !== slide.start || edited.end !== slide.end + next.length - source.length
    || edited.hidden !== slide.hidden || edited.section !== slide.section
    || edited.areas.length !== slide.areas.length) return null;
  for (const [i, area] of slide.areas.entries()) {
    const after = edited.areas[i]!;
    const original = slide.markdown.slice(area.start, area.end);
    const updated = edited.markdown.slice(after.start, after.end);
    if (original !== updated && original + deck.eol !== updated) return null;
  }
  return { source: next, deck: parsed };
}
