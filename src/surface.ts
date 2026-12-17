import { Component, MarkdownRenderer, setIcon, type App } from 'obsidian';
import { prepareDiagrams } from './markdown-blocks';
import { PeleDiagram } from './diagram';
import { loadHostPele } from './host-pele';
import { headingSlots, prepareSlideHeadings } from './slide-headings';
import { hasSlideMarkers, prepareRevealSteps, revealBlocks, type RevealBlock } from './reveal';

export const SLIDE_WIDTH = 1600;
export const SLIDE_HEIGHT = 900;

interface RevealPart { element: HTMLElement; step: number; inert: boolean; ariaHidden: string | null }
interface RevealState { blocks: RevealBlock[]; currentStep: () => number }
export interface RenderOptions { stepBadges?: boolean }
interface StepBadge { badge: HTMLElement; element: HTMLElement; corner: 'left' | 'right' }
/** An image or diagram that zooms to the center of the slide on click. step: the reveal step that shows it. */
interface ZoomPart { element: HTMLElement; step: number }
interface Zoomed { index: number; layer: HTMLElement; clone: HTMLElement; backdrop: HTMLElement; element: HTMLElement; transform: string }

/** Shared renderer: editor, thumbnails, and player display exactly the same layout. */
export class SlideSurface extends Component {
  readonly viewport: HTMLElement;
  private canvas: HTMLElement | null = null;
  private rendered: Component | null = null;
  private outgoing: HTMLElement | null = null;
  private finishTransition: (() => void) | null = null;
  private sequence = 0;
  private observer: ResizeObserver;
  private mutation: MutationObserver | null = null;
  private frame = 0;
  private win: NonNullable<Document['defaultView']>;
  private diagrams: PeleDiagram[] = [];
  private revealParts: RevealPart[] = [];
  private stepBadges: StepBadge[] = [];
  private zoomParts: ZoomPart[] = [];
  private zoomed: Zoomed | null = null;
  private revealAnimations = new WeakMap<HTMLElement, Animation>();
  private fitted = false;
  private disposed = false;
  private fontDocument: Document;
  private fontsChanged = (): void => {
    for (const diagram of this.diagrams) diagram.invalidate();
    this.scheduleFit();
  };

  get headingsEditable(): boolean {
    return this.canvas?.dataset.headingEditing === 'true' && !this.viewport.querySelector('.jss-preparing');
  }

  constructor(private app: App, host: HTMLElement, private label: string) {
    super();
    this.viewport = host.createDiv({ cls: 'jss-viewport', attr: { 'aria-label': label } });
    this.win = host.ownerDocument.defaultView!;
    this.fontDocument = host.ownerDocument;
    this.fontDocument.fonts.addEventListener('loadingdone', this.fontsChanged);
    this.observer = this.observeViewport();
    this.register(() => {
      this.sequence++;
      this.disposed = true;
      this.diagrams = [];
      this.revealParts = [];
      this.stepBadges = [];
      this.zoomParts = [];
      this.zoomed = null;
      this.finishTransition?.();
      this.observer.disconnect();
      this.mutation?.disconnect();
      this.win.cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.fontDocument.fonts.removeEventListener('loadingdone', this.fontsChanged);
      this.viewport.remove();
    });
  }

