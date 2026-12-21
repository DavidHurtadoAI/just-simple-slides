import { Component, MarkdownView, Menu, Notice, Platform, Scope, setIcon, TextFileView, type App, type TFile, type WorkspaceLeaf } from 'obsidian';
import { EditorState, Text } from '@codemirror/state';
import { drawSelection, EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap } from '@codemirror/search';
import type JustSimpleSlides from './main';
import { addSlide, deckSections, proposeSectionName, DeckHistory, deleteSlide, markSection, moveSectionTo, moveSlide, moveSlideTo, parseDeck, replaceSlide, slideAt, type Deck, type Moved, type Snapshot } from './deck';
import { SectionModal } from './section-modal';
import { setHidden } from './sections';
import { SlideSurface } from './surface';
import { InlineEditor } from './inline-editor';
import { appendSlideNotes, readSlideAreas, updateSlideArea } from './details';
import { clampSize, DEFAULT_LAYOUT, sidebarBounds, sourceBounds } from './layout';
import { PLUGIN_ICON } from './icon';
import { thumbnailBoundary, thumbnailColumns } from './sorter';
import { normalizeHeadings } from './headings';
import { HeadingModal } from './heading-modal';
import { changeHeading, headingSlots, headingValue, type HeadingRole } from './slide-headings';
import { pdfRuntime, saveUniquePdf, waitForDeckMedia } from './export-pdf';
import { hasSlideMarkers, revealBlocks, toggleHighlight, toggleRevealStep } from './reveal';

export const VIEW_TYPE = 'just-simple-slides';
const activePdfExports = new WeakSet<App>();
interface Thumbnail { button: HTMLButtonElement; caption: HTMLElement; surface: SlideSurface | null; markdown?: string; visible: boolean }
export type ViewCommand = 'add' | 'duplicate' | 'delete' | 'up' | 'down' | 'next' | 'previous' | 'first' | 'last'
  | 'section' | 'remove-section' | 'section-up' | 'section-down' | 'title' | 'subtitle' | 'reveal' | 'highlight'
  | 'hide' | 'notes' | 'sorter' | 'source' | 'normalize' | 'source-panel' | 'export';
interface SectionHeader { element: HTMLElement; start: number; end: number }
interface HeadingDraft {
  owner: Component; form: HTMLElement; input: HTMLInputElement; status: HTMLElement;
  source: string; index: number; file: TFile; role: HeadingRole;
}

export class SlidesView extends TextFileView {
  private root!: HTMLElement;
  private rail!: HTMLElement;
  private railHeader!: HTMLElement;
  private railFooter!: HTMLElement;
  private addButton!: HTMLButtonElement;
  private stage!: HTMLElement;
  private sourceHost!: HTMLElement;
  private sourceLabel!: HTMLElement;
  private workspace!: HTMLElement;
  private sidebar!: HTMLElement;
  private main!: HTMLElement;
  private sourcePanel!: HTMLElement;
  private editorTabs!: HTMLElement;
  private emptyAreas!: HTMLElement;
  private tabsSignature = '';
  private modeTabs: HTMLButtonElement[] = [];
  private areaIndex: number;
  private sidebarWidth: number;
  private sourceRatio: number;
  private verticalDivider!: HTMLElement;
  private horizontalDivider!: HTMLElement;
  private panelObserver: ResizeObserver | null = null;
  private counter!: HTMLElement;
  private filename!: HTMLElement;
  private density!: HTMLElement;
  private sorter = false;
  private sorterButton!: HTMLButtonElement;
  private revealButton!: HTMLButtonElement;
  private highlightButton!: HTMLButtonElement;
  private editor: EditorView | null = null;
  private surface!: SlideSurface;
  private deck: Deck = parseDeck('');
  private index = 0;
  private history = new DeckHistory();
  private thumbnails: Thumbnail[] = [];
  private thumbOwner: Component | null = null;
  private thumbObserver: IntersectionObserver | null = null;
  private timer = 0;
  private closed = false;
  private player: Presentation | null = null;
  private pdfExport: AbortController | null = null;
  private renderId = 0;
  private currentPreview = '';
  private draggedIndex: number | null = null;
  private draggedSection: number | null = null;
  private dropJoinPrevious = false;
  private sectionHeaders: SectionHeader[] = [];
  private sectionKey = '';
  private dragSource: string | null = null;
  private dropBoundary: number | null = null;
  private dragY: number | null = null;
  private dragX: number | null = null;
  private dragFrame = 0;
  private dragWindow: Window | null = null;
  // TextFileView.data belongs to Obsidian's saved-file lifecycle. Keep the editable
  // buffer separate: core assigns data before calling setViewData on external reloads.
  private source = '';
  private loadedFile: TFile | null = null;
  private unloading = false;
  private loadVersion = 0;
  private bufferSave: Promise<void> = Promise.resolve();
  private headingDraft: HeadingDraft | null = null;
  private inline: InlineEditor | null = null;
  private stageLabel!: HTMLElement;

  constructor(leaf: WorkspaceLeaf, private plugin: JustSimpleSlides) {
    super(leaf);
    this.areaIndex = plugin.layout.areaIndex;
    this.sidebarWidth = plugin.layout.sidebarWidth;
    this.sourceRatio = plugin.layout.sourceRatio;
    this.navigation = true;
    this.scope = new Scope(this.app.scope);
    this.scope.register(['Mod'], 's', event => { if (this.headingDraft?.form.contains(event.target as Node)) this.applyHeadingDraft(); else void this.save(); return false; });
    this.scope.register(['Mod'], 'z', event => { if (this.localUndo(event)) return true; this.undo(false); return false; });
    this.scope.register(['Mod', 'Shift'], 'z', event => { if (this.localUndo(event)) return true; this.undo(true); return false; });
    this.scope.register(['Mod'], 'y', event => { if (this.localUndo(event)) return true; this.undo(true); return false; });
    this.scope.register([], 'F5', event => { if (!this.headingDraft?.form.contains(event.target as Node)) void this.present(); return false; });
  }
  getViewType(): string { return VIEW_TYPE; }
  getDisplayText(): string { return this.file?.basename ?? 'Just Simple Slides'; }
  getIcon(): string { return PLUGIN_ICON; }
  getViewData(): string { return this.source ?? ''; }

  private localUndo(event: KeyboardEvent): boolean {
    return !!(this.headingDraft?.form.contains(event.target as Node) || this.inline?.contains(event.target));
  }

  isFileLoaded(file = this.file): boolean {
    return !!file && this.loadedFile === file && !this.unloading && !this.closed;
  }

  async onLoadFile(file: TFile): Promise<void> {
    const version = ++this.loadVersion;
    this.loadedFile = null;
    this.unloading = false;
    await super.onLoadFile(file);
    if (version === this.loadVersion && this.file === file && !this.unloading && !this.closed) this.loadedFile = file;
  }

  async save(clear = false): Promise<void> {
    const file = this.file;
    const version = this.loadVersion;
    const loaded = this.isFileLoaded();
    // Invalidate the view before awaiting another writer. Pending autosaves and
    // other closing tabs must never select its cleared buffer as their writer.
    if (clear) this.unloading = true;
    if (!loaded) return;
    const writer = this.savingView(clear);
    try {
      if (writer !== this) {
        // One open buffer owns saving. A closing slide tab hands off to a surviving
        // editor so its pending save cannot later restore stale notes.
        if (writer instanceof SlidesView) await writer.saveBuffer();
        else await writer.save();
      } else await this.saveBuffer();
    } catch (error) {
      if (this.file === file && this.loadVersion === version) this.unloading = false;
      throw error;
    }
    // A delegated save must not clear a different file loaded during its await.
    if (clear && this.file === file && this.loadVersion === version) this.clear();
  }

  private saveBuffer(): Promise<void> {
    const file = this.file, version = this.loadVersion;
    // Core returns immediately if another save is in flight. Wait for it so a
    // final close flushes newer edits too, and only clear after a successful write.
    const saving = this.bufferSave.catch(() => {}).then(async () => {
      if (this.file !== file || this.loadedFile !== file || this.loadVersion !== version || this.closed) return;
      await super.save();
    });
    this.bufferSave = saving;
    return saving;
  }

