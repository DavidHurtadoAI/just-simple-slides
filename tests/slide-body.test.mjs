import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChangeSet } from '@codemirror/state';
import { parseDeck } from '../src/deck.ts';
import { slideBody, changeSlideBody, moveBlocks } from '../src/slide-body.ts';

function session(source, index = 0) {
  const deck = parseDeck(source), body = slideBody(deck.slides[index]);
  let { text, blocks } = body;
  return { body, replace(from, to, insert) {
    const next = text.slice(0, from) + insert + text.slice(to);
    const moved = moveBlocks(blocks, ChangeSet.of({ from, to, insert }, text.length));
    const result = changeSlideBody(source, deck, index, body, next, moved);
    if (result) { text = next; blocks = moved; }
    return result?.source ?? null;
  } };
}

const start = '---\ntags: [talk]\n---\n<!-- just-simple-slides:title -->\n# Presentation\n\n## First\n\n---\n\n';
const end = '\n\n---\n\n## Next\n\n> [!slide] Notes\n> Other notes.\n';
const flags = '<!-- just-simple-slides:section One -->\n\n<!-- just-simple-slides:hidden -->\n\n';
const privateTop = '> [!SLIDE]- Notas\n> **Privado**\n> ---\n\n';
const privateEnd = '\n\n> [!slide]\n> Private.\nlazy continuation';
const publicText = '## Título\n\n### Subtítulo\n\nTexto.\n\n![[img.png]]';

for (const eol of ['\n', '\r\n', '\r']) {
  test('only public Markdown, preserving adjacent slides, presentation flags and both private areas ' + JSON.stringify(eol), () => {
    const source = (start + flags + privateTop + publicText + privateEnd + end).replaceAll('\n', eol);
    const { body, replace } = session(source, 1);
    assert.equal(body.text, publicText);
    assert.equal(replace(3, 9, 'Cambio'), source.replace('Título', 'Cambio'));
    assert.equal(replace(0, body.text.length, 'Solo esto'), source.replace(publicText.replaceAll('\n', eol), 'Solo esto'));
  });
}

test('interleaved private callouts stay anchored across successive insertions on either side', () => {
  const source = '## Hello\n\n> [!slide] Notes\n> Private.\n\nFirst\n\n> [!slide]\n> More.\n\nLast';
  const { body, replace } = session(source);
  assert.equal(body.text, '## Hello\n\nFirst\n\nLast');
  const changed = source.replace('Hello', 'Bonjour');
  assert.equal(replace(3, 8, 'Bonjour'), changed);
  const first = body.text.replace('Hello', 'Bonjour').indexOf('First');
  assert.equal(replace(first, first + 5, 'Intro'), changed.replace('First', 'Intro'));
  const all = replace(0, body.text.length + 2, 'New text');
  assert.ok(all.includes('> [!slide] Notes\n> Private.'));
  assert.ok(all.includes('> [!slide]\n> More.'));
  assert.equal(slideBody(parseDeck(all).slides[0]).text, 'New text');
});

test('callouts nested in visible callouts are preserved in place', () => {
  const source = '> [!tip] Visible\n> A\n>\n> > [!slide] Nested\n> > Secret\n>\n> B\n\nText';
  const { body, replace } = session(source);
  assert.equal(body.text, '> [!tip] Visible\n> A\n>\n>\n> B\n\nText');
  assert.equal(replace(9, 16, 'Shown'), source.replace('Visible', 'Shown'));
});

test('empty slides and notes-only slides can receive text', () => {
  for (const source of ['', '> [!slide] Notes\n> Private.', '> [!slide]\n>\n\n']) {
    const { body, replace } = session(source);
    assert.equal(body.text, '');
    const next = parseDeck(replace(0, 0, 'Body')).slides[0];
    assert.equal(slideBody(next).text, 'Body');
    assert.equal(next.areas.length, source ? 1 : 0);
  }
});

test('deleting the visible slide keeps its private notes and separator', () => {
  const source = start + privateTop + publicText + end;
  const { replace } = session(source, 1);
  assert.equal(replace(0, publicText.length, ''), start + privateTop + end);
});

test('edits cannot create a separator, change private areas or swallow another slide', () => {
  const { replace } = session(start + '## Title' + end, 1);
  for (const insert of ['---\n', '~~~md\n', '<!--\n', '> [!slide] Added\n\n', '<!-- just-simple-slides:hidden -->\n']) {
    assert.equal(replace(0, 0, insert), null, insert);
  }
  assert.equal(replace(0, 0, '~~~md\n---\n> [!slide] Example\n~~~\n'), start + '~~~md\n---\n> [!slide] Example\n~~~\n## Title' + end);
});

test('keeps literal Markdown examples, reveal markers, highlights and ordinary callouts', () => {
  const source = '> [!tip] Visible\n\n~~~md\n> [!slide] Example\n~~~\n\n<!-- just-simple-slides:step -->\n<!-- just-simple-slides:highlight -->\n![[image.png]]';
  assert.equal(session(source).body.text, source);
});

test('cached headings and notes agree with a full parse after editing a slide or moving its boundaries', () => {
  const source = start + privateTop + publicText + end;
  const previous = parseDeck(source);
  for (const text of ['A', 'An edited title', 'Two\n\n---\n\n# Slides', '']) {
    const changed = source.replace('Título', text);
    assert.deepEqual(parseDeck(changed, previous), parseDeck(changed));
  }
  assert.deepEqual(previous, parseDeck(source));
});
