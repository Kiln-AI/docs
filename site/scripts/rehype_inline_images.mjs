/**
 * Marks markdown images that sit *inside* running content — a UI icon in the
 * middle of a sentence, or a row of badges — with the `inline-image` class.
 *
 * Starlight styles every content image `display: block`, which is right for a
 * screenshot on its own line and wrong for these: an icon splits its sentence
 * into "text (" / icon / ") text", and badges stack one per line. Rather than
 * loosen that rule for every image, this tags only the images that share their
 * block (paragraph, list item, table cell, heading) with text or with another
 * image, and `custom.css` sizes just those to the line.
 *
 * Only real markdown images (`![](…)`) are hast `img` elements at this point;
 * raw HTML `<img>` stays an unparsed `raw` node and is left alone, which is
 * also what keeps hand-sized HTML images (the Quickstart download button)
 * out of it.
 */

export const INLINE_IMAGE_CLASS = 'inline-image';

/** Elements whose content is one line of flow, so an image inside shares it. */
const BLOCKS = new Set(['p', 'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dt', 'dd']);

/** Does `node` (minus the image `self`) hold visible text or another image? */
function hasCompany(node, self) {
	let company = false;
	const walk = (n) => {
		if (company || n === self) return;
		if (n.type === 'text' && n.value.trim() !== '') company = true;
		else if (n.type === 'element' && n.tagName === 'img') company = true;
		// A nested block (a sub-list under this item) is its own line, not this one.
		else if (n.type === 'element' && n !== node && BLOCKS.has(n.tagName)) return;
		else if (n.children) n.children.forEach(walk);
	};
	walk(node);
	return company;
}

export default function rehypeInlineImages() {
	return (tree) => {
		const visit = (node, block) => {
			if (node.type === 'element') {
				if (node.tagName === 'img' && block && hasCompany(block, node)) {
					const existing = node.properties.className ?? [];
					node.properties.className = [...[existing].flat(), INLINE_IMAGE_CLASS];
				}
				if (BLOCKS.has(node.tagName)) block = node;
			}
			for (const child of node.children ?? []) visit(child, block);
		};
		visit(tree, null);
	};
}
