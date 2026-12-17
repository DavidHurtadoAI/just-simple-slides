type PdfPrinter = {
  printToPDF(options: { printBackground: boolean; preferCSSPageSize: boolean }): Promise<Uint8Array>;
};
/** The part of Obsidian's Vault the export writes through. */
export type PdfVault = {
  getAbstractFileByPath(path: string): unknown;
  createBinary(path: string, data: ArrayBuffer): Promise<unknown>;
  adapter: { exists(path: string): Promise<boolean> };
};

/** Electron's printer for this window; desktop only. */
export function pdfRuntime(win: Window): { printer: PdfPrinter } | null {
  const host = win as Window & { require?: (id: string) => unknown };
  if (!host.require) return null;
  const electron = host.require('electron') as { remote?: { getCurrentWebContents?: () => PdfPrinter } };
  const printer = electron.remote?.getCurrentWebContents?.();
  return typeof printer?.printToPDF === 'function' ? { printer } : null;
}

function pdfPath(sourcePath: string, index: number): string {
  const stem = sourcePath.replace(/\.md$/i, '');
  return index === 0 ? stem + '.pdf' : stem + ' ' + index + '.pdf';
}

/** Save next to the note through the vault API, never over an existing file. */
export async function saveUniquePdf(sourcePath: string, data: Uint8Array, vault: PdfVault, signal: AbortSignal): Promise<string> {
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  for (let index = 0; ; index++) {
    signal.throwIfAborted();
    const destination = pdfPath(sourcePath, index);
    // A file the vault has not indexed yet still counts as taken.
    if (vault.getAbstractFileByPath(destination) || await vault.adapter.exists(destination)) continue;
    signal.throwIfAborted();
    try {
      await vault.createBinary(destination, buffer);
    } catch (error) {
      // Created by someone else since the check: take the next name.
      const message = (error as { message?: unknown } | null)?.message;
      if (typeof message === 'string' && /already exists/i.test(message)) continue;
      throw error;
    }
    return destination;
  }
}

/** Resolve after the deck is printable, or fail without writing a partial export. */
export async function waitForDeckMedia(
  deckEl: HTMLElement, surfaces: { fit: () => void }[], win: Window, signal: AbortSignal, timeoutMs = 8000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let ready = false;
  for (;;) {
    signal.throwIfAborted();
    const images = [...deckEl.querySelectorAll('img')];
    for (const image of images) {
      if (image.loading === 'lazy') image.loading = 'eager';
      if (image.complete && (image.currentSrc || image.src) && !image.naturalWidth) {
        throw new Error('An image could not be loaded.');
      }
    }
    if (deckEl.querySelector('.jss-diagram-error, .internal-embed:is(.is-unresolved, .mod-empty-attachment)')) {
      throw new Error('A diagram or embed could not be rendered.');
    }
    const settled = deckEl.ownerDocument.fonts.status !== 'loading'
      && images.every(image => image.complete && image.naturalWidth > 0)
      && [...deckEl.querySelectorAll('.jss-diagram')].every(diagram => diagram.querySelector('svg'))
      && [...deckEl.querySelectorAll('.internal-embed')].every(embed =>
        embed.classList.contains('is-loaded') || embed.querySelector('img, svg, canvas, .markdown-rendered'));
    if (settled && ready) {
      for (const surface of surfaces) surface.fit();
      if (deckEl.querySelector('.jss-diagram-error')) throw new Error('A diagram could not be rendered.');
      return;
    }
    ready = settled;
    if (Date.now() >= deadline) throw new Error('Timed out waiting for slide media and fonts.');
    await new Promise<void>(resolve => win.setTimeout(resolve, 40));
  }
}
