import assert from 'node:assert/strict';
import test from 'node:test';
import { Markdoc } from '@astrojs/markdoc/config';
import { getMarkdocTokenizer } from '../node_modules/@astrojs/markdoc/dist/tokenizer.js';
import { htmlTokenTransform } from '../node_modules/@astrojs/markdoc/dist/html/transform/html-token-transform.js';
import { mathTokenizerExtension } from '../src/lib/math-tokenizer.mjs';

function parseMath(source, options = {}) {
  const tokenizer = getMarkdocTokenizer({ tokenizerExtension: mathTokenizerExtension, ...options });
  let tokens = tokenizer.tokenize(source);
  if (options.allowHTML) tokens = htmlTokenTransform(tokenizer, tokens);
  return { ast: Markdoc.parse(tokens), tokens };
}

function mathTokens(tokens, { markup } = {}) {
  const found = [];
  const seen = new Set();
  const visit = (list) => {
    for (const token of list) {
      if (seen.has(token)) continue;
      seen.add(token);
      if (
        token.type === 'fence' &&
        ['math', 'math-inline'].includes(token.info) &&
        (markup === undefined || token.markup === markup)
      ) {
        found.push(token);
      }
      if (token.children) visit(token.children);
    }
  };
  visit(tokens);
  return found;
}

function mathNodes(ast) {
  return [...ast.walk()].filter(
    (node) => node.type === 'fence' && ['math', 'math-inline'].includes(node.attributes.language),
  );
}

test('captures raw TeX before Markdown escape processing', () => {
  const { ast, tokens } = parseMath(String.raw`Use $\{x\}$ and $\frac{1}{2}$`);
  assert.deepEqual(
    mathTokens(tokens, { markup: '$' }).map((token) => token.content),
    [String.raw`\{x\}`, String.raw`\frac{1}{2}`],
  );

  const nodes = mathNodes(ast);
  assert.deepEqual(nodes.map((node) => node.attributes.language), ['math-inline', 'math-inline']);
  assert.ok(nodes.every((node) => node.inline));
});

test('leaves escaped dollars and unmatched delimiters as prose', () => {
  const { ast, tokens } = parseMath(String.raw`Price: \$5; math: $x$; unfinished: $open`);
  assert.deepEqual(mathTokens(tokens, { markup: '$' }).map((token) => token.content), ['x']);
  assert.ok([...ast.walk()].some((node) => node.type === 'text' && node.attributes.content.includes('$5')));
});

test('does not parse math inside inline code or fenced code in nested blocks', () => {
  const source = [
    '> quoted `$inline-code$` and $quoted-math$',
    '',
    '- ```math',
    '  $fenced-code$',
    '  ```',
    '- $list-math$',
  ].join('\n');
  const { ast, tokens } = parseMath(source);

  assert.deepEqual(mathTokens(tokens, { markup: '$' }).map((token) => token.content), ['quoted-math', 'list-math']);

  const nodes = [...ast.walk()];
  assert.ok(nodes.some((node) => node.type === 'code' && node.attributes.content === '$inline-code$'));
  assert.ok(
    nodes.some(
      (node) => node.type === 'fence' && node.attributes.language === 'math' && node.attributes.content.includes('$fenced-code$'),
    ),
  );
});

test('parses multiline display math at document, list, and quote levels', () => {
  const source = [
    '$$',
    String.raw`\begin{aligned}a &= b \\ c &= d\end{aligned}`,
    '$$',
    '',
    '- $$',
    '  x^2',
    '  $$',
    '',
    '> $$',
    '> y^2',
    '> $$',
  ].join('\n');
  const { ast, tokens } = parseMath(source);

  assert.deepEqual(mathTokens(tokens, { markup: '$$' }).map((token) => token.content.trim()), [
    String.raw`\begin{aligned}a &= b \\ c &= d\end{aligned}`,
    'x^2',
    'y^2',
  ]);
  assert.ok([...ast.walk()].every((node) => node.type !== 'math_block'));

  const nodes = mathNodes(ast);
  assert.equal(nodes.length, 3);
  assert.ok(nodes.every((node) => !node.inline));
});

test('keeps double dollars inside fenced code literal', () => {
  const { ast, tokens } = parseMath(['```text', '$$', 'literal', '$$', '```'].join('\n'));
  assert.deepEqual(mathTokens(tokens, { markup: '$$' }).map((token) => token.content.trim()), []);
  assert.ok(
    [...ast.walk()].some(
      (node) => node.type === 'fence' && node.attributes.language === 'text' && node.attributes.content.includes('$$'),
    ),
  );
});

test('normalizes math inside raw HTML blocks', () => {
  const source = '<div>\n$html-inside-html$ and plain text\n</div>\n';
  const { ast, tokens } = parseMath(source, { allowHTML: true });

  assert.deepEqual(mathTokens(tokens, { markup: '$' }).map((token) => token.content), ['html-inside-html']);
  assert.ok([...ast.walk()].every((node) => node.type !== 'math_inline'));
  assert.ok([...ast.walk()].some((node) => node.type === 'text' && node.attributes.content.includes('plain text')));
});
