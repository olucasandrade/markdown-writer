# markdown.writer

A markdown writing app built with React, Vite, and Tailwind CSS. Write in Markdown with a live preview, keyboard shortcuts, and image/video paste support. Exports portable Markdown or MDX.

## Features

- Live preview as you write
- Keyboard shortcuts (new draft, export, toggle preview)
- Smart bold/italic toggles: pressing the shortcut again removes the formatting
- Paste images and videos directly into the editor (stored in IndexedDB)
- Search and insert GIFs from GIPHY
- Export as Markdown or MDX
- PDF export via jspdf/html2canvas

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

## Build

```bash
npm run build
```

## License

MIT — see [LICENSE](LICENSE).
