import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { format, parse } from 'jsonc-parser';
import { formatBytes } from './utils.js';

const number = new Intl.NumberFormat('en-US');
const encoder = new TextEncoder();
export const preferenceKey = 'sourcebox.editor.v1';
export const options = {
  indent: ['Spaces', 'Tabs'],
  width: [2, 4, 8],
  wrap: [false, true],
  font: [12, 13, 14, 16, 18, 20],
  numbers: [true, false],
  whitespace: [false, true],
};

export function preferences(saved, compact = false) {
  const prefs = { indent: 'Spaces', width: 2, wrap: compact, font: 13, numbers: true, whitespace: false };
  for (const [key, values] of Object.entries(options)) {
    if (values.includes(saved?.[key])) prefs[key] = saved[key];
  }
  return prefs;
}

export function fileStats(text) {
  const lines = text ? text.split(/\r\n?|\n/) : [];
  if (lines.at(-1) === '') lines.pop();
  const loc = lines.reduce((sum, line) => sum + Number(/\S/.test(line)), 0);
  const label = lines.length === 1 ? 'line' : 'lines';
  return `${number.format(lines.length)} ${label} (${number.format(loc)} loc) · ${formatBytes(encoder.encode(text).length)}`;
}

export function parseLines(text, total) {
  const match = /^L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/i.exec(String(text).trim());
  if (!match) return null;
  const anchor = Number(match[1]);
  const end = Number(match[2] ?? match[1]);
  const from = Math.min(anchor, end);
  const to = Math.max(anchor, end);
  return from > 0 && to <= total ? { anchor, from, to } : null;
}

export function lineLabel({ from, to }) {
  return from === to ? String(from) : `${from}-${to}`;
}

export function selectedLines(state) {
  const { from, to } = state.selection.main;
  const first = state.doc.lineAt(from);
  const last = state.doc.lineAt(Math.max(from, to - 1));
  return { from: first.number, to: last.number };
}

const declarations = new Map([
  ['FunctionDeclaration', ['function', 'VariableDefinition']],
  ['ClassDeclaration', ['class', 'VariableDefinition']],
  ['MethodDeclaration', ['method', 'PropertyDefinition']],
  ['InterfaceDeclaration', ['interface', 'TypeDefinition']],
  ['TypeAliasDeclaration', ['type', 'TypeDefinition']],
  ['FunctionDefinition', ['function', 'VariableName']],
  ['ClassDefinition', ['class', 'VariableName']],
  ['VariableDeclaration', ['variable', 'VariableDefinition']],
  ['Property', ['key', 'PropertyName']],
]);

// Read the same syntax tree used for highlighting, including embedded languages.
export function symbols(state) {
  const tree = ensureSyntaxTree(state, state.doc.length, 80) ?? syntaxTree(state);
  const result = [];
  function add(kind, node, end = node.to) {
    const line = state.doc.lineAt(node.from).number;
    const name = state.sliceDoc(node.from, Math.min(end, node.from + 120)).trim().replace(/\s+/g, ' ');
    if (name) result.push({ name, kind, line });
  }
  tree.iterate({
    enter(ref) {
      const entry = declarations.get(ref.name);
      if (entry) {
        const node = ref.node;
        const kind = node.getChild('ArrowFunction') ? 'function' : entry[0];
        for (const child of node.getChildren(entry[1])) add(kind, child);
      } else if (/^(ATX|Setext)Heading/.test(ref.name)) {
        add('heading', ref, state.doc.lineAt(ref.from).to);
      } else if (ref.name === 'RuleSet') {
        const block = ref.node.getChild('Block');
        if (block) add('selector', ref, block.from);
      } else if (ref.name === 'OpenTag' || ref.name === 'SelfClosingTag') {
        const tag = ref.node.getChild('TagName');
        if (tag) add('element', tag);
      }
    },
  });
  return result;
}

export function sortLines(state, range = selectedLines(state)) {
  if (range.from === range.to) return null;
  const from = state.doc.line(range.from).from;
  const to = state.doc.line(range.to).to;
  const lines = state.doc.sliceString(from, to).split('\n');
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  return { from, to, insert: lines.sort(collator.compare).join('\n') };
}

// Whitespace edits preserve comments, key order, duplicate keys and large numeric literals.
export function formatJson(text, prefs, jsonc = false) {
  const errors = [];
  parse(text, errors, { allowTrailingComma: jsonc, disallowComments: !jsonc });
  if (errors.length) return null;
  const edits = format(text, undefined, {
    tabSize: prefs.width,
    insertSpaces: prefs.indent === 'Spaces',
    eol: '\n',
  });
  return edits.map(({ offset, length, content }) => ({
    from: offset, to: offset + length, insert: content,
  }));
}
