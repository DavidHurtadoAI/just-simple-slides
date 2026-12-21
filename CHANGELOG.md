# Changelog

## 0.7.0

**Edit one slide in place.** Double-click the slide background, text or an image to open Obsidian’s native editor inside the slide. Change the text, move an image or reorder a list. Press **Esc**, click outside or select another thumbnail to return to the preview. Your changes save as you type.

![Double-click to edit a slide, rewrite its subtitle, move the diagram above the list and press Esc to see the new layout.](https://raw.githubusercontent.com/DavidHurtadoAI/just-simple-slides/0.7.0/assets/edit-slide.gif)

- **Private notes stay below.** Even Select All in the slide editor leaves every `[!slide]` callout and the other slides untouched.
- **Quick heading edits still work.** Double-click a title or subtitle to edit that heading on its own.
- **Undo works at two levels.** Use Ctrl/Cmd+Z while typing to undo the last change. After you leave the editor, one undo restores the entire slide as it was when you opened it.

The embedded editor uses an internal Obsidian component, tested on desktop in Obsidian 1.16.1. A basic Markdown editor takes over if that component is unavailable. Use **Edit source** to change slide separators or private callout structure.

## 0.6.0

**Text and images in your order.** A slide shows its text and images in the order of the note, so an image written first appears on the left. Two or three items sit in one row, four in a 2 × 2 grid, and more in three columns.

**Sizes follow the text.** When text sits in a row with images, short text grows (up to 48 px, or 40 px under a title) and its column shrinks to fit it, so the images take the room it frees and there is no empty band in the middle. Long text keeps the usual layout.

**The sorter stays put.** Hiding, adding, moving or deleting a slide in Slide sorter no longer scrolls the view back to the top: it stays where you were.

## 0.5.1

**Right-click to switch views.** Right-click any free spot of the slide view to switch between Slide editor and Slide sorter. Thumbnails and section headers keep their own menus.

**Clearer Normalize headings.** The dialog now explains step by step what changes: the presentation title, slide titles, subtitles and other headings, and what stays the same.

## 0.5.0

**Hide slides.** Right-click a slide and choose **Hide slide** (or use the eye button under the slides) to keep it in the note but skip it while presenting and in the PDF. Hidden slides look dimmed in the editor, with a crossed-out eye. Also as a command and `obsidian just-simple-slides:hide`.

**Progress marks.** While presenting, a row of small, quiet marks at the bottom of the screen shows the whole presentation: one per visible slide, with a slightly taller divider where each section begins. Past slides are a little darker and the current slide uses your theme's accent color, so you see where you are and how much is left.

**Esc twice to end.** The first Esc shows a small hint in the lower-right corner; a second Esc within two seconds ends the presentation. If an image is zoomed in, Esc puts it back first. On desktop the player now uses Obsidian's window fullscreen, so Esc no longer leaves fullscreen on its own.

**Calmer highlight.** The highlight zoom animation is twice as slow (0.64 s), smoother to follow.

## 0.4.0

**Highlight: zoom in on an image or diagram.** Open **Highlight** next to Reveal steps and pick an image, figure or diagram; a small zoom icon marks it in the slide preview. While presenting, click or tap it to bring it to the center, large, over the slide with a quick animation, and click again to put it back. Next and Previous include each highlight in the slide's sequence: zoom in, zoom out, continue, also together with reveal steps. A highlight is one invisible `<!-- just-simple-slides:highlight -->` comment. Also as the `highlight` command and `obsidian just-simple-slides:highlight`.

**Smaller titles.** Slide titles go down to 48 px (from 56 px); subtitles stay at 34 px.

**Clearer menus.** Reveal steps and Highlight menus show block names without Markdown symbols like `**`.

## 0.3.2

**Smaller titles.** Slide titles are smaller (56 px instead of 74 px on the 1600 × 900 slide) and subtitles too (34 px instead of 38 px). Titles no longer dominate the slide, and the content gets more room. Applies to the editor, presentation mode and PDF.

## 0.3.1

**Commands for everything.** Every button and menu action is now a command: add, duplicate, delete and move slides, navigate, sections, titles, reveal steps, slide notes, Slide sorter, Edit source, Normalize headings and Export. Assign hotkeys or run them from the palette.

**Obsidian CLI.** On Obsidian 1.12.2 or later, `obsidian just-simple-slides:<action>` lists and edits a presentation without opening it: add, duplicate, delete and move slides, set titles and subtitles, manage sections and reveal steps, open, present and export. See the README.

**PDF export without direct file access.** The PDF is now saved through Obsidian's vault API instead of Node's `fs` module, so the plugin no longer touches the file system outside the vault API. It still never overwrites an existing file.

## 0.3.0

**Reveal steps.** Show one idea at a time, a classic storytelling practice. Choose **Reveal steps → Add step before** any block; in presentation mode each advance fades in the next group and going back hides it. The slide preview shows a numbered badge (1, 2, 3...) on each block, so the order is visible at a glance. Thumbnails, Slide sorter and PDF show the complete slide. A step is one invisible `<!-- just-simple-slides:step -->` comment.

**Sections.** Group slides like PowerPoint and move the story in larger pieces.

- Start a section at the selected slide; the name field proposes **Section 2**, **Section 3**... Starting the first section mid-deck also creates **Section 1** for the opening slides, so every slide belongs to a section.
- Drag a section header to move the whole section with its slides, images and private notes. The header menu renames, moves up/down or removes a section (keeping its slides). Works in the rail and in Slide sorter, with undo.
- Moving, duplicating or deleting single slides keeps sections in place. A section is one invisible `<!-- just-simple-slides:section Name -->` comment at the top of its first slide.

**Editing.**

- Right-click a slide, in the rail or in Slide sorter, for the toolbar actions: add after, duplicate, start or rename a section, move up/down and delete.
- **Edit titles** is now a labeled button and opens a centered dialog with a large field styled like the heading, plus Save, Cancel and Remove.
- In Slide sorter, Ctrl/Cmd + mouse wheel changes the slide size.
- The bottom toolbar stays above Obsidian's floating status bar.

**Documentation.** A visual README with light and dark screenshots, two themes (Iridium and Lanternwood), and animations of reveal steps and of switching light/dark while presenting. The tour presentation is in `demo/`.

## 0.2.11

- Export the current slide deck to a PDF in desktop Obsidian, with one 16:9 page per slide and the current theme, local images and diagrams. Private slide notes stay outside the PDF.
- Save beside the Markdown note, choosing a numbered copy whenever a filename is occupied. Reserve the destination during writing and serialize exports to protect existing files.
- Wait for fonts and media before printing. Failed or missing media stops the export, and temporary print state is cleaned up after success, cancellation or failure.
- Thanks to [@albortino](https://github.com/albortino) for contributing PDF export in [#16](https://github.com/DavidHurtadoAI/just-simple-slides/pull/16).

Validated with 108 tests, lint, TypeScript and packaging checks, CI on Windows and Linux, and real exports in Obsidian 1.15.1. The light and dark PDFs were checked for page size, text, local images, diagrams, private-note exclusion and preservation of existing files and source Markdown.

## 0.2.10

- Move the Add slide button to the bottom toolbar in Slide sorter, immediately before Duplicate slide. The button returns to the thumbnail header in Slide editor.

## 0.2.9

- Edit, add or remove only the slide title and subtitle from Slide editor. Double-click a preview heading or use the compact pencil menu; Enter/Ctrl/Cmd+S confirms, Escape cancels, and the trash button removes the selected heading. No full slide editor or presentation editing controls are added.
- Keep titles and subtitles independent when either is removed, without promoting later body headings. An invisible HTML comment reserves a removed slot. New headings use H2/H3; existing levels, inline Markdown, spacing and Setext underlines are preserved. Each confirmed change is one undo step and synchronizes with the source and thumbnails.
- Protect newer native Markdown edits from stale heading drafts, keep typing/cursor shortcuts local to the field, and support floating windows with owned UI cleanup. Body text, notes, media, optional Pele support and the minimum Obsidian version (1.7.2) are retained. See the README screenshots and validation report.

![A single title field with save, remove and cancel controls](https://raw.githubusercontent.com/DavidHurtadoAI/just-simple-slides/0.2.9/assets/heading-edit-light.png)

More screenshots: [dark mode](https://raw.githubusercontent.com/DavidHurtadoAI/just-simple-slides/0.2.9/assets/heading-edit-dark.png), [subtitle without a title](https://raw.githubusercontent.com/DavidHurtadoAI/just-simple-slides/0.2.9/assets/heading-subtitle-only.png), [floating window](https://raw.githubusercontent.com/DavidHurtadoAI/just-simple-slides/0.2.9/assets/heading-edit-floating.png).

## 0.2.8

- Use Obsidian's own Pele runtime when available, without installing or bundling Pele or increasing the minimum Obsidian version (1.7.2). Fall back to native Markdown rendering when the optional host engine is unavailable. Extract genuine Mermaid fences before rendering with Pele, preserving literal examples, nested fences, comments, private notes, line endings and diagram-internal frontmatter.
- Compose diagrams as visual resources alongside text and existing images. Use the same logical geometry in editor, thumbnails, sorter, player and floating windows, retaining authored direction and matching measured/displayed fonts.
- Follow theme colors with readable chart series, show diagram errors as text without stale SVGs, isolate SVG IDs, and refresh hidden/font-changing surfaces with complete observer cleanup. Keep diagram zoom and network resources disabled.

## 0.2.7

- Prevent a late save from writing the empty buffer of a cleared or closing slide view. Only fully loaded views can save or own document synchronization; native editor unload events no longer propagate their cleared content.
- Wait for in-flight slide saves before flushing the final edits on close. Clear a closing view only after saving succeeds, and never clear a different file loaded during an earlier save.
- Reuse the existing slide tab for the same Markdown file, including restored tabs and tabs in other windows. Serialize repeated invocations so they cannot create duplicates while a tab loads.
- Reduce slide sorter gaps from 22px to 14px on desktop and from 16px to 12px in narrow windows, with matching drag insertion markers.

## 0.2.6

- Add a subtle **2px progress bar** at the bottom of presentation mode. The current slide's position fills the bar smoothly, reaching 100% on the last slide and moving back when navigating to earlier slides. It uses the theme accent at low opacity, stays visible while controls fade, and respects system reduced motion.
- Expose slide progress to screen readers without adding a focus stop or blocking presentation controls. No new settings or changes to the Markdown.

## 0.2.5

- Use a **0.70-second Fade** when changing slides in presentation mode. The incoming slide dissolves over the previous one with the current Obsidian theme. Fade is the only transition and has no settings; the first slide appears immediately and reduced motion follows the system preference.
- Keep navigation responsive during an unfinished fade, discard superseded renders, and clean up outgoing slide components and animations on completion or exit. Both slides stay fitted during fullscreen/window resizing; outgoing links are excluded from interaction and keyboard focus. Editor and sorter previews keep their immediate updates.

## 0.2.4

- Navigate the normal slide editor with **Right/Down** for the next slide and **Left/Up** for the previous slide. Opening the slide view and returning from the sorter focus the preview, ready for arrow navigation. Clicking the preview restores that focus after editing notes.
- Preserve normal arrow-key behavior in private notes, text fields, area selectors, and resizable dividers. Modified shortcuts, thumbnail reordering, grid navigation, and presentation controls keep their existing behavior. Navigation stops at the first/last slide without changing the Markdown.

## 0.2.3

- Fix thumbnails briefly appearing cropped or too small when switching between the slide editor and **Slide sorter**. Reused previews now receive their new scale during the layout change, including while changing thumbnail size or resizing the sidebar.
- Resize the fixed slide canvas without recalculating its text layout. Content, font, and image changes still trigger full fitting; repeated pending requests share one animation frame. Floating views reconnect their resize observers to the window that owns them.

## 0.2.2

- Add **Create slide notes** to the lower panel when the selected slide has no private `[!slide]` areas. The button appends an empty `> [!slide] Slide notes` callout at the end of that slide, with a blank line before the following `---`, and focuses the notes editor so you can start writing immediately.
- Keep existing slide content and other slides unchanged. Creation syncs to the native Markdown editor and other slide tabs, saves normally, and can be undone/redone as one operation. Existing private areas keep their usual selectors; the button does not add duplicates.

## 0.2.1

- Add a **Normalize headings** toolbar button in the editor and slide sorter. This is a **file-wide edit**: applying it rewrites slide heading levels throughout the current Markdown file and saves the original note. Choose a presentation title, initially the file name, to create one independent H1 above the slides. Every slide title becomes H2 and its subtitle H3; later body headings stay below them.
- Preserve slide count, private areas, images, frontmatter, code examples, and selection. The separate presentation title is kept outside previews and the player and survives slide operations. Existing unmarked cover slides keep their meaning.
- Undo/redo normalization as one change. Repeating it makes no changes, and editing the presentation title updates the existing H1 instead of adding another.
- Prevent an older autosave from resetting newer edits or undo in other open slide tabs. Continue accepting genuine external file updates, including when only slide tabs are open.

## 0.2.0

- Add **Slide sorter**, a full-pane grid of slide previews for arranging the whole presentation. Drag cards between rows; an insertion marker shows the destination, and the grid scrolls near its edges. Each move keeps the complete Markdown slide and private areas together and is one undo step.
- Adjust thumbnail size with the **Slide size** slider. The grid follows the available pane width and your Obsidian theme; nearby previews render lazily for large decks.
- Click to select; double-click, press Enter or Escape, or click **Slide editor** to return to editing. Keep the same selection, private notes, panel sizes, and undo history when switching views, including in floating windows.
- Navigate with arrows and Home/End. Hold Ctrl/Cmd with those keys to reorder without dragging. Existing add, duplicate, delete, source navigation, and presentation controls also work from the sorter.

## 0.1.10

- Fix private notes becoming blank or unresponsive after moving the slide view into a floating Obsidian window. Reconnect the notes editor to its new document while preserving unsaved content, selection, and undo history.
- Schedule slide fitting in the destination window after a move, keeping floating previews responsive when resized.

## 0.1.9

- Wait for a restored Markdown tab to finish loading before **Edit source** moves the cursor. This keeps Obsidian's saved cursor from overriding the selected slide after restarting the app.

## 0.1.8

- Add **Edit source** to jump to the selected slide in the existing native Markdown editor, including pop-out windows, without closing the slide tab or creating duplicate note tabs.
- Switch reading view into editing when needed. If the native note was closed, open a new tab at the selected slide. Preserve pending notes and handle native editor offsets for CRLF files.

## 0.1.7

- Open slides from Markdown in a new Obsidian tab, preserving the original editor, selection, and undo history. Close the slide tab using Obsidian's normal controls.
- Remove the full slide source selector and the Markdown toolbar button. The lower panel now edits only private `[!slide]` callout bodies, with an empty state when none exist.
- Use Obsidian's configured text font and size in the private-area editor.
- Synchronize notes, slide operations, and native Markdown edits across open views, including unsaved changes. Keep saving with the native editor while it is open to prevent stale writes when closing a slide tab.

## 0.1.6

- Declare Obsidian 1.7.2 as the minimum version required by the workspace and keyboard-scope APIs.
- Replace all CSS `!important` declarations with scoped selectors and use a compatible scrollbar style.
- Remove redundant non-null assertions from source offset handling.
- Add the official Obsidian ESLint checks and CSS compatibility checks to every build; fail on warnings.
- Build and attest all three installable assets in GitHub Actions, verify their provenance, and publish only `main.js`, `manifest.json`, and `styles.css`.


## 0.1.5

- Add one lower-editor selector per private `[!slide]` callout, beside **full slide source**.
- Treat optional callout titles as selector names and their bodies as free Markdown. Support multiple, unnamed, repeated-name, and empty areas without imposing metadata fields.
- Edit only the selected area's body; preserve its header, other areas, and visible source. Update selectors live when source changes.
- Keep all private areas hidden in previews, thumbnails, and fullscreen; ordinary callouts remain visible.
- Recommend one Notes area for slide type and presenter notes in the README and starter examples.


## 0.1.4

- Use the monitor-with-play icon consistently in the ribbon, slide tabs, toolbar, commands, and file menu.

## 0.1.3

- Drag thumbnails in the left panel to reorder slides, with an insertion marker and edge scrolling.
- Keep the moved slide selected and save its content and private notes in the new Markdown order.
- Undo/redo each drop as a single operation; dropping outside the rail leaves the file unchanged.

## 0.1.2

- Switch the lower editor between Markdown and Slide details, with optional Type and Presenter notes fields.
- Keep details in the private `[!slide]` callout without changing visible slide content.
- Resize the thumbnail sidebar and lower editor by dragging their dividers or using the keyboard. Double-click to reset; sizes and editor mode are remembered.

## 0.1.1

- Optional `[!slide]` callouts for slide type and presenter notes.
- Slide details stay in Markdown and are excluded from previews, thumbnails, and presentations.
- Small English callouts in new presentations, new slides, and the demo. No additional panels or settings.
- Keep keyboard focus and slide undo/redo scoped to the slide editor.

## 0.1.0

- First local development version.
- Ordinary Markdown slides, thumbnails, selected-slide editor, and document-wide undo.
- Automatic title, subtitle, text/image composition, and content fitting.
- Theme-aware fullscreen presentation with keyboard and pointer navigation.
