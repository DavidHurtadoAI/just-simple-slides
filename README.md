# Just Simple Slides

**A minimalist visual editor for Markdown presentations in Obsidian.**

**New in 0.7.0 · [Edit one slide in place](#edit-one-slide-in-place)**

Double-click a slide to edit it in Obsidian. Press **Esc** to see how it looks. Your private notes stay below the slide.

![Double-click a slide, change its subtitle, move the diagram above the list and press Esc. The diagram now appears on the left.](assets/edit-slide.gif)

Your slides inherit the colors, fonts and background of [your Obsidian theme](#light-or-dark-your-theme-decides).

Markdown Slides can put a note on a screen. That alone is not enough to build a serious presentation.

PowerPoint is the best tool for slide design. But for developing the content (writing, structuring ideas and revising the story), working inside slide objects gets in the way.

Markdown is the perfect format for content: plain text, easy to edit, easy to reuse, and yours to keep. What was missing was a visual editor for working with that content as a presentation.

**Just Simple Slides fills that gap.** See the slides, reorder the story, and keep private notes below the preview. Double-click a slide to edit it in place. The full Markdown note stays open in its own tab. Both views share the same ordinary Markdown file. The layout is automatic: [you take care of the story](#you-take-care-of-the-story-the-plugin-takes-care-of-the-layout).

[Download the latest release](https://github.com/DavidHurtadoAI/just-simple-slides/releases/latest) · [Installation](#installation) · [Light or dark](#light-or-dark-your-theme-decides) · [Reveal steps](#reveal-one-idea-at-a-time) · [Zoom](#zoom-in-on-an-image-or-diagram) · [Sections](#sections) · [Slide sorter](#see-the-whole-presentation) · [Edit titles](#edit-titles-and-subtitles) · [Markdown format](#markdown-format) · [Mermaid diagrams](#mermaid-diagrams)

## You take care of the story. The plugin takes care of the layout.

This is the core principle of Just Simple Slides: **the layout is automatic, on purpose.**

When you build a presentation, your time should go to the message: what you want to say, in what order, and how the story unfolds. Not to moving boxes, aligning images or choosing fonts and colors. So there are no layouts to pick and no positions to adjust. You write ordinary Markdown, and the plugin arranges each slide with a simple, clean automatic layout.

That one decision is what makes the rest possible:

- **Reveal one idea at a time.** Because you only think about content, building the story step by step is just a matter of saying which block comes next. [See how](#reveal-one-idea-at-a-time).
- **Zoom in on what you are talking about.** Mark an image or a diagram as highlighted and, while presenting, one click brings it to the center, large. [See how](#zoom-in-on-an-image-or-diagram).
- **Your Obsidian theme is the design.** Because slides have no design of their own, they take the colors, fonts and background of your theme, in light or in dark mode. [See it](#light-or-dark-your-theme-decides).

## Light or dark? Your theme decides

Your slides have no design of their own. They use the colors, fonts and background of your Obsidian theme, in light or in dark mode.

| Light mode | Dark mode |
| --- | --- |
| ![The same slide presented in light mode](assets/present-light.png) | ![The same slide presented in dark mode](assets/present-dark.png) |

Switch Obsidian between light and dark, even in the middle of a talk, and the presentation changes instantly. No more arguing about whether the deck should be light or dark, and no second version of the file: present in light in a bright room and in dark on a stage.

![Live switch while presenting: light, dark, and a different theme, with no reload](assets/theme-switch.gif)

Change the theme and the whole deck follows. Here is the same presentation with two very different themes: Iridium, clean and modern, and Lanternwood, with pixel-style typography and a night palette.

| Iridium | Lanternwood |
| --- | --- |
| ![The slide editor with the Iridium theme](assets/editor-iridium.png) | ![The slide editor with the Lanternwood theme](assets/editor-lanternwood.png) |

## Reveal one idea at a time

Good speakers don't show the whole argument at once. When every point is on screen from the start, the audience reads ahead and stops listening. Showing each idea as you say it keeps attention on your voice, lets one point land before the next, and builds the story step by step. It is a basic storytelling practice, and now it takes one click.

![Presenting a slide whose three ideas appear one after another with a soft fade](assets/reveal.gif)

Select a slide and open **Reveal steps**, next to **Slide preview**. Choose **Add step before** any block: a paragraph, a list, an image or a figure. In the preview, each block that waits for a click shows its step number, so you can see the order at a glance. Thumbnails, Slide sorter and PDF export always show the complete slide.

![The Reveal steps menu, and numbered badges on the blocks of each step in the slide preview](assets/reveal-menu.png)

In presentation mode, each advance reveals the next group with a short fade, and going back hides it. The layout reserves space for the whole slide, so visible content never jumps. Reduced motion reveals the content immediately. When you go back from the next slide, the previous slide opens with every step revealed.

In Markdown, a step is one invisible comment on its own line between blocks. It groups that block and everything after it, up to the next step:

```md
**1. Write.** Put the ideas in an ordinary Markdown note.

<!-- just-simple-slides:step -->

**2. Arrange.** Reorder slides and whole sections until the story flows.
```

For a before-and-after comparison, use two `> [!slide-figure]` callouts with a short title, one image and a short caption each. They share the media grid, so each caption stays with its image when you reveal the second figure.

## Zoom in on an image or diagram

A slide often has text on one side and a picture on the other. When you get to the picture, you want everyone looking at it, at full size.

Select a slide and open **Highlight**, next to **Reveal steps**. Choose an image, a gallery image, a figure or a diagram. In the slide preview, a small zoom icon marks it. While presenting:

- **Click or tap it** and it moves to the center of the screen, large, over the rest of the slide, with a quick, subtle animation. Click again and it goes back to its place.
- **Or just press Next.** The highlight is part of the slide's sequence: Next zooms in, Next again puts it back, then the presentation continues. It works together with reveal steps, in the order of the slide.

Only the blocks you choose zoom, so a click anywhere else still means "next". A highlight is one invisible `<!-- just-simple-slides:highlight -->` comment before the image or diagram.

## Start here

1. Open a Markdown note.
2. Run **Just Simple Slides: Edit as slides**, click the presentation ribbon icon, or right-click the note and choose **Edit as slides**. The first invocation opens a slide tab, keeping your Markdown editor, selection, and undo history in place. Further invocations for that file focus the existing slide tab, including in another window or after restoring the workspace. **Start presentation** reuses it too.
3. Pick a thumbnail on the left. Double-click the slide to [edit it in place](#edit-one-slide-in-place). Select a private `[!slide]` area below the preview to edit its notes. **Edit source** opens the full Markdown note at the selected slide, reusing its tab even in another Obsidian window.
4. Click **Present**, press **F5**, or run **Just Simple Slides: Start presentation**.
5. Press **Esc** to return to the same slide. Close the Just Simple Slides tab with its native **×** or **Ctrl/Cmd+W** when finished; your Markdown tab stays open.

Use **Just Simple Slides: Create presentation** for a new file. New, duplicate, move up/down, and delete controls are beside the thumbnail rail. **Ctrl/Cmd+Z** undoes edits and slide operations, including after selecting another slide; **Ctrl/Cmd+Shift+Z** or **Ctrl+Y** redoes them.

![The slide editor with sections and thumbnails on the left, numbered reveal steps in the preview and private notes below](assets/editor-light.png)

In the normal slide editor, **Right / Down** selects the next slide and **Left / Up** selects the previous one. The preview receives keyboard focus when you open the slide view or return from the sorter. While editing a slide or its notes, arrows move the text cursor. Area selectors and panel dividers keep their own arrow-key controls.

Right-click a thumbnail, here or in Slide sorter, for the same actions as the bottom toolbar: add a slide after it, duplicate, start or rename a section, move up or down, and delete.

Right-click any free spot of the slide view to switch between **Slide editor** and **Slide sorter**.

<img src="assets/slide-menu.png" width="420" alt="Right-click menu on a slide thumbnail with add, duplicate, section, move and delete actions">

Drag a thumbnail above or below another to reorder slides. An accent line marks the drop position, and the rail scrolls near its edges. The moved slide stays selected; the Markdown file updates automatically, including its private notes. A reorder is one undo step. Dropping outside the rail cancels the move.

Drag the divider beside the thumbnails to change their width. Drag the divider above the lower editor to change its height. Double-click a divider to reset it, or focus it and use the arrow keys. Panel sizes and the selected private area are remembered.

## See the whole presentation

Click **Slide sorter** in the toolbar to expand the thumbnails into a grid, like PowerPoint's slide sorter. Use the **Slide size** slider at the bottom, or **Ctrl/Cmd + mouse wheel** over the grid, to fit more slides on screen or make them easier to read. The grid adjusts to the pane width; the thumbnail size is remembered.

Previews rescale as you switch views or change thumbnail size, including in floating windows.

Drag a card before or after another to change the order. The accent line marks the insertion point, including between rows. Hold near the top or bottom edge to scroll through a long presentation. The full slide moves with all its images and private areas, and the Markdown updates immediately. **Ctrl/Cmd+Z** undoes one move; redo works too. Dropping outside the grid or pressing **Esc** during a drag cancels it.

Click a card to select it. Double-click, press **Enter** or **Esc**, or click **Slide editor** to return to that slide's editor. Switching views keeps the selection, private-area editor, panel sizes, and undo history. **Edit source** and **Present** work from the grid too. The sorter also works in floating Obsidian windows.

Use **Left/Right** to select adjacent slides, **Up/Down** to move by a visible grid row, and **Home/End** for the first or last slide. Hold **Ctrl/Cmd** with these keys to move the selected slide instead. Add, duplicate, move, and delete controls remain at the bottom. Nearby previews render as needed so large decks do not render every slide at once.

## Sections

Group slides into sections, like PowerPoint, to see and move the story in larger pieces: opening, idea, results.

![Slide sorter with three sections, each with its own header and slide count](assets/sorter-sections.png)

- Select a slide and click **Start a section at this slide** (the list icon in the bottom toolbar). It proposes a numbered name such as **Section 2**; keep it or type another, then confirm. That slide and the ones after it, up to the next section, belong to the section.
- A header with the name and slide count appears above the section, in the thumbnail rail and in Slide sorter. Click it to select the first slide; double-click to rename.
- **Drag the header** to move the whole section, with every slide, image and private note. The accent line shows where it will land. The header menu (**⋯** or right-click) also offers **Rename**, **Move section up/down** and **Remove section**, which keeps the slides.
- Drag a single slide into another section. Dropped just above a header, it ends the previous section; just below, it starts that section. A section left with no slides disappears, with a notice. **Ctrl/Cmd+Z** undoes any of these steps.

As in PowerPoint, once a presentation has sections, every slide belongs to one. Starting the first section in the middle also creates a default **Section 1** for the opening slides; rename it like any other. The first section can only be removed when it is the last one left. In Markdown, a section is one invisible HTML comment at the top of its first slide:

```md
<!-- just-simple-slides:section Introduction -->

## First slide of the section
```

Other Markdown tools ignore the comment, so the note still reads normally.

<img src="assets/section-menu.png" width="420" alt="Section header menu with rename, move up, move down and remove">

## Edit one slide in place

In **Slide editor**, double-click the slide background, text or an image. Obsidian's editor replaces the preview and shows just this slide, including its headings. Private `[!slide]` callouts stay in the lower panel. Double-clicking a title or subtitle directly still opens the quick heading dialog.

Changes save as you type. Click outside the slide, select a thumbnail or press **Esc** to return to the preview and keep your changes. **Ctrl/Cmd+Z** undoes typing while editing. After leaving the editor, one undo restores the whole session. Use **Edit source** to change slide separators or private callout structure.

The embedded editor uses an internal Obsidian component. On versions where it cannot start, the slide opens in a basic Markdown editor.

## Edit titles and subtitles

Small heading changes stay in **Slide editor**. Double-click the title or subtitle in the preview, or click **Edit titles** beside **Slide preview** and choose **Edit title / Edit subtitle**, or **Add** when that heading is absent. A small dialog opens over the slide, with a large field that looks like the heading you are editing.

![The title dialog over the slide preview, with a large field and Remove, Cancel and Save buttons](assets/edit-title.png)

- **Enter**, **Ctrl/Cmd+S**, or **Save** confirms the change. **Esc**, **Cancel** or a click outside the dialog cancels it. Typing alone does not change the file.
- **Remove** deletes that heading; confirming an empty field does the same. Title and subtitle are independent: removing either leaves the other in its original role and keeps later headings in the body. **Edit titles** lets you add either one again.
- **Ctrl/Cmd+Z** undoes a confirmed edit, addition or removal in one step. Inside the field it undoes typing; cursor keys edit the text and F5 does not start the player.

The field accepts inline Markdown such as `**bold**` and links. Existing heading levels, spacing and Setext underlines are retained; new titles use `##` and new subtitles use `###`. Only the selected heading changes. Body text, media, Mermaid, private notes, frontmatter and the separate presentation title remain outside this editor. Thumbnails and the native Markdown tab update together. Sorter thumbnails and the presentation remain read-only. Headers supplied as raw HTML or by another postprocessor retain their existing appearance; **Edit titles** offers **Edit headings in source** when their source cannot be mapped safely.

To prevent another heading from moving into a removed slot, deletion leaves a small invisible HTML comment, `<!-- just-simple-slides:empty-heading -->`, at that position. Restoring the heading replaces the comment. Keep these comments when editing the source to retain independent missing titles/subtitles; no sidecar or custom file format is involved.

Confirm or cancel before leaving the slide; switching slides/views or closing the tab discards an unconfirmed field. If the source changes while a field is open, saving is refused with a short message and the draft stays available to copy. Cancel and reopen to read the latest source.

## Normalize headings

**This is a file-wide editing command.** Applying it rewrites the heading levels across **every slide in the current Markdown file**, regardless of which slide is selected. It also adds or updates a separate presentation title. The changes are saved to your original note and appear in Obsidian's native Markdown editor.

1. Click **Normalize headings**, the **H** icon in the toolbar, from either the slide editor or the slide sorter.
2. Set **Presentation title**. The dialog proposes the existing presentation title, or the file name when there is none.
3. Click **Normalize headings** in the dialog to apply the changes to the whole file. **Cancel** leaves the file unchanged.

What it does, as the dialog explains:

- The presentation title goes at the top of the note as a level 1 heading (`#`). It is not shown as a slide.
- The first heading of each slide becomes its title (`##`), and the second its subtitle (`###`).
- Other headings move down to level 4 (`####`) or lower.
- Text, images, notes and markers stay as they are. **Ctrl/Cmd+Z** undoes it.

![Normalize headings dialog with the presentation title field and apply button, opened from the slide editor](assets/normalize-headings.png)

The resulting outline uses:

- One independent **H1** for the presentation, outside the slides.
- **H2** for each slide's title, when present.
- **H3** for its subtitle, when present. Independently removed slots stay empty.
- Later body headings use **H4–H6**, keeping their relative depth where Markdown's six levels allow it.

**Ctrl/Cmd+Z undoes the entire operation in one step**; redo works too. Repeating normalization with the same title makes no further changes or extra undo step. Applying a different presentation title updates the existing H1.

Normalization targets top-level slide headings. Private `[!slide]` areas, headings nested in quotes or lists, code examples, HTML blocks, math, comments, images, and frontmatter stay unchanged. The slide count, selected slide, and private-area selection are preserved. Slides without headings get no invented title. Setext headings (underlined with `=` or `-`) are converted to `#` syntax.

The independent title is ordinary Markdown, identified by a small HTML comment so an existing title-only cover is never mistaken for metadata:

```md
<!-- just-simple-slides:title -->
# My presentation

## First slide

### Optional subtitle

Slide content.

---

## Next slide
```

Keep the marker above the presentation heading at the start of the note, after any frontmatter, when editing it in the native source. Blank lines are allowed. The title appears in the Markdown outline and stays outside slide previews and presentation mode. Reordering, adding, duplicating, and deleting slides preserve it. This structure is optional: notes without it keep working unchanged, at any heading levels.

## Markdown format

```md
> [!slide] Notes
> Type: content
>
> Presenter notes: introduce the idea, then pause.

### My slide title

###### Optional subtitle

Some **Markdown** text.

![[image.png]]

---

![[another-image.png]]
```

- A line containing `---` separates slides, outside fenced code or HTML comments. A standard YAML block at the start remains frontmatter.
- The first top-level Markdown heading, at any level, becomes the title. The second becomes the subtitle. Later headings stay in the body. A heading is optional; removed slots retain their position so another heading is never promoted by deletion.
- Text alone uses the available width. Standalone images alone appear large and centered.
- Text and images keep the order of your note: write the image first and it appears on the left. Two or three items sit in one row; four form a 2 × 2 grid, and more use three columns.
- Text in a row with images adapts to its length: short text grows and its column shrinks to fit, so the images take the room it frees and no empty band is left between them.
- Local Obsidian image embeds and standard Markdown images use Obsidian's Markdown renderer. Inline images inside rich blocks stay in their original block.
- Images preserve their complete aspect ratio. Text and long titles shrink to fit the fixed 16:9 slide. Dense content remains visible but can become small; the editor identifies dense slides.
- Lists, tables, code, callouts, math, and other Markdown rendered by Obsidian remain content. Preview task checkboxes are read-only.
- Edits retain the original file's frontmatter and untouched slide content. When the native editor saves, its newline convention applies. There is no sidecar format or conversion.

## Mermaid diagrams

Write a standard Mermaid fence in the slide, alongside ordinary text and existing images:

````md
## Review before publishing

- Keep the explanation in Markdown.

```mermaid
flowchart LR
  Draft --> Review --> Ready
```

![[illustration.png]]
````

Pele is **optional and supplied by Obsidian**. Just Simple Slides does not install, download or bundle Pele and keeps its minimum Obsidian version at **1.7.2**. After Obsidian's public diagram loader resolves, the plugin checks whether the host exposes the required Pele capabilities. If it does, slides use that engine; otherwise the original Markdown goes through Obsidian's usual renderer, without requiring an update or blocking the presentation. Obsidian 1.15 includes Pele; older versions retain their existing diagram behavior and permissions. Syntax support follows the engine supplied by your installed Obsidian. See [Pele's syntax compatibility](https://pele.run/compatibility).

Rendering uses local Obsidian resources and needs no CDN or Internet connection. The host's optional `window.pele` runtime is checked defensively because it is not declared in the public TypeScript API. If that integration point changes, the plugin falls back to native Markdown rendering. This does not change Obsidian's native editor or its own diagram renderer.

With host Pele available, diagrams are visual resources. A title and diagram use the full visual region; text and diagrams share columns. Visuals follow the same order and row or grid rules as images. Images keep their existing rendering. See [the mixed demo](demo/Pele%20diagrams.md) for a flow, sequence, XY chart, multiple diagrams, a literal code example, and a deliberate syntax error. The layout and interaction details below apply to this optional Pele renderer; the native fallback retains Obsidian's own behavior.

Diagram layout uses the slide's logical 1600 × 900 canvas. Thumbnails, floating windows, the editor and the player scale that same layout, preserving the author's direction. Labels use the theme's text font for both measurement and display; font loads and changes trigger measurement again. Colors follow the theme, with contrast-adjusted chart series. Explicit colors written inside a diagram stay the author's choice.

Syntax errors show a message and source position when available, without stopping the rest of the presentation or retaining the previous diagram. Fences and diagram-internal YAML stay inside their slide. Presenter notes remain private, including Mermaid fences inside `[!slide]` callouts. Viewing never rewrites the source.

Zoom is deliberately disabled on slide surfaces, preserving the player's keyboard navigation and read-only controls. Diagram links and diagram-internal images are disabled; ordinary Markdown images and videos keep working. Custom icon and math resolvers are not included. Very large diagrams can still become small: the existing dense-slide indicator helps identify slides to split. Mermaid introduced later by a separate embed or another Markdown postprocessor is handled by that component, rather than intercepted from this slide's source.

## Private slide areas

An optional [Obsidian callout](https://obsidian.md/help/callouts) creates a private editing area:

```md
> [!slide] Notes
> Type: content
>
> Presenter notes: introduce the idea, then pause.

# My slide

This is visible content.

> [!slide] Cues
> Two minutes. Ask the audience a question.
```

We recommend keeping the slide type and presenter notes together in one area, as above. This is a convention: the plugin does not interpret the name, type, or any other field. Write any Markdown you need. The name, body, type, and entire callout are all optional. A slide can have no private areas or as many as you want.

The lower editor contains only private areas: one selector for each `[!slide]` callout in that slide, in source order. A callout's optional name appears only in its selector, apart from the Markdown source. Unnamed areas use **Area 1**, **Area 2**, and so on; repeated names remain separate selectors. Use Left/Right, Home, or End on the selectors to switch areas. The row scrolls when needed.

Private notes use a small plain Markdown editor, so formatting markers such as `**bold**` stay visible. Use **Edit source** to work in Obsidian's native editor with Live Preview.

If the slide has no private areas, click **Create slide notes** in the lower panel. It appends an empty `> [!slide] Slide notes` callout at the end of the selected slide, leaving a blank line before the next `---`. The new **Slide notes** area opens with keyboard focus, ready to write. The same change appears in the original Markdown note and other open slide tabs. **Ctrl/Cmd+Z** undoes creation in one step. The button appears only while that slide has no `[!slide]` callouts; existing areas keep their usual selectors.

Selecting a private area edits only its body, without the quote markers or header. The editor uses Obsidian's configured text font and size. Switching areas leaves the file unchanged; edits appear in the original Markdown tab and save to the same file. Clearing a body keeps the empty callout. Add, rename, or remove areas in the native Markdown editor; selectors update as you type. Put a blank line between separate callouts, following normal Obsidian Markdown.

You can move the slide view into a floating Obsidian window for another monitor. Private areas remain editable there, including after switching slides, resizing the window, or returning from fullscreen.

Every `[!slide]` callout stays out of the preview, thumbnails, and presentation, including folded callouts. Its name never becomes a slide title or a layout instruction. All other callout types remain visible. New slides include one suggested **Notes** area; existing notes work unchanged, and existing callout titles are simply selector names.

![Private Notes and Cues selectors in the lower editor](assets/details.png)

## Export to PDF

In desktop Obsidian, open a slide deck and click **Export**. The PDF is saved beside the Markdown note with one 16:9 page per slide. Each export uses the current slide content and theme. If the filename is taken, the plugin creates a numbered copy. The PDF is written through Obsidian's vault API, like any other file in your vault.

Local images and diagrams must finish rendering before export. If a resource fails or takes too long, Obsidian shows an error and leaves the note and existing PDFs intact. PDF export is available on desktop. On mobile, you can still edit and present slides.

## Presenting

**Right / Down / Space / Enter / Page Down** advances. **Left / Up / Backspace / Page Up** goes back. **Home / End** jumps to the first/last slide. Click an empty part of the slide to advance. Navigation and exit buttons remain available below the slide.

**Esc twice to end.** A single Esc never ends your talk by accident: it shows a small hint in the lower-right corner, and a second Esc within two seconds ends the presentation. If an image is zoomed in, Esc first puts it back. On desktop the Obsidian window goes fullscreen; on mobile the player uses native fullscreen when available, or fills the app.

Slides use a **0.70-second Fade**: the next slide dissolves over the previous one, keeping your Obsidian theme throughout. This is the only transition and has no settings. The first slide appears immediately; the system's reduced-motion preference disables the fade.

Slides with [reveal steps](#reveal-one-idea-at-a-time) show one group per advance before moving on.

A row of quiet **progress marks** along the bottom shows the whole deck: one small gray mark per slide, and a slightly taller divider where each section begins, so you see your progress in the context of the sections. Slides you have passed are a little darker, and the current one uses your theme's accent color, so you can see at a glance where you are and how much is left without it drawing attention.

## Hide a slide

Keep a slide in the note without showing it: a backup slide for questions, an alternative version, or something for another audience. Right-click it and choose **Hide slide**, or use the eye button under the slides. A hidden slide stays in the editor, dimmed and marked with a crossed-out eye, and is skipped while presenting and in the PDF. **Show slide** brings it back. A hidden slide is one invisible `<!-- just-simple-slides:hidden -->` comment.

## Commands and Obsidian CLI

Every button and menu has a command, so you can use the command palette or assign hotkeys: add, duplicate, delete and move slides, go to the next, previous, first or last slide, start, remove or move sections, edit the title or subtitle, reveal steps, highlight, hide or show a slide, create slide notes, Slide sorter, Edit source, Normalize headings and Export. They act on the selected slide of the open presentation.

With the [Obsidian CLI](https://help.obsidian.md/cli) (Obsidian 1.12.2 or later) you can also edit a presentation without opening it. These commands change the Markdown note directly, the same way the buttons do. Slides and sections are numbered from 1. Pass `file=<name>` or `path=<path>`; without them the active note is used.

```bash
obsidian just-simple-slides file="My talk"                        # list slides, sections and steps
obsidian just-simple-slides:add file="My talk" after=2 title="Results"
obsidian just-simple-slides:move file="My talk" slide=5 to=2
obsidian just-simple-slides:section file="My talk" slide=4 name="Demo"
obsidian just-simple-slides:steps file="My talk" slide=3             # numbered blocks of a slide
obsidian just-simple-slides:step file="My talk" slide=3 block=2      # add or remove a reveal step
obsidian just-simple-slides:present file="My talk" slide=1
```

| Command | What it does |
| --- | --- |
| `just-simple-slides` or `:list` | List the slides, with sections and reveal steps |
| `:add` `after=<n>` `title=<text>` | Add a slide (default: at the end) |
| `:duplicate`, `:delete` `slide=<n>` | Duplicate or delete a slide |
| `:move` `slide=<n>` `to=<n>` | Move a slide to a new position |
| `:hide` `slide=<n>` (add `show` to undo) | Hide a slide while presenting and in the PDF |
| `:title`, `:subtitle` `slide=<n>` `text=<text>` or `remove` | Set or remove a title or subtitle |
| `:sections` | List the sections |
| `:section` `slide=<n>` `name=<name>` | Start a section at a slide, or rename it |
| `:rename-section`, `:remove-section`, `:move-section` `section=<n>` | Rename, remove (keeping slides) or move (`to=<n>`) a whole section |
| `:steps`, `:step` `slide=<n>` `block=<n>` | List blocks, or add/remove a reveal step |
| `:highlight` `slide=<n>` `block=<n>` | Turn zoom on click on or off for an image or diagram |
| `:open`, `:present` `slide=<n>` | Open the slides, or start presenting |
| `:export` | Export to PDF (desktop) |

Palette commands can also run from the CLI, for example `obsidian command id=just-simple-slides:next-slide`.

## Your Obsidian theme

Just Simple Slides inherits the background, text colors, accent colors, and fonts of your active Obsidian theme. The editor, thumbnails, slide previews, presentation mode and PDF follow that appearance, in light or dark mode. See [Light or dark? Your theme decides](#light-or-dark-your-theme-decides).

## Installation

Requires **Obsidian 1.7.2 or later**.

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/DavidHurtadoAI/just-simple-slides/releases/latest).
2. Put all three files into `<vault>/.obsidian/plugins/just-simple-slides/`.
3. Reload Obsidian and enable **Just Simple Slides** in **Settings → Community plugins**.

The plugin is published on GitHub and is not yet listed in Obsidian's Community Plugins directory. From 0.1.6, releases contain only the three files Obsidian installs. Each file is built and signed with GitHub artifact attestations; verify a download with `gh attestation verify main.js --repo DavidHurtadoAI/just-simple-slides` (and likewise for the other files).

To try it, copy the `demo/` folder into a vault. `Just Simple Slides - Tour.md` is the presentation used for the screenshots above, with sections, images and reveal steps (its images are in `demo/tour/`). The original example has six slides; `Pele diagrams.md` demonstrates mixed media and Mermaid.

## Minimal by design

The priority today is **editing a Markdown file as a presentation**: seeing the slides, shaping the content, arranging their order, and keeping private notes nearby.

Presentation mode currently has one restrained transition: **Fade**. Future improvements to animations and transitions will follow the same minimalist approach: a small set of useful controls, sensible defaults, and your content at the center.

## Development

`npm run check` runs the official Obsidian ESLint rules, CSS checks for Chromium 114 and `!important`, unit tests, strict TypeScript, and release packaging. Warnings fail the check. Version tags trigger the build, provenance attestation, and publication workflow.

```sh
npm ci
npm run check
node scripts/install.mjs /path/to/vault
```

Uses the [Obsidian TextFileView API](https://github.com/obsidianmd/obsidian-api) for file lifecycle, CodeMirror for private callout bodies, and [Obsidian's Markdown renderer and component lifecycle](https://docs.obsidian.md/plugins/guides/lifecycle-management) for previews. While the native Markdown editor is open, it owns saving and receives minimal text replacements that preserve its undo history. All open slide tabs share the current content. The same measured layout renders the main preview, visible thumbnails, and player. Thumbnails render lazily. No web service, telemetry, presentation framework, or runtime download is required.

Heading normalization uses the bundled [Lezer Markdown parser](https://github.com/lezer-parser/markdown) to identify headings without rewriting nested content. Its license and those of its bundled dependencies are included in `main.js` and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The public Obsidian API does not provide an embeddable native editor restricted to a document fragment. The private-area editor uses the same CodeMirror engine and Obsidian typography; full native Live Preview, autocomplete, and Markdown editing remain available in the original note tab. Export and a separate presenter window are outside this version. Arbitrary third-party interactive embeds may impose their own layout or focus behavior.

See [VALIDATION.md](VALIDATION.md) for the local test results and platform coverage.
