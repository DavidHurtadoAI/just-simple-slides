import { MarkdownView, Notice, Plugin, requireApiVersion, TFile, type CliData, type CliFlags } from 'obsidian';
import { SlidesView, VIEW_TYPE, type ViewCommand } from './view';
import { CLI_EDITS, CliError, runCliEdit } from './cli';
import { slideCallout } from './details';
import { DEFAULT_LAYOUT, readLayout, type PanelLayout } from './layout';
import { PLUGIN_ICON } from './icon';

export default class JustSimpleSlides extends Plugin {
  layout: PanelLayout = { ...DEFAULT_LAYOUT };
  private layoutSave: Promise<void> = Promise.resolve();
  private syncing = false;
  private opening = new Map<TFile, Promise<void>>();
  async onload(): Promise<void> {
    this.layout = readLayout(await this.loadData());
    this.registerView(VIEW_TYPE, leaf => new SlidesView(leaf, this));
    this.addRibbonIcon(PLUGIN_ICON, 'Just Simple Slides', () => { void this.open(); });
    this.addCommand({ id: 'edit-slides', name: 'Edit as slides', icon: PLUGIN_ICON, checkCallback: checking => this.command(checking, false) });
    this.addCommand({ id: 'present-slides', name: 'Start presentation', icon: PLUGIN_ICON, checkCallback: checking => this.command(checking, true) });
    this.addCommand({ id: 'create-slides', name: 'Create presentation', icon: PLUGIN_ICON, callback: () => { void this.create(); } });
    for (const [id, name, icon, action] of VIEW_COMMANDS) {
      this.addCommand({ id, name, icon, checkCallback: checking => this.app.workspace.getActiveViewOfType(SlidesView)?.runCommand(action, checking) ?? false });
    }
    this.registerCli();
    this.registerEvent(this.app.workspace.on('editor-change', (_editor, info) => {
      // Core clears data before clearing an editor on unload. That empty editor
      // is a lifecycle event, not an edit to the document.
      if (!this.syncing && info instanceof MarkdownView && info.file && typeof info.data === 'string') {
        this.syncDocument(info.file, info.getViewData());
      }
    }));
    this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
      if (file instanceof TFile && file.extension === 'md') {
        menu.addItem(item => item.setTitle('Edit as slides').setIcon(PLUGIN_ICON).onClick(() => { void this.open(file); }));
      }
    }));
  }

  /** Keep the native Markdown document and every slide tab on the same content. */
  syncDocument(file: TFile, source: string, origin?: SlidesView): void {
    if (this.syncing) return;
    this.syncing = true;
    const normalized = source.replace(/\r\n|\r/g, '\n');
    try {
      for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
        const view = leaf.view;
        if (!(view instanceof MarkdownView) || view.file !== file || typeof view.data !== 'string') continue;
        const before = view.editor.getValue().replace(/\r\n|\r/g, '\n');
        if (before === normalized) continue;
        // A minimal replacement preserves the native editor's selection and undo history.
        let from = 0;
        while (from < before.length && from < normalized.length && before[from] === normalized[from]) from++;
        let oldEnd = before.length, newEnd = normalized.length;
        while (oldEnd > from && newEnd > from && before[oldEnd - 1] === normalized[newEnd - 1]) { oldEnd--; newEnd--; }
        view.editor.replaceRange(normalized.slice(from, newEnd), view.editor.offsetToPos(from), view.editor.offsetToPos(oldEnd));
      }
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        const view = leaf.view;
        if (!(view instanceof SlidesView) || view === origin || !view.isFileLoaded(file)) continue;
        const before = view.getViewData();
        if (before.replace(/\r\n|\r/g, '\n') === normalized) continue;
        const eol = before.match(/\r\n|\n|\r/)?.[0] ?? '\n';
        view.setViewData(normalized.replace(/\n/g, eol), false);
      }
    } finally { this.syncing = false; }
  }

  updateLayout(patch: Partial<PanelLayout>): void {
    this.layout = readLayout({ ...this.layout, ...patch });
    const saved = { ...this.layout };
    this.layoutSave = this.layoutSave.catch(() => {}).then(() => this.saveData(saved));
    void this.layoutSave.catch(error => console.error('Just Simple Slides: could not save panel layout', error));
  }

  /** Obsidian CLI: `obsidian just-simple-slides:<action> file=<note> ...`. */
  private registerCli(): void {
    const target: CliFlags = {
      file: { value: '<name>', description: 'Note name, like a wikilink (default: the active note)' },
      path: { value: '<path>', description: 'Note path in the vault' },
    };
    const slide: CliFlags = { slide: { value: '<n>', description: 'Slide number, from 1' } };
    const register = (id: string, description: string, flags: CliFlags, run: (params: CliData) => Promise<string>) => {
      // Obsidian 1.12.2 and later; older versions keep the palette commands only.
      if (requireApiVersion('1.12.2')) this.registerCliHandler(id, description, { ...target, ...flags }, async params => {
        try { return await run(params); }
        catch (error) {
          if (error instanceof CliError) return `Error: ${error.message}`;
          throw error;
        }
      });
    };
    register('just-simple-slides', 'List the slides of a presentation', {}, params => this.cliEdit('list', params));
    for (const edit of CLI_EDITS) register(`just-simple-slides:${edit.action}`, edit.description, edit.flags, params => this.cliEdit(edit.action, params));
    register('just-simple-slides:open', 'Open a note as slides', slide, async params => {
      const view = await this.cliView(params);
      return `Opened ${view.file?.path ?? 'the note'} as slides.`;
    });
    register('just-simple-slides:present', 'Start the presentation', slide, async params => {
      const view = await this.cliView(params);
      await view.present();
      return 'Presenting.';
    });
    register('just-simple-slides:export', 'Export the slides to PDF (desktop)', {}, async params => {
      const view = await this.cliView(params);
      if (!view.runCommand('export', true)) throw new CliError('PDF export is only available in the desktop app.');
      await view.exportPdf();
      return 'Export finished.';
    });
  }

  private cliFile(params: CliData): TFile {
    const value = (name: string) => params[name] === undefined || params[name] === 'true' ? undefined : params[name];
    const path = value('path'), name = value('file');
    const file = path !== undefined ? this.app.vault.getFileByPath(path) ?? this.app.vault.getFileByPath(`${path}.md`)
      : name !== undefined ? this.app.metadataCache.getFirstLinkpathDest(name, '')
        : this.app.workspace.getActiveViewOfType(SlidesView)?.file ?? this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') throw new CliError(path ?? name ? `No Markdown note found: ${path ?? name}` : 'No active note. Pass file=<name> or path=<path>.');
    return file;
  }

  /** Edit the note's Markdown directly, after saving any open tab of it. */
  private async cliEdit(action: string, params: CliData): Promise<string> {
    const file = this.cliFile(params);
    for (const leaf of [...this.app.workspace.getLeavesOfType(VIEW_TYPE), ...this.app.workspace.getLeavesOfType('markdown')]) {
      if ((leaf.view instanceof SlidesView || leaf.view instanceof MarkdownView) && leaf.view.file === file) await leaf.view.save();
    }
    const source = await this.app.vault.read(file);
    const result = runCliEdit(action, source, params);
    if (result.source !== source) await this.app.vault.modify(file, result.source);
    return result.output;
  }

  private async cliView(params: CliData): Promise<SlidesView> {
    const file = this.cliFile(params);
    await this.open(file);
    const view = this.app.workspace.getActiveViewOfType(SlidesView);
    if (!view || view.file !== file) throw new CliError('Could not open the slides.');
    const slide = params.slide;
    if (slide !== undefined && slide !== 'true') {
      const number = Number(slide);
      if (!Number.isInteger(number) || number < 1) throw new CliError('slide must be a number from 1.');
      view.select(number - 1);
    }
    return view;
  }

  private command(checking: boolean, present: boolean): boolean {
    const view = this.app.workspace.getActiveViewOfType(SlidesView);
    const file = view?.file ?? this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') return false;
    if (!checking) void this.open(file, present);
    return true;
  }

  async open(file = this.app.workspace.getActiveFile(), present = false): Promise<void> {
    if (!file || file.extension !== 'md') { new Notice('Open a Markdown note to edit it as slides.'); return; }
    // Serialize invocations for this file, including while a restored tab loads.
    const previous = this.opening.get(file) ?? Promise.resolve();
    const opening = previous.catch(() => {}).then(() => this.openSlides(file, present));
    this.opening.set(file, opening);
    try { await opening; }
    finally { if (this.opening.get(file) === opening) this.opening.delete(file); }
  }

  private async openSlides(file: TFile, present: boolean): Promise<void> {
    const active = this.app.workspace.getActiveViewOfType(SlidesView);
    let current = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (active?.file !== file && current?.file !== file) {
      const existing = this.app.workspace.getLeavesOfType('markdown')
        .find(leaf => leaf.view instanceof MarkdownView && leaf.view.file === file || leaf.getViewState().state?.file === file.path);
      if (existing) {
        await existing.loadIfDeferred();
        current = existing.view instanceof MarkdownView ? existing.view : null;
      }
      else {
        const native = this.app.workspace.getLeaf('tab');
        await native.openFile(file);
        current = native.view instanceof MarkdownView ? native.view : null;
      }
    }
    const offset = current?.file === file ? current.editor.posToOffset(current.editor.getCursor()) : null;
    // Keep the native tab, its selection and its undo history in place.
    if (current?.file === file) await current.save();
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)
      .find(leaf => leaf.view instanceof SlidesView && leaf.view.file === file || leaf.getViewState().state?.file === file.path);
    const leaf = existing ?? this.app.workspace.getLeaf('tab');
    if (existing) await leaf.loadIfDeferred();
    else await leaf.setViewState({ type: VIEW_TYPE, state: { file: file.path }, active: true });
    await this.app.workspace.revealLeaf(leaf);
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
    if (offset !== null && leaf.view instanceof SlidesView) leaf.view.selectSourceOffset(offset);
    if (present && leaf.view instanceof SlidesView) await leaf.view.present();
    else if (leaf.view instanceof SlidesView) leaf.view.focusPreview();
  }

  private async create(): Promise<void> {
    let name = 'Untitled presentation';
    for (let n = 2; this.app.vault.getAbstractFileByPath(`${name}.md`); n++) name = `Untitled presentation ${n}`;
    const file = await this.app.vault.create(`${name}.md`, slideCallout('Notes', 'Type: title\n\nPresenter notes go here.') + '\n\n# Your presentation\n\n## A little context\n\nStart with one clear idea.\n\n---\n\n' + slideCallout('Notes', 'Type: content\n\nPresenter notes go here.') + '\n\n# Your next idea\n\n- Write in ordinary Markdown.\n- Add an image with `![[image.png]]`.\n- Use three dashes to start a new slide.\n');
    await this.open(file);
  }
}

