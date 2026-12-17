import { addSlide, deckSections, deleteSlide, markSection, moveSectionTo, moveSlideTo, parseDeck, proposeSectionName, replaceSlide, type Deck } from './deck.ts';
import { revealBlocks, toggleHighlight, toggleRevealStep } from './reveal.ts';
import { setHidden } from './sections.ts';
import { changeHeading, headingValue } from './slide-headings.ts';

/**
 * Deck edits for the Obsidian CLI. Each one is a plain change to the Markdown
 * text, the same change the slide view makes. Numbers are 1-based, as people count.
 */
export interface CliFlagSpec { value?: string; description: string; required?: boolean }
export interface CliEdit { action: string; description: string; flags: Record<string, CliFlagSpec> }
export interface CliResult { source: string; output: string; slide?: number }
export type CliParams = Record<string, string>;

const slideFlag = (required = true): CliFlagSpec => ({ value: '<n>', description: 'Slide number, from 1', required });
const sectionFlag: CliFlagSpec = { value: '<n>', description: 'Section number, from 1', required: true };

export const CLI_EDITS: CliEdit[] = [
  { action: 'list', description: 'List the slides, their sections and reveal steps', flags: {} },
  { action: 'add', description: 'Add a slide after another one (default: at the end)', flags: { after: { value: '<n>', description: 'Add after this slide' }, title: { value: '<text>', description: 'Title of the new slide' } } },
  { action: 'duplicate', description: 'Duplicate a slide', flags: { slide: slideFlag() } },
  { action: 'delete', description: 'Delete a slide', flags: { slide: slideFlag() } },
  { action: 'move', description: 'Move a slide to a new position', flags: { slide: slideFlag(), to: { value: '<n>', description: 'New position, from 1', required: true } } },
  { action: 'hide', description: 'Hide a slide while presenting and in the PDF, or show it again', flags: { slide: slideFlag(), show: { description: 'Show the slide again' } } },
  { action: 'title', description: 'Set or remove the title of a slide', flags: { slide: slideFlag(), text: { value: '<text>', description: 'New title' }, remove: { description: 'Remove the title' } } },
  { action: 'subtitle', description: 'Set or remove the subtitle of a slide', flags: { slide: slideFlag(), text: { value: '<text>', description: 'New subtitle' }, remove: { description: 'Remove the subtitle' } } },
  { action: 'sections', description: 'List the sections', flags: {} },
  { action: 'section', description: 'Start a section at a slide, or rename the section that starts there', flags: { slide: slideFlag(), name: { value: '<name>', description: 'Section name (default: Section N)' } } },
  { action: 'rename-section', description: 'Rename a section', flags: { section: sectionFlag, name: { value: '<name>', description: 'New name', required: true } } },
  { action: 'remove-section', description: 'Remove a section and keep its slides', flags: { section: sectionFlag } },
  { action: 'move-section', description: 'Move a whole section, with its slides, to a new position', flags: { section: sectionFlag, to: { value: '<n>', description: 'New position, from 1', required: true } } },
  { action: 'steps', description: 'List the blocks of a slide and which ones start a reveal step', flags: { slide: slideFlag() } },
  { action: 'highlight', description: 'Turn on or off zoom on click for an image or diagram of a slide', flags: { slide: slideFlag(), block: { value: '<n>', description: 'Block number, from 1 (see steps)', required: true } } },
  { action: 'step', description: 'Add or remove a reveal step before a block of a slide', flags: { slide: slideFlag(), block: { value: '<n>', description: 'Block number, from 1 (see steps)', required: true } } },
];

export class CliError extends Error {}

function number(params: CliParams, name: string, max: number, fallback?: number): number {
  const raw = params[name];
  if (raw === undefined || raw === 'true') {
    if (fallback !== undefined) return fallback;
    throw new CliError(`Missing ${name}=<n>.`);
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > max) throw new CliError(`${name} must be a number from 1 to ${max}.`);
  return value - 1;
}

function text(params: CliParams, name: string): string | undefined {
  const value = params[name];
  return value === undefined || value === 'true' ? undefined : value;
}

const stepCount = (markdown: string) => revealBlocks(markdown).filter(block => block.markers.length).length;

export function listSlides(deck: Deck): string {
  if (!deck.slides.length) return 'No slides.';
  const sections = deckSections(deck);
  return deck.slides.map((slide, i) => {
    const section = sections.find(s => i >= s.start && i < s.end);
    const head = section?.start === i ? `[${section.name || 'Untitled section'}]\n` : '';
    const steps = stepCount(slide.markdown);
    return `${head}${i + 1}. ${slide.title || '(no title)'}${slide.hidden ? ' (hidden)' : ''}${steps ? ` (${steps} reveal step${steps === 1 ? '' : 's'})` : ''}`;
  }).join('\n');
}

