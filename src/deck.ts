import { readSlideAreas, slideCallout, type SlideArea } from './details.ts';
import { readPresentationTitle, type PresentationTitle } from './presentation-title.ts';
import { protectedMarkdown } from './markdown-blocks.ts';
import { headingValue } from './slide-headings.ts';
import { listSections, readHidden, readSection, setSection, type Section } from './sections.ts';

export interface Slide {
  start: number;
  end: number;
  markdown: string;
  title: string;
  areas: SlideArea[];
  /** Present when this slide starts a section. */
  section?: string;
  /** Skipped while presenting and in the PDF. */
  hidden?: boolean;
}
export interface Deck { slides: Slide[]; eol: string; prefixEnd: number; presentation?: PresentationTitle }

/** Offsets always refer to the original string, including its original newlines. */
export function parseDeck(source: string, previous?: Deck): Deck {
  const lines = [...source.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)].filter(m => m[0].length);
  const eol = source.match(/\r\n|\n|\r/)?.[0] ?? '\n';
  let prefixEnd = source.startsWith('\uFEFF') ? 1 : 0;
  if (lines[0]?.[0].replace(/[\r\n]+$/, '').replace(/^\uFEFF/, '').trim() === '---') {
    for (let i = 1; i < lines.length; i++) {
      if (/^(---|\.\.\.)\s*$/.test(lines[i]![0].replace(/[\r\n]+$/, ''))) {
        prefixEnd = lines[i]!.index + lines[i]![0].length;
        break;
      }
    }
  }
  const presentation = readPresentationTitle(source, prefixEnd);
  if (presentation) prefixEnd = presentation.end;
  const slides: Slide[] = [];
  let start = prefixEnd;
  const protectedRanges = protectedMarkdown(source.slice(prefixEnd));
  for (const match of lines) {
    const offset = match.index;
    if (offset < prefixEnd) continue;
    const line = match[0].replace(/[\r\n]+$/, '');
    if (protectedRanges.some(range => offset - prefixEnd >= range.from && offset - prefixEnd < range.to)) continue;
    if (/^ {0,3}---[ \t]*$/.test(line)) {
      slides.push(makeSlide(source, start, offset, slides.length, previous?.slides[slides.length]));
      start = offset + match[0].length;
    }
  }
  slides.push(makeSlide(source, start, source.length, slides.length, previous?.slides[slides.length]));
  return { slides, eol, prefixEnd, presentation };
}

function makeSlide(source: string, start: number, end: number, index: number, previous?: Slide): Slide {
  const markdown = source.slice(start, end);
  // While typing, recheck all separators but only parse headings and notes on
  // slides whose text changed. Private area offsets are relative to the slide.
  if (previous?.markdown === markdown) return previous.start === start ? previous : { ...previous, start, end };
  const title = headingValue(markdown, 'title');
  const section = readSection(markdown);
  return { start, end, markdown, title: title || `Slide ${index + 1}`, areas: readSlideAreas(markdown),
    ...section === undefined ? {} : { section }, ...readHidden(markdown) ? { hidden: true } : {} };
}

export function deckSections(deck: Deck): Section[] { return listSections(deck.slides.map(slide => slide.section)); }

export function slideAt(deck: Deck, offset: number): number {
  for (let i = deck.slides.length - 1; i >= 0; i--) if (offset >= deck.slides[i]!.start) return i;
  return 0;
}

export function replaceSlide(source: string, slide: Slide, markdown: string): string {
  // A following separator must remain on its own line when the last newline is deleted.
  const eol = source.match(/\r\n|\n|\r/)?.[0] ?? '\n';
  const suffix = source.slice(slide.end);
  const content = suffix && markdown && !/[\r\n]$/.test(markdown) ? markdown + eol : markdown;
  return source.slice(0, slide.start) + content + suffix;
}

export function addSlide(source: string, deck: Deck, index: number, duplicate = false): { source: string; index: number } {
  const slide = deck.slides[index]!;
  const e = deck.eol;
  const markdown = duplicate ? setSection(slide.markdown, undefined, e).trim() : slideCallout('Notes', 'Type: content' + e + e + 'Presenter notes go here.', e) + e + e + '## New slide' + e + e + 'Start writing here.';
  const before = source.slice(0, slide.end).replace(/(?:\r\n|\n|\r)*$/, '');
  const after = source.slice(slide.end);
  return { source: before + e + e + '---' + e + e + markdown + e + e + after, index: index + 1 };
}

export function deleteSlide(source: string, deck: Deck, index: number): { source: string; index: number } {
  const current = deck.slides[index]!;
  if (deck.slides.length === 1) return { source: source.slice(0, deck.prefixEnd), index: 0 };
  const next = deck.slides[index + 1];
  if (current.section !== undefined && next && next.section === undefined) {
    // The section keeps its place: the next slide now starts it.
    source = replaceSlide(source, next, setSection(next.markdown, current.section, deck.eol));
    deck = parseDeck(source);
  }
  const slide = deck.slides[index]!;
  const start = index ? deck.slides[index - 1]!.end : slide.start;
  const end = index ? slide.end : deck.slides[1]!.start;
  return { source: source.slice(0, start) + source.slice(end), index: Math.min(index, deck.slides.length - 2) };
}

export function moveSlide(source: string, deck: Deck, index: number, direction: -1 | 1): Moved {
  // Stepping down past a section boundary joins the next section at its start.
  return moveSlideTo(source, deck, index, index + direction, direction === 1);
}

