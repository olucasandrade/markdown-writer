// Compiles a blog post (frontmatter + MDX body) in the browser with the same
// remark/rehype chain as olucasandrade.com's contentlayer.config.ts.
// Differences: rehype-citation (needs the filesystem) and rehype-preset-minify
// (no visual effect) are skipped, and markdown images stay <img> instead of
// pliny's remarkImgToJsx, which reads image sizes from disk.
import { evaluate } from '@mdx-js/mdx'
import * as runtime from 'react/jsx-runtime'
import { parse as parseYaml } from 'yaml'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { remarkAlert } from 'remark-github-blockquote-alert'
import rehypeSlug from 'rehype-slug'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeKatex from 'rehype-katex'
import rehypePrismPlus from 'rehype-prism-plus'
import { fromHtmlIsomorphic } from 'hast-util-from-html-isomorphic'
import { remarkCodeTitles } from './remarkCodeTitles'

export type Frontmatter = {
  title?: string
  date?: string
  tags?: string[]
  summary?: string
  language?: string
  authors?: string[]
  [key: string]: unknown
}

export type PostContent = Awaited<ReturnType<typeof evaluate>>['default']
export type CompiledPost = { Content: PostContent; frontmatter: Frontmatter }

export class PostCompileError extends Error {}

// Same heading link icon as the blog.
const headingIcon = fromHtmlIsomorphic(
  `<span class="content-header-link"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-5 h-5 linkicon"><path d="M12.232 4.232a2.5 2.5 0 0 1 3.536 3.536l-1.225 1.224a.75.75 0 0 0 1.061 1.06l1.224-1.224a4 4 0 0 0-5.656-5.656l-3 3a4 4 0 0 0 .225 5.865.75.75 0 0 0 .977-1.138 2.5 2.5 0 0 1-.142-3.667l3-3Z" /><path d="M11.603 7.963a.75.75 0 0 0-.977 1.138 2.5 2.5 0 0 1 .142 3.667l-3 3a2.5 2.5 0 0 1-3.536-3.536l1.225-1.224a.75.75 0 0 0-1.061-1.06l-1.224 1.224a4 4 0 1 0 5.656 5.656l3-3a4 4 0 0 0-.225-5.865Z" /></svg></span>`,
  { fragment: true },
)

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/** Splits YAML frontmatter from the body. `bodyLineOffset` maps body lines back to the source. */
export const splitFrontmatter = (source: string) => {
  const match = FRONTMATTER.exec(source)
  if (!match) return { frontmatter: {} as Frontmatter, body: source, bodyLineOffset: 0 }
  let frontmatter: Frontmatter = {}
  try {
    const parsed = parseYaml(match[1])
    if (parsed && typeof parsed === 'object') frontmatter = parsed as Frontmatter
  } catch (error) {
    throw new PostCompileError(`Frontmatter is not valid YAML: ${(error as Error).message}`)
  }
  if (frontmatter.date !== undefined) frontmatter.date = String(frontmatter.date)
  return { frontmatter, body: source.slice(match[0].length), bodyLineOffset: match[0].split('\n').length - 1 }
}

export async function compilePost(source: string): Promise<CompiledPost> {
  const { frontmatter, body, bodyLineOffset } = splitFrontmatter(source)
  try {
    const { default: Content } = await evaluate(body, {
      ...runtime,
      development: false,
      remarkPlugins: [remarkGfm, remarkCodeTitles, remarkMath, remarkAlert],
      rehypePlugins: [
        rehypeSlug,
        [rehypeAutolinkHeadings, { behavior: 'prepend', headingProperties: { className: ['content-header'] }, content: headingIcon }],
        rehypeKatex,
        [rehypePrismPlus, { defaultLanguage: 'js', ignoreMissing: true }],
      ],
    })
    return { Content, frontmatter }
  } catch (error) {
    const err = error as Error & { line?: number; column?: number; reason?: string }
    const where = typeof err.line === 'number' ? ` (line ${err.line + bodyLineOffset}${err.column ? `, column ${err.column}` : ''})` : ''
    throw new PostCompileError(`${err.reason ?? err.message}${where}`)
  }
}
