import { Component, Notice, type App, type TFile } from 'obsidian';
import { EditorState, type ChangeDesc, type Text } from '@codemirror/state';
import { EditorView, drawSelection, keymap } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { mountNativeEditor } from './native-editor';
import { changeSlideBody, moveBlocks, slideBody } from './slide-body';
import type { Deck, Snapshot } from './deck';

/** One session owns the native editor, its keyboard scope and its document listeners. */
export class InlineEditor extends Component {
  private host!: HTMLElement;
  private cm!: EditorView;

  constructor(readonly before: Snapshot) { super(); }

  open(app: App, file: TFile, stage: HTMLElement, deck: Deck,
    apply: (source: string, deck: Deck) => void, finish: (focus: boolean) => void): void {
    const { source, index } = this.before;
    const body = slideBody(deck.slides[index]!);
    let blocks = body.blocks;
    const host = this.host = stage.createDiv({ cls: 'jss-inline-editor' });
    stage.addClass('jss-editing-body');
    this.register(() => {
      host.remove();
      stage.removeClass('jss-editing-body');
    });
    this.fit();
    const candidate = (doc: Text, changes: ChangeDesc) => {
      const text = doc.toString();
      if (text === body.text) return { doc, blocks: body.blocks, source, deck };
      const moved = moveBlocks(blocks, changes);
      const next = changeSlideBody(source, deck, index, body, text, moved);
      return next && { doc, blocks: moved, ...next };
    };
    let pending: ReturnType<typeof candidate> = null;
    const invalid = () => new Notice('This edit would affect slide boundaries or private notes. Make structural changes in the source tab.');
    const shared = [
      EditorView.contentAttributes.of({ 'aria-label': 'Slide Markdown' }),
      EditorState.changeFilter.of(tr => {
        if (!tr.docChanged) return true;
        pending = candidate(tr.newDoc, tr.changes);
        if (!pending) invalid();
        return !!pending;
      }),
      EditorView.updateListener.of(update => {
        if (!update.docChanged) return;
        // Undo and some native commands bypass transaction filters.
        const next = pending?.doc === update.state.doc ? pending : candidate(update.state.doc, update.changes);
        pending = null;
        if (!next) {
          invalid();
          queueMicrotask(() => finish(true));
          return;
        }
        blocks = next.blocks;
        apply(next.source, next.deck);
      }),
    ];
    const native = mountNativeEditor(app, host, file, body.text, shared, () => finish(false));
    if (native) {
      this.cm = native.cm;
      this.register(() => native.dispose());
    } else {
      const cm = this.cm = new EditorView({
        parent: host,
        state: EditorState.create({ doc: body.text, extensions: [
          ...shared, drawSelection(), history(), EditorView.lineWrapping,
          keymap.of([...historyKeymap, ...defaultKeymap, indentWithTab]),
        ] }),
      });
      this.register(() => cm.destroy());
    }
    this.registerDomEvent(host.ownerDocument, 'pointerdown', event => {
      if (this.contains(event.target)) return;
      // Obsidian mounts its autocomplete, link picker and menus outside the editor.
      if ((event.target as Element).closest?.('.suggestion-container, .menu, .modal-container, .cm-tooltip')) return;
      finish(false);
    }, { capture: true });
    this.cm.focus();
  }

  contains(target: EventTarget | null): boolean { return this.host.contains(target as Node | null); }

  fit(): void {
    const stage = this.host.parentElement!;
    const width = Math.min(stage.clientWidth, stage.clientHeight * 16 / 9);
    this.host.style.setProperty('width', width + 'px');
    this.host.style.setProperty('height', width * 9 / 16 + 'px');
    this.cm?.requestMeasure();
  }
}