  private savingView(closing = false): MarkdownView | SlidesView {
    if (!this.file) return this;
    for (const { view } of this.app.workspace.getLeavesOfType('markdown')) {
      if (view instanceof MarkdownView && view.file === this.file && typeof view.data === 'string') return view;
    }
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (view instanceof SlidesView && view.isFileLoaded(this.file) && (!closing || view !== this)) return view;
    }
    return this;
  }

  setViewData(data: string, clear: boolean): void {
    if (this.unloading || this.closed) return;
    if (!clear && this.file) {
      const writer = this.savingView();
      // A previous autosave can finish after a newer edit or undo. Other views
      // follow the save owner's live buffer, rather than that obsolete disk echo.
      if (writer !== this && writer.getViewData().replace(/\r\n|\r/g, '\n') !== data.replace(/\r\n|\r/g, '\n')) return;
    }
    if (clear || data !== this.source) {
      this.closeInline(false);
      this.history = new DeckHistory();
      this.source = data;
      this.deck = parseDeck(data);
      this.index = clear ? 0 : Math.min(this.index, this.deck.slides.length - 1);
      if (this.root) { this.loadEditor(); this.refresh(true); }
      // With no native editor, the first slide tab also distributes real disk
      // reloads to followers that may have received the file event before it.
      if (!clear && this.isFileLoaded() && this.file && this.savingView() === this) this.plugin.syncDocument(this.file, data, this);
    }
  }
  clear(): void {
    this.closeInline(false);
    this.closeHeadingDraft(false);
    this.loadedFile = null;
    this.loadVersion++;
    this.source = '';
    this.index = 0;
    this.deck = parseDeck('');
    this.history = new DeckHistory();
    if (this.root) { this.loadEditor(); this.refresh(true); }
  }

  async onOpen(): Promise<void> {
    this.closed = false;
    this.contentEl.addClass('jss-view');
    this.contentEl.empty();
    this.root = this.contentEl.createDiv({ cls: 'jss-app' });
    const toolbar = this.root.createDiv({ cls: 'jss-toolbar' });
    const identity = toolbar.createDiv({ cls: 'jss-identity' });
    setIcon(identity.createSpan({ cls: 'jss-brand-icon' }), PLUGIN_ICON);
    this.filename = identity.createSpan({ cls: 'jss-filename' });
    this.counter = identity.createSpan({ cls: 'jss-counter' });
    const actions = toolbar.createDiv({ cls: 'jss-toolbar-actions' });
    this.sorterButton = this.button(actions, 'layout-grid', 'Toggle slide sorter', () => this.setSorter(!this.sorter), 'Slide sorter');
    this.sorterButton.setAttribute('aria-pressed', 'false');
    this.button(actions, 'file-text', 'Edit selected slide in Markdown', () => { void this.editSource(); }, 'Edit source');
    this.button(actions, 'heading', 'Normalize headings', () => this.askNormalizeHeadings());
    this.button(actions, 'panel-bottom', 'Toggle slide editor', () => this.toggleSourcePanel()).addClass('jss-source-toggle');
    this.button(actions, PLUGIN_ICON, 'Present from this slide (F5)', () => { void this.present(); }, 'Present', 'mod-cta');
    if (Platform.isDesktopApp) this.button(actions, 'printer', 'Export slides to PDF', () => { void this.exportPdf(); }, 'Export');
    const workspace = this.workspace = this.root.createDiv({ cls: 'jss-workspace' });
    // Right-click on any free spot switches between the slide editor and the slide sorter.
    // Thumbnails and section headers keep their own menus; text fields keep the native one.
    this.registerDomEvent(this.root, 'contextmenu', event => {
      const target = event.target as HTMLElement;
      if (event.defaultPrevented || this.player || !this.isFileLoaded()) return;
      if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .cm-editor, a, audio, video, iframe')) return;
      event.preventDefault();
      const toSorter = !this.sorter;
      new Menu().setUseNativeMenu(false)
        .addItem(item => item.setTitle(toSorter ? 'Slide sorter' : 'Slide editor').setIcon(toSorter ? 'layout-grid' : 'panels-top-left').onClick(() => this.setSorter(toSorter)))
        .showAtMouseEvent(event);
    });
    const sidebar = this.sidebar = workspace.createDiv({ cls: 'jss-sidebar' });
    const railHeader = this.railHeader = sidebar.createDiv({ cls: 'jss-rail-header' });
    railHeader.createSpan({ text: 'Slides' });
    railHeader.createSpan({ cls: 'jss-sorter-hint', text: 'Drag to reorder · Double-click to edit' });
    this.addButton = this.button(railHeader, 'plus', 'Add slide after selection', () => this.perform('add'));
    this.rail = sidebar.createDiv({ cls: 'jss-rail', attr: { role: 'listbox', 'aria-label': 'Slides', tabindex: '0' } });
    this.registerDomEvent(this.rail, 'dragover', event => {
      if (!this.dragging || this.dragSource !== this.source) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      this.dragY = event.clientY;
      this.dragX = event.clientX;
      this.showDropPosition(event.clientX, event.clientY);
      this.scrollDuringDrag();
    });
    this.registerDomEvent(this.rail, 'dragleave', event => {
      const related = event.relatedTarget as Node | null;
      if (related?.nodeType && this.rail.contains(related)) return;
      this.clearDropPosition();
      this.stopDragScroll();
    });
    this.registerDomEvent(this.rail, 'drop', event => {
      if (!this.dragging) return;
      event.preventDefault();
      event.stopPropagation();
      const from = this.draggedIndex;
      const section = this.draggedSection;
      const valid = this.dragSource === this.source;
      this.showDropPosition(event.clientX, event.clientY);
      const boundary = this.dropBoundary;
      const joinPrevious = this.dropJoinPrevious;
      this.clearDrag();
      if (!valid || boundary === null) return;
      if (section !== null) this.reorderSection(section, boundary);
      else if (from !== null) this.reorderSlide(from, boundary > from ? boundary - 1 : boundary, joinPrevious);
    });
    for (const eventName of ['dragover', 'drop'] as const) {
      this.registerDomEvent(this.root, eventName, event => {
        if (!this.dragging || this.rail.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
        this.clearDropPosition();
        this.stopDragScroll();
        if (eventName === 'drop') this.clearDrag();
      }, { capture: true });
    }
    this.registerDomEvent(this.rail, 'keydown', event => {
      if ((event.target as HTMLElement).closest('.jss-section')) return;
      if (this.sorter && (event.key === 'Enter' || event.key === 'Escape')) {
        event.preventDefault();
        event.stopPropagation();
        this.setSorter(false);
        return;
      }
      const next = ['ArrowDown', 'ArrowRight'].includes(event.key);
      const previous = ['ArrowUp', 'ArrowLeft'].includes(event.key);
      if (next || previous || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        event.stopPropagation();
        const columns = this.sorter && ['ArrowDown', 'ArrowUp'].includes(event.key)
          ? thumbnailColumns(this.thumbnails.map(thumb => thumb.button.getBoundingClientRect())) : 1;
        const target = event.key === 'Home' ? 0 : event.key === 'End' ? this.deck.slides.length - 1 : this.index + (next ? columns : -columns);
        if (event.ctrlKey || event.metaKey) this.reorderSlide(this.index, Math.max(0, Math.min(target, this.deck.slides.length - 1)), target > this.index);
        else this.select(target);
        this.thumbnails[this.index]?.button.focus();
      }
    });
    const railFooter = this.railFooter = sidebar.createDiv({ cls: 'jss-rail-footer' });
    this.button(railFooter, 'copy', 'Duplicate slide', () => this.perform('duplicate'));
    this.button(railFooter, 'list-plus', 'Start a section at this slide', () => this.editSection(this.index));
    this.button(railFooter, 'eye-off', 'Hide or show slide while presenting', () => this.toggleHidden(this.index));
    this.button(railFooter, 'arrow-up', 'Move slide up', () => this.perform('up'));
    this.button(railFooter, 'arrow-down', 'Move slide down', () => this.perform('down'));
    this.button(railFooter, 'trash-2', 'Delete slide (undo with Ctrl/Cmd+Z)', () => this.perform('delete'));
    const zoom = railFooter.createEl('label', { cls: 'jss-sorter-zoom' });
    zoom.createSpan({ text: 'Slide size' });
    const slider = zoom.createEl('input', { attr: { type: 'range', min: '140', max: '360', step: '20', 'aria-label': 'Slide size' } });
    slider.value = String(this.plugin.layout.sorterSize);
    this.root.style.setProperty('--jss-sorter-size', `${this.plugin.layout.sorterSize}px`);
    this.registerDomEvent(slider, 'input', () => {
      this.clearDrag();
      this.root.style.setProperty('--jss-sorter-size', `${slider.value}px`);
      this.fitViewports();
    });
    this.registerDomEvent(slider, 'change', () => {
      this.plugin.updateLayout({ sorterSize: Number(slider.value) });
      this.thumbnails[this.index]?.button.scrollIntoView({ block: 'nearest' });
    });
    // Ctrl/Cmd + mouse wheel over the sorter grid changes the slide size, like the slider.
    let wheelSave = 0;
    this.registerDomEvent(this.rail, 'wheel', event => {
      if (!this.sorter || !(event.ctrlKey || event.metaKey) || !event.deltaY) return;
      event.preventDefault();
      const step = Number(slider.step) || 20;
      const next = Math.max(Number(slider.min), Math.min(Number(slider.max), Number(slider.value) + (event.deltaY < 0 ? step : -step)));
      if (String(next) === slider.value) return;
      slider.value = String(next);
      this.clearDrag();
      this.root.style.setProperty('--jss-sorter-size', `${next}px`);
      this.fitViewports();
      const win = this.contentEl.ownerDocument.defaultView!;
      win.clearTimeout(wheelSave);
      wheelSave = win.setTimeout(() => {
        this.plugin.updateLayout({ sorterSize: next });
        this.thumbnails[this.index]?.button.scrollIntoView({ block: 'nearest' });
      }, 300);
    }, { passive: false });
    this.verticalDivider = this.createDivider(workspace, 'vertical');
    const main = this.main = workspace.createDiv({ cls: 'jss-main' });
    const stageHeader = main.createDiv({ cls: 'jss-stage-header' });
    this.stageLabel = stageHeader.createSpan({ text: 'Slide preview' });
    this.density = stageHeader.createSpan({ cls: 'jss-density', attr: { role: 'status' } });
    const revealButton = this.revealButton = this.button(stageHeader, 'list-ordered', 'Reveal steps', () => this.revealMenu(revealButton), 'Reveal steps');
    revealButton.setAttribute('aria-haspopup', 'menu');
    const highlightButton = this.highlightButton = this.button(stageHeader, 'maximize-2', 'Zoom an image or diagram on click', () => this.highlightMenu(highlightButton), 'Highlight');
    highlightButton.setAttribute('aria-haspopup', 'menu');
    const headingButton = this.button(stageHeader, 'pencil', 'Edit title or subtitle', () => this.headingMenu(headingButton), 'Edit titles');
    headingButton.setAttribute('aria-haspopup', 'menu');
    this.stage = main.createDiv({ cls: 'jss-stage', attr: { tabindex: '0', role: 'region', 'aria-label': 'Slide preview' } });
    this.registerDomEvent(this.stage, 'pointerdown', event => {
      if (this.inline?.contains(event.target)) return;
      const target = event.target as HTMLElement;
      if (!target.closest('a, button, input, textarea, select, audio, video, iframe, [contenteditable]:not([contenteditable="false"])')) this.focusPreview();
    });
    this.surface = this.addChild(new SlideSurface(this.app, this.stage, 'Current slide preview'));
    this.registerDomEvent(this.stage, 'dblclick', event => {
      const target = event.target as HTMLElement;
      if (this.inline || this.headingDraft || !target.closest('.jss-slide') || target.closest('a, input, button, textarea, select, audio, video, iframe')) return;
      const role = target.closest<HTMLElement>('[data-jss-heading-role]')?.dataset.jssHeadingRole;
      event.preventDefault();
      if (role === 'title' || role === 'subtitle') this.editHeading(role);
      else if (!target.closest('.jss-title, .jss-subtitle')) this.editSlide();
    });
    this.horizontalDivider = this.createDivider(main, 'horizontal');
    const source = this.sourcePanel = main.createDiv({ cls: 'jss-source' });
    const sourceHeader = source.createDiv({ cls: 'jss-source-header' });
    this.sourceLabel = sourceHeader.createSpan();
    const tabs = this.editorTabs = sourceHeader.createDiv({ cls: 'jss-editor-tabs', attr: { role: 'tablist', 'aria-label': 'Slide editor areas' } });
    this.registerDomEvent(tabs, 'keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const count = this.modeTabs.length;
      if (!count) return;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
        : (this.areaIndex + (event.key === 'ArrowRight' ? 1 : -1) + count) % count;
      this.selectArea(next);
      this.modeTabs[next]?.focus();
    });
    this.sourceHost = source.createDiv({ cls: 'jss-editor' });
    this.emptyAreas = source.createDiv({ cls: 'jss-empty-areas' });
    this.emptyAreas.createSpan({ text: 'No slide areas' });
    this.emptyAreas.createSpan({ text: 'Keep presenter notes here, outside the slide.' });
    this.button(this.emptyAreas, 'plus', 'Create slide notes', () => this.createSlideNotes(), 'Create slide notes');
    this.registerDomEvent(this.sourceHost, 'focusin', () => { this.closeInline(false); this.history.breakGroup(); });
    this.editor = new EditorView({ parent: this.sourceHost, state: this.makeEditorState('') });
    this.panelObserver = new ResizeObserver(() => this.applyPanelSizes());
    this.panelObserver.observe(workspace);
    this.panelObserver.observe(main);
    this.registerEvent(this.app.workspace.on('layout-change', () => this.onResize()));
    this.registerEvent(this.app.workspace.on('css-change', () => {
      this.surface.scheduleFit();
      for (const thumb of this.thumbnails) thumb.surface?.scheduleFit();
      this.player?.refit();
      this.editor?.requestMeasure();
    }));
    this.registerDomEvent(this.root, 'keydown', event => {
      if (this.headingDraft?.form.contains(event.target as Node)) return;
      if (this.inline?.contains(event.target) && event.key !== 'F5') {
        if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          this.closeInline(true);
        }
        return;
      }
      const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
      if (direction && !this.sorter && !this.player && !event.defaultPrevented && !event.isComposing
        && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .cm-editor, audio, video, iframe, [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="separator"], [role="tablist"], [role="listbox"], [role="menu"], [role="tree"], [role="grid"]')) return;
        event.preventDefault();
        event.stopPropagation();
        this.select(this.index + direction);
        this.focusPreview();
        return;
      }
      if (event.key === 'Escape' && this.sorter && !this.dragging) {
        event.preventDefault();
        event.stopPropagation();
        this.setSorter(false);
        return;
      }
      if (event.key === 'F5') {
        event.preventDefault();
        event.stopPropagation();
        void this.present();
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
        event.preventDefault();
        event.stopPropagation();
        this.undo(key === 'y' || event.shiftKey);
      }
    }, { capture: true });
    this.addAction(PLUGIN_ICON, 'Start presentation', () => { void this.present(); });
    this.loadEditor();
    this.avoidStatusBar();
    this.applyPanelSizes();
    this.refresh(true);
  }

  onResize(): void {
    if (!this.root || this.closed) return;
    this.attachEditorDocument();
    this.avoidStatusBar();
    if (this.sorter) this.fitViewports();
    else this.applyPanelSizes();
  }

  private attachEditorDocument(): void {
    const editor = this.editor;
    const document = this.contentEl.ownerDocument;
    if (!editor || editor.root === document) return;
    // Obsidian adopts this view's DOM when moving it between windows. CodeMirror
    // must move its selection observers and editor styles to the new document too.
    editor.setRoot(document);
    editor.requestMeasure();
  }

  private setSorter(enabled: boolean): void {
    if (this.sorter === enabled) return;
    this.closeInline(false);
    this.closeHeadingDraft(false);
    this.clearDrag();
    this.history.breakGroup();
    this.sorter = enabled;
    this.root.toggleClass('jss-sorter', enabled);
    if (enabled) this.railFooter.prepend(this.addButton);
    else this.railHeader.append(this.addButton);
    this.sorterButton.setAttribute('aria-pressed', String(enabled));
    this.sorterButton.lastElementChild?.setText(enabled ? 'Slide editor' : 'Slide sorter');
    setIcon(this.sorterButton.firstElementChild as HTMLElement, enabled ? 'panels-top-left' : 'layout-grid');
    this.rail.setAttribute('aria-label', enabled ? 'Slide sorter' : 'Slides');
    this.main.hidden = enabled;
    this.verticalDivider.hidden = enabled;
    if (enabled) this.focusThumbnail();
    else {
      this.applyPanelSizes();
      this.thumbnails[this.index]?.button.scrollIntoView({ block: 'nearest' });
      this.focusPreview();
    }
    // Reused canvases need their new scale before this layout is first painted.
    this.fitViewports();
  }

  private focusThumbnail(): void {
    const button = this.thumbnails[this.index]?.button;
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    button?.focus({ preventScroll: true });
  }

  private headingMenu(button: HTMLElement): void {
    if (!this.isFileLoaded() || this.sorter || this.player) return;
    const slots = headingSlots(this.deck.slides[this.index]!.markdown), menu = new Menu().setUseNativeMenu(false);
    if (!this.surface.headingsEditable) menu.addItem(item => item.setTitle('Edit headings in source').setIcon('file-text').onClick(() => { void this.editSource(); }));
    else for (const [index, role] of (['title', 'subtitle'] as const).entries()) {
      menu.addItem(item => item.setTitle(`${slots[index]?.heading ? 'Edit' : 'Add'} ${role}`)
        .setIcon(index ? 'heading-3' : 'heading-2').onClick(() => this.editHeading(role)));
    }
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom }, button.ownerDocument);
  }

  private revealMenu(button: HTMLElement): void {
    if (!this.isFileLoaded() || this.sorter || this.player) return;
    const slide = this.deck.slides[this.index]!;
    const blocks = revealBlocks(slide.markdown);
    if (!blocks.length) {
      new Notice('Add slide content before creating a reveal step.');
      return;
    }
    const menu = new Menu().setUseNativeMenu(false);
    for (const block of blocks) {
      const remove = block.markers.length > 0;
      menu.addItem(item => item.setTitle(`${remove ? 'Remove' : 'Add'} step before ${block.label}`)
        .setIcon(remove ? 'minus' : 'plus').onClick(() => {
          if (!this.isFileLoaded() || this.deck.slides[this.index] !== slide) return;
          const markdown = toggleRevealStep(slide.markdown, block, this.deck.eol);
          this.closeHeadingDraft(false);
          this.history.record(this.snapshot());
          this.source = replaceSlide(this.source, slide, markdown);
          this.deck = parseDeck(this.source);
          this.loadEditor();
          this.commitChange();
          this.refresh(true);
          this.focusPreview();
        }));
    }
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom }, button.ownerDocument);
  }

  /** Images and diagrams that zoom to the center when clicked, or with Next, while presenting. */
  private highlightMenu(button: HTMLElement): void {
    if (!this.isFileLoaded() || this.sorter || this.player) return;
    const slide = this.deck.slides[this.index]!;
    const blocks = revealBlocks(slide.markdown).filter(block => block.media);
    if (!blocks.length) {
      new Notice('Add an image or a diagram to this slide to highlight it.');
      return;
    }
    const menu = new Menu().setUseNativeMenu(false);
    for (const block of blocks) {
      const on = block.highlights.length > 0;
      menu.addItem(item => item.setTitle(`${on ? 'Stop highlighting' : 'Highlight'} ${block.label}`)
        .setIcon(on ? 'minimize-2' : 'maximize-2').onClick(() => {
          if (!this.isFileLoaded() || this.deck.slides[this.index] !== slide) return;
          this.closeHeadingDraft(false);
          this.history.record(this.snapshot());
          this.source = replaceSlide(this.source, slide, toggleHighlight(slide.markdown, block, this.deck.eol));
          this.deck = parseDeck(this.source);
          this.loadEditor();
          this.commitChange();
          this.refresh(true);
          this.focusPreview();
        }));
    }
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom }, button.ownerDocument);
  }

  private editSlide(): void {
    if (!this.isFileLoaded() || !this.file || this.sorter || this.player || this.inline
      || this.surface.viewport.querySelector('.jss-preparing')) return;
    this.history.breakGroup();
    const editor = this.inline = this.addChild(new InlineEditor(this.snapshot()));
    this.stageLabel.setText('Edit slide · ');
    this.stageLabel.createEl('kbd', { text: 'Esc' });
    this.stageLabel.appendText(' to finish');
    editor.open(this.app, this.file, this.stage, this.deck, (source, deck) => {
      if (this.inline !== editor || !this.isFileLoaded()) return;
      this.source = source;
      this.deck = deck;
      this.commitChange();
      this.scheduleRefresh();
    }, focus => { if (this.inline === editor) this.closeInline(focus); });
  }

  private closeInline(focus: boolean): void {
    const editor = this.inline;
    if (!editor) return;
    this.inline = null;
    this.removeChild(editor);
    this.stageLabel.setText('Slide preview');
    if (this.closed) return;
    // Inside the editor CodeMirror owns undo. In the deck one undo restores the session.
    if (editor.before.source !== this.source) {
      this.history.record(editor.before);
      this.refresh(false);
    }
    if (focus) this.focusPreview();
  }

  private editHeading(role: HeadingRole): void {
    if (!this.isFileLoaded() || !this.file || this.sorter || this.player || !this.surface.headingsEditable) return;
    this.closeHeadingDraft(false);
    this.history.breakGroup();
    const markdown = this.deck.slides[this.index]!.markdown;
    const owner = this.addChild(new Component());
    // A small dialog over the preview; the field looks like the heading it edits.
    const form = this.stage.createEl('form', { cls: 'jss-heading-editor', attr: { 'aria-label': `Edit slide ${role}` } });
    owner.register(() => form.remove());
    const card = form.createDiv({ cls: 'jss-heading-card', attr: { role: 'dialog', 'aria-label': `Edit slide ${role}` } });
    const label = card.createEl('label', { cls: 'jss-heading-field' });
    label.createSpan({ cls: 'jss-heading-caption', text: role === 'title' ? 'Slide title' : 'Slide subtitle' });
    const input = label.createEl('input', { cls: `jss-heading-input jss-heading-input-${role}`, type: 'text',
      attr: { 'aria-label': `Slide ${role}`, spellcheck: 'true', placeholder: role === 'title' ? 'Title' : 'Subtitle' } });
    input.value = headingValue(markdown, role);
    const footer = card.createDiv({ cls: 'jss-heading-footer' });
    const status = footer.createSpan({ cls: 'jss-heading-status', attr: { role: 'status' } });
    status.hidden = true;
    footer.createSpan({ cls: 'jss-heading-hint', text: 'Enter to save · Esc to cancel' });
    const actions = footer.createDiv({ cls: 'jss-heading-actions' });
    const remove = this.button(actions, 'trash-2', `Remove ${role}`, () => this.applyHeadingDraft(true), 'Remove', 'jss-heading-remove');
    remove.disabled = !headingSlots(markdown)[role === 'title' ? 0 : 1]?.heading;
    this.button(actions, 'x', 'Cancel heading edit', () => this.closeHeadingDraft(), 'Cancel');
    this.button(actions, 'check', `Save ${role}`, () => this.applyHeadingDraft(), 'Save', 'mod-cta');
    owner.registerDomEvent(form, 'pointerdown', event => { if (event.target === form) { event.preventDefault(); this.closeHeadingDraft(); } });
    this.headingDraft = { owner, form, input, status, source: this.source, index: this.index, file: this.file, role };
    owner.registerDomEvent(form, 'submit', event => { event.preventDefault(); this.applyHeadingDraft(); });
    owner.registerDomEvent(form, 'keydown', event => {
      // Keep native input undo and cursor movement away from slide shortcuts.
      event.stopPropagation();
      if (event.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); this.closeHeadingDraft(); }
      else if ((event.key === 'Enter' && event.target === input)
        || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's')) {
        event.preventDefault(); this.applyHeadingDraft();
      } else if (event.key === 'F5') event.preventDefault();
    });
    input.focus(); input.select();
  }

  private closeHeadingDraft(focus = true): void {
    const draft = this.headingDraft;
    if (!draft) return;
    this.headingDraft = null;
    this.removeChild(draft.owner);
    if (focus && !this.closed) this.focusPreview();
  }

  private applyHeadingDraft(remove = false): void {
    const draft = this.headingDraft;
    if (!draft || !this.isFileLoaded()) return;
    if (this.file !== draft.file || this.index !== draft.index || this.source !== draft.source) {
      draft.status.hidden = false;
      draft.status.setText('Source changed. Cancel and reopen this field to edit.');
      return;
    }
    const slide = this.deck.slides[this.index]!;
    const markdown = changeHeading(slide.markdown, draft.role, remove ? '' : draft.input.value);
    this.closeHeadingDraft(false);
    if (markdown !== slide.markdown) {
      const selection = this.editor?.state.selection.main;
      this.history.record(this.snapshot());
      this.source = replaceSlide(this.source, slide, markdown);
      this.deck = parseDeck(this.source);
      this.loadEditor(selection?.anchor, selection?.head);
      this.commitChange();
      this.refresh(false);
    }
    this.focusPreview();
  }

  private button(host: HTMLElement, icon: string, label: string, action: () => void, text?: string, cls = ''): HTMLButtonElement {
    const button = host.createEl('button', { cls: `jss-button ${text ? 'jss-text-button' : 'jss-icon-button'} ${cls}`, attr: { 'aria-label': label, title: label, type: 'button' } });
    setIcon(button.createSpan(), icon);
    if (text) button.createSpan({ text });
    button.addEventListener('click', action);
    return button;
  }

  private createDivider(host: HTMLElement, orientation: 'vertical' | 'horizontal'): HTMLElement {
    const vertical = orientation === 'vertical';
    const divider = host.createDiv({ cls: `jss-divider jss-divider-${orientation}`, attr: {
      role: 'separator', tabindex: '0', 'aria-orientation': orientation,
      'aria-label': vertical ? 'Resize slide thumbnails' : 'Resize slide editor',
      title: 'Drag to resize. Double-click to reset.',
    } });
    let drag: { id: number; from: number; size: number; sidebar: number; ratio: number } | null = null;
    const save = () => this.plugin.updateLayout(vertical ? { sidebarWidth: this.sidebarWidth } : { sourceRatio: this.sourceRatio });
    const setSize = (size: number) => {
      if (vertical) this.sidebarWidth = clampSize(size, sidebarBounds(this.workspace.clientWidth));
      else this.sourceRatio = clampSize(size, sourceBounds(this.main.clientHeight)) / Math.max(1, this.main.clientHeight);
      this.applyPanelSizes();
    };
    const finish = (commit: boolean) => {
      if (!drag) return;
      const previous = drag;
      drag = null;
      if (!commit) { this.sidebarWidth = previous.sidebar; this.sourceRatio = previous.ratio; this.applyPanelSizes(); }
      else save();
      this.root.removeClass('jss-resizing');
      if (divider.hasPointerCapture(previous.id)) divider.releasePointerCapture(previous.id);
    };
    this.registerDomEvent(divider, 'pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      divider.focus({ preventScroll: true });
      drag = { id: event.pointerId, from: vertical ? event.clientX : event.clientY,
        size: vertical ? this.sidebar.getBoundingClientRect().width : this.sourcePanel.getBoundingClientRect().height,
        sidebar: this.sidebarWidth, ratio: this.sourceRatio };
      divider.setPointerCapture(event.pointerId);
      this.root.addClass('jss-resizing');
    });
    this.registerDomEvent(divider, 'pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      event.preventDefault();
      const delta = (vertical ? event.clientX : event.clientY) - drag.from;
      setSize(drag.size + (vertical ? delta : -delta));
    });
    this.registerDomEvent(divider, 'pointerup', () => finish(true));
    this.registerDomEvent(divider, 'pointercancel', () => finish(false));
    this.registerDomEvent(divider, 'lostpointercapture', () => finish(true));
    this.registerDomEvent(divider, 'keydown', event => {
      if (event.key === 'Escape' && drag) { event.preventDefault(); finish(false); return; }
      const keys = vertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowDown', 'ArrowUp'];
      const bounds = vertical ? sidebarBounds(this.workspace.clientWidth) : sourceBounds(this.main.clientHeight);
      const size = vertical ? this.sidebar.getBoundingClientRect().width : this.sourcePanel.getBoundingClientRect().height;
      if (!keys.includes(event.key) && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      setSize(event.key === 'Home' ? bounds.min : event.key === 'End' ? bounds.max : size + (event.key === keys[0] ? -20 : 20));
      save();
    });
    this.registerDomEvent(divider, 'dblclick', () => {
      if (vertical) this.sidebarWidth = DEFAULT_LAYOUT.sidebarWidth;
      else this.sourceRatio = DEFAULT_LAYOUT.sourceRatio;
      this.applyPanelSizes();
      save();
    });
    return divider;
  }

  /** Obsidian's status bar floats over the bottom of the workspace. Keep our controls above it. */
  private avoidStatusBar(): void {
    const bar = this.root.ownerDocument.querySelector<HTMLElement>('.status-bar');
    const app = this.root.getBoundingClientRect();
    const rect = bar?.getBoundingClientRect();
    const overlap = rect && rect.width && rect.height && rect.left < app.right && rect.right > app.left
      && rect.top < app.bottom && rect.bottom > app.top ? Math.ceil(app.bottom - rect.top) : 0;
    const value = `${Math.max(0, Math.min(overlap, 64))}px`;
    if (this.root.style.getPropertyValue('--jss-status-bar-space') !== value) this.root.style.setProperty('--jss-status-bar-space', value);
  }

  private applyPanelSizes(): void {
    if (this.root && !this.closed) this.avoidStatusBar();
    if (!this.workspace || !this.main || !this.sourcePanel || this.sorter) return;
    const sidebar = sidebarBounds(this.workspace.clientWidth);
    const source = sourceBounds(this.main.clientHeight);
    const width = clampSize(this.sidebarWidth, sidebar);
    const height = clampSize(this.sourceRatio * this.main.clientHeight, source);
    this.root.style.setProperty('--jss-sidebar-size', `${width}px`);
    this.main.style.setProperty('--jss-source-size', `${height}px`);
    for (const [divider, bounds, value] of [[this.verticalDivider, sidebar, width], [this.horizontalDivider, source, height]] as const) {
      divider.setAttribute('aria-valuemin', String(Math.round(bounds.min)));
      divider.setAttribute('aria-valuemax', String(Math.round(bounds.max)));
      divider.setAttribute('aria-valuenow', String(Math.round(value)));
    }
    this.fitViewports();
    this.editor?.requestMeasure();
  }

  private fitViewports(): void {
    this.surface?.fitViewport();
    this.inline?.fit();
    for (const thumb of this.thumbnails) thumb.surface?.fitViewport();
  }

  private makeEditorState(markdown: string, anchor = 0, head = anchor): EditorState {
    const doc = Text.of(markdown.split(/\r\n|\n|\r/));
    const editable = !!this.deck.slides[this.index]?.areas[this.areaIndex];
    return EditorState.create({
      doc,
      selection: { anchor: Math.min(anchor, doc.length), head: Math.min(head, doc.length) },
      extensions: [
        lineNumbers(), drawSelection(), EditorView.lineWrapping,
        EditorState.readOnly.of(!editable), EditorView.editable.of(editable),
        EditorState.lineSeparator.of(this.deck.eol), search({ top: true }),
        placeholder('Write anything here. This area stays private.'),
        EditorView.contentAttributes.of({ 'aria-label': 'Private slide area', spellcheck: 'true' }),
        keymap.of([
          { key: 'Mod-z', run: () => { this.undo(false); return true; } },
          { key: 'Mod-Shift-z', run: () => { this.undo(true); return true; } },
          { key: 'Mod-y', run: () => { this.undo(true); return true; } },
          ...searchKeymap, ...defaultKeymap, indentWithTab,
        ]),
        EditorView.updateListener.of(update => {
          const slide = this.deck.slides[this.index]!;
          if (!update.docChanged || !this.isFileLoaded() || !slide.areas[this.areaIndex]) return;
          const selection = update.startState.selection.main;
          this.history.record({ source: this.source, index: this.index, anchor: selection.anchor, head: selection.head, areaIndex: this.areaIndex }, true);
          const markdown = updateSlideArea(slide.markdown, this.areaIndex, update.state.sliceDoc(), this.deck.eol);
          this.source = replaceSlide(this.source, slide, markdown);
          this.deck = parseDeck(this.source);
          this.commitChange();
          this.scheduleRefresh();
        }),
      ],
    });
  }

  private loadEditor(anchor = 0, head = anchor): void {
    this.attachEditorDocument();
    const slide = this.deck.slides[this.index];
    this.areaIndex = Math.max(0, Math.min(this.areaIndex, (slide?.areas.length ?? 0) - 1));
    this.updateEditorTabs();
    const content = slide?.areas[this.areaIndex]?.content ?? '';
    if (this.editor) this.editor.setState(this.makeEditorState(content, anchor, head));
  }

  private selectArea(areaIndex: number): void {
    if (!this.deck.slides[this.index]?.areas[areaIndex] || this.areaIndex === areaIndex) return;
    this.history.breakGroup();
    this.areaIndex = areaIndex;
    this.plugin.updateLayout({ areaIndex });
    this.loadEditor();
    this.editor?.requestMeasure();
    this.modeTabs[areaIndex]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private updateEditorTabs(): void {
    if (!this.editorTabs) return;
    const names = this.deck.slides[this.index]?.areas.map((area, index) => area.name || `Area ${index + 1}`) ?? [];
    const signature = JSON.stringify(names);
    if (signature !== this.tabsSignature) {
      const focused = this.editorTabs.contains(this.contentEl.ownerDocument.activeElement);
      this.tabsSignature = signature;
      this.editorTabs.empty();
      this.modeTabs = names.map((name, index) => {
        const tab = this.editorTabs.createEl('button', { cls: 'jss-editor-tab', text: name, attr: { role: 'tab', type: 'button' } });
        tab.addEventListener('click', () => this.selectArea(index));
        return tab;
      });
      if (focused) this.modeTabs[this.areaIndex]?.focus({ preventScroll: true });
    }
    this.sourceHost.hidden = !names.length;
    this.emptyAreas.hidden = !!names.length;
    this.modeTabs.forEach((tab, index) => {
      tab.setAttribute('aria-selected', String(index === this.areaIndex));
      tab.tabIndex = index === this.areaIndex ? 0 : -1;
    });
  }

  private commitChange(): void {
    if (!this.isFileLoaded()) return;
    if (this.file) this.plugin.syncDocument(this.file, this.source, this);
    this.savingView().requestSave();
  }

  private snapshot(): Snapshot {
    const selection = this.editor?.state.selection.main;
    return { source: this.source, index: this.index, anchor: selection?.anchor ?? 0,
      head: selection?.head ?? 0, areaIndex: this.areaIndex };
  }

  private undo(redo: boolean): void {
    if (!this.isFileLoaded()) return;
    this.closeInline(false);
    const next = redo ? this.history.redo(this.snapshot()) : this.history.undo(this.snapshot());
    if (!next) return;
    this.closeHeadingDraft(false);
    this.source = next.source;
    this.deck = parseDeck(this.source);
    this.index = Math.min(next.index, this.deck.slides.length - 1);
    this.areaIndex = next.areaIndex ?? this.areaIndex;
    this.loadEditor(next.anchor, next.head);
    this.commitChange();
    this.refresh(true);
    this.focusEditor();
  }

  private perform(action: 'add' | 'duplicate' | 'delete' | 'up' | 'down'): void {
    if (!this.isFileLoaded()) return;
    const next: Moved = action === 'add' || action === 'duplicate' ? addSlide(this.source, this.deck, this.index, action === 'duplicate')
      : action === 'delete' ? deleteSlide(this.source, this.deck, this.index)
        : moveSlide(this.source, this.deck, this.index, action === 'up' ? -1 : 1);
    if (next.source === this.source) return;
    this.noticeRemovedSection(next);
    this.closeHeadingDraft(false);
    this.history.record(this.snapshot());
    this.source = next.source;
    this.deck = parseDeck(this.source);
    this.index = next.index;
    this.loadEditor();
    this.commitChange();
    this.refresh(true);
    this.focusEditor();
  }

  private normalizeHeadings(title: string): void {
    if (!this.isFileLoaded()) return;
    const source = normalizeHeadings(this.source, title);
    if (source === this.source) { new Notice('Headings already normalized.'); return; }
    this.closeHeadingDraft(false);
    const selection = this.editor?.state.selection.main;
    this.history.record(this.snapshot());
    this.source = source;
    this.deck = parseDeck(source);
    this.loadEditor(selection?.anchor, selection?.head);
    this.commitChange();
    this.refresh(true);
    this.focusEditor();
    new Notice('Headings normalized. Undo with Ctrl/Cmd+Z.');
  }

  private createSlideNotes(): void {
    const slide = this.deck.slides[this.index];
    if (!this.isFileLoaded() || !slide || slide.areas.length) return;
    const markdown = appendSlideNotes(slide.markdown, this.deck.eol);
    if (!readSlideAreas(markdown).length) {
      new Notice('Close the unfinished Markdown block in the source before creating slide notes.');
      return;
    }
    this.history.record(this.snapshot());
    this.source = replaceSlide(this.source, slide, markdown);
    this.deck = parseDeck(this.source);
    this.areaIndex = 0;
    this.loadEditor();
    this.commitChange();
    this.refresh(true);
    this.focusEditor();
  }

  private reorderSlide(from: number, target: number, joinPrevious = false): void {
    if (!this.isFileLoaded()) return;
    const next = moveSlideTo(this.source, this.deck, from, target, joinPrevious);
    if (next.source === this.source) return;
    this.noticeRemovedSection(next);
    this.closeHeadingDraft(false);
    this.history.record(this.snapshot());
    this.source = next.source;
    this.deck = parseDeck(this.source);
    this.index = next.index;
    this.loadEditor();
    this.commitChange();
    this.refresh(true);
    this.focusThumbnail();
  }

  private get dragging(): boolean { return this.draggedIndex !== null || this.draggedSection !== null; }

  private showDropPosition(x: number, y: number): void {
    let boundary = thumbnailBoundary(this.thumbnails.map(thumb => thumb.button.getBoundingClientRect()), x, y, this.sorter);
    // A pointer over a section header targets that section's first slide.
    const over = this.sectionHeaders.find(header => {
      const rect = header.element.getBoundingClientRect();
      return y >= rect.top && y <= rect.bottom;
    });
    if (over) boundary = over.start;
    const header = this.sectionHeaders.find(header => header.start === boundary);
    const headerRect = header?.element.getBoundingClientRect();
    // Above a header's middle, a slide ends the previous section; below it, it starts this one.
    const joinPrevious = !!headerRect && y < headerRect.top + headerRect.height / 2;
    if (this.draggedSection !== null) {
      // Sections land only between sections. Choose the nearest section boundary.
      const starts = [...this.sectionHeaders.map(header => header.start), this.deck.slides.length];
      let target = 0;
      starts.forEach((start, index) => { if (Math.abs(start - boundary) < Math.abs(starts[target]! - boundary)) target = index; });
      if (target === this.dropBoundary) return;
      this.clearDropPosition();
      this.dropBoundary = target;
      if (target === this.draggedSection || target === this.draggedSection + 1) return;
      if (target < this.sectionHeaders.length) this.sectionHeaders[target]!.element.addClass('jss-drop-before');
      else this.thumbnails[this.thumbnails.length - 1]?.button.addClass('jss-drop-after');
      return;
    }
    if (boundary === this.dropBoundary && joinPrevious === this.dropJoinPrevious) return;
    this.clearDropPosition();
    this.dropBoundary = boundary;
    this.dropJoinPrevious = joinPrevious;
    // Dropping immediately before/after the dragged slide leaves the order alone,
    // unless a section header sits there: then the slide changes section.
    if (!header && (boundary === this.draggedIndex || boundary === (this.draggedIndex ?? -2) + 1)) return;
    if (joinPrevious) {
      if (boundary > 0) this.thumbnails[boundary - 1]?.button.addClass('jss-drop-after');
      else header?.element.addClass('jss-drop-before');
      return;
    }
    const end = boundary === this.thumbnails.length;
    this.thumbnails[end ? boundary - 1 : boundary]?.button.addClass(end ? 'jss-drop-after' : 'jss-drop-before');
  }

  private clearDropPosition(): void {
    this.rail?.querySelectorAll('.jss-drop-before, .jss-drop-after').forEach(element => element.classList.remove('jss-drop-before', 'jss-drop-after'));
    this.dropBoundary = null;
    this.dropJoinPrevious = false;
  }

  private scrollDuringDrag(): void {
    if (this.dragFrame) return;
    const win = this.contentEl.ownerDocument.defaultView!;
    this.dragWindow = win;
    this.dragFrame = win.requestAnimationFrame(() => {
      this.dragFrame = 0;
      if (!this.dragging || this.dragY === null || this.dragX === null) return;
      const rect = this.rail.getBoundingClientRect();
      const edge = Math.min(48, rect.height / 4);
      const distance = this.dragY < rect.top + edge ? this.dragY - rect.top - edge
        : this.dragY > rect.bottom - edge ? this.dragY - rect.bottom + edge : 0;
      const before = this.rail.scrollTop;
      this.rail.scrollTop += Math.max(-14, Math.min(14, distance / 3));
      if (this.rail.scrollTop !== before) {
        this.showDropPosition(this.dragX, this.dragY);
        this.scrollDuringDrag();
      }
    });
  }

  private stopDragScroll(): void {
    this.dragWindow?.cancelAnimationFrame(this.dragFrame);
    this.dragFrame = 0;
    this.dragWindow = null;
    this.dragY = null;
    this.dragX = null;
  }

  private clearDrag(): void {
    this.stopDragScroll();
    this.clearDropPosition();
    this.rail?.querySelectorAll('.jss-dragging').forEach(element => element.classList.remove('jss-dragging'));
    this.draggedIndex = null;
    this.draggedSection = null;
    this.dragSource = null;
  }

  select(index: number): void {
    const next = Math.max(0, Math.min(index, this.deck.slides.length - 1));
    if (next === this.index) return;
    this.closeInline(false);
    this.closeHeadingDraft(false);
    this.history.breakGroup();
    this.index = next;
    this.loadEditor();
    this.refresh(false);
    this.thumbnails[this.index]?.button.scrollIntoView({ block: 'nearest' });
  }

  selectSourceOffset(offset: number): void { this.select(slideAt(this.deck, offset)); }

  private async editSource(): Promise<void> {
    this.closeHeadingDraft(false);
    const file = this.file;
    const slide = this.deck.slides[this.index];
    if (!file || !slide) return;
    const start = slide.start + Math.max(0, slide.markdown.search(/\S/));
    // Obsidian's native editor uses logical LF offsets even for CRLF files.
    const offset = this.source.slice(0, start).replace(/\r\n|\r/g, '\n').length;
    await this.save();
    let leaf = this.app.workspace.getLeavesOfType('markdown')
      .find(leaf => leaf.view instanceof MarkdownView && leaf.view.file === file || leaf.getViewState().state?.file === file.path);
    if (!leaf) {
      leaf = this.app.workspace.getLeaf('tab');
      await leaf.openFile(file, { state: { mode: 'source' }, active: true });
    }
    // Finish restoring an inactive tab before revealing it can start another load.
    await leaf.loadIfDeferred();
    await this.app.workspace.revealLeaf(leaf);
    if (leaf.view instanceof MarkdownView && leaf.view.getMode() !== 'source') {
      const state = leaf.getViewState();
      await leaf.setViewState({ ...state, state: { ...state.state, mode: 'source' } });
    }
    if (!(leaf.view instanceof MarkdownView)) return;
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
    leaf.view.contentEl.ownerDocument.defaultView?.focus();
    const editor = leaf.view.editor;
    const cursor = editor.offsetToPos(offset);
    editor.setCursor(cursor);
    editor.scrollIntoView({ from: cursor, to: cursor }, true);
    editor.focus();
  }

  /** The view's buttons and menus as commands. Returns false when an action does not apply now. */
  runCommand(action: ViewCommand, checking: boolean): boolean {
    if (!this.isFileLoaded() || this.player || !this.deck.slides.length) return false;
    const count = this.deck.slides.length, index = this.index;
    const sections = deckSections(this.deck);
    const section = sections.findIndex(s => index >= s.start && index < s.end);
    const editor = !this.sorter;
    const can: Record<ViewCommand, boolean> = {
      'add': true, 'duplicate': true, 'delete': true, 'up': index > 0, 'down': index < count - 1,
      'next': index < count - 1, 'previous': index > 0, 'first': index > 0, 'last': index < count - 1,
      'section': true, 'remove-section': section > 0 || sections.length === 1,
      'section-up': section > 0, 'section-down': section >= 0 && section < sections.length - 1,
      'title': editor && this.surface.headingsEditable, 'subtitle': editor && this.surface.headingsEditable,
      'reveal': editor, 'highlight': editor, 'hide': true, 'notes': !this.deck.slides[index]!.areas.length,
      'sorter': true, 'source': true, 'normalize': true, 'source-panel': editor,
      'export': Platform.isDesktopApp,
    };
    if (!can[action]) return false;
    if (checking) return true;
    this.closeInline(false);
    switch (action) {
      case 'add': case 'duplicate': case 'delete': case 'up': case 'down': this.perform(action); break;
      case 'next': this.select(index + 1); break;
      case 'previous': this.select(index - 1); break;
      case 'first': this.select(0); break;
      case 'last': this.select(count - 1); break;
      case 'section': this.editSection(index); break;
      case 'remove-section': this.setSection(sections[section]!.start, undefined); break;
      case 'section-up': this.reorderSection(section, section - 1); break;
      case 'section-down': this.reorderSection(section, section + 2); break;
      case 'title': case 'subtitle': this.editHeading(action); break;
      case 'reveal': this.revealMenu(this.revealButton); break;
      case 'highlight': this.highlightMenu(this.highlightButton); break;
      case 'hide': this.toggleHidden(index); break;
      case 'notes': this.createSlideNotes(); break;
      case 'sorter': this.setSorter(!this.sorter); break;
      case 'source': void this.editSource(); break;
      case 'normalize': this.askNormalizeHeadings(); break;
      case 'source-panel': this.toggleSourcePanel(); break;
      case 'export': void this.exportPdf(); break;
    }
    return true;
  }

  private askNormalizeHeadings(): void {
    new HeadingModal(this.app, this.contentEl.ownerDocument, this.deck.presentation?.title ?? this.file?.basename ?? '', title => this.normalizeHeadings(title)).open();
  }

  private toggleSourcePanel(): void {
    this.root.toggleClass('jss-hide-source', !this.root.hasClass('jss-hide-source'));
    this.surface.scheduleFit();
    this.editor?.requestMeasure();
  }

  focusPreview(): void {
    this.attachEditorDocument();
    if (this.sorter) this.focusThumbnail();
    else this.stage?.focus({ preventScroll: true });
  }

  focusEditor(): void {
    this.attachEditorDocument();
    if (this.sorter || !this.deck.slides[this.index]?.areas[this.areaIndex]) this.focusThumbnail();
    else this.editor?.focus();
  }

  private scheduleRefresh(): void {
    const win = this.contentEl.ownerDocument.defaultView!;
    win.clearTimeout(this.timer);
    this.timer = win.setTimeout(() => this.refresh(false), 180);
  }

  private refresh(rebuild: boolean): void {
    if (this.closed) return;
    const slide = this.deck.slides[this.index]!;
    this.filename.setText(this.file?.basename ?? 'Presentation');
    this.counter.setText(`${this.index + 1} / ${this.deck.slides.length}`);
    this.sourceLabel.setText(`Slide ${this.index + 1}`);
    this.updateEditorTabs();
    if (rebuild || this.thumbnails.length !== this.deck.slides.length || this.structureKey() !== this.sectionKey) this.buildThumbnails();
    this.thumbnails.forEach((thumb, i) => {
      thumb.button.setAttribute('aria-selected', String(i === this.index));
      thumb.button.tabIndex = i === this.index ? 0 : -1;
      thumb.button.setAttribute('aria-label', `${i + 1}. ${this.deck.slides[i]!.title}`);
      thumb.caption.setText(this.deck.slides[i]!.title);
      if (thumb.visible) this.renderThumbnail(i);
    });
    if (this.currentPreview !== slide.markdown || rebuild) {
      this.currentPreview = slide.markdown;
      const id = ++this.renderId;
      void this.surface.render(slide.markdown, this.file?.path ?? '', 'none', undefined, { stepBadges: true }).then(() => {
        if (id !== this.renderId || this.closed) return;
        this.density.setText(this.stage.querySelector('.jss-slide')?.getAttribute('data-dense') === 'true' ? 'Dense slide · content scaled to fit' : '');
      }).catch(error => this.renderError(error));
    }
  }

  private buildSectionHeader(section: number, name: string, start: number, end: number, count: number): SectionHeader {
    const element = this.rail.createDiv({ cls: 'jss-section', attr: { draggable: count > 1 ? 'true' : 'false', title: count > 1 ? 'Drag to move the whole section' : '' } });
    const label = element.createEl('button', { cls: 'jss-section-name', attr: { type: 'button', 'aria-label': `Section: ${name || 'Untitled section'}. Select its first slide` } });
    label.createSpan({ text: name || 'Untitled section' });
    label.createSpan({ cls: 'jss-section-count', text: String(end - start) });
    label.addEventListener('click', () => this.select(start));
    label.addEventListener('dblclick', event => { event.preventDefault(); this.editSection(start); });
    const more = this.button(element, 'more-horizontal', 'Section options', () => this.sectionMenu(section, more));
    element.addEventListener('contextmenu', event => { event.preventDefault(); this.sectionMenu(section, event); });
    element.addEventListener('dragstart', event => {
      if (!event.dataTransfer || count < 2) { event.preventDefault(); return; }
      event.stopPropagation();
      this.clearDrag();
      this.history.breakGroup();
      this.draggedSection = section;
      this.dragSource = this.source;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-just-simple-slides-section', String(section));
      element.addClass('jss-dragging');
      for (let i = start; i < end; i++) this.thumbnails[i]?.button.addClass('jss-dragging');
    });
    element.addEventListener('dragend', () => this.clearDrag());
    return { element, start, end };
  }

  /** The bottom toolbar's slide actions, on right-click. */
  private slideMenu(index: number, event: MouseEvent): void {
    if (!this.isFileLoaded()) return;
    const count = this.deck.slides.length;
    const starts = this.deck.slides[index]?.section !== undefined;
    const menu = new Menu().setUseNativeMenu(false);
    menu.addItem(item => item.setTitle('Add slide after').setIcon('plus').onClick(() => this.perform('add')));
    menu.addItem(item => item.setTitle('Duplicate slide').setIcon('copy').onClick(() => this.perform('duplicate')));
    menu.addItem(item => item.setTitle(starts ? 'Rename section' : 'Start a section at this slide').setIcon(starts ? 'pencil' : 'list-plus').onClick(() => this.editSection(index)));
    const hidden = !!this.deck.slides[index]?.hidden;
    menu.addItem(item => item.setTitle(hidden ? 'Show slide' : 'Hide slide').setIcon(hidden ? 'eye' : 'eye-off').onClick(() => this.toggleHidden(index)));
    menu.addSeparator();
    if (index > 0) menu.addItem(item => item.setTitle('Move slide up').setIcon('arrow-up').onClick(() => this.perform('up')));
    if (index < count - 1) menu.addItem(item => item.setTitle('Move slide down').setIcon('arrow-down').onClick(() => this.perform('down')));
    menu.addSeparator();
    menu.addItem(item => item.setTitle('Delete slide').setIcon('trash-2').setWarning(true).onClick(() => this.perform('delete')));
    menu.showAtMouseEvent(event);
  }

  private sectionMenu(section: number, at: HTMLElement | MouseEvent): void {
    if (!this.isFileLoaded()) return;
    const header = this.sectionHeaders[section];
    if (!header) return;
    const menu = new Menu().setUseNativeMenu(false);
    menu.addItem(item => item.setTitle('Rename section').setIcon('pencil').onClick(() => this.editSection(header.start)));
    if (section > 0) menu.addItem(item => item.setTitle('Move section up').setIcon('arrow-up').onClick(() => this.reorderSection(section, section - 1)));
    if (section < this.sectionHeaders.length - 1) menu.addItem(item => item.setTitle('Move section down').setIcon('arrow-down').onClick(() => this.reorderSection(section, section + 2)));
    // The first section holds the opening slides while other sections exist.
    if (section > 0 || this.sectionHeaders.length === 1) {
      menu.addItem(item => item.setTitle('Remove section (keep slides)').setIcon('list-x').onClick(() => this.setSection(header.start, undefined)));
    }
    if (at instanceof MouseEvent) menu.showAtMouseEvent(at);
    else {
      const rect = at.getBoundingClientRect();
      menu.showAtPosition({ x: rect.left, y: rect.bottom }, at.ownerDocument);
    }
  }

  /** Name a new section starting at this slide, or rename the one that starts there. */
  private editSection(index: number): void {
    const slide = this.deck.slides[index];
    if (!this.isFileLoaded() || !slide) return;
    const existing = slide.section !== undefined;
    new SectionModal(this.app, this.contentEl.ownerDocument, existing ? 'Rename section' : 'New section',
      existing ? 'Rename' : 'Create section', existing ? slide.section || 'Section' : proposeSectionName(this.deck, index), name => this.setSection(index, name)).open();
  }

  private setSection(index: number, name: string | undefined): void {
    if (!this.isFileLoaded()) return;
    const source = markSection(this.source, this.deck, index, name);
    if (source === this.source) return;
    this.applyStructureChange(source, index);
  }

  /** Hidden slides stay in the note and the editor, but are skipped while presenting and in the PDF. */
  private toggleHidden(index: number): void {
    const slide = this.deck.slides[index];
    if (!this.isFileLoaded() || !slide) return;
    this.applyStructureChange(replaceSlide(this.source, slide, setHidden(slide.markdown, !slide.hidden, this.deck.eol)), index);
  }

  private reorderSection(section: number, before: number): void {
    if (!this.isFileLoaded()) return;
    const next = moveSectionTo(this.source, this.deck, section, before);
    if (next.source === this.source) return;
    this.applyStructureChange(next.source, next.index);
  }

  private applyStructureChange(source: string, index: number): void {
    this.closeHeadingDraft(false);
    this.history.record(this.snapshot());
    this.source = source;
    this.deck = parseDeck(source);
    this.index = Math.min(index, this.deck.slides.length - 1);
    this.loadEditor();
    this.commitChange();
    this.refresh(true);
    this.focusThumbnail();
  }

  private noticeRemovedSection(moved: Moved): void {
    if (moved.removedSection !== undefined) new Notice(`Section “${moved.removedSection || 'Untitled section'}” had no slides left and was removed. Undo with Ctrl/Cmd+Z.`);
  }

  /** Sections and hidden slides change the rail itself, not only a thumbnail. */
  private structureKey(): string { return JSON.stringify(this.deck.slides.map(slide => [slide.section ?? null, !!slide.hidden])); }

  private buildThumbnails(): void {
    const focused = this.rail.contains(this.contentEl.ownerDocument.activeElement);
    // Rebuilding empties the rail, which would jump it back to the top. Keep the scroll
    // where it was, so a change in the sorter leaves the view in place.
    const { scrollTop, scrollLeft } = this.rail;
    this.clearDrag();
    this.thumbObserver?.disconnect();
    if (this.thumbOwner) this.removeChild(this.thumbOwner);
    this.thumbOwner = this.addChild(new Component());
    this.rail.empty();
    this.sectionKey = this.structureKey();
    const sections = deckSections(this.deck);
    this.sectionHeaders = [];
    this.thumbnails = this.deck.slides.map((slide, i) => {
      const section = sections.findIndex(section => section.start === i);
      if (section >= 0) this.sectionHeaders.push(this.buildSectionHeader(section, sections[section]!.name, i, sections[section]!.end, sections.length));
      const button = this.rail.createEl('button', { cls: 'jss-thumbnail', attr: { role: 'option', type: 'button', draggable: 'true', title: 'Drag to reorder', 'aria-selected': String(i === this.index) } });
      button.dataset.index = String(i);
      const frame = button.createDiv({ cls: 'jss-thumb-frame', attr: { 'aria-hidden': 'true' } });
      const captionRow = button.createDiv({ cls: 'jss-thumb-caption' });
      captionRow.createSpan({ cls: 'jss-thumb-number', text: String(i + 1).padStart(2, '0') });
      if (slide.hidden) {
        button.addClass('is-hidden');
        const mark = captionRow.createSpan({ cls: 'jss-thumb-hidden', attr: { 'aria-label': 'Hidden while presenting', title: 'Hidden while presenting' } });
        setIcon(mark, 'eye-off');
      }
      const caption = captionRow.createSpan({ text: slide.title });
      button.addEventListener('click', () => this.select(i));
      button.addEventListener('dblclick', () => { if (this.sorter) this.setSorter(false); });
      button.addEventListener('contextmenu', event => {
        event.preventDefault();
        this.select(i);
        this.slideMenu(i, event);
      });
      button.addEventListener('dragstart', event => {
        if (!event.dataTransfer || this.deck.slides.length < 2) { event.preventDefault(); return; }
        event.stopPropagation();
        this.clearDrag();
        this.history.breakGroup();
        this.draggedIndex = i;
        this.dragSource = this.source;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-just-simple-slides', String(i));
        button.addClass('jss-dragging');
      });
      button.addEventListener('dragend', () => this.clearDrag());
      // Surface construction is deferred until this thumbnail is near the visible rail.
      return { button, caption, frame, surface: null, visible: false };
    });
    this.thumbObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const i = Number((entry.target as HTMLElement).dataset.index);
        const thumb = this.thumbnails[i];
        if (!thumb) continue;
        thumb.visible = entry.isIntersecting;
        if (thumb.visible) this.renderThumbnail(i);
      }
    }, { root: this.rail, rootMargin: '180px' });
    for (const thumb of this.thumbnails) this.thumbObserver.observe(thumb.button);
    this.rail.scrollTop = scrollTop;
    this.rail.scrollLeft = scrollLeft;
    // Follow the selection only when it left the visible part of the rail.
    this.thumbnails[this.index]?.button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (focused) this.focusThumbnail();
  }

  private renderThumbnail(i: number): void {
    const thumb = this.thumbnails[i]!;
    const markdown = this.deck.slides[i]!.markdown;
    if (thumb.markdown === markdown) return;
    thumb.markdown = markdown;
    thumb.surface ??= this.thumbOwner!.addChild(new SlideSurface(this.app, thumb.button.querySelector<HTMLElement>('.jss-thumb-frame')!, 'Slide thumbnail'));
    void thumb.surface.render(markdown, this.file?.path ?? '').catch(error => this.renderError(error));
  }

  private renderError(error: unknown): void {
    console.error('Just Simple Slides:', error);
    new Notice('Could not render this slide. Your Markdown is preserved.');
  }

  async present(): Promise<void> {
    this.closeInline(false);
    this.closeHeadingDraft(false);
    if (this.player || !this.file) return;
    await this.save();
    this.player = this.addChild(new Presentation(this, this.deck, this.index, () => { this.player = null; }));
    await this.player.start();
  }

  async exportPdf(): Promise<void> {
    const source = this.file;
    if (!Platform.isDesktopApp || !source || !this.isFileLoaded(source) || this.player || !this.deck.slides.length) return;
    if (activePdfExports.has(this.app)) {
      new Notice('A PDF export is already running.');
      return;
    }

    const doc = this.contentEl.ownerDocument;
    const win = doc.defaultView;
    if (!win) {
      new Notice('PDF export is unavailable in this window.');
      return;
    }

    const sourcePath = source.path;
    // Hidden slides stay out of the PDF, as when presenting.
    const slides = this.deck.slides.filter(slide => !slide.hidden).map(slide => slide.markdown);
    if (!slides.length) {
      new Notice('Every slide is hidden. Show a slide to export it.');
      return;
    }
    const controller = this.pdfExport = new AbortController();
    const { signal } = controller;
    activePdfExports.add(this.app);
    const owner = new Component();
    let printDeck: HTMLElement | null = null;
    let notice: Notice | null = null;
    try {
      const runtime = pdfRuntime(win);
      if (!runtime) {
        new Notice('PDF export is unavailable in this window.');
        return;
      }
      notice = new Notice('Exporting slides to PDF…', 0);
      owner.load();
      const deck = printDeck = doc.body.createDiv({ cls: 'print jss-print-deck' });
      const surfaces: SlideSurface[] = [];
      await Promise.all(slides.map(markdown => {
        const surface = owner.addChild(new SlideSurface(this.app, deck.createDiv({ cls: 'jss-print-page' }), 'Export slide'));
        surfaces.push(surface);
        return surface.render(markdown, sourcePath);
      }));
      await waitForDeckMedia(printDeck, surfaces, win, signal);

      doc.documentElement.classList.add('jss-printing-pdf');
      const data = await runtime.printer.printToPDF({ printBackground: true, preferCSSPageSize: true });
      const path = await saveUniquePdf(sourcePath, data, this.app.vault, signal);
      if (!signal.aborted) new Notice('PDF saved to ' + path);
    } catch (error) {
      if (!signal.aborted) {
        console.error('Just Simple Slides:', error);
        new Notice(error instanceof Error ? 'Could not export slides to PDF. ' + error.message : 'Could not export slides to PDF.');
      }
    } finally {
      try { owner.unload(); } finally {
        printDeck?.remove();
        doc.documentElement.classList.remove('jss-printing-pdf');
        notice?.hide();
        this.pdfExport = null;
        activePdfExports.delete(this.app);
      }
    }
  }
  async onClose(): Promise<void> {
    this.closed = true;
    this.closeInline(false);
    this.pdfExport?.abort();
    this.closeHeadingDraft(false);
    this.clearDrag();
    this.contentEl.ownerDocument.defaultView!.clearTimeout(this.timer);
    this.thumbObserver?.disconnect();
    this.panelObserver?.disconnect();
    this.player?.stop();
    this.editor?.destroy();
    this.editor = null;
  }
}

