import { indentWithTab, redoDepth, undoDepth } from '@codemirror/commands';
import { basicSetup } from 'codemirror';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { closeSearchPanel, search } from '@codemirror/search';
import { Compartment, EditorState, RangeSet, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration, EditorView, GutterMarker, highlightWhitespace, keymap,
  lineNumberMarkers, lineNumbers, panels,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { extensionOf } from './utils.js';

const DIMMED = {
  canvas: '#22272e',
  inset: '#1c2128',
  subtle: '#2d333b',
  line: '#444c56',
  lineMuted: '#373e47',
  text: '#adbac7',
  textStrong: '#cdd9e5',
  muted: '#768390',
  subtleText: '#636e7b',
  blue: '#539bf5',
};

const sourceboxTheme = EditorView.theme(
  {
    '&': {
      minHeight: 'inherit',
      color: DIMMED.text,
      backgroundColor: DIMMED.canvas,
      fontSize: 'var(--code-size, 13px)',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-scroller': {
      fontFamily:
        'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
      lineHeight: '1.55',
      overflow: 'auto',
    },
    '.cm-content': {
      caretColor: DIMMED.blue,
      padding: '10px 0 18px',
    },
    '.cm-line': {
      padding: '0 16px 0 6px',
    },
    '.cm-gutters': {
      backgroundColor: DIMMED.canvas,
      color: DIMMED.subtleText,
      border: 'none',
      paddingLeft: '4px',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px',
      cursor: 'pointer',
      color: '#8b98a5',
      minWidth: '46px',
    },
    '.cm-foldGutter .cm-gutterElement': {
      padding: '0 2px 0 4px',
      color: DIMMED.muted,
      cursor: 'pointer',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(99, 110, 123, 0.12)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(99, 110, 123, 0.12)',
      color: DIMMED.text,
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(83, 155, 245, 0.26)',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: DIMMED.blue,
      borderLeftWidth: '2px',
    },
    '.cm-matchingBracket, .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(87, 171, 90, 0.22)',
      outline: '1px solid rgba(87, 171, 90, 0.45)',
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(198, 144, 38, 0.26)',
      outline: '1px solid rgba(198, 144, 38, 0.45)',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(198, 144, 38, 0.5)',
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(83, 155, 245, 0.16)',
    },
    '.cm-panels': {
      backgroundColor: DIMMED.subtle,
      color: DIMMED.text,
      borderColor: DIMMED.line,
    },
    '.cm-panels.cm-panels-top': {
      borderBottom: `1px solid ${DIMMED.line}`,
    },
    '.cm-panels.cm-panels-bottom': {
      borderTop: `1px solid ${DIMMED.line}`,
    },
    '.cm-textfield': {
      backgroundColor: DIMMED.canvas,
      border: `1px solid ${DIMMED.line}`,
      color: DIMMED.text,
      borderRadius: '6px',
      fontSize: '12px',
      padding: '4px 8px',
      outline: 'none',
    },
    '.cm-textfield:focus': {
      borderColor: DIMMED.blue,
    },
    '.cm-button': {
      backgroundImage: 'none',
      backgroundColor: '#373e47',
      border: `1px solid ${DIMMED.line}`,
      color: DIMMED.text,
      borderRadius: '6px',
      fontSize: '12px',
      padding: '4px 10px',
      cursor: 'pointer',
    },
    '.cm-button:hover': {
      backgroundColor: DIMMED.line,
    },
    '.cm-button:active': {
      backgroundImage: 'none',
      backgroundColor: '#373e47',
    },
    '.cm-tooltip': {
      backgroundColor: DIMMED.subtle,
      border: `1px solid ${DIMMED.line}`,
      color: DIMMED.text,
      borderRadius: '8px',
      overflow: 'hidden',
      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
    },
    '.cm-tooltip-autocomplete > ul': {
      fontFamily:
        'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
      fontSize: '12px',
      maxHeight: '18em',
    },
    '.cm-tooltip-autocomplete > ul > li': {
      padding: '4px 10px',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#316dca',
      color: '#ffffff',
    },
    '.cm-completionIcon': {
      opacity: '0.7',
    },
    '.cm-completionDetail': {
      color: DIMMED.muted,
      fontStyle: 'normal',
    },
    '.cm-foldPlaceholder': {
      backgroundColor: '#373e47',
      border: `1px solid ${DIMMED.line}`,
      color: DIMMED.muted,
      borderRadius: '4px',
      padding: '0 5px',
    },
    '.cm-tab': {
      opacity: '0.7',
    },
    '&.cm-read-mode .cm-activeLine, &.cm-read-mode .cm-activeLineGutter': {
      backgroundColor: 'transparent',
    },
    '.cm-lineNumbers .cm-gutterElement:hover': {
      color: DIMMED.textStrong,
      textDecoration: 'underline',
    },
    '& .cm-line.sb-highlight, & .cm-lineNumbers .sb-highlight': {
      backgroundColor: 'rgba(198, 144, 38, 0.20)',
      boxShadow: 'inset 0 1px rgba(198, 144, 38, 0.12)',
    },
    '.cm-lineNumbers .sb-highlight': {
      color: '#eac55f',
    },
    '&.cm-read-mode .cm-cursor, &.cm-read-mode .cm-dropCursor': {
      display: 'none',
    },
    '&.cm-edit-mode .cm-content': {
      cursor: 'text',
    },
  },
  { dark: true },
);

