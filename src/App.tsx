import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import {
  ArrowSquareOut,
  CaretDown,
  Check,
  Code,
  CodeBlock,
  DotsThree,
  DownloadSimple,
  FileMd,
  FilePdf,
  FileZip,
  FolderOpen,
  GearSix,
  Gif,
  Image,
  Keyboard,
  Link,
  ListBullets,
  ListChecks,
  ListNumbers,
  MagnifyingGlass,
  Minus,
  Moon,
  Paperclip,
  Plus,
  Quotes,
  SidebarSimple,
  Sun,
  TextB,
  TextHOne,
  TextHThree,
  TextHTwo,
  TextItalic,
  TextStrikethrough,
  Trash,
  VideoCamera,
  X,
} from '@phosphor-icons/react'

const STORAGE_KEY = 'inkwell.drafts.v1'
const THEME_KEY = 'inkwell.theme'
const PREVIEW_STYLE_KEY = 'inkwell.previewStyle'
const BLOG_ASSET_BASE_KEY = 'inkwell.blogAssetBase'

// The Blog preview (MDX compiler, Prism, blog styles) loads only when it is first used.
const BlogPreview = lazy(() => import('./blog-preview/BlogPreview'))
// Root that /static/... image paths resolve against in the Blog preview. `npm run dev` with
// BLOG_PUBLIC_DIR set serves that folder at /blog-public; otherwise use the published site.
const DEFAULT_BLOG_ASSET_BASE = (import.meta.env.VITE_BLOG_ASSET_BASE as string | undefined) || 'https://olucasandrade.com'

type Draft = { id: string; title: string; content: string; updatedAt: number; assetPaths?: string[] }
type StoredAsset = { path: string; name: string; type: string; blob: Blob }
type GifResult = { id: string; title: string; images: { fixed_height_small: { url: string }; downsized: { url: string } } }
type ViewMode = 'write' | 'split' | 'preview'
type PreviewStyle = 'markdown' | 'blog'
type SaveState = 'saved' | 'saving' | 'error'
// File System Access API (Chromium). Lets "Open a file" write edits back to the same file.
type WritableFileHandle = { name: string; getFile: () => Promise<File>; createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }> }
type FilePickerWindow = Window & { showOpenFilePicker?: (options?: object) => Promise<WritableFileHandle[]> }

const GIPHY_API_KEY = import.meta.env.VITE_GIPHY_API_KEY as string | undefined

const welcomeContent = `# A quieter place to write

Good writing tools should stay out of the way. This space keeps your words, the published result, and nothing else competing for attention.

## Everything you need

Write in **Markdown**, keep an eye on the live preview, and use shortcuts for the details. Paste an image or video directly into the editor when your story needs it.

> The interface is quiet. Your draft is always saved in this browser.

### A small checklist

- Write without switching contexts
- Paste media where it belongs
- Export portable Markdown or MDX

Start a new draft when you are ready.`

const shortcuts = [
  ['New draft', '⌥ ⌘ N'], ['Save to file or export Markdown', '⌘ S'], ['Toggle preview', '⌘ P'],
  ['Bold', '⌘ B'], ['Italic', '⌘ I'], ['Insert link', '⌥ ⌘ L'],
  ['Heading 1, 2, or 3', '⌥ ⌘ 1 / 2 / 3'], ['Inline code', '⌘ E'], ['Code block', '⌥ ⌘ C'],
  ['Bulleted list', '⇧ ⌘ U'], ['Numbered list', '⇧ ⌘ O'], ['Task list', '⌥ ⌘ T'],
  ['Strikethrough', '⇧ ⌘ X'], ['Quote', '⇧ ⌘ .'], ['Divider', '⇧ ⌘ H'],
  ['Show shortcuts', '⌘ /'],
]

const makeDraft = (): Draft => ({
  id: crypto.randomUUID(), title: 'Untitled draft', content: '# Untitled draft\n\nStart writing here.', updatedAt: Date.now(),
})

const initialDrafts = (): Draft[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Draft[]
      if (Array.isArray(parsed) && parsed.length) return parsed
    }
  } catch {
    // A fresh draft is a safe fallback when browser storage is unavailable.
  }
  return [{ id: crypto.randomUUID(), title: 'A quieter place to write', content: welcomeContent, updatedAt: Date.now() }]
}