class Presentation extends Component {
  private root!: HTMLElement;
  private surface!: SlideSurface;
  private counter!: HTMLElement;
  private progress!: HTMLElement;
  /** The progress mark of each visible slide, by slide index. */
  private ticks = new Map<number, HTMLElement>();
  private exitHint!: HTMLElement;
  private exitArmed = 0;
  /** Electron window fullscreen: Esc stays with the player instead of leaving fullscreen. */
  private windowFullscreen: { window: ElectronWindow; was: boolean } | null = null;
  private previous!: HTMLButtonElement;
  private next!: HTMLButtonElement;
  private ownsFullscreen = false;
  private stopped = false;
  private previousFocus: HTMLElement | null = null;
  private scope: Scope;
  private scopePushed = false;
  private sequence = 0;
  private renderedSequence = 0;
  private step = 0;
  private lastStep = 0;
  /** Every stop of the current slide: reveal steps, and each highlight in and out. */
  private timeline: { step: number; zoom: number | null }[] | null = null;
  private position = 0;
  private entry: 'first' | 'last' = 'first';
  /** A highlight opened by a click outside the timeline order. */
  private clickedZoom = false;
  private document: Document;

  constructor(private view: SlidesView, private deck: Deck, private index: number, private done: () => void) {
    super();
    this.document = view.contentEl.ownerDocument;
    this.scope = new Scope(view.app.scope);
    for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']) this.scope.register([], key, () => { this.go(1); return false; });
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']) this.scope.register([], key, () => { this.go(-1); return false; });
    this.scope.register([], 'Home', () => { this.show(this.edge(1)); return false; });
    this.scope.register([], 'End', () => { this.show(this.edge(-1), 'last'); return false; });
    this.scope.register([], 'Escape', () => { this.escape(); return false; });
  }