// GitHub Dark Dimmed syntax palette.
const sourceboxHighlight = HighlightStyle.define([
  {
    tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
    color: '#8b98a5',
  },
  {
    tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword, t.self],
    color: '#f47067',
  },
  {
    tag: [t.string, t.special(t.string), t.regexp, t.character],
    color: '#96d0ff',
  },
  {
    tag: [t.number, t.bool, t.null, t.atom, t.constant(t.name), t.standard(t.name)],
    color: '#6cb6ff',
  },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.definition(t.function(t.variableName)),
      t.labelName,
    ],
    color: '#dcbdfb',
  },
  {
    tag: [t.className, t.typeName, t.namespace, t.definition(t.typeName), t.definition(t.className)],
    color: '#f69d50',
  },
  { tag: [t.tagName, t.angleBracket], color: '#8ddb8c' },
  { tag: [t.attributeName, t.propertyName], color: '#6cb6ff' },
  { tag: [t.variableName, t.definition(t.variableName)], color: '#adbac7' },
  {
    tag: [t.operator, t.punctuation, t.separator, t.bracket, t.derefOperator],
    color: DIMMED.text,
  },
  { tag: [t.meta, t.processingInstruction], color: '#768390' },
  { tag: t.heading, color: '#6cb6ff', fontWeight: '600' },
  { tag: t.strong, color: DIMMED.textStrong, fontWeight: '600' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.link, t.url], color: '#96d0ff', textDecoration: 'underline' },
  { tag: [t.monospace], color: '#96d0ff' },
  { tag: t.quote, color: '#768390', fontStyle: 'italic' },
  { tag: t.contentSeparator, color: '#768390' },
  { tag: t.invalid, color: '#e5534b' },
]);

function languageExtension(filePath) {
  const extension = extensionOf(filePath);
  switch (extension) {
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return javascript({ jsx: true });
    case 'ts':
      return javascript({ typescript: true });
    case 'tsx':
      return javascript({ jsx: true, typescript: true });
    case 'html':
    case 'htm':
    case 'xml':
    case 'svg':
      return html({ matchClosingTags: true, autoCloseTags: true });
    case 'css':
    case 'scss':
    case 'sass':
    case 'less':
      return css();
    case 'json':
    case 'jsonc':
      return json();
    case 'md':
    case 'markdown':
    case 'mdx':
      return markdown();
    case 'py':
      return python();
    default:
      return [];
  }
}


const highlight = StateEffect.define();
const markedLine = Decoration.line({ class: 'sb-highlight' });
const markedNumber = new class extends GutterMarker {
  elementClass = 'sb-highlight';
}();

const lineRange = StateField.define({
  create: () => null,
  update(previous, transaction) {
    const change = transaction.effects.find((effect) => effect.is(highlight));
    if (!change) return transaction.docChanged || transaction.selection ? null : previous;
    if (!change.value) return null;
    const lines = [];
    const numbers = [];
    for (let i = change.value.from; i <= change.value.to; i++) {
      const pos = transaction.newDoc.line(i).from;
      lines.push(markedLine.range(pos));
      numbers.push(markedNumber.range(pos));
    }
    return {
      range: change.value,
      lines: Decoration.set(lines),
      numbers: RangeSet.of(numbers),
    };
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value?.lines ?? Decoration.none),
    lineNumberMarkers.from(field, (value) => value?.numbers ?? RangeSet.empty),
  ],
});

