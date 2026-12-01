// "Blog" preview mode: renders the draft as an olucasandrade.com post (same MDX
// pipeline, PostLayout markup, typography, Prism theme and fonts) inside a shadow
// root so the blog's Tailwind build never touches the editor's own styles.
import { Component, memo, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import '@fontsource-variable/space-grotesk'
import 'katex/dist/katex.min.css'
import blogCss from './blog.css?inline'
import katexCss from 'katex/dist/katex.min.css?inline'
import { compilePost, type CompiledPost } from './compile'
import { AssetResolverContext, type AssetResolver } from './assets'
import { mdxComponents } from './mdxComponents'

type Props = { content: string; dark: boolean; resolveAsset: AssetResolver }

const postDate: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }

const formatDate = (date: string, language?: string) => {
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) return date
  try {
    return parsed.toLocaleDateString(language || 'en', { ...postDate, timeZone: 'UTC' })
  } catch {
    return parsed.toLocaleDateString('en', { ...postDate, timeZone: 'UTC' })
  }
}

const authorName = (slug: string) => slug.split(/[-_]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')

class RenderBoundary extends Component<{ children: ReactNode; onError: (message: string) => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { this.props.onError(error.message) }
  render() { return this.state.failed ? null : this.props.children }
}

const PostBody = memo(({ post }: { post: CompiledPost }) => {
  const { Content } = post
  return <Content components={mdxComponents} />
})

function BlogPreview({ content, dark, resolveAsset }: Props) {
  const [shadow, setShadow] = useState<ShadowRoot | null>(null)
  const hostRef = useCallback((host: HTMLDivElement | null) => {
    if (host) setShadow(host.shadowRoot ?? host.attachShadow({ mode: 'open' }))
  }, [])
  const [post, setPost] = useState<CompiledPost | null>(null)
  const [compileError, setCompileError] = useState('')
  const [renderError, setRenderError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    compilePost(content)
      .then((compiled) => { if (current) { setPost(compiled); setVersion((v) => v + 1); setCompileError(''); setRenderError('') } })
      .catch((error: Error) => { if (current) setCompileError(error.message) })
    return () => { current = false }
  }, [content])

  const fm = post?.frontmatter
  const tags = Array.isArray(fm?.tags) ? fm.tags.map(String) : []
  const authors = Array.isArray(fm?.authors) ? fm.authors.map(String) : []
  const error = compileError || renderError

  return (
    <div ref={hostRef} className="blog-preview-host">
      {shadow && createPortal(
        <>
          <style>{blogCss}{katexCss}</style>
          <div className={dark ? 'dark' : ''}>
            <div className="min-h-screen bg-white font-sans text-black antialiased dark:bg-gray-900 dark:text-white">
              {error && (
                <div role="alert" className="sticky top-0 z-10 border-b border-red-300 bg-red-50 px-4 py-3 font-mono text-xs text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
                  {compileError ? 'MDX error' : 'Render error'}: {error}
                  {compileError && post && <span className="block opacity-70">Showing the last version that compiled.</span>}
                </div>
              )}
              <section className="mx-auto max-w-3xl px-4 sm:px-6">
                {post && (
                  <article>
                    <header className="pt-6">
                      <div className="space-y-1 text-center">
                        {fm?.date && (
                          <dl className="space-y-10"><div><dt className="sr-only">Published on</dt>
                            <dd className="text-base font-medium leading-6 text-gray-500 dark:text-gray-400"><time dateTime={fm.date}>{formatDate(fm.date, fm.language)}</time></dd>
                          </div></dl>
                        )}
                        {fm?.title && (
                          <h1 className="text-3xl font-extrabold leading-9 tracking-tight text-gray-900 dark:text-gray-100 sm:text-4xl sm:leading-10 md:text-5xl md:leading-14">{fm.title}</h1>
                        )}
                      </div>
                    </header>
                    <div className="pb-8">
                      {authors.length > 0 && (
                        <ul className="flex flex-wrap justify-center gap-4 pb-10 pt-6 sm:space-x-12">
                          {authors.map((author) => <li key={author} className="text-sm font-medium leading-5 text-gray-900 dark:text-gray-100">{authorName(author)}</li>)}
                        </ul>
                      )}
                      <div className="prose max-w-none border-b border-gray-200 pb-8 pt-10 dark:prose-invert dark:border-gray-700">
                        <RenderBoundary key={version} onError={setRenderError}>
                          <AssetResolverContext.Provider value={resolveAsset}><PostBody post={post} /></AssetResolverContext.Provider>
                        </RenderBoundary>
                      </div>
                      {tags.length > 0 && (
                        <div className="py-4 text-sm font-medium leading-5">
                          <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Tags</p>
                          <div className="flex flex-wrap">
                            {tags.map((tag) => <span key={tag} className="mr-3 text-sm font-medium uppercase text-primary-500">{tag.split(' ').join('-')}</span>)}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                )}
              </section>
            </div>
          </div>
        </>,
        shadow,
      )}
    </div>
  )
}

export default memo(BlogPreview)
