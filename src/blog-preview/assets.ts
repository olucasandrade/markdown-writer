import { createContext } from 'react'

export type AssetResolver = (src: string) => string

/** Maps an image/media path from the post (e.g. /static/images/a.png) to a loadable URL. */
export const AssetResolverContext = createContext<AssetResolver>((src) => src)
