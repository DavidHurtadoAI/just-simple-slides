/**
 * A section starts at a slide whose Markdown begins with one small HTML comment:
 *   <!-- just-simple-slides:section Introduction -->
 * Comments are invisible when rendered, so slides look the same in any Markdown tool.
 * Slides before the first marker belong to no section.
 */
const LEADING_BLANKS = /^(?:[ \t]*(?:\r\n|\n|\r))*/;
const MARKER = /^[ \t]*<!--[ \t]*just-simple-slides:section(?:[ \t]+([^\r\n]*?))?[ \t]*-->[ \t]*(?:\r\n|\n|\r|$)(?:[ \t]*(?:\r\n|\n|\r))*/;

export interface Section { name: string; start: number; end: number }

/** The section name when this slide starts a section; otherwise undefined. */
export function readSection(markdown: string): string | undefined {
  const blanks = markdown.match(LEADING_BLANKS)![0];
  const marker = markdown.slice(blanks.length).match(MARKER);
  return marker ? (marker[1] ?? '').trim() : undefined;
}

export function cleanSectionName(name: string): string {
  return name.replace(/[\r\n]+/g, ' ').replace(/--+>?/g, '-').trim();
}

/** Add, rename or remove a slide's section marker. Everything after it stays untouched. */
export function setSection(markdown: string, name: string | undefined, eol = '\n'): string {
  const blanks = markdown.match(LEADING_BLANKS)![0];
  let rest = markdown.slice(blanks.length);
  const marker = rest.match(MARKER);
  if (marker) rest = rest.slice(marker[0].length);
  if (name === undefined) return blanks + rest;
  const clean = cleanSectionName(name);
  const line = `<!-- just-simple-slides:section${clean ? ` ${clean}` : ''} -->`;
  return blanks + line + eol + (rest ? eol + rest : '');
}

/** Marked sections, as half-open ranges of slide indices. */
export function listSections(names: readonly (string | undefined)[]): Section[] {
  const sections: Section[] = [];
  names.forEach((name, index) => {
    if (name === undefined) return;
    const previous = sections[sections.length - 1];
    if (previous) previous.end = index;
    sections.push({ name, start: index, end: names.length });
  });
  return sections;
}

/**
 * A hidden slide stays in the note and the editor, but is skipped while
 * presenting and in the PDF. Marker, after the section marker if there is one:
 *   <!-- just-simple-slides:hidden -->
 */
const HIDDEN = /^[ \t]*<!--[ \t]*just-simple-slides:hidden[ \t]*-->[ \t]*(?:\r\n|\n|\r|$)(?:[ \t]*(?:\r\n|\n|\r))*/;

function hiddenAt(markdown: string): { at: number; marker: RegExpMatchArray | null } {
  let at = markdown.match(LEADING_BLANKS)![0].length;
  const section = markdown.slice(at).match(MARKER);
  if (section) at += section[0].length;
  return { at, marker: markdown.slice(at).match(HIDDEN) };
}

export function readHidden(markdown: string): boolean { return !!hiddenAt(markdown).marker; }

/** Leave leading whitespace and the section / hidden flags outside the inline editor. */
export function slideBodyStart(markdown: string): number {
  const { at, marker } = hiddenAt(markdown);
  return at + (marker?.[0].length ?? 0);
}

export function setHidden(markdown: string, hidden: boolean, eol = '\n'): string {
  const { at, marker } = hiddenAt(markdown);
  if (!!marker === hidden) return markdown;
  if (marker) return markdown.slice(0, at) + markdown.slice(at + marker[0].length);
  const rest = markdown.slice(at);
  return markdown.slice(0, at) + '<!-- just-simple-slides:hidden -->' + eol + (rest ? eol + rest : '');
}
