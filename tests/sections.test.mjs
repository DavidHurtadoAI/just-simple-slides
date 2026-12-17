import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSlide, deckSections, deleteSlide, markSection, proposeSectionName, moveSectionTo, moveSlide, moveSlideTo, parseDeck } from '../src/deck.ts';
import { readSection, setSection } from '../src/sections.ts';

const mark = name => `<!-- just-simple-slides:section ${name} -->`;
const deckOf = (...slides) => slides.join('\n\n---\n\n') + '\n';
const titles = source => parseDeck(source).slides.map(slide => slide.title);
const groups = source => {
  const deck = parseDeck(source);
  return deckSections(deck).map(section => [section.name, deck.slides.slice(section.start, section.end).map(slide => slide.title)]);
};

test('reads, adds, renames and removes a section marker without touching the slide', () => {
  const slide = '\n> [!slide] Notes\n> Hi\n\n## Title\n';
  assert.equal(readSection(slide), undefined);
  const marked = setSection(slide, 'Intro');
  assert.equal(marked, `\n${mark('Intro')}\n\n> [!slide] Notes\n> Hi\n\n## Title\n`);
  assert.equal(readSection(marked), 'Intro');
  assert.equal(readSection(setSection(marked, 'Close')), 'Close');
  assert.equal(setSection(marked, undefined), slide);
  assert.equal(readSection(setSection('', '')), '');
  assert.equal(readSection(setSection('# A', 'Bad --> name')), 'Bad - name');
});

test('the marker is not a title, and the slide still renders its own heading', () => {
  const source = deckOf(`${mark('Intro')}\n\n## One`, '## Two', `${mark('Close')}\n\n## Three`);
  assert.deepEqual(titles(source), ['One', 'Two', 'Three']);
  assert.deepEqual(groups(source), [['Intro', ['One', 'Two']], ['Close', ['Three']]]);
});

test('slides before the first section belong to none', () => {
  const source = deckOf('## Cover', `${mark('A')}\n\n## One`);
  assert.deepEqual(groups(source), [['A', ['One']]]);
});

test('a first section in the middle also starts a default section, like PowerPoint', () => {
  const source = deckOf('## One', '## Two', '## Three');
  const marked = markSection(source, parseDeck(source), 1, 'Middle');
  assert.deepEqual(groups(marked), [['Section 1', ['One']], ['Middle', ['Two', 'Three']]]);
  // The first section cannot be removed while others exist; the others can.
  assert.equal(markSection(marked, parseDeck(marked), 0, undefined), marked);
  const removed = markSection(marked, parseDeck(marked), 1, undefined);
  assert.deepEqual(groups(removed), [['Section 1', ['One', 'Two', 'Three']]]);
  // The last section can be removed, leaving the original note.
  assert.equal(markSection(removed, parseDeck(removed), 0, undefined), source);
  // A first section at slide 1 needs no default section.
  assert.deepEqual(groups(markSection(source, parseDeck(source), 0, 'All')), [['All', ['One', 'Two', 'Three']]]);
});

test('a slide moved to the very top joins the first section', () => {
  const source = deckOf(`${mark('A')}\n\n## A1`, '## A2', `${mark('B')}\n\n## B1`);
  const moved = moveSlideTo(source, parseDeck(source), 2, 0, true);
  assert.deepEqual(groups(moved.source), [['A', ['B1', 'A1', 'A2']]]);
  assert.equal(moved.removedSection, 'B');
});

test('moving a section moves all its slides, notes included', () => {
  const source = deckOf('## Cover', `${mark('A')}\n\n## A1\n\n> [!slide] Notes\n> a1`, '## A2', `${mark('B')}\n\n## B1`, `${mark('C')}\n\n## C1`, '## C2');
  const deck = parseDeck(source);
  const down = moveSectionTo(source, deck, 0, 2);
  assert.deepEqual(titles(down.source), ['Cover', 'B1', 'A1', 'A2', 'C1', 'C2']);
  assert.deepEqual(groups(down.source), [['B', ['B1']], ['A', ['A1', 'A2']], ['C', ['C1', 'C2']]]);
  assert.equal(down.index, 2);
  assert.match(parseDeck(down.source).slides[2].markdown, /> a1/);
  const end = moveSectionTo(source, deck, 0, 3);
  assert.deepEqual(groups(end.source), [['B', ['B1']], ['C', ['C1', 'C2']], ['A', ['A1', 'A2']]]);
  const first = moveSectionTo(source, deck, 2, 0);
  assert.deepEqual(titles(first.source), ['Cover', 'C1', 'C2', 'A1', 'A2', 'B1']);
  assert.equal(moveSectionTo(source, deck, 1, 1).source, source);
  assert.equal(moveSectionTo(source, deck, 1, 2).source, source);
  // Moving there and back restores every byte.
  const back = moveSectionTo(down.source, parseDeck(down.source), 1, 0);
  assert.equal(back.source, source);
});