  async start(): Promise<void> {
    this.previousFocus = this.document.activeElement as HTMLElement;
    this.root = this.document.body.createDiv({ cls: 'jss-presentation', attr: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Slide presentation', tabindex: '-1' } });
    const stage = this.root.createDiv({ cls: 'jss-player-stage' });
    this.surface = this.addChild(new SlideSurface(this.view.app, stage, 'Presentation slide'));
    const controls = this.root.createDiv({ cls: 'jss-player-controls' });
    this.previous = this.control(controls, 'chevron-left', 'Previous slide', () => this.go(-1));
    this.counter = controls.createSpan({ cls: 'jss-player-counter', attr: { 'aria-live': 'polite' } });
    this.next = this.control(controls, 'chevron-right', 'Next slide', () => this.go(1));
    this.control(controls, 'minimize', 'Exit presentation (Esc twice)', () => this.stop());
    this.exitHint = this.root.createDiv({ cls: 'jss-player-hint', text: 'Press Esc again to end the presentation', attr: { 'aria-live': 'polite' } });
    this.progress = this.root.createDiv({ cls: 'jss-player-progress', attr: {
      role: 'progressbar', 'aria-label': 'Presentation progress', 'aria-valuemin': '0',
      'aria-valuemax': String(this.deck.slides.filter(slide => !slide.hidden).length),
    } });
    // One quiet mark per visible slide; the current one in the accent color.
    // A taller divider marks where each section begins.
    let section = 0, tickSection = -1;
    this.deck.slides.forEach((slide, i) => {
      if (slide.section !== undefined && i > 0) section++;
      if (slide.hidden) return;
      const starts = tickSection >= 0 && section !== tickSection;
      tickSection = section;
      this.ticks.set(i, this.progress.createDiv({ cls: `jss-player-tick${starts ? ' is-section-start' : ''}` }));
    });
    this.registerDomEvent(this.root, 'click', event => {
      if ((event.target as HTMLElement).closest('a, button, input, video, audio, iframe')) return;
      if (this.renderedSequence === this.sequence) {
        // A click closes an open highlight, or opens the highlighted image or diagram under it.
        if (this.surface.zoomedIndex !== null) { this.clickZoom(null); return; }
        const target = this.surface.zoomTarget(event.target);
        if (target >= 0) { this.clickZoom(target); return; }
      }
      this.go(1);
    });
    this.registerDomEvent(this.root, 'wheel', event => event.preventDefault(), { passive: false });
    this.registerDomEvent(this.root, 'keydown', event => {
      // Keep focus inside the full-screen player, including its exit control.
      if (event.key !== 'Tab') return;
      const focusable = [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')]
        .filter(element => !element.closest('[inert]'));
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && (this.document.activeElement === first || this.document.activeElement === this.root)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && this.document.activeElement === last) { event.preventDefault(); first?.focus(); }
    });
    this.view.app.keymap.pushScope(this.scope);
    this.scopePushed = true;
    this.root.focus();
    this.show(this.index);
    // Desktop: fullscreen the Obsidian window, so Esc reaches the player (two presses end it).
    // Elsewhere: browser fullscreen; the overlay remains usable if fullscreen is denied.
    const electronWindow = currentElectronWindow(this.document);
    if (electronWindow) {
      this.windowFullscreen = { window: electronWindow, was: electronWindow.isFullScreen() };
      if (!this.windowFullscreen.was) electronWindow.setFullScreen(true);
      return;
    }
    if (!this.document.fullscreenElement && this.root.requestFullscreen) {
      try { await this.root.requestFullscreen(); this.ownsFullscreen = true; }
      catch { /* Some mobile WebViews do not expose browser fullscreen. */ }
    }
    if (this.stopped) {
      if (this.document.fullscreenElement === this.root) void this.document.exitFullscreen().catch(() => {});
      return;
    }
    this.registerDomEvent(this.document, 'fullscreenchange', () => {
      if (this.ownsFullscreen && !this.document.fullscreenElement) this.stop();
      else this.refit();
    });
  }

  /** First Esc closes a highlight, or shows a hint; a second Esc within two seconds ends the presentation. */
  private escape(): void {
    if (this.surface.zoomedIndex !== null) { this.clickZoom(null); return; }
    const win = this.document.defaultView;
    if (this.exitArmed) { this.stop(); return; }
    this.exitHint.addClass('is-visible');
    this.exitArmed = win?.setTimeout(() => {
      this.exitArmed = 0;
      this.exitHint.removeClass('is-visible');
    }, 2000) ?? 0;
  }

  /** The next visible slide in a direction, or -1. Hidden slides are skipped. */
  private neighbor(direction: -1 | 1): number {
    for (let i = this.index + direction; i >= 0 && i < this.deck.slides.length; i += direction) {
      if (!this.deck.slides[i]!.hidden) return i;
    }
    return -1;
  }

  /** The first (1) or last (-1) visible slide. */
  private edge(from: -1 | 1): number {
    const order = this.deck.slides.map((_, i) => i);
    if (from < 0) order.reverse();
    return order.find(i => !this.deck.slides[i]!.hidden) ?? this.index;
  }

  private control(host: HTMLElement, icon: string, label: string, action: () => void): HTMLButtonElement {
    const button = host.createEl('button', { cls: 'jss-button jss-icon-button', attr: { 'aria-label': label, title: label } });
    setIcon(button, icon);
    button.addEventListener('click', action);
    return button;
  }
  private go(direction: -1 | 1): void {
    if (this.stopped) return;
    if (this.clickedZoom) { this.clickZoom(null); return; }
    if (this.timeline) {
      const position = this.position + direction;
      if (position >= 0 && position < this.timeline.length) { this.moveTo(position, direction > 0); return; }
      const index = this.neighbor(direction);
      if (index >= 0) this.show(index, direction > 0 ? 'first' : 'last');
      return;
    }
    const step = this.step + direction;
    if (step >= 0 && step <= this.lastStep) this.setStep(step, direction > 0);
    else {
      const index = this.neighbor(direction);
      if (index >= 0) this.show(index, direction > 0 ? 'first' : 'last');
    }
  }

  private moveTo(position: number, animate: boolean): void {
    const stop = this.timeline?.[position];
    if (!stop) return;
    this.position = position;
    this.setStep(stop.step, animate);
    this.surface.zoom(stop.zoom);
    this.updateControls();
  }

  /** Open (index) or close (null) a highlight by click, following the timeline when it matches. */
  private clickZoom(index: number | null): void {
    const timeline = this.timeline;
    const next = timeline?.[this.position + 1];
    if (!this.clickedZoom && next && next.step === this.step && next.zoom === index) { this.moveTo(this.position + 1, true); return; }
    this.surface.zoom(index);
    this.clickedZoom = index !== null;
  }

  /** Steps in order; after each step, every highlight it shows opens and then closes. */
  private buildTimeline(): void {
    const zooms = this.surface.zoomSteps;
    if (!zooms.length) { this.timeline = null; return; }
    const timeline: { step: number; zoom: number | null }[] = [];
    for (let step = 0; step <= this.lastStep; step++) {
      timeline.push({ step, zoom: null });
      zooms.forEach((zoomStep, zoom) => { if (zoomStep === step) timeline.push({ step, zoom }, { step, zoom: null }); });
    }
    this.timeline = timeline;
    const matches = timeline.map((stop, i) => stop.step === this.step ? i : -1).filter(i => i >= 0);
    this.position = (this.entry === 'last' ? matches[matches.length - 1] : matches[0]) ?? 0;
    this.updateControls();
  }

  private setStep(step: number, animate = false): void {
    if (step === this.step) return;
    this.step = step;
    if (this.renderedSequence === this.sequence) this.surface.showStep(step, animate);
    this.updateControls();
  }

  private show(index: number, entry: 'first' | 'last' = 'first'): void {
    if (this.stopped) return;
    const next = Math.max(0, Math.min(index, this.deck.slides.length - 1));
    if (next === this.index && this.sequence) {
      if (this.clickedZoom) this.clickZoom(null);
      if (this.timeline) this.moveTo(entry === 'first' ? 0 : this.timeline.length - 1, false);
      else this.setStep(entry === 'first' ? 0 : this.lastStep);
      return;
    }
    this.index = next;
    this.timeline = null;
    this.clickedZoom = false;
    this.entry = entry;
    const slide = this.deck.slides[this.index]!;
    const blocks = hasSlideMarkers(slide.markdown) ? revealBlocks(slide.markdown) : [];
    this.lastStep = blocks.filter(block => block.markers.length).length;
    this.step = entry === 'first' ? 0 : this.lastStep;
    const sequence = ++this.sequence;
    this.updateControls();
    const reveal = blocks.length ? { blocks, currentStep: () => this.step } : undefined;
    void this.surface.render(slide.markdown, this.view.file?.path ?? '', 'fade', reveal).then(() => {
      if (this.stopped || sequence !== this.sequence) return;
      this.renderedSequence = sequence;
      this.buildTimeline();
      this.root.setAttribute('aria-label', `Slide ${this.index + 1}: ${slide.title}`);
    }).catch(error => {
      if (this.stopped || sequence !== this.sequence) return;
      console.error('Just Simple Slides:', error); new Notice('Could not render this slide.');
    });
  }

  private updateControls(): void {
    // Counted among the slides that are shown.
    const visible = this.deck.slides.filter(slide => !slide.hidden).length;
    const before = this.deck.slides.slice(0, this.index).filter(slide => !slide.hidden).length;
    const hidden = !!this.deck.slides[this.index]?.hidden;
    const current = hidden ? before : before + 1;
    const count = Math.max(visible, 1);
    const stepLabel = this.lastStep ? ` · Step ${this.step + 1} / ${this.lastStep + 1}` : '';
    this.counter.setText(`${hidden ? 'Hidden slide' : `${current} / ${count}`}${stepLabel}`);
    for (const [i, tick] of this.ticks) {
      tick.toggleClass('is-current', i === this.index);
      tick.toggleClass('is-past', i < this.index);
    }
    this.progress.setAttribute('aria-valuenow', String(current));
    this.progress.setAttribute('aria-valuetext', `Slide ${current} of ${count}`);
    const atStart = this.timeline ? this.position === 0 : this.step === 0;
    const atEnd = this.timeline ? this.position === this.timeline.length - 1 : this.step === this.lastStep;
    this.previous.title = atStart ? 'Previous slide' : 'Previous step';
    this.next.title = atEnd ? 'Next slide' : 'Next step';
    this.previous.setAttribute('aria-label', this.previous.title);
    this.next.setAttribute('aria-label', this.next.title);
    this.previous.disabled = this.neighbor(-1) < 0 && atStart;
    this.next.disabled = this.neighbor(1) < 0 && atEnd;
  }
  refit(): void { this.surface?.scheduleFit(); }
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.view.select(this.index);
    this.view.removeChild(this);
    this.done();
  }
  onunload(): void {
    this.stopped = true;
    if (this.exitArmed) this.document.defaultView?.clearTimeout(this.exitArmed);
    if (this.windowFullscreen && !this.windowFullscreen.was) this.windowFullscreen.window.setFullScreen(false);
    if (this.scopePushed) this.view.app.keymap.popScope(this.scope);
    if (this.ownsFullscreen && this.document.fullscreenElement === this.root) void this.document.exitFullscreen().catch(() => {});
    this.root?.remove();
    this.previousFocus?.focus();
  }
}

interface ElectronWindow { isFullScreen(): boolean; setFullScreen(flag: boolean): void }

/** Obsidian desktop's own window, through Electron; null on mobile or without remote. */
function currentElectronWindow(doc: Document): ElectronWindow | null {
  const host = doc.defaultView as (Window & { require?: (id: string) => unknown }) | null;
  if (!Platform.isDesktopApp || !host?.require) return null;
  try {
    const electron = host.require('electron') as { remote?: { getCurrentWindow?: () => ElectronWindow } };
    const win = electron.remote?.getCurrentWindow?.();
    return win && typeof win.setFullScreen === 'function' && typeof win.isFullScreen === 'function' ? win : null;
  } catch { return null; }
}
