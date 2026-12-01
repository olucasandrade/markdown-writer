// Same component names the blog passes to MDX (components/mdxcomponents/index.tsx).
import { Audioplayer, BlogImage, BlogNewsletterForm, CustomLink, Pre, TableWrapper, TOCInline, WebsiteEmbed } from './components'

export const mdxComponents = {
  a: CustomLink,
  pre: Pre,
  table: TableWrapper,
  img: BlogImage,
  Image: BlogImage,
  TOCInline,
  BlogNewsletterForm,
  Audioplayer,
  WebsiteEmbed,
}