  async render(markdown: string, path: string, transition: 'none' | 'fade' = 'none', reveal?: RevealState, options: RenderOptions = {}): Promise<void> {
    if (this.disposed) return;
    const sequence = ++this.sequence;
    const component = this.addChild(new Component());
    const next = this.viewport.createDiv({ cls: 'jss-slide markdown-rendered jss-preparing' });
    const source = next.createDiv();
    try {
      const token = `jss-${this.win.crypto.randomUUID()}`;
      // The editor preview shows every step, with a numbered badge on each revealed block.
      const blocks = reveal?.blocks ?? (hasSlideMarkers(markdown) ? revealBlocks(markdown) : undefined);
      const stageMarkdown = blocks ? prepareRevealSteps(markdown, blocks, token) : markdown;
      const withHeadings = prepareSlideHeadings(stageMarkdown, token);
      const prepared = prepareDiagrams(withHeadings, token);
      const pele = prepared.diagrams.length ? await loadHostPele() : null;
      if (sequence !== this.sequence) { this.removeChild(component); next.remove(); return; }
      await MarkdownRenderer.render(this.app, pele ? prepared.markdown : withHeadings, source, path, component);
      if (sequence !== this.sequence) { this.removeChild(component); next.remove(); return; }
      // Use Obsidian's parsed callouts, so folded, nested, and lazy-continuation
      // notes disappear as a whole. Literal examples inside code remain content.
      source.querySelectorAll('.callout[data-callout="slide" i]').forEach(callout => callout.remove());
      const diagrams: PeleDiagram[] = [];
      for (const host of source.querySelectorAll<HTMLElement>('.jss-diagram-slot[data-jss-diagram]')) {
        const block = prepared.diagrams.find(block => block.key === host.dataset.jssDiagram);
        if (block && pele) diagrams.push(component.addChild(new PeleDiagram(host, block.source, block.key, pele)));
      }
      const marked = [0, 1].map(index => {
        const marker = source.querySelector(`[data-jss-header="${token}-${index}"]`);
        const heading = marker?.closest('h1, h2, h3, h4, h5, h6') ?? null;
        // Native heading metadata may retain inline HTML. Remove our own
        // temporary marker there too, preserving ordinary heading links.
        if (heading) for (const attribute of [...heading.attributes]) {
          const clean = attribute.value.replace(`<span data-jss-header="${token}-${index}"></span>`, '');
          if (clean !== attribute.value) heading.setAttribute(attribute.name, clean);
        }
        marker?.remove();
        return heading;
      });
      const legacy = [...source.children].filter(el => /^H[1-6]$/.test(el.tagName)).slice(0, 2);
      const reserved = headingSlots(markdown).some(slot => !slot.heading);
      // Preserve existing HTML/postprocessor headers but edit only mapped Markdown.
      const editable = reserved || [0, 1].every(index => (legacy[index] ?? null) === marked[index]);
      next.dataset.headingEditing = String(editable);
      const headings: Element[] = [];
      const header = next.createDiv({ cls: 'jss-slide-header' });
      for (const index of [0, 1]) {
        const heading = editable ? marked[index] : legacy[index];
        if (!heading) continue;
        headings.push(heading);
        const region = header.createDiv({ cls: index ? 'jss-subtitle-region' : 'jss-title-region' });
        const content = region.createDiv({ cls: 'jss-fit-content' });
        heading.classList.add(index ? 'jss-subtitle' : 'jss-title');
        if (editable) heading.setAttribute('data-jss-heading-role', index ? 'subtitle' : 'title');
        content.append(heading);
      }
      if (!headings.length) header.remove();
      // Text and media keep their source order: each run of text is one item and each
      // image, figure or diagram another, laid out in a row (2-3 items) or a grid.
      const body = next.createDiv({ cls: 'jss-slide-body' });
      const run: { text: HTMLElement | null } = { text: null };
      const textItem = (): HTMLElement => run.text ??= body.createDiv({ cls: 'jss-text-region' }).createDiv({ cls: 'jss-fit-content jss-text' });
      const mediaItem = (): HTMLElement => { run.text = null; return body.createDiv({ cls: 'jss-media-cell' }); };
      const revealParts: RevealPart[] = [];
      const zoomParts: ZoomPart[] = [];
      let step = 0, highlight = false;
      const markPart = (element: HTMLElement): void => {
        if (step) revealParts.push({ element, step, inert: element.hasAttribute('inert'), ariaHidden: element.getAttribute('aria-hidden') });
        if (highlight) {
          element.addClass('jss-zoomable');
          zoomParts.push({ element, step });
        }
      };
      for (const child of [...source.childNodes]) {
        if (child.nodeType === 1) {
          const element = child as HTMLElement;
          const marker = element.getAttribute('data-jss-step');
          if (marker?.startsWith(`${token}-`)) {
            step = Number(marker.slice(token.length + 1));
            continue;
          }
          if (element.getAttribute('data-jss-highlight') === token) {
            highlight = true;
            continue;
          }
          const figure = element.matches('.callout[data-callout="slide-figure"]');
          if (figure || element.matches('.jss-diagram')) {
            const cell = mediaItem();
            if (figure) cell.addClass('jss-figure-cell');
            cell.append(element);
            markPart(cell);
            highlight = false;
            continue;
          }
          // Only lift standalone images. Rich mixed blocks, diagrams and embeds remain intact.
          const images = [...element.querySelectorAll('img, .image-embed')];
          if ((element.matches('img, .image-embed') || images.length) && !element.textContent?.trim()
            && !element.matches('table, ul, ol, blockquote, pre') && !element.querySelector('table, pre')) {
            // Separate each image so a paragraph containing several images forms a gallery.
            const topImages = element.matches('img, .image-embed') ? [element]
              : [...element.querySelectorAll('.image-embed, img')].filter(image => !image.parentElement?.closest('.image-embed'));
            for (const image of topImages) {
              const cell = mediaItem();
              cell.append(image);
              markPart(cell);
            }
            highlight = false;
            continue;
          }
          markPart(element);
          highlight = false;
          textItem().append(child);
          continue;
        }
        // Whitespace and comments between blocks never start a text item of their own.
        if (run.text) run.text.append(child);
        else if (child.nodeType === 3 && child.textContent?.trim()) textItem().append(child);
      }
      source.remove();
      const regions = [...body.querySelectorAll<HTMLElement>(':scope > .jss-text-region')];
      for (const region of regions) {
        if (!region.textContent?.trim() && !region.querySelector('svg, canvas, iframe, video, audio, .internal-embed, hr, .jss-diagram, img')) region.remove();
      }
      const hasText = !!body.querySelector(':scope > .jss-text-region');
      const hasMedia = !!body.querySelector(':scope > .jss-media-cell');
      next.dataset.layout = hasMedia ? hasText ? 'split' : 'image' : hasText ? 'text' : 'title';
      const items = body.children.length;
      body.style.setProperty('--jss-body-columns', String(items <= 3 ? items || 1 : items === 4 ? 2 : 3));
      if (!hasText && !hasMedia) body.remove();
      if (!headings.length && !hasText && !hasMedia) {
        next.createDiv({ cls: 'jss-empty-slide', text: 'Empty slide' });
      }
      next.querySelectorAll('input, button, textarea, select').forEach(el => el.setAttribute('disabled', ''));
      // Finish an interrupted fade only once its replacement is ready. Keep at
      // most two live slides, even when the user holds a navigation key down.
      this.finishTransition?.();
      const previous = this.canvas;
      const previousComponent = this.rendered;
      this.rendered = component;
      this.canvas = next;
      this.diagrams = diagrams;
      this.revealParts = revealParts;
      this.zoomParts = zoomParts;
      this.zoomed = null;
      this.stepBadges = [];
      if (options.stepBadges && (revealParts.length || zoomParts.length)) {
        // Created before the mutation observer starts; fit() only moves them.
        const layer = next.createDiv({ cls: 'jss-step-badges', attr: { 'aria-hidden': 'true' } });
        this.stepBadges = revealParts.map(part => ({ element: part.element, corner: 'left' as const, badge: layer.createSpan({ cls: 'jss-step-badge', text: String(part.step) }) }));
        for (const part of zoomParts) {
          const badge = layer.createSpan({ cls: 'jss-step-badge jss-zoom-badge' });
          setIcon(badge, 'maximize-2');
          this.stepBadges.push({ element: part.element, corner: 'right', badge });
        }
      }
      this.fitted = false;
      this.mutation?.disconnect();
      // Includes delayed Markdown postprocessors, resolved local embeds, math and diagrams.
      this.mutation = new MutationObserver(() => this.scheduleFit());
      this.mutation.observe(next, { childList: true, subtree: true, characterData: true });
      component.registerDomEvent(next, 'load', () => this.scheduleFit(), true);
      component.registerDomEvent(next, 'error', () => this.scheduleFit(), true);
      this.fit();
      if (reveal) this.showStep(reveal.currentStep());
      next.removeClass('jss-preparing');
      if (previous && previousComponent && transition === 'fade'
        && !this.win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.outgoing = previous;
        previous.setAttribute('inert', '');
        previous.setAttribute('aria-hidden', 'true');
        // The opaque theme background dissolves over the previous slide,
        // without fading the whole stage through an empty or black frame.
        const animation = next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-in-out' });
        const finish = (): void => {
          animation.onfinish = null;
          animation.oncancel = null;
          animation.cancel();
          previous.remove();
          this.removeChild(previousComponent);
          this.outgoing = null;
          this.finishTransition = null;
        };
        this.finishTransition = finish;
        animation.onfinish = finish;
        animation.oncancel = finish;
      } else {
        previous?.remove();
        if (previousComponent) this.removeChild(previousComponent);
      }
      void next.ownerDocument.fonts.ready.then(() => {
        if (sequence === this.sequence && !this.disposed) this.fontsChanged();
      });
    } catch (error) {
      this.removeChild(component);
      next.remove();
      throw error;
    }
  }