test('moving a slide keeps sections in place', () => {
  const source = deckOf(`${mark('A')}\n\n## A1`, '## A2', '## A3', `${mark('B')}\n\n## B1`, '## B2');
  // The first slide leaves; the next slide now starts section A.
  const within = moveSlideTo(source, parseDeck(source), 0, 1);
  assert.deepEqual(groups(within.source), [['A', ['A2', 'A1', 'A3']], ['B', ['B1', 'B2']]]);
  // Dropped at the start of B (after its header) the slide joins B.
  const intoB = moveSlideTo(source, parseDeck(source), 1, 2);
  assert.deepEqual(groups(intoB.source), [['A', ['A1', 'A3']], ['B', ['A2', 'B1', 'B2']]]);
  // Same position, above B's header: it ends section A.
  const endOfA = moveSlideTo(source, parseDeck(source), 1, 2, true);
  assert.deepEqual(groups(endOfA.source), [['A', ['A1', 'A3', 'A2']], ['B', ['B1', 'B2']]]);
  // Arrow steps swap two neighbours; the other slide keeps its section.
  const down = moveSlide(source, parseDeck(source), 2, 1);
  assert.deepEqual(groups(down.source), [['A', ['A1', 'A2']], ['B', ['B1', 'A3', 'B2']]]);
  const up = moveSlide(source, parseDeck(source), 3, -1);
  assert.deepEqual(groups(up.source), [['A', ['A1', 'A2', 'B1', 'A3']], ['B', ['B2']]]);
});

test('a section emptied by a move disappears and is reported', () => {
  const source = deckOf(`${mark('A')}\n\n## A1`, `${mark('B')}\n\n## B1`, '## B2');
  const moved = moveSlideTo(source, parseDeck(source), 0, 2);
  assert.equal(moved.removedSection, 'A');
  assert.deepEqual(groups(moved.source), [['B', ['B1', 'B2', 'A1']]]);
});

test('moves without sections are unchanged byte for byte', () => {
  const source = '# A\n---\n# B\n\n---\n\n# C';
  assert.equal(moveSlideTo(source, parseDeck(source), 0, 2).source, '# B\n\n---\n\n# C\n---\n# A\n');
});

test('deleting or duplicating the first slide of a section keeps the section', () => {
  const source = deckOf(`${mark('A')}\n\n## A1`, '## A2', `${mark('B')}\n\n## B1`);
  const deleted = deleteSlide(source, parseDeck(source), 0);
  assert.deepEqual(groups(deleted.source), [['A', ['A2']], ['B', ['B1']]]);
  const duplicated = addSlide(source, parseDeck(source), 0, true);
  assert.deepEqual(groups(duplicated.source), [['A', ['A1', 'A1', 'A2']], ['B', ['B1']]]);
  const added = addSlide(source, parseDeck(source), 1);
  assert.deepEqual(groups(added.source).map(([name, slides]) => [name, slides.length]), [['A', 3], ['B', 1]]);
});

test('CRLF files keep CRLF markers', () => {
  const source = '## One\r\n\r\n---\r\n\r\n## Two\r\n';
  const marked = markSection(source, parseDeck(source), 1, 'Two');
  assert.ok(marked.includes(`${mark('Two')}\r\n\r\n## Two`));
  assert.ok(!/[^\r]\n/.test(marked));
});

test('a section marker is not a reveal step or a revealed block', async () => {
  const { revealBlocks } = await import('../src/reveal.ts');
  const slide = `\n${mark('Intro')}\n\n## Title\n\nFirst\n\n<!-- just-simple-slides:step -->\n\nSecond\n`;
  const blocks = revealBlocks(slide);
  assert.deepEqual(blocks.map(block => block.label), ['First', 'Second']);
  assert.deepEqual(blocks.map(block => block.markers.length), [0, 1]);
});

test('new sections get a numbered proposed name', () => {
  const source = deckOf('## One', '## Two', '## Three', '## Four');
  assert.equal(proposeSectionName(parseDeck(source), 0), 'Section 1');
  assert.equal(proposeSectionName(parseDeck(source), 2), 'Section 2');
  const two = markSection(source, parseDeck(source), 2, 'Section 2');
  assert.equal(proposeSectionName(parseDeck(two), 3), 'Section 3');
  assert.equal(proposeSectionName(parseDeck(two), 1), 'Section 3');
});

test('hidden slides keep their marker through moves, duplicates and section changes', () => {
  const hiddenMark = '<!-- just-simple-slides:hidden -->';
  const source = deckOf(`${mark('One')}\n\n${hiddenMark}\n\n## A`, '## B', '## C');
  const deck = parseDeck(source);
  assert.deepEqual(deck.slides.map(slide => !!slide.hidden), [true, false, false]);
  const moved = moveSlideTo(source, deck, 0, 2).source;
  assert.deepEqual(parseDeck(moved).slides.map(slide => [slide.title, !!slide.hidden]), [['B', false], ['C', false], ['A', true]]);
  const duplicated = addSlide(source, deck, 0, true).source;
  assert.deepEqual(parseDeck(duplicated).slides.map(slide => !!slide.hidden), [true, true, false, false]);
  const sectioned = markSection(source, deck, 0, 'Renamed');
  assert.equal(parseDeck(sectioned).slides[0].hidden, true);
});