const formatDate = (timestamp: number) => {
  const date = new Date(timestamp)
  if (date.toDateString() === new Date().toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

const openAssetDB = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('markdown-writer-assets', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('assets', { keyPath: 'path' })
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

const saveAsset = async (asset: StoredAsset) => {
  const db = await openAssetDB()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('assets', 'readwrite')
    transaction.objectStore('assets').put(asset)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  db.close()
}

const loadAssets = async (): Promise<StoredAsset[]> => {
  const db = await openAssetDB()
  const assets = await new Promise<StoredAsset[]>((resolve, reject) => {
    const request = db.transaction('assets', 'readonly').objectStore('assets').getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  db.close()
  return assets
}

const fileSlug = (title: string) => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'

const WriterMark = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M3.5 16.5v-10l4.25 5 4.25-5v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter" />
    <path d="M16.5 6.5v10m-3-3 3 3 3-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>
)

const Markdown = memo(({ content, assetUrls }: { content: string; assetUrls: Record<string, string> }) => (
  <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    rehypePlugins={[rehypeRaw]}
    components={{
      img: ({ node: _node, src, ...props }) => <img {...props} src={typeof src === 'string' && assetUrls[src] ? assetUrls[src] : src} />,
      video: ({ node: _node, src, ...props }) => <video {...props} src={typeof src === 'string' && assetUrls[src] ? assetUrls[src] : src} />,
    }}
  >{content}</ReactMarkdown>
))

export default function App() {
  const [drafts, setDrafts] = useState<Draft[]>(initialDrafts)
  const [activeId, setActiveId] = useState(() => drafts[0].id)
  const [query, setQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('split')
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [gifOpen, setGifOpen] = useState(false)
  const [gifQuery, setGifQuery] = useState('')
  const [gifResults, setGifResults] = useState<GifResult[]>([])
  const [gifLoading, setGifLoading] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [toast, setToast] = useState('')
  const [dark, setDark] = useState(() => localStorage.getItem(THEME_KEY) !== 'light')
  const [assets, setAssets] = useState<StoredAsset[]>([])
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({})
  const [previewStyle, setPreviewStyle] = useState<PreviewStyle>(() => localStorage.getItem(PREVIEW_STYLE_KEY) === 'blog' ? 'blog' : 'markdown')
  const [blogAssetBase, setBlogAssetBase] = useState(() => localStorage.getItem(BLOG_ASSET_BASE_KEY) ?? DEFAULT_BLOG_ASSET_BASE)
  const [previewSettingsOpen, setPreviewSettingsOpen] = useState(false)
  const fileHandles = useRef(new Map<string, WritableFileHandle>())
  const [previewContent, setPreviewContent] = useState(() => (drafts.find((draft) => draft.id === activeId) ?? drafts[0]).content)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLElement>(null)
  const pdfRef = useRef<HTMLDivElement>(null)
  const syncingScroll = useRef(false)
  const mediaInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const activeDraft = drafts.find((draft) => draft.id === activeId) ?? drafts[0]
  const words = useMemo(() => activeDraft.content.trim() ? activeDraft.content.trim().split(/\s+/).length : 0, [activeDraft.content])
  const readingMinutes = Math.max(1, Math.ceil(words / 220))
  const filteredDrafts = useMemo(() => drafts
    .filter((draft) => `${draft.title} ${draft.content}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.updatedAt - a.updatedAt), [drafts, query])

  const notify = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2800)
  }, [])

  useEffect(() => {
    let active = true
    loadAssets().then((stored) => {
      if (!active) return
      setAssets(stored)
      setAssetUrls(Object.fromEntries(stored.map((asset) => [asset.path, URL.createObjectURL(asset.blob)])))
    }).catch(() => notify('Media storage is unavailable in this browser'))
    return () => { active = false }
  }, [notify])

  useEffect(() => () => {
    Object.values(assetUrls).forEach((url) => URL.revokeObjectURL(url))
  }, [assetUrls])

  useEffect(() => {
    for (const root of [previewRef.current, pdfRef.current]) {
      root?.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img, video').forEach((element) => {
        const path = element.getAttribute('src')
        if (path && assetUrls[path]) element.src = assetUrls[path]
      })
    }
  }, [previewContent, assetUrls, viewMode])

  useEffect(() => {
    // Re-parsing the whole document blocks the main thread, so the preview
    // trails the editor briefly instead of re-rendering on every keystroke.
    const timer = setTimeout(() => setPreviewContent(activeDraft.content), 250)
    return () => clearTimeout(timer)
  }, [activeDraft.content])

  useEffect(() => {
    setSaveState('saving')
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts))
        setSaveState('saved')
      } catch {
        setSaveState('error')
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [drafts])

  useEffect(() => {
    localStorage.setItem(PREVIEW_STYLE_KEY, previewStyle)
    localStorage.setItem(BLOG_ASSET_BASE_KEY, blogAssetBase)
  }, [previewStyle, blogAssetBase])

  const resolveBlogAsset = useCallback((src: string) => {
    if (assetUrls[src]) return assetUrls[src]
    if (src.startsWith('/') && !src.startsWith('//') && blogAssetBase.trim()) return `${blogAssetBase.trim().replace(/\/+$/, '')}${src}`
    return src
  }, [assetUrls, blogAssetBase])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    if (!gifOpen || !GIPHY_API_KEY) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setGifLoading(true)
      try {
        const query = gifQuery.trim()
        const endpoint = query
          ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(query)}&limit=24&rating=pg`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=24&rating=pg`
        const response = await fetch(endpoint, { signal: controller.signal })
        if (!response.ok) throw new Error(`GIPHY responded ${response.status}`)
        const data = await response.json() as { data?: GifResult[] }
        setGifResults(data.data ?? [])
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setGifResults([])
          notify('GIF search failed. Please try again.')
        }
      } finally {
        setGifLoading(false)
      }
    }, gifQuery.trim() ? 400 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [gifOpen, gifQuery, notify])

  const updateActive = useCallback((patch: Partial<Draft>) => {
    setDrafts((current) => current.map((draft) => draft.id === activeId ? { ...draft, ...patch, updatedAt: Date.now() } : draft))
  }, [activeId])

  const newDraft = useCallback(() => {
    const draft = makeDraft()
    setDrafts((current) => [draft, ...current])
    setActiveId(draft.id)
    setViewMode('split')
    setSidebarOpen(false)
    requestAnimationFrame(() => editorRef.current?.focus())
  }, [])

  const deleteDraft = () => {
    const remaining = drafts.filter((draft) => draft.id !== activeId)
    if (!remaining.length) {
      const draft = makeDraft()
      setDrafts([draft])
      setActiveId(draft.id)
    } else {
      setDrafts(remaining)
      setActiveId(remaining[0].id)
    }
    setDeleteOpen(false)
    notify('Draft deleted')
  }

  const insertText = useCallback((before: string, after = '', fallback = '') => {
    const editor = editorRef.current
    if (!editor) return
    const start = editor.selectionStart
    const end = editor.selectionEnd
    const selected = activeDraft.content.slice(start, end) || fallback
    const next = activeDraft.content.slice(0, start) + before + selected + after + activeDraft.content.slice(end)
    updateActive({ content: next })
    requestAnimationFrame(() => {
      editor.focus()
      editor.setSelectionRange(start + before.length, start + before.length + selected.length)
    })
  }, [activeDraft.content, updateActive])

  const toggleInline = useCallback((marker: string, fallback: string) => {
    const editor = editorRef.current
    if (!editor) return
    const start = editor.selectionStart
    const end = editor.selectionEnd
    const content = activeDraft.content
    const before = content.slice(0, start)
    const after = content.slice(end)
    const selected = content.slice(start, end)

    if (selected.length > marker.length * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
      const inner = selected.slice(marker.length, -marker.length)
      updateActive({ content: before + inner + after })
      requestAnimationFrame(() => {
        editor.focus()
        editor.setSelectionRange(start, start + inner.length)
      })
      return
    }
    if (before.endsWith(marker) && after.startsWith(marker)) {
      updateActive({ content: before.slice(0, -marker.length) + selected + after.slice(marker.length) })
      requestAnimationFrame(() => {
        editor.focus()
        editor.setSelectionRange(start - marker.length, end - marker.length)
      })
      return
    }
    // Markers must hug non-whitespace text or CommonMark leaves them literal.
    const lead = /^\s*/.exec(selected)?.[0] ?? ''
    const trail = /\s*$/.exec(selected)?.[0] ?? ''
    const core = selected.slice(lead.length, selected.length - trail.length) || fallback
    const insertion = `${lead}${marker}${core}${marker}${trail}`
    updateActive({ content: before + insertion + after })
    requestAnimationFrame(() => {
      editor.focus()
      const selectionStart = start + lead.length + marker.length
      editor.setSelectionRange(selectionStart, selectionStart + core.length)
    })
  }, [activeDraft.content, updateActive])

  const transformLines = useCallback((transform: (lines: string[]) => string[]) => {
    const editor = editorRef.current
    if (!editor) return
    const content = activeDraft.content
    const start = content.lastIndexOf('\n', Math.max(0, editor.selectionStart - 1)) + 1
    const selectionEnd = editor.selectionEnd
    const nextBreak = content.indexOf('\n', selectionEnd)
    const end = nextBreak === -1 ? content.length : nextBreak
    const lines = content.slice(start, end).split('\n')
    const replacement = transform(lines).join('\n')
    updateActive({ content: content.slice(0, start) + replacement + content.slice(end) })
    requestAnimationFrame(() => {
      editor.focus()
      editor.setSelectionRange(start, start + replacement.length)
    })
  }, [activeDraft.content, updateActive])

  const formatHeading = useCallback((level: number) => {
    transformLines((lines) => lines.map((line) => `${'#'.repeat(level)} ${line.replace(/^#{1,6}\s+/, '')}`))
  }, [transformLines])

  const formatList = useCallback((kind: 'bullet' | 'numbered' | 'task') => {
    transformLines((lines) => lines.map((line, index) => {
      const clean = line.replace(/^([-+*]|\d+\.)\s+(\[[ xX]\]\s+)?/, '')
      if (kind === 'numbered') return `${index + 1}. ${clean}`
      if (kind === 'task') return `- [ ] ${clean}`
      return `- ${clean}`
    }))
  }, [transformLines])

  const insertAtCursor = useCallback((text: string) => {
    const editor = editorRef.current
    const position = editor?.selectionStart ?? activeDraft.content.length
    updateActive({ content: activeDraft.content.slice(0, position) + text + activeDraft.content.slice(position) })
  }, [activeDraft.content, updateActive])

  const insertGif = useCallback((gif: GifResult) => {
    const alt = (gif.title || 'GIF').replace(/[[\]()]/g, '')
    insertAtCursor(`\n\n![${alt}](${gif.images.downsized.url})\n\n`)
    setGifOpen(false)
    setGifQuery('')
    notify('GIF added to your draft')
  }, [insertAtCursor, notify])

  const handleEditorKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return
    const editor = event.currentTarget
    const cursor = editor.selectionStart
    const lineStart = activeDraft.content.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1
    const lineEnd = activeDraft.content.indexOf('\n', cursor)
    const line = activeDraft.content.slice(lineStart, lineEnd === -1 ? activeDraft.content.length : lineEnd)
    const match = line.match(/^(\s*)([-+*]|(\d+)\.)\s+(\[[ xX]\]\s+)?(.*)$/)
    if (!match) return
    event.preventDefault()
    const [, indent, marker, number, task, text] = match
    if (!text.trim()) {
      updateActive({ content: activeDraft.content.slice(0, lineStart) + indent + activeDraft.content.slice(lineStart + line.length) })
      requestAnimationFrame(() => editor.setSelectionRange(lineStart + indent.length, lineStart + indent.length))
      return
    }
    const nextMarker = number ? `${Number(number) + 1}.` : marker
    const insertion = `\n${indent}${nextMarker} ${task ? '[ ] ' : ''}`
    updateActive({ content: activeDraft.content.slice(0, cursor) + insertion + activeDraft.content.slice(cursor) })
    requestAnimationFrame(() => editor.setSelectionRange(cursor + insertion.length, cursor + insertion.length))
  }

  const addMedia = useCallback(async (files: FileList | File[]) => {
    const media = Array.from(files).filter((file) => file.type.startsWith('image/') || file.type.startsWith('video/'))
    if (!media.length) { notify('Choose an image or video file'); return }
    try {
      const usedPaths = new Set(assets.map((asset) => asset.path))
      const added: StoredAsset[] = []
      const markup: string[] = []
      for (const file of media) {
        const extension = file.name.includes('.') ? `.${file.name.split('.').pop()?.toLowerCase()}` : ''
        const base = fileSlug(file.name.replace(/\.[^.]+$/, ''))
        const folder = file.type.startsWith('image/') ? 'images' : 'videos'
        let path = `/static/${folder}/posts/${base}${extension}`
        let suffix = 2
        while (usedPaths.has(path)) path = `/static/${folder}/posts/${base}-${suffix++}${extension}`
        usedPaths.add(path)
        const asset = { path, name: file.name, type: file.type, blob: file as Blob }
        await saveAsset(asset)
        added.push(asset)
        const alt = file.name.replace(/[\[\]\(\)]/g, '')
        markup.push(file.type.startsWith('image/') ? `\n\n![${alt}](${path})\n\n` : `\n\n<video controls src="${path}" title="${alt}"></video>\n\n`)
      }
      setAssets((current) => [...current, ...added])
      setAssetUrls((current) => ({ ...current, ...Object.fromEntries(added.map((asset) => [asset.path, URL.createObjectURL(asset.blob)])) }))
      insertAtCursor(markup.join(''))
      updateActive({ assetPaths: [...new Set([...(activeDraft.assetPaths ?? []), ...added.map((asset) => asset.path)])] })
      notify(`${added.length} ${added.length === 1 ? 'file' : 'files'} saved. Export a website bundle to get the media.`)
    } catch {
      notify('That file could not be added. Please try again.')
    }
  }, [activeDraft.assetPaths, assets, insertAtCursor, notify, updateActive])

  const exportDraft = useCallback((extension: 'md' | 'mdx') => {
    const blob = new Blob([activeDraft.content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${fileSlug(activeDraft.title)}.${extension}`
    anchor.click()
    URL.revokeObjectURL(url)
    setExportOpen(false)
    notify(`Exported ${anchor.download}`)
  }, [activeDraft, notify])

  const exportBundle = async () => {
    setExportOpen(false)
    notify('Preparing your website bundle...')
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const slug = fileSlug(activeDraft.title)
      zip.file(`${slug}.md`, activeDraft.content)
      const draftAssets = assets.filter((asset) => activeDraft.assetPaths?.includes(asset.path))
      draftAssets.forEach((asset) => zip.file(asset.path.slice(1), asset.blob))
      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${slug}-website.zip`
      anchor.click()
      URL.revokeObjectURL(url)
      notify(`Website bundle exported with ${draftAssets.length} media ${draftAssets.length === 1 ? 'file' : 'files'}`)
    } catch {
      notify('Website bundle export failed. Please try again.')
    }
  }

  const exportPdf = async () => {
    if (!pdfRef.current || exportingPdf) return
    setExportOpen(false)
    setExportingPdf(true)
    notify('Preparing your PDF...')
    try {
      await document.fonts.ready
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
      const canvas = await html2canvas(pdfRef.current, { scale: 2, useCORS: true, backgroundColor: '#fdfdfc', logging: false })
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
      const margin = 12
      const width = 210 - margin * 2
      const pageHeight = 297 - margin * 2
      const sliceHeight = canvas.width * pageHeight / width
      let page = 0
      for (let offset = 0; offset < canvas.height; offset += sliceHeight) {
        const currentHeight = Math.min(sliceHeight, canvas.height - offset)
        const pageCanvas = document.createElement('canvas')
        pageCanvas.width = canvas.width
        pageCanvas.height = Math.ceil(currentHeight)
        const context = pageCanvas.getContext('2d')
        if (!context) throw new Error('Canvas unavailable')
        context.fillStyle = '#fdfdfc'
        context.fillRect(0, 0, pageCanvas.width, pageCanvas.height)
        context.drawImage(canvas, 0, offset, canvas.width, currentHeight, 0, 0, canvas.width, currentHeight)
        if (page > 0) pdf.addPage()
        pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.94), 'JPEG', margin, margin, width, currentHeight * width / canvas.width)
        page += 1
      }
      pdf.save(`${fileSlug(activeDraft.title)}.pdf`)
      notify('PDF exported')
    } catch {
      notify('PDF export failed. Please try again.')
    } finally {
      setExportingPdf(false)
    }
  }

  const importFile = async (file?: File, handle?: WritableFileHandle) => {
    if (!file) return
    try {
      const content = await file.text()
      const title = file.name.replace(/\.(md|mdx|markdown|txt)$/i, '').replace(/[-_]+/g, ' ')
      const draft: Draft = { id: crypto.randomUUID(), title, content, updatedAt: Date.now() }
      if (handle) fileHandles.current.set(draft.id, handle)
      setDrafts((current) => [draft, ...current])
      setActiveId(draft.id)
      notify(handle ? `Opened ${file.name}. ⌘ S saves back to it.` : `Opened ${file.name}`)
    } catch {
      notify('That document could not be opened')
    }
  }

  const openFile = async () => {
    const picker = (window as FilePickerWindow).showOpenFilePicker
    if (!picker) { fileInputRef.current?.click(); return }
    try {
      const [handle] = await picker({ types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.mdx', '.markdown'], 'text/plain': ['.txt'] } }] })
      await importFile(await handle.getFile(), handle)
    } catch (error) {
      if ((error as Error).name !== 'AbortError') notify('That document could not be opened')
    }
  }

  const saveDraft = useCallback(async () => {
    const handle = fileHandles.current.get(activeDraft.id)
    if (!handle) { exportDraft('md'); return }
    try {
      const writable = await handle.createWritable()
      await writable.write(activeDraft.content)
      await writable.close()
      notify(`Saved ${handle.name}`)
    } catch {
      notify(`Could not save ${handle.name}. Use Export instead.`)
    }
  }, [activeDraft, exportDraft, notify])

  const syncScroll = (source: 'editor' | 'preview') => {
    if (viewMode !== 'split' || syncingScroll.current || !editorRef.current || !previewRef.current) return
    const from = source === 'editor' ? editorRef.current : previewRef.current
    const to = source === 'editor' ? previewRef.current : editorRef.current
    const available = from.scrollHeight - from.clientHeight
    const ratio = available > 0 ? from.scrollTop / available : 0
    syncingScroll.current = true
    to.scrollTop = ratio * (to.scrollHeight - to.clientHeight)
    requestAnimationFrame(() => { syncingScroll.current = false })
  }

  const editorGesture = useRef(false)
  const previewGesture = useRef(false)
  const editorDragging = useRef(false)
  const previewDragging = useRef(false)
  const editorInputAt = useRef(0)
  const markGesture = (pane: 'editor' | 'preview') => {
    if (pane === 'editor') editorGesture.current = true
    else previewGesture.current = true
  }
  const userScrolled = (pane: 'editor' | 'preview') => {
    if (pane === 'editor' && performance.now() - editorInputAt.current < 150) return false
    const gesture = pane === 'editor' ? editorGesture : previewGesture
    const dragging = pane === 'editor' ? editorDragging : previewDragging
    if (dragging.current) return true
    if (gesture.current) { gesture.current = false; return true }
    return false
  }

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.target instanceof HTMLElement && event.target.closest('.gif-modal')) return
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (mod && event.shiftKey && key === 'u') { event.preventDefault(); formatList('bullet') }
      else if (mod && event.shiftKey && key === 'o') { event.preventDefault(); formatList('numbered') }
      else if (mod && event.altKey && key === 't') { event.preventDefault(); formatList('task') }
      else if (mod && event.shiftKey && key === 'x') { event.preventDefault(); toggleInline('~~', 'strikethrough') }
      else if (mod && event.shiftKey && (key === '.' || event.code === 'Period')) { event.preventDefault(); transformLines((lines) => lines.map((line) => `> ${line.replace(/^>\s?/, '')}`)) }
      else if (mod && event.shiftKey && key === 'h') { event.preventDefault(); insertAtCursor('\n\n---\n\n') }
      else if (mod && event.altKey && key === 'c') { event.preventDefault(); insertText('\n```\n', '\n```\n', 'code') }
      else if (mod && key === 'b') { event.preventDefault(); toggleInline('**', 'bold text') }
      else if (mod && key === 'i') { event.preventDefault(); toggleInline('_', 'italic text') }
      else if (mod && event.altKey && key === 'l') { event.preventDefault(); insertText('[', '](https://)', 'link text') }
      else if (mod && key === 'e') { event.preventDefault(); toggleInline('`', 'code') }
      else if (mod && event.altKey && ['1', '2', '3'].includes(key)) { event.preventDefault(); formatHeading(Number(key)) }
      else if (mod && key === 's') { event.preventDefault(); void saveDraft() }
      else if (mod && event.altKey && key === 'n') { event.preventDefault(); newDraft() }
      else if (mod && key === 'p') { event.preventDefault(); setViewMode((current) => current === 'write' ? 'split' : 'write') }
      else if (mod && key === '/') { event.preventDefault(); setShortcutsOpen(true) }
      else if (event.key === 'Escape') { setShortcutsOpen(false); setDeleteOpen(false); setExportOpen(false); setMoreOpen(false); setSidebarOpen(false); setGifOpen(false); setPreviewSettingsOpen(false) }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [formatHeading, formatList, insertAtCursor, insertText, newDraft, saveDraft, toggleInline, transformLines])

  const runMoreAction = (action: () => void) => { action(); setMoreOpen(false) }

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close drafts" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><WriterMark /></div>
          <span className="brand-name">markdown.writer</span>
          <button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><X size={18} /></button>
        </div>
        <button className="new-draft-button" onClick={newDraft}><Plus size={17} weight="bold" />New draft<kbd>⌥ ⌘ N</kbd></button>
        <div className="search-box">
          <MagnifyingGlass size={15} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a draft" aria-label="Find a draft" />
          {query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={13} /></button>}
        </div>
        <div className="library-label"><span>Your drafts</span><span>{drafts.length}</span></div>
        <nav className="draft-list" aria-label="Drafts">
          {filteredDrafts.map((draft) => (
            <button key={draft.id} className={`draft-item ${draft.id === activeId ? 'active' : ''}`} onClick={() => { setActiveId(draft.id); setSidebarOpen(false) }}>
              <FileMd size={18} weight={draft.id === activeId ? 'fill' : 'regular'} />
              <span className="draft-copy"><span className="draft-title">{draft.title || 'Untitled draft'}</span><span className="draft-date">{formatDate(draft.updatedAt)}</span></span>
            </button>
          ))}
          {!filteredDrafts.length && <div className="empty-search">No drafts match “{query}”.</div>}
        </nav>
        <div className="sidebar-footer">
          <button className="footer-action" onClick={() => void openFile()}><FolderOpen size={17} />Open a file</button>
          <button className="footer-action" onClick={() => setShortcutsOpen(true)}><Keyboard size={17} />Shortcuts<kbd>⌘ /</kbd></button>
          <a className="built-by" href="https://olucasandrade.com/blog" target="_blank" rel="noreferrer">
            <img src="./lucas-andrade.png" alt="" /><span>built by <strong>Lucas Andrade</strong></span><ArrowSquareOut size={12} />
          </a>
          <div className="storage-note"><span className={`storage-dot ${saveState}`} />Saved on this device</div>
          <button className="theme-button" onClick={() => setDark((current) => !current)} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
        </div>
      </aside>

      <main className="workspace">
        <header className="document-header">
          <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open drafts"><SidebarSimple size={20} /></button>
          <div className="document-title-wrap">
            <input className="document-title" value={activeDraft.title} onChange={(event) => updateActive({ title: event.target.value })} aria-label="Document title" />
            <span className={`save-status ${saveState}`}>{saveState === 'saved' && <Check size={12} weight="bold" />}{saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Storage full. Export your draft.' : 'Saved'}</span>
          </div>
          <div className="header-actions">
            <div className="view-switcher" aria-label="View mode">
              <button className={viewMode === 'write' ? 'selected' : ''} onClick={() => setViewMode('write')}>Write</button>
              <button className={viewMode === 'split' ? 'selected' : ''} onClick={() => setViewMode('split')}>Split</button>
              <button className={viewMode === 'preview' ? 'selected' : ''} onClick={() => setViewMode('preview')}>Preview</button>
            </div>
            {viewMode !== 'write' && <div className="view-switcher" aria-label="Preview style">
              <button className={previewStyle === 'markdown' ? 'selected' : ''} onClick={() => setPreviewStyle('markdown')} title="Default Markdown preview">Markdown</button>
              <button className={previewStyle === 'blog' ? 'selected' : ''} onClick={() => setPreviewStyle('blog')} title="Render as MDX in the olucasandrade.com blog style">Blog</button>
            </div>}
            {viewMode !== 'write' && previewStyle === 'blog' && <div className="export-wrap">
              <button className="icon-button" onClick={() => setPreviewSettingsOpen((current) => !current)} aria-label="Blog preview settings" aria-expanded={previewSettingsOpen} title="Blog preview settings"><GearSix size={17} /></button>
              {previewSettingsOpen && <div className="export-menu preview-settings">
                <label htmlFor="blog-asset-base">Image root</label>
                <input id="blog-asset-base" value={blogAssetBase} onChange={(event) => setBlogAssetBase(event.target.value)} placeholder="https://olucasandrade.com" spellCheck={false} />
                <p>Paths like <code>/static/images/…</code> load from here. Run <code>BLOG_PUBLIC_DIR=~/blog/public npm run dev</code> and use <code>/blog-public</code> for local images.</p>
                {blogAssetBase !== DEFAULT_BLOG_ASSET_BASE && <button onClick={() => setBlogAssetBase(DEFAULT_BLOG_ASSET_BASE)}>Reset to {DEFAULT_BLOG_ASSET_BASE}</button>}
              </div>}
            </div>}
            <button className="icon-button delete-button" onClick={() => setDeleteOpen(true)} aria-label="Delete draft"><Trash size={17} /></button>
            <div className="export-wrap">
              <button className="export-button" onClick={() => setExportOpen((current) => !current)} aria-expanded={exportOpen} disabled={exportingPdf}>
                <DownloadSimple size={16} weight="bold" />{exportingPdf ? 'Preparing...' : 'Export'}<CaretDown size={12} weight="bold" />
              </button>
              {exportOpen && <div className="export-menu">
                <button onClick={() => exportDraft('md')}><FileMd size={17} /><span>Markdown<small>.md</small></span></button>
                <button onClick={() => exportDraft('mdx')}><FileMd size={17} /><span>MDX document<small>.mdx</small></span></button>
                <button onClick={exportPdf}><FilePdf size={17} /><span>PDF document<small>.pdf</small></span></button>
                <button onClick={exportBundle}><FileZip size={17} /><span>Website bundle<small>.zip</small></span></button>
              </div>}
            </div>
          </div>
        </header>

        <div className="format-toolbar">
          <div className="format-group">
            <button onClick={() => formatHeading(1)} aria-label="Heading 1" title="Heading 1 (⌥ ⌘ 1)"><TextHOne size={18} /></button>
            <button onClick={() => formatHeading(2)} aria-label="Heading 2" title="Heading 2 (⌥ ⌘ 2)"><TextHTwo size={18} /></button>
            <button onClick={() => formatHeading(3)} aria-label="Heading 3" title="Heading 3 (⌥ ⌘ 3)"><TextHThree size={18} /></button>
            <button onClick={() => toggleInline('**', 'bold text')} aria-label="Bold" title="Bold (⌘ B)"><TextB size={18} /></button>
            <button onClick={() => toggleInline('_', 'italic text')} aria-label="Italic" title="Italic (⌘ I)"><TextItalic size={18} /></button>
            <button onClick={() => insertText('[', '](https://)', 'link text')} aria-label="Link" title="Link (⌥ ⌘ L)"><Link size={18} /></button>
          </div>
          <span className="toolbar-divider" />
          <div className="format-group">
            <button onClick={() => formatList('bullet')} aria-label="Bulleted list" title="Bulleted list (⇧ ⌘ U)"><ListBullets size={18} /></button>
            <button onClick={() => transformLines((lines) => lines.map((line) => `> ${line.replace(/^>\s?/, '')}`))} aria-label="Quote" title="Quote (⇧ ⌘ .)"><Quotes size={18} /></button>
            <button onClick={() => toggleInline('`', 'code')} aria-label="Inline code" title="Inline code (⌘ E)"><Code size={18} /></button>
            <button onClick={() => insertText('\n```\n', '\n```\n', 'code')} aria-label="Code block" title="Code block (⌥ ⌘ C)"><CodeBlock size={18} /></button>
            <button onClick={() => insertAtCursor('\n\n---\n\n')} aria-label="Divider" title="Divider (⇧ ⌘ H)"><Minus size={18} /></button>
          </div>
          <div className="more-wrap">
            <button className={`more-button ${moreOpen ? 'active' : ''}`} onClick={() => setMoreOpen((current) => !current)} aria-label="More formatting" aria-expanded={moreOpen}><DotsThree size={20} weight="bold" /></button>
            {moreOpen && <div className="more-menu">
              <button onClick={() => runMoreAction(() => formatList('numbered'))}><ListNumbers size={17} />Numbered list<kbd>⇧ ⌘ O</kbd></button>
              <button onClick={() => runMoreAction(() => formatList('task'))}><ListChecks size={17} />Task list<kbd>⌥ ⌘ T</kbd></button>
              <button onClick={() => runMoreAction(() => toggleInline('~~', 'strikethrough'))}><TextStrikethrough size={17} />Strikethrough<kbd>⇧ ⌘ X</kbd></button>
              <button onClick={() => runMoreAction(() => insertAtCursor('\n\n---\n\n'))}><Minus size={17} />Divider<kbd>⇧ ⌘ H</kbd></button>
            </div>}
          </div>
          <span className="toolbar-divider" />
          <button className="add-media-button" onClick={() => mediaInputRef.current?.click()}><Paperclip size={17} />Add media</button>
          <button className="add-media-button" onClick={() => setGifOpen(true)} aria-label="Insert a GIF" title="Insert a GIF"><Gif size={17} /></button>
          <span className="paste-hint"><Image size={14} /><VideoCamera size={14} />or paste into the editor</span>
        </div>

        <section className={`editor-stage mode-${viewMode}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addMedia(event.dataTransfer.files) }}>
          {viewMode !== 'preview' && <div className="editor-pane">
            <textarea ref={editorRef} value={activeDraft.content} onChange={(event) => { editorInputAt.current = performance.now(); updateActive({ content: event.target.value }) }} onScroll={() => { if (userScrolled('editor')) syncScroll('editor') }}
              onWheel={() => markGesture('editor')} onPointerDown={() => { editorDragging.current = true; markGesture('editor') }} onPointerUp={() => { editorDragging.current = false }} onPointerCancel={() => { editorDragging.current = false }}
              onKeyDown={(event) => { editorInputAt.current = performance.now(); handleEditorKeyDown(event) }}
              onPaste={(event) => { if (event.clipboardData.files.length) { event.preventDefault(); addMedia(event.clipboardData.files) } }}
              placeholder="Start writing..." aria-label="Markdown editor" spellCheck />
          </div>}
          {viewMode !== 'write' && <article ref={previewRef} className={`preview-pane ${previewStyle === 'blog' ? 'blog-mode' : 'markdown-body'}`} onScroll={() => { if (userScrolled('preview')) syncScroll('preview') }}
            onWheel={() => markGesture('preview')} onPointerDown={() => { previewDragging.current = true; markGesture('preview') }} onPointerUp={() => { previewDragging.current = false }} onPointerCancel={() => { previewDragging.current = false }}>
            {previewStyle === 'blog'
              ? <Suspense fallback={<p className="blog-preview-loading">Loading blog preview...</p>}><BlogPreview content={previewContent} dark={dark} resolveAsset={resolveBlogAsset} /></Suspense>
              : <Markdown content={previewContent} assetUrls={assetUrls} />}
          </article>}
        </section>

        <footer className="status-bar"><span>{words.toLocaleString()} words</span><span>{readingMinutes} min read</span><span className="status-spacer" /><span>{previewStyle === 'blog' && viewMode !== 'write' ? 'Blog MDX preview' : 'Markdown + MDX'}</span><button onClick={() => setShortcutsOpen(true)} aria-label="Show keyboard shortcuts"><Keyboard size={15} /></button></footer>
      </main>

      <div className="pdf-render" ref={pdfRef} aria-hidden="true"><article className="markdown-body"><Markdown content={previewContent} assetUrls={assetUrls} /></article></div>
      <input ref={mediaInputRef} className="visually-hidden" type="file" accept="image/*,video/*" multiple onChange={(event) => { if (event.target.files) addMedia(event.target.files); event.target.value = '' }} />
      <input ref={fileInputRef} className="visually-hidden" type="file" accept=".md,.mdx,.markdown,.txt,text/markdown,text/plain" onChange={(event) => { importFile(event.target.files?.[0]); event.target.value = '' }} />

      {gifOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setGifOpen(false) }}>
        <section className="modal gif-modal" role="dialog" aria-modal="true" aria-labelledby="gif-title">
          <div className="modal-header"><div><Gif size={20} /><h2 id="gif-title">Insert a GIF</h2></div><button className="icon-button" onClick={() => setGifOpen(false)} aria-label="Close GIF picker"><X size={18} /></button></div>
          {GIPHY_API_KEY ? <>
            <div className="search-box gif-search">
              <MagnifyingGlass size={15} />
              <input autoFocus value={gifQuery} onChange={(event) => setGifQuery(event.target.value)} placeholder="Search GIPHY" aria-label="Search GIFs" />
              {gifQuery && <button onClick={() => setGifQuery('')} aria-label="Clear GIF search"><X size={13} /></button>}
            </div>
            <div className="gif-grid">
              {gifResults.map((gif) => (
                <button key={gif.id} onClick={() => insertGif(gif)} title={gif.title}><img src={gif.images.fixed_height_small.url} alt={gif.title} loading="lazy" /></button>
              ))}
              {gifLoading && <div className="gif-status">Searching...</div>}
              {!gifLoading && !gifResults.length && <div className="gif-status">{gifQuery.trim() ? 'No GIFs match that search.' : 'Type to search GIFs.'}</div>}
            </div>
            <p className="gif-attribution">Powered by GIPHY</p>
          </> : <p className="modal-note">GIF search uses the GIPHY API. Create a free key at developers.giphy.com, then set <code>VITE_GIPHY_API_KEY</code> in your environment (see the README) and restart the app.</p>}
        </section>
      </div>}

      {shortcutsOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShortcutsOpen(false) }}>
        <section className="modal shortcuts-modal" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
          <div className="modal-header"><div><Keyboard size={20} /><h2 id="shortcuts-title">Keep your hands on the keys</h2></div><button className="icon-button" onClick={() => setShortcutsOpen(false)} aria-label="Close shortcuts"><X size={18} /></button></div>
          <div className="shortcut-list">{shortcuts.map(([label, keys]) => <div key={label}><span>{label}</span><kbd>{keys}</kbd></div>)}</div>
          <p className="modal-note">On Windows and Linux, use Ctrl instead of ⌘. Paste images and videos directly into the editor.</p>
        </section>
      </div>}

      {deleteOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteOpen(false) }}>
        <section className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title">
          <h2 id="delete-title">Delete this draft?</h2><p>“{activeDraft.title}” will be removed from this browser. Export it first if you want a copy.</p>
          <div className="confirm-actions"><button onClick={() => setDeleteOpen(false)}>Keep draft</button><button className="danger-action" onClick={deleteDraft}>Delete draft</button></div>
        </section>
      </div>}
      {toast && <div className="toast" role="status"><Check size={16} weight="bold" />{toast}</div>}
    </div>
  )
}
