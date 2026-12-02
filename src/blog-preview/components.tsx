// Browser stand-ins for the blog's MDX components (components/mdxcomponents in olucasandrade.com).
import { useContext, useRef, useState, type AnchorHTMLAttributes, type ImgHTMLAttributes, type ReactNode } from 'react'
import { AssetResolverContext } from './assets'

// pliny/ui/Pre: code block with a copy button on hover.
export const Pre = ({ children }: { children?: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const [copied, setCopied] = useState(false)
  const onCopy = () => {
    setCopied(true)
    void navigator.clipboard?.writeText(ref.current?.textContent ?? '')
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div ref={ref} className="relative" onMouseEnter={() => setHovered(true)} onMouseLeave={() => { setHovered(false); setCopied(false) }}>
      {hovered && (
        <button aria-label="Copy code" onClick={onCopy}
          className={`absolute right-2 top-2 h-8 w-8 rounded border-2 bg-gray-700 p-1 dark:bg-gray-800 ${copied ? 'border-green-400 focus:border-green-400 focus:outline-none' : 'border-gray-300'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor" fill="none" className={copied ? 'text-green-400' : 'text-gray-300'}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d={copied
                ? 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4'
                : 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2'} />
          </svg>
        </button>
      )}
      <pre>{children}</pre>
    </div>
  )
}

export const TableWrapper = ({ children }: { children?: ReactNode }) => (
  <div className="w-full overflow-x-auto"><table>{children}</table></div>
)

export const CustomLink = ({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) => {
  if (href?.startsWith('#')) return <a href={href} {...rest} />
  return <a target="_blank" rel="noopener noreferrer" href={href} {...rest} />
}

export const Placeholder = ({ name, detail }: { name: string; detail?: string }) => (
  <div className="not-prose my-6 rounded border border-dashed border-gray-300 p-4 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
    &lt;{name} /&gt; renders on the blog only{detail ? `: ${detail}` : ''}
  </div>
)

// Markdown images and the blog's <Image> component (next/image) both render a plain <img>.
export const BlogImage = ({ src, alt, ...rest }: ImgHTMLAttributes<HTMLImageElement>) => {
  const resolveAsset = useContext(AssetResolverContext)
  return <img {...rest} alt={alt ?? ''} src={typeof src === 'string' ? resolveAsset(src) : src} loading="lazy" decoding="async" />
}

export const Audioplayer = ({ src }: { src?: string }) => {
  const resolveAsset = useContext(AssetResolverContext)
  return src ? <audio className="w-full rounded-md" controls src={resolveAsset(src)} /> : null
}

export const WebsiteEmbed = ({ website, title }: { website?: string; title?: string }) => (
  <div className="h-screen overflow-hidden"><iframe src={website} title={title} className="h-full w-full border-none" allowFullScreen /></div>
)

export const TOCInline = () => <Placeholder name="TOCInline" detail="table of contents" />
export const BlogNewsletterForm = () => <Placeholder name="BlogNewsletterForm" />
