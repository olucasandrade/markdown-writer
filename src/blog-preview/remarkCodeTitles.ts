// Port of pliny's remarkCodeTitles: ```ts:file.ts renders a "file.ts" title bar above the block.
import { visit } from 'unist-util-visit'
import type { Root, Code, Parent } from 'mdast'

export function remarkCodeTitles() {
  return (tree: Root) => {
    visit(tree, 'code', (node: Code, index, parent: Parent | undefined) => {
      const lang = node.lang ?? ''
      const split = lang.indexOf(':')
      if (split === -1 || !parent || index === undefined) return
      const title = lang.slice(split + 1)
      if (!title) return
      node.lang = lang.slice(0, split)
      parent.children.splice(index, 0, {
        type: 'mdxJsxFlowElement',
        name: 'div',
        attributes: [{ type: 'mdxJsxAttribute', name: 'className', value: 'remark-code-title' }],
        children: [{ type: 'text', value: title }],
      } as never)
      return index + 2
    })
  }
}
