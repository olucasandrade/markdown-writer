# markdown.writer

A markdown writing app built with React, Vite, and Tailwind CSS. Write in Markdown with a live preview, keyboard shortcuts, and image/video paste support. Exports portable Markdown or MDX.

## Features

- Live preview as you write
- Keyboard shortcuts (new draft, save/export, toggle preview)
- Smart bold/italic toggles: pressing the shortcut again removes the formatting
- Paste images and videos directly into the editor (stored in IndexedDB)
- Search and insert GIFs from GIPHY
- Export as Markdown or MDX
- PDF export via jspdf/html2canvas
- Blog preview mode: render the draft as MDX in the [olucasandrade.com](https://olucasandrade.com) blog style
- Open a `.md`/`.mdx` file and save edits back to it with ⌘ S (Chromium browsers)

## Tech stack

- React 19 + TypeScript + Vite 7
- Tailwind CSS 3 + shadcn/ui components
- react-markdown with remark-gfm and rehype-raw

## Getting started

```bash
npm install
npm run dev
```

### GIF search (GIPHY)

GIF search uses the [GIPHY API](https://developers.giphy.com/). Create a free API key, then set it in a `.env.local` file (or in your hosting provider's environment variables):

```
VITE_GIPHY_API_KEY=your-key-here
```

Restart the dev server after adding it. Without a key, the app still works — the GIF picker just shows setup instructions.

### Blog preview

Next to Write / Split / Preview there is a **Markdown / Blog** toggle. **Markdown** is the default preview. **Blog** compiles the draft as MDX with the same remark/rehype plugins as the blog (GFM, code titles, math, GitHub alerts, heading anchors, KaTeX, Prism) and renders it with the blog's post layout, typography, Prism theme and Space Grotesk font. Frontmatter (title, date, authors, tags) becomes the post header. The blog styles live in a shadow root, so they never affect the editor.

Post images use root paths such as `/static/images/...`. The gear button next to the toggle sets the **image root** they load from (default `https://olucasandrade.com`). To preview images that only exist locally, point the dev server at the blog's `public` folder:

```bash
BLOG_PUBLIC_DIR=~/olucasandrade/public npm run dev
```

That folder is served at `/blog-public`, which becomes the default image root. `BLOG_PUBLIC_DIR` can also go in `.env.local`.

To edit a post live: **Open a file** in the sidebar, pick the `.mdx`, switch to **Blog**, and press ⌘ S to write your edits back to the file (Chrome, Edge or Arc; other browsers fall back to downloading a copy).

## Build

```bash
npm run build
```

## License

MIT — see [LICENSE](LICENSE).