export interface Moved { source: string; index: number; removedSection?: string }

/**
 * Move a whole slide to its final zero-based index, including its private notes.
 * Sections stay in place: the slide joins the section where it lands. With
 * joinPrevious, a slide placed exactly at a section start ends the previous section.
 * A section left without slides disappears, and is reported.
 */
export function moveSlideTo(source: string, deck: Deck, index: number, target: number, joinPrevious = false): Moved {
  if (!Number.isInteger(index) || !Number.isInteger(target) || !deck.slides[index]
    || target < 0 || target >= deck.slides.length) return { source, index };
  const order = deck.slides.map((_, i) => i).filter(i => i !== index);
  const names = deck.slides.map(slide => slide.section);
  const moved = names[index];
  let removedSection: string | undefined;
  names[index] = undefined;
  if (moved !== undefined) {
    const next = index + 1;
    if (next < names.length && names[next] === undefined) names[next] = moved;
    else removedSection = moved;
  }
  const after = order[target];
  if (after !== undefined && names[after] !== undefined && !joinPrevious) {
    names[index] = names[after];
    names[after] = undefined;
  }
  order.splice(target, 0, index);
  // With sections, the first slide always starts one: slides moved above it join it.
  const firstNamed = order.findIndex(i => names[i] !== undefined);
  if (firstNamed > 0 && deck.slides[0]!.section !== undefined) {
    names[order[0]!] = names[order[firstNamed]!];
    names[order[firstNamed]!] = undefined;
  }
  return { source: arrange(source, deck, order, names), index: target, ...removedSection === undefined ? {} : { removedSection } };
}

/** Move a whole section, with all its slides, before another section (or to the end). */
export function moveSectionTo(source: string, deck: Deck, section: number, before: number): { source: string; index: number } {
  const sections = deckSections(deck);
  const current = sections[section];
  if (!current || before < 0 || before > sections.length || before === section || before === section + 1) {
    return { source, index: current?.start ?? 0 };
  }
  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
  const block = range(current.start, current.end);
  const rest = range(0, deck.slides.length).filter(i => i < current.start || i >= current.end);
  const at = before === sections.length ? rest.length : rest.indexOf(sections[before]!.start);
  const order = [...rest.slice(0, at), ...block, ...rest.slice(at)];
  return { source: arrange(source, deck, order, deck.slides.map(slide => slide.section)), index: order.indexOf(current.start) };
}

/** Change the slide at index into a section start, or rename its section. */
export const DEFAULT_SECTION = 'Section 1';

/**
 * Like PowerPoint, once a deck has sections every slide belongs to one. The first
 * section added after slide 1 also starts a default section at the first slide.
 * The first section cannot be removed while others exist.
 */
/** A proposed name for a new section starting at index: "Section N", by position, never repeated. */
export function proposeSectionName(deck: Deck, index: number): string {
  const sections = deckSections(deck);
  const names = new Set(sections.map(section => section.name));
  if (deck.slides[0]?.section === undefined && index > 0) names.add(DEFAULT_SECTION);
  let number = sections.filter(section => section.start < index).length + 1 + (deck.slides[0]?.section === undefined && index > 0 ? 1 : 0);
  while (names.has(`Section ${number}`)) number++;
  return `Section ${number}`;
}

export function markSection(source: string, deck: Deck, index: number, name: string | undefined): string {
  const slide = deck.slides[index];
  if (!slide) return source;
  if (name === undefined && index === 0 && deckSections(deck).length > 1) return source;
  const marked = replaceSlide(source, slide, setSection(slide.markdown, name, deck.eol));
  const first = deck.slides[0]!;
  if (name === undefined || index === 0 || first.section !== undefined) return marked;
  return replaceSlide(marked, first, setSection(first.markdown, DEFAULT_SECTION, deck.eol));
}

/** Rebuild slides in a new order, keeping separators in place and touching only changed section markers. */
function arrange(source: string, deck: Deck, order: number[], names: (string | undefined)[]): string {
  const separators = deck.slides.slice(0, -1).map((slide, i) => source.slice(slide.end, deck.slides[i + 1]!.start));
  const content = order.map((original, i) => {
    const slide = deck.slides[original]!;
    const markdown = names[original] === slide.section ? slide.markdown : setSection(slide.markdown, names[original], deck.eol);
    const body = i < order.length - 1 && markdown && !/[\r\n]$/.test(markdown) ? markdown + deck.eol : markdown;
    return body + (separators[i] ?? '');
  }).join('');
  return source.slice(0, deck.prefixEnd) + content;
}

export interface Snapshot { source: string; index: number; anchor: number; head: number; areaIndex?: number }
/** Document-wide undo, including edits before switching slides and slide operations. */
export class DeckHistory {
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private lastTime = 0;
  private lastIndex = -1;
  record(before: Snapshot, typing = false, now = Date.now()): void {
    if (!typing || before.index !== this.lastIndex || now - this.lastTime > 600) {
      this.past.push(before);
      if (this.past.length > 100) this.past.shift();
    }
    this.lastTime = typing ? now : 0;
    this.lastIndex = before.index;
    this.future = [];
  }
  breakGroup(): void { this.lastTime = 0; }
  undo(current: Snapshot): Snapshot | undefined {
    const value = this.past.pop();
    if (value) this.future.push(current);
    this.breakGroup();
    return value;
  }
  redo(current: Snapshot): Snapshot | undefined {
    const value = this.future.pop();
    if (value) this.past.push(current);
    this.breakGroup();
    return value;
  }
}
