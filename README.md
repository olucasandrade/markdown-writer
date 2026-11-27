# markdown.writer

A markdown writing app built with React, Vite, and Tailwind CSS. Write in Markdown with a live preview, keyboard shortcuts, and image/video paste support. Exports portable Markdown or MDX.

## Features

- Live preview as you write
- Keyboard shortcuts (new draft, export, toggle preview)
- Paste images and videos directly into the editor (stored in IndexedDB)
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

## Build

```bash
npm run build
```

## License

MIT — see [LICENSE](LICENSE).
