import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareRevealSteps, revealBlocks, toggleRevealStep } from '../src/reveal.ts';

const marker = '<!-- just-simple-slides:step -->';

test('one step can reveal an image and a paragraph while keeping native Markdown intact', () => {
  const markdown = `## Title\n\n### Subtitle\n\nBefore\n\n${marker}\n\n![[after.png]]\n\nAfter\n`;
  const blocks = revealBlocks(markdown);
  assert.deepEqual(blocks.map(block => [block.label, block.markers.length]), [['Before', 0], ['after.png', 1], ['After', 0]]);
  assert.equal(prepareRevealSteps(markdown, blocks, 'slide'), markdown.replace(marker, '<div data-jss-step="slide-1"></div>'));
});

test('menu edits round trip unmodified bytes and use the note’s newline convention', () => {
  for (const eol of ['\n', '\r\n', '\r']) {
    const markdown = ['## Title', '', 'Before', '', '  ![[image.png]]', '', 'After'].join(eol);
    const updated = toggleRevealStep(markdown, revealBlocks(markdown)[1], eol);
    assert.equal(updated, markdown.replace('  !', `${marker}${eol}${eol}  !`));
    assert.equal(toggleRevealStep(updated, revealBlocks(updated)[1], eol), markdown);
  }
});

test('literal markers inside fences, quotes, comments, and math do not reveal content', () => {
  const markdown = `## Heading\n\n\`\`\`md\n${marker}\n\`\`\`\n\n> ${marker}\n\n%%\n\n${marker}\n\n%%\n\n$$\n\n${marker}\n\n$$\n\nFinal`;
  const blocks = revealBlocks(markdown);
  assert.equal(blocks.filter(block => block.markers.length).length, 0);
  assert.equal(prepareRevealSteps(markdown, blocks, 'slide'), markdown);
});

test('private notes, duplicate markers and a trailing marker create no empty steps', () => {
  const markdown = `## Title\n\n${marker}\n\n> [!slide] Notes\n> Private\n\n${marker}\n\nA paragraph.\n\n${marker}\n`;
  const blocks = revealBlocks(markdown);
  assert.deepEqual(blocks.map(block => [block.label, block.markers.length]), [['A paragraph.', 2]]);
  const prepared = prepareRevealSteps(markdown, blocks, 'slide');
  assert.equal((prepared.match(/data-jss-step/g) ?? []).length, 1);
  assert.match(prepared, /slide-1/);
});

test('a captioned figure is listed by title and reveals as a single block', () => {
  const markdown = `## A comparison\n\n> [!slide-figure] Before\n> ![[before.png]]\n\n${marker}\n\n> [!slide-figure] After\n> ![[after.png]]\n>\n> Caption`;
  assert.deepEqual(revealBlocks(markdown).map(block => [block.label, block.markers.length]), [['Before', 0], ['After', 1]]);
});