/** Every button and menu action of the slide view, as a palette command. */
const VIEW_COMMANDS: [string, string, string, ViewCommand][] = [
  ['add-slide', 'Add slide after the current one', 'plus', 'add'],
  ['duplicate-slide', 'Duplicate slide', 'copy', 'duplicate'],
  ['delete-slide', 'Delete slide', 'trash-2', 'delete'],
  ['move-slide-up', 'Move slide up', 'arrow-up', 'up'],
  ['move-slide-down', 'Move slide down', 'arrow-down', 'down'],
  ['next-slide', 'Go to next slide', 'chevron-right', 'next'],
  ['previous-slide', 'Go to previous slide', 'chevron-left', 'previous'],
  ['first-slide', 'Go to first slide', 'chevrons-left', 'first'],
  ['last-slide', 'Go to last slide', 'chevrons-right', 'last'],
  ['start-section', 'Start or rename a section at this slide', 'list-plus', 'section'],
  ['remove-section', 'Remove this section (keep slides)', 'list-x', 'remove-section'],
  ['move-section-up', 'Move section up', 'arrow-up', 'section-up'],
  ['move-section-down', 'Move section down', 'arrow-down', 'section-down'],
  ['edit-title', 'Edit slide title', 'heading-2', 'title'],
  ['edit-subtitle', 'Edit slide subtitle', 'heading-3', 'subtitle'],
  ['reveal-steps', 'Reveal steps…', 'list-ordered', 'reveal'],
  ['highlight', 'Highlight an image or diagram…', 'maximize-2', 'highlight'],
  ['toggle-hidden', 'Hide or show slide while presenting', 'eye-off', 'hide'],
  ['create-slide-notes', 'Create slide notes', 'sticky-note', 'notes'],
  ['toggle-sorter', 'Toggle slide sorter', 'layout-grid', 'sorter'],
  ['edit-source', 'Edit slide in Markdown source', 'file-text', 'source'],
  ['normalize-headings', 'Normalize headings', 'heading', 'normalize'],
  ['toggle-slide-editor', 'Toggle slide editor panel', 'panel-bottom', 'source-panel'],
  ['export-pdf', 'Export slides to PDF', 'printer', 'export'],
];