export function runCliEdit(action: string, source: string, params: CliParams): CliResult {
  const deck = parseDeck(source);
  const count = deck.slides.length;
  const sections = deckSections(deck);
  const unchanged = (output: string): CliResult => ({ source, output });
  switch (action) {
    case 'list': return unchanged(listSlides(deck));
    case 'sections':
      return unchanged(sections.length
        ? sections.map((s, i) => `${i + 1}. ${s.name || 'Untitled section'}: slides ${s.start + 1}-${s.end}`).join('\n')
        : 'No sections.');
    case 'add': {
      if (!count) throw new CliError('The note has no slides.');
      const after = number(params, 'after', count, count - 1);
      let next = addSlide(source, deck, after);
      const title = text(params, 'title');
      if (title) {
        const added = parseDeck(next.source).slides[next.index]!;
        next = { ...next, source: replaceSlide(next.source, added, changeHeading(added.markdown, 'title', title)) };
      }
      return { source: next.source, slide: next.index + 1, output: `Added slide ${next.index + 1}.` };
    }
    case 'duplicate': {
      const index = number(params, 'slide', count);
      const next = addSlide(source, deck, index, true);
      return { source: next.source, slide: next.index + 1, output: `Duplicated slide ${index + 1} as slide ${next.index + 1}.` };
    }
    case 'delete': {
      const index = number(params, 'slide', count);
      const next = deleteSlide(source, deck, index);
      return { source: next.source, slide: next.index + 1, output: `Deleted slide ${index + 1}.` };
    }
    case 'move': {
      const index = number(params, 'slide', count), target = number(params, 'to', count);
      const next = moveSlideTo(source, deck, index, target);
      const removed = next.removedSection === undefined ? '' : ` Section "${next.removedSection}" had no slides left and was removed.`;
      return { source: next.source, slide: next.index + 1, output: `Moved slide ${index + 1} to position ${target + 1}.${removed}` };
    }
    case 'hide': {
      const index = number(params, 'slide', count);
      const slide = deck.slides[index]!;
      const hidden = params.show === undefined;
      return { source: replaceSlide(source, slide, setHidden(slide.markdown, hidden, deck.eol)), slide: index + 1,
        output: `Slide ${index + 1} is ${hidden ? 'hidden while presenting' : 'shown again'}.` };
    }
    case 'title':
    case 'subtitle': {
      const index = number(params, 'slide', count);
      const value = params.remove === undefined ? text(params, 'text') : '';
      if (value === undefined) throw new CliError('Missing text=<text>, or use remove.');
      const slide = deck.slides[index]!;
      let markdown: string;
      try { markdown = changeHeading(slide.markdown, action, value); }
      catch (error) { throw new CliError(error instanceof Error ? error.message : String(error)); }
      const result = headingValue(markdown, action);
      return { source: replaceSlide(source, slide, markdown), slide: index + 1,
        output: result ? `Slide ${index + 1} ${action}: ${result}` : `Removed the ${action} of slide ${index + 1}.` };
    }
    case 'section': {
      const index = number(params, 'slide', count);
      const name = text(params, 'name') ?? (deck.slides[index]!.section ?? proposeSectionName(deck, index));
      return { source: markSection(source, deck, index, name), slide: index + 1, output: `Section "${name.trim()}" starts at slide ${index + 1}.` };
    }
    case 'rename-section': {
      const section = sections[number(params, 'section', sections.length || 1)];
      const name = text(params, 'name');
      if (!section) throw new CliError('The note has no sections.');
      if (!name) throw new CliError('Missing name=<name>.');
      return { source: markSection(source, deck, section.start, name), slide: section.start + 1, output: `Renamed section to "${name.trim()}".` };
    }
    case 'remove-section': {
      const at = number(params, 'section', sections.length || 1), section = sections[at];
      if (!section) throw new CliError('The note has no sections.');
      if (at === 0 && sections.length > 1) throw new CliError('The first section holds the opening slides while other sections exist. Remove the others first.');
      return { source: markSection(source, deck, section.start, undefined), slide: section.start + 1, output: `Removed section "${section.name}". Its slides stay in place.` };
    }
    case 'move-section': {
      if (!sections.length) throw new CliError('The note has no sections.');
      const at = number(params, 'section', sections.length), target = number(params, 'to', sections.length);
      // moveSectionTo takes the section it lands before; "to" is the final position.
      const next = moveSectionTo(source, deck, at, target > at ? target + 1 : target);
      return { source: next.source, slide: next.index + 1, output: `Moved section "${sections[at]!.name}" to position ${target + 1}.` };
    }
    case 'steps': {
      const index = number(params, 'slide', count);
      const blocks = revealBlocks(deck.slides[index]!.markdown);
      return { source, slide: index + 1, output: blocks.length
        ? blocks.map((block, i) => `${i + 1}. ${block.markers.length ? '[step] ' : ''}${block.highlights.length ? '[highlight] ' : ''}${block.label}`).join('\n')
        : 'This slide has no blocks to reveal.' };
    }
    case 'step': {
      const index = number(params, 'slide', count);
      const slide = deck.slides[index]!;
      const blocks = revealBlocks(slide.markdown);
      if (!blocks.length) throw new CliError('This slide has no blocks to reveal.');
      const block = blocks[number(params, 'block', blocks.length)]!;
      const markdown = toggleRevealStep(slide.markdown, block, deck.eol);
      return { source: replaceSlide(source, slide, markdown), slide: index + 1,
        output: `${block.markers.length ? 'Removed the step before' : 'Added a step before'} "${block.label}" on slide ${index + 1}.` };
    }
    case 'highlight': {
      const index = number(params, 'slide', count);
      const slide = deck.slides[index]!;
      const blocks = revealBlocks(slide.markdown);
      if (!blocks.length) throw new CliError('This slide has no blocks.');
      const block = blocks[number(params, 'block', blocks.length)]!;
      if (!block.media && !block.highlights.length) throw new CliError(`"${block.label}" is not an image or a diagram.`);
      const markdown = toggleHighlight(slide.markdown, block, deck.eol);
      return { source: replaceSlide(source, slide, markdown), slide: index + 1,
        output: `${block.highlights.length ? 'Stopped highlighting' : 'Highlighted'} "${block.label}" on slide ${index + 1}.` };
    }
    default: throw new CliError(`Unknown action: ${action}.`);
  }
}
