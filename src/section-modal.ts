import { Modal, Setting, type App, type TextComponent } from 'obsidian';

/** One text field for a section name. An empty name is allowed. */
export class SectionModal extends Modal {
  private previousFocus: HTMLElement | null;
  constructor(app: App, private ownerDocument: Document, private heading: string, private action: string,
    private name: string, private apply: (name: string) => void) {
    super(app);
    this.previousFocus = ownerDocument.activeElement as HTMLElement | null;
  }

  onOpen(): void {
    // Keep the modal in the window that owns the slides view (pop-outs included).
    if (this.containerEl.ownerDocument !== this.ownerDocument) this.ownerDocument.body.append(this.containerEl);
    this.setTitle(this.heading);
    let input: TextComponent | undefined;
    const submit = () => {
      this.close();
      this.apply(this.name.trim());
    };
    new Setting(this.contentEl).setName('Section name').addText(text => {
      input = text;
      text.setValue(this.name).setPlaceholder('Section name').onChange(value => { this.name = value; });
      text.inputEl.setAttribute('aria-label', 'Section name');
      text.inputEl.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); submit(); }
      });
    });
    new Setting(this.contentEl)
      .addButton(cancel => cancel.setButtonText('Cancel').onClick(() => this.close()))
      .addButton(apply => apply.setButtonText(this.action).setCta().onClick(submit));
    input?.inputEl.focus();
    input?.inputEl.select();
  }

  close(): void {
    super.close();
    if (this.previousFocus?.isConnected) this.previousFocus.focus({ preventScroll: true });
  }

  onClose(): void { this.contentEl.empty(); }
}
