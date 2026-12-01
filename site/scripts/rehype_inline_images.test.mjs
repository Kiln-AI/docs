import { test } from 'node:test';
import assert from 'node:assert/strict';
import rehypeInlineImages, { INLINE_IMAGE_CLASS } from './rehype_inline_images.mjs';

const text = (value) => ({ type: 'text', value });
const el = (tagName, children = [], properties = {}) => ({ type: 'element', tagName, properties, children });
const img = (src = 'x.png') => el('img', [], { src });
const run = (tree) => (rehypeInlineImages()(tree), tree);
const isInline = (node) => (node.properties.className ?? []).includes(INLINE_IMAGE_CLASS);

test('an icon mid-sentence is inline', () => {
	const icon = img();
	run(el('root', [el('p', [text('Tap the filter button ('), icon, text(') to filter')])]));
	assert.ok(isInline(icon));
});

test('an image alone in its paragraph stays a block', () => {
	const shot = img();
	run(el('root', [el('p', [text('  '), shot, text('\n')])]));
	assert.ok(!isInline(shot));
});

test('a row of linked badges is inline', () => {
	const a = img('a.svg');
	const b = img('b.svg');
	run(el('root', [el('p', [el('a', [a]), text(' '), el('a', [b])])]));
	assert.ok(isInline(a) && isInline(b));
});

test('an icon in a tight list item with text is inline', () => {
	const icon = img();
	run(el('root', [el('ul', [el('li', [text('Filter: tap '), icon])])]));
	assert.ok(isInline(icon));
});

test('text in a nested sub-list does not make a lone image inline', () => {
	const shot = img();
	run(el('root', [el('ul', [el('li', [el('p', [shot]), el('ul', [el('li', [text('detail')])])])])]));
	assert.ok(!isInline(shot));
});

test('an image in a figure, outside any text block, stays a block', () => {
	const shot = img();
	run(el('root', [el('figure', [shot, el('figcaption', [text('Caption')])])]));
	assert.ok(!isInline(shot));
});

test('an existing class is kept', () => {
	const icon = el('img', [], { src: 'x.png', className: ['keep'] });
	run(el('root', [el('p', [text('see '), icon])]));
	assert.deepEqual(icon.properties.className, ['keep', INLINE_IMAGE_CLASS]);
});
