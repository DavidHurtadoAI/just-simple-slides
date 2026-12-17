import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLI_EDITS, CliError, runCliEdit } from '../src/cli.ts';
import { deckSections, parseDeck } from '../src/deck.ts';

const mark = name => `<!-- just-simple-slides:section ${name} -->`;
const deckOf = (...slides) => slides.join('\n\n---\n\n') + '\n';
const titles = source => parseDeck(source).slides.map(slide => slide.title);
const names = source => deckSections(parseDeck(source)).map(section => section.name);
const run = (action, source, params = {}) => runCliEdit(action, source, params);

test('every CLI edit has a description and runs', () => {
  const source = deckOf(`${mark('Intro')}\n\n## A\n\n![[a.png]]`, '## B\n\nMore', '## C');
  for (const edit of CLI_EDITS) {
    assert.ok(edit.description);
    const params = { slide: '1', to: '1', section: '1', name: 'X', text: 'T', block: '1' };
    assert.equal(typeof run(edit.action, source, params).output, 'string', edit.action);
  }
});

test('list shows numbers, sections and reveal steps', () => {
  const source = deckOf(`${mark('Intro')}\n\n## A`, '## B\n\nOne\n\n<!-- just-simple-slides:step -->\n\nTwo', `${mark('End')}\n\n## C`);
  assert.equal(run('list', source).output, '[Intro]\n1. A\n2. B (1 reveal step)\n[End]\n3. C');
  assert.equal(run('sections', source).output, '1. Intro: slides 1-2\n2. End: slides 3-3');
});

test('add, duplicate, delete and move edit slides by 1-based number', () => {
  const source = deckOf('## A', '## B', '## C');
  const added = run('add', source, { after: '1', title: 'New' });
  assert.deepEqual(titles(added.source), ['A', 'New', 'B', 'C']);
  assert.equal(added.slide, 2);
  assert.deepEqual(titles(run('add', source).source), ['A', 'B', 'C', 'New slide']);
  assert.deepEqual(titles(run('duplicate', source, { slide: '2' }).source), ['A', 'B', 'B', 'C']);
  assert.deepEqual(titles(run('delete', source, { slide: '2' }).source), ['A', 'C']);
  assert.deepEqual(titles(run('move', source, { slide: '1', to: '3' }).source), ['B', 'C', 'A']);
});

test('titles and subtitles change one heading only', () => {
  const source = deckOf('## A\n\n### Sub\n\nBody', '## B');
  const titled = run('title', source, { slide: '1', text: 'Better' }).source;
  assert.equal(titled, deckOf('## Better\n\n### Sub\n\nBody', '## B'));
  const cleared = run('subtitle', source, { slide: '1', remove: 'true' });
  assert.match(cleared.output, /Removed the subtitle/);
  assert.throws(() => run('title', source, { slide: '1' }), CliError);
});

test('sections can be started, renamed, moved and removed', () => {
  const source = deckOf('## A', '## B', '## C');
  const started = run('section', source, { slide: '2' }).source;
  assert.deepEqual(names(started), ['Section 1', 'Section 2']);
  const renamed = run('rename-section', started, { section: '2', name: 'Results' }).source;
  assert.deepEqual(names(renamed), ['Section 1', 'Results']);
  const moved = run('move-section', renamed, { section: '2', to: '1' }).source;
  assert.deepEqual(titles(moved), ['B', 'C', 'A']);
  assert.deepEqual(names(moved), ['Results', 'Section 1']);
  assert.throws(() => run('remove-section', renamed, { section: '1' }), /first section/);
  assert.deepEqual(names(run('remove-section', renamed, { section: '2' }).source), ['Section 1']);
});

test('steps lists blocks and step toggles a reveal marker', () => {
  const source = deckOf('## A\n\nOne\n\nTwo');
  assert.equal(run('steps', source, { slide: '1' }).output, '1. One\n2. Two');
  const stepped = run('step', source, { slide: '1', block: '2' }).source;
  assert.equal(run('steps', stepped, { slide: '1' }).output, '1. One\n2. [step] Two');
  assert.equal(run('step', stepped, { slide: '1', block: '2' }).source, source);
});

test('bad numbers explain the valid range and change nothing', () => {
  const source = deckOf('## A', '## B');
  assert.throws(() => run('delete', source, { slide: '3' }), /slide must be a number from 1 to 2/);
  assert.throws(() => run('delete', source), /Missing slide/);
  assert.throws(() => run('move-section', source, { section: '1', to: '1' }), /no sections/);
});

test('highlight toggles zoom on an image block and refuses text', () => {
  const source = deckOf('## A\n\nText\n\n![[a.png]]');
  const on = run('highlight', source, { slide: '1', block: '2' });
  assert.equal(run('steps', on.source, { slide: '1' }).output, '1. Text\n2. [highlight] a.png');
  assert.equal(run('highlight', on.source, { slide: '1', block: '2' }).source, source);
  assert.throws(() => run('highlight', source, { slide: '1', block: '1' }), /not an image or a diagram/);
});

test('hide and show a slide; list marks it', () => {
  const source = deckOf(`${mark('Intro')}\n\n## A`, '## B');
  const hidden = run('hide', source, { slide: '1' }).source;
  assert.equal(parseDeck(hidden).slides[0].hidden, true);
  assert.equal(parseDeck(hidden).slides[0].section, 'Intro');
  assert.equal(run('list', hidden).output, '[Intro]\n1. A (hidden)\n2. B');
  assert.equal(run('hide', hidden, { slide: '1', show: 'true' }).source, source);
  assert.equal(run('hide', hidden, { slide: '1' }).source, hidden);
});
