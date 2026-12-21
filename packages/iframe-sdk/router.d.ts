import type { ReactElement, ReactNode } from 'react'
import type { MinisterClient, MinisterRouteUpdate } from './client.js'
import type { MinisterNavigation, MinisterProviderProps } from './react.js'

/** Use once under a React Router 7 BrowserRouter to share its navigation with MFrame. */
export function MinisterRouterProvider(props: Pick<MinisterProviderProps, 'sharedState' | 'children'>): ReactElement

export interface PathnameSnapshot {
  readonly path: string
  readonly epoch: number
}

export interface PathnameDelegateOptions {
  base: string
  fallback?: string
  entry?: string
  allows?(path: string): boolean
}

export interface PathnameDelegate {
  childPath(view: Pick<PathnameSnapshot, 'path'>): string | null
  onNavigate(path: string, intent: MinisterNavigation): string | false | void
}

export interface PathnameController {
  getSnapshot(): PathnameSnapshot
  subscribe(listener: () => void): () => void
  navigate(path: string, options?: { replace?: boolean }): boolean
  delegate(options: PathnameDelegateOptions): PathnameDelegate
}

export function createPathnameController(browser?: Window): PathnameController

export interface MinisterRouterProps {
  client: Pick<MinisterClient, 'embedded' | 'navigate' | 'go'> & Partial<Pick<MinisterClient, 'urls'>>
  route: { path: string; action?: MinisterRouteUpdate['action']; revision?: number }
  documentBase?: string
  /** Override the default from client.urls.permalink. */
  permalink?(path: string): string
  children?: ReactNode
}

export function MinisterRouter(props: MinisterRouterProps): ReactElement

export interface MinisterChildRouterProps extends Pick<MinisterRouterProps, 'documentBase' | 'permalink' | 'children'> {
  fallback?: ReactNode
}

export function MinisterChildRouter(props: MinisterChildRouterProps): ReactNode

export {
  MinisterRouterProvider as MFrameRouterProvider,
  MinisterRouter as MFrameRouter,
  MinisterChildRouter as MFrameChildRouter,
}

export type { MinisterRouterProps as MFrameRouterProps, MinisterChildRouterProps as MFrameChildRouterProps }
