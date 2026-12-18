import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import {
  fileStats, formatJson, lineLabel, parseLines, preferences, selectedLines, sortLines, symbols,
} from '../src/fileTools.js';

test('line links accept single, reverse and GitHub-style ranges and reject invalid input', () => {
  assert.equal(lineLabel(parseLines('L21', 21)), '21');
  assert.equal(lineLabel(parseLines(' L6 - L10 ', 25)), '6-10');
  assert.deepEqual(parseLines('10-6', 11), { anchor: 10, from: 6, to: 10 });
  for (const input of ['0', '1-0', '-2', '', '3.2', 'L3-', '1-22', '2a', '1-2-4']) {
    assert.equal(parseLines(input, 21), null);
  }
});

test('file stats count nonblank lines, terminal newlines and UTF-8 bytes', () => {
  assert.equal(fileStats(''), '0 lines (0 loc) · 0 B');
  assert.equal(fileStats('é\n'), '1 line (1 loc) · 3 B');
  assert.equal(fileStats('A\r\n  \r\nB'), '3 lines (2 loc) · 8 B');
});

test('invalid settings cannot override defaults and valid settings apply on mobile', () => {
  assert.deepEqual(preferences({ font: '42', indent: 'custom', width: 3, numbers: 'false' }), preferences());
  assert.equal(preferences(null, true).wrap, true);
  assert.equal(preferences({ wrap: false }, true).wrap, false);
  assert.equal(preferences({ width: 8 }).width, 8);
});

test('sorting excludes an unselected end line and preserves surrounding newlines', () => {
  const state = EditorState.create({ doc: 'before\nZ10\nZ2\na\nafter\n', selection: { anchor: 7, head: 16 } });
  assert.deepEqual(selectedLines(state), { from: 2, to: 4 });
  const next = state.update({ changes: sortLines(state) }).newDoc.toString();
  assert.equal(next, 'before\na\nZ2\nZ10\nafter\n');
  assert.equal(sortLines(state, { from: 1, to: 1 }), null);
});

test('JSON formatting respects tab style and preserves the exact numeric token', () => {
  const doc = '{"k":9007199254740993,"k":0.10}';
  const state = EditorState.create({ doc });
  const changes = formatJson(doc, preferences({ indent: 'Tabs' }));
  assert.equal(state.update({ changes }).newDoc.toString(), '{\n\t"k": 9007199254740993,\n\t"k": 0.10\n}');
  assert.equal(formatJson('{"unfinished":', preferences()), null);
  assert.equal(formatJson('{/* test */"a":1,}', preferences()), null);
  assert.ok(formatJson('{/* test */"a":1,}', preferences(), true));
});

test('outline uses parsed definitions with line numbers and skips commented examples', () => {
  const doc = '// function nope() {}\nclass App {\n  init() {}\n}\nconst save = () => {};';
  const result = symbols(EditorState.create({ doc, extensions: [javascript()] }));
  assert.deepEqual(result.map(({ name, line }) => [name, line]), [['App', 2], ['init', 3], ['save', 5]]);
});

test('outline covers Markdown, Python, TypeScript, CSS, HTML and JSON', () => {
  for (const [language, doc, kind] of [
    [markdown(), '## Heading', 'heading'],
    [python(), 'def start(): pass', 'function'],
    [javascript({ typescript: true }), 'interface Config {}', 'interface'],
    [css(), 'main > p {color:red}', 'selector'],
    [html(), '<main>Hello</main>', 'element'],
    [json(), '{"example": 1}', 'key'],
  ]) {
    assert.equal(symbols(EditorState.create({ doc, extensions: [language] }))[0]?.kind, kind);
  }
});