function settings(prefs) {
  return [
    EditorState.tabSize.of(prefs.width),
    indentUnit.of(prefs.indent === 'Tabs' ? '\t' : ' '.repeat(prefs.width)),
    prefs.wrap ? EditorView.lineWrapping : [],
    prefs.whitespace ? highlightWhitespace() : [],
  ];
}

function access(editable, filePath) {
  return [
    EditorView.editorAttributes.of({ class: editable ? 'cm-edit-mode' : 'cm-read-mode' }),
    EditorState.readOnly.of(!editable),
    editable ? [] : EditorState.changeFilter.of(() => false),
    EditorView.editable.of(editable),
    EditorView.contentAttributes.of({
      'aria-label': editable ? `${filePath} code editor` : `${filePath} read-only code view`,
      'aria-readonly': String(!editable),
      tabindex: '0',
      spellcheck: 'false',
      autocapitalize: 'off',
      autocorrect: 'off',
    }),
  ];
}

function cursorDetails(state) {
  const { head, from, to } = state.selection.main;
  const line = state.doc.lineAt(head);
  return {
    line: line.number,
    col: head - line.from + 1,
    selected: to - from,
    range: state.field(lineRange)?.range,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
  };
}

export function createCodeView({
  host, toolbar, content, filePath, mode, prefs, onChange, onSave, onCursor,
}) {
  const editable = mode === 'edit';
  const config = new Compartment();
  const permission = new Compartment();
  const eol = content.match(/\r\n?|\n/)?.[0] ?? '\n';
  const text = (doc) => doc.sliceString(0, doc.length, eol);

  function mark(range, scroll = false) {
    const effects = [highlight.of(range)];
    const spec = { effects };
    if (range) {
      const pos = view.state.doc.line(range.from).from;
      spec.selection = { anchor: pos };
      if (scroll) effects.push(EditorView.scrollIntoView(pos, { y: 'center' }));
    }
    view.dispatch(spec);
  }

  function gutterClick(target, block, event) {
    const anchor = target.state.field(lineRange)?.range.anchor;
    const line = target.state.doc.lineAt(block.from).number;
    const start = event.shiftKey && anchor ? anchor : line;
    mark({ anchor: start, from: Math.min(start, line), to: Math.max(start, line) });
    return true;
  }

  function display(next) {
    host.classList.toggle('hide-numbers', !next.numbers);
  }

  display(prefs);
  const state = EditorState.create({
    doc: content,
    extensions: [
      basicSetup,
      sourceboxTheme,
      syntaxHighlighting(sourceboxHighlight),
      languageExtension(filePath),
      config.of(settings(prefs)),
      permission.of(access(editable, filePath)),
      search({ top: true }),
      panels({ topContainer: toolbar.querySelector('[data-search-panel]') }),
      EditorView.scrollMargins.of(() => ({
        top: parseFloat(getComputedStyle(toolbar).top) + toolbar.offsetHeight,
        bottom: 34,
      })),
      lineRange,
      lineNumbers({ domEventHandlers: {
        mousedown: () => true,
        click: gutterClick,
      } }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && editable) onChange(text(update.state.doc));
        if (update.docChanged || update.selectionSet ||
            update.startState.field(lineRange) !== update.state.field(lineRange)) {
          onCursor(cursorDetails(update.state));
        }
      }),
      ...(editable ? [keymap.of([
        indentWithTab,
        { key: 'Mod-s', preventDefault: true, run: () => { onSave(); return true; } },
      ])] : []),
    ],
  });

  const view = new EditorView({ state, parent: host });
  onCursor(cursorDetails(view.state));

  return {
    view,
    mark,
    getText: () => text(view.state.doc),
    getRange: () => view.state.field(lineRange)?.range,
    configure(next) {
      display(next);
      view.dispatch({ effects: config.reconfigure(settings(next)) });
      view.requestMeasure();
    },
    preview(enabled) {
      closeSearchPanel(view);
      if (editable) view.dispatch({
        effects: permission.reconfigure(access(!enabled, filePath)),
      });
      view.requestMeasure();
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