  showStep(step: number, animate = false): void {
    const motion = animate && !this.win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const part of this.revealParts) {
      const { element } = part;
      const pending = part.step > step;
      if (pending === element.classList.contains('jss-step-pending')) continue;
      this.revealAnimations.get(element)?.cancel();
      element.classList.toggle('jss-step-pending', pending);
      element.toggleAttribute('inert', pending || part.inert);
      const ariaHidden = pending ? 'true' : part.ariaHidden;
      if (ariaHidden !== null) element.setAttribute('aria-hidden', ariaHidden);
      else element.removeAttribute('aria-hidden');
      if (!pending && motion) {
        const animation = element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' });
        this.revealAnimations.set(element, animation);
      }
    }
  }

  /** The reveal step of each highlighted image or diagram, in slide order. */
  get zoomSteps(): number[] { return this.zoomParts.map(part => part.step); }
  get zoomedIndex(): number | null { return this.zoomed?.index ?? null; }

  /** The highlighted part under a click, or -1. */
  zoomTarget(target: EventTarget | null): number {
    if (!(target instanceof Node)) return -1;
    return this.zoomParts.findIndex(part => part.element.contains(target) && !part.element.classList.contains('jss-step-pending'));
  }

  /** Bring one highlighted part to the center, large, over the slide; null puts it back. */
  zoom(index: number | null, animate = true): void {
    const canvas = this.canvas;
    if (!canvas || (index ?? null) === (this.zoomed?.index ?? null)) return;
    const motion = animate && !this.win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timing = { duration: 640, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
    const current = this.zoomed;
    if (current) {
      this.zoomed = null;
      const done = (): void => { current.layer.remove(); current.element.removeClass('jss-zoom-source'); };
      if (motion) {
        current.backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: 'forwards' });
        const animation = current.clone.animate([{ transform: current.transform }, { transform: 'none' }], { ...timing, fill: 'forwards' });
        animation.onfinish = done;
        animation.oncancel = done;
      } else done();
    }
    const part = index === null ? undefined : this.zoomParts[index];
    if (!part || index === null) return;
    const frame = canvas.getBoundingClientRect();
    const scale = frame.width / SLIDE_WIDTH;
    if (!scale) return;
    const toSlide = (rect: DOMRect): Box => ({ left: (rect.left - frame.left) / scale, top: (rect.top - frame.top) / scale, width: rect.width / scale, height: rect.height / scale });
    const box = toSlide(part.element.getBoundingClientRect());
    if (!box.width || !box.height) return;
    const visible = visibleBox(part.element, toSlide);
    // The largest size that fits 90% of the slide, centered.
    const k = Math.min(SLIDE_WIDTH * 0.9 / visible.width, SLIDE_HEIGHT * 0.9 / visible.height);
    const x = (SLIDE_WIDTH - visible.width * k) / 2 - box.left - k * (visible.left - box.left);
    const y = (SLIDE_HEIGHT - visible.height * k) / 2 - box.top - k * (visible.top - box.top);
    const transform = `translate(${x}px, ${y}px) scale(${k})`;
    const layer = canvas.createDiv({ cls: 'jss-zoom-layer' });
    const backdrop = layer.createDiv({ cls: 'jss-zoom-backdrop' });
    const clone = part.element.cloneNode(true) as HTMLElement;
    clone.removeAttribute('inert');
    clone.removeAttribute('aria-hidden');
    clone.addClass('jss-zoom-clone');
    clone.removeClass('jss-zoomable');
    Object.assign(clone.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, transform });
    layer.append(clone);
    part.element.addClass('jss-zoom-source');
    this.zoomed = { index, layer, clone, backdrop, element: part.element, transform };
    if (motion) {
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      clone.animate([{ transform: 'none' }, { transform }], timing);
    }
  }

  /** Put each step number just left of its block, in slide coordinates. Only styles change. */
  private placeStepBadges(canvas: HTMLElement): void {
    if (!this.stepBadges.length) return;
    const frame = canvas.getBoundingClientRect();
    const scale = frame.width / SLIDE_WIDTH;
    if (!scale) return;
    const toSlide = (rect: DOMRect): Box => ({ left: (rect.left - frame.left) / scale, top: (rect.top - frame.top) / scale, width: rect.width / scale, height: rect.height / scale });
    for (const { badge, element, corner } of this.stepBadges) {
      // A zoom icon sits on the top-right corner of the visible image or diagram.
      const box = corner === 'left' ? toSlide(element.getBoundingClientRect()) : visibleBox(element, toSlide);
      const left = corner === 'left' ? box.left - 46 : box.left + box.width - 44;
      badge.style.left = `${Math.max(6, Math.min(SLIDE_WIDTH - 42, left))}px`;
      badge.style.top = `${Math.max(6, box.top + (corner === 'right' ? 8 : 0))}px`;
    }
  }

  scheduleFit(): void {
    if (this.disposed) return;
    this.fitted = false;
    this.fitViewport();
    this.queueFit();
  }

  private queueFit(): void {
    if (this.frame || this.disposed) return;
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0;
      this.fit();
    });
  }

  private observeViewport(): ResizeObserver {
    const observer = new this.win.ResizeObserver(() => {
      this.fitViewport();
      // Initially hidden slides have never had their content fitted.
      if (!this.fitted) this.queueFit();
    });
    observer.observe(this.viewport);
    return observer;
  }

  /** Resizing changes only the outer scale; the content always uses 1600 × 900. */
  fitViewport(): void {
    if (this.disposed) return;
    const win = this.viewport.ownerDocument.defaultView!;
    if (win !== this.win) {
      const pending = !!this.frame;
      this.win.cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.win = win;
      this.fontDocument.fonts.removeEventListener('loadingdone', this.fontsChanged);
      this.fontDocument = this.viewport.ownerDocument;
      this.fontDocument.fonts.addEventListener('loadingdone', this.fontsChanged);
      for (const diagram of this.diagrams) diagram.invalidate();
      this.fitted = false;
      this.observer.disconnect();
      this.observer = this.observeViewport();
      if (pending || this.canvas) this.queueFit();
    }
    const canvas = this.canvas;
    const width = this.viewport.clientWidth;
    const height = this.viewport.clientHeight;
    if (!canvas || !width || !height) return;
    const scale = Math.min(width / SLIDE_WIDTH, height / SLIDE_HEIGHT);
    for (const slide of [canvas, this.outgoing]) {
      if (!slide) continue;
      slide.style.setProperty('transform', `scale(${scale})`);
      slide.style.setProperty('left', `${(width - SLIDE_WIDTH * scale) / 2}px`);
      slide.style.setProperty('top', `${(height - SLIDE_HEIGHT * scale) / 2}px`);
    }
  }

  fit(): void {
    if (this.disposed) return;
    this.fitViewport();
    const canvas = this.canvas;
    if (!canvas || !this.viewport.clientWidth || !this.viewport.clientHeight) return;
    for (const [selector, maximum] of [['.jss-title-region', 172], ['.jss-subtitle-region', 108]] as const) {
      const region = canvas.querySelector<HTMLElement>(selector);
      if (!region) continue;
      const inner = region.firstElementChild as HTMLElement;
      inner.style.width = `${region.clientWidth}px`;
      const ratio = Math.min(1, maximum / Math.max(1, inner.scrollHeight), region.clientWidth / Math.max(1, inner.scrollWidth));
      inner.style.transform = `scale(${ratio})`;
      region.style.height = `${inner.scrollHeight * ratio}px`;
    }
    let dense = false;
    const body = canvas.querySelector<HTMLElement>('.jss-slide-body');
    const regions = [...canvas.querySelectorAll<HTMLElement>('.jss-text-region')];
    body?.style.removeProperty('grid-template-columns');
    // A row of two or three items with text and media: size them to the content, so short
    // text grows, images take the room it frees and no empty band is left between them.
    const items = body ? body.children.length : 0;
    const row = body && (items === 2 || items === 3) && regions.length && regions.length < items ? body : null;
    if (row) dense = this.fitRow(row, regions, canvas.querySelector('.jss-slide-header') ? 40 : 48);
    else for (const region of regions) {
      const inner = region.firstElementChild as HTMLElement;
      // Reflow at a smaller font before scaling: dense slides use the full column width.
      inner.style.width = `${region.clientWidth}px`;
      inner.style.removeProperty('max-width');
      let low = 10, high = 34;
      for (let i = 0; i < 9; i++) {
        const size = (low + high) / 2;
        inner.style.fontSize = `${size}px`;
        if (inner.scrollHeight <= region.clientHeight && inner.scrollWidth <= region.clientWidth + 1) low = size;
        else high = size;
      }
      inner.style.fontSize = `${low}px`;
      const ratio = Math.min(1, region.clientHeight / Math.max(1, inner.scrollHeight), region.clientWidth / Math.max(1, inner.scrollWidth));
      inner.style.transform = `scale(${ratio})`;
      inner.style.top = `${Math.max(0, (region.clientHeight - inner.scrollHeight * ratio) / 2)}px`;
      if (low < 20 || ratio < 0.9) dense = true;
    }
    canvas.dataset.dense = String(dense);
    for (const diagram of this.diagrams) {
      diagram.fit();
      if (diagram.dense) canvas.dataset.dense = 'true';
    }
    this.placeStepBadges(canvas);
    this.fitted = true;
  }

  /** Lays out text and media items in one row, in source order. Returns whether the text is dense. */
  private fitRow(body: HTMLElement, regions: HTMLElement[], maxFont: number): boolean {
    const items = [...body.children] as HTMLElement[];
    const gap = parseFloat(this.win.getComputedStyle(body).columnGap) || 0;
    const width = body.clientWidth, height = body.clientHeight;
    const free = width - gap * (items.length - 1);
    // One text beside one visual may take a little more than half; three items share equally.
    const maxText = Math.floor(items.length === 2 ? free * 0.52 : free / items.length);
    const inners = regions.map(region => region.firstElementChild as HTMLElement);
    // Icons such as list and heading fold markers don't count as wide blocks.
    const shrinks = inners.map(inner => !inner.querySelector('table, pre, img, canvas, iframe, video, .jss-diagram, .mermaid, .internal-embed'));
    const setColumns = (widths: (number | null)[]): void => {
      body.style.setProperty('grid-template-columns', widths.map(w => w === null ? 'minmax(0, 1fr)' : `${w}px`).join(' '));
    };
    setColumns(items.map(item => regions.includes(item) ? maxText : null));
    // The largest font that fits every text item, so texts in the same row match.
    let font = maxFont;
    inners.forEach((inner, i) => {
      if (shrinks[i]) inner.style.removeProperty('width');
      else inner.style.width = `${maxText}px`;
      inner.style.maxWidth = `${maxText}px`;
      inner.style.removeProperty('transform');
      // Above the usual 34 px, text only grows while none of its lines has to wrap.
      const unwrapped = (): boolean => {
        if (!shrinks[i]) return false;
        inner.style.removeProperty('max-width');
        inner.addClass('jss-measure-line');
        // offsetWidth rounds down: keep a pixel of margin so a line that barely overflows counts as wrapped.
        const fits = inner.offsetWidth + 1 <= maxText;
        inner.removeClass('jss-measure-line');
        inner.style.maxWidth = `${maxText}px`;
        return fits;
      };
      let low = 10, high = maxFont;
      for (let step = 0; step < 10; step++) {
        const size = (low + high) / 2;
        inner.style.fontSize = `${size}px`;
        if (inner.scrollHeight <= height && inner.scrollWidth <= maxText + 1 && (size <= 34 || unwrapped())) low = size;
        else high = size;
      }
      font = Math.min(font, low);
    });
    const textWidths = inners.map((inner, i) => {
      inner.style.fontSize = `${font}px`;
      return shrinks[i] ? Math.min(maxText, inner.offsetWidth + 2) : maxText;
    });
    // Images share the rest; one narrower than its share gives the room back.
    const media = items.filter(item => !regions.includes(item));
    const share = (width - gap * (items.length - 1) - textWidths.reduce((a, b) => a + b, 0)) / media.length;
    const mediaWidths = media.map(cell => {
      const image = cell.matches('.jss-figure-cell') || cell.querySelector('.jss-diagram') ? null : cell.querySelector('img');
      const natural = image?.naturalWidth && image.naturalHeight ? height * image.naturalWidth / image.naturalHeight : Infinity;
      return Math.max(0, Math.floor(Math.min(share, natural)));
    });
    setColumns(items.map(item => regions.includes(item) ? textWidths[regions.indexOf(item)]! : mediaWidths[media.indexOf(item)]!));
    let dense = font < 20;
    inners.forEach((inner, i) => {
      const textWidth = textWidths[i]!;
      inner.style.width = `${textWidth}px`;
      const ratio = Math.min(1, height / Math.max(1, inner.scrollHeight), textWidth / Math.max(1, inner.scrollWidth));
      inner.style.transform = `scale(${ratio})`;
      inner.style.top = `${Math.max(0, (regions[i]!.clientHeight - inner.scrollHeight * ratio) / 2)}px`;
      if (ratio < 0.9) dense = true;
    });
    return dense;
  }
}

type Box = { left: number; top: number; width: number; height: number };

/** The part of an element its image or diagram actually covers, in the units of toBox. */
function visibleBox(element: HTMLElement, toBox: (rect: DOMRect) => Box): Box {
  const box = toBox(element.getBoundingClientRect());
  // A figure has a caption around its image: zoom the whole figure.
  if (element.matches('.jss-figure-cell')) return box;
  const image = element.querySelector('img');
  const svg = image ? null : element.querySelector('svg');
  const visual = image ?? svg;
  const aspect = image?.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight
    : svg?.viewBox.baseVal?.width && svg.viewBox.baseVal.height ? svg.viewBox.baseVal.width / svg.viewBox.baseVal.height : 0;
  if (!visual || !aspect) return box;
  // Images and diagrams keep their shape inside their box (object-fit: contain).
  const own = toBox(visual.getBoundingClientRect());
  if (!own.width || !own.height) return box;
  const width = Math.min(own.width, own.height * aspect), height = width / aspect;
  return { left: own.left + (own.width - width) / 2, top: own.top + (own.height - height) / 2, width, height };
}
