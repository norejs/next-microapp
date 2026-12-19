import type { IframeHTMLAttributes, ReactElement, ReactNode } from 'react'
import type { MinisterClient, MinisterSnapshot, SharedState } from './client.js'

export interface MinisterStatus {
  readonly phase: 'loading' | 'loaded' | 'connecting' | 'ready' | 'failed' | 'disposed'
  readonly appId?: string
  readonly instanceId: string
  readonly code?: 'START_TIMEOUT' | 'INCOMPATIBLE_PROTOCOL'
  readonly appVersion?: string
}

export interface MinisterNavigation {
  readonly action: 'push' | 'replace' | 'go'
  readonly delta?: number
  readonly id: number
  readonly epoch: number
  readonly hostEpoch: number
}

export interface MinisterHostClient {
  emit(name: string, value?: unknown): boolean
}

export interface MinisterNativeRouting {
  /** Top-level pathname prefix for this same-origin app. */
  base: string
  /** Child pathname used when the host opens the mount prefix. Defaults to '/'. */
  fallback?: string
  /** Set false for a retained instance that must not update the top-level URL. */
  active?: boolean
  /** Called on observed child route changes, including changes while inactive. */
  onChange?(childPath: string, hostPath: string): void
  /** Replace the top-level URL through the host's own router. Defaults to history.replaceState. */
  replace?(hostPath: string): void
}

export interface MinisterAppProps {
  /** With nativeRouting, pass the same-origin child base URL without search or hash. */
  url: string
  mode?: 'plain' | 'connected'
  /** Observes the child's native history. Incompatible with controlled route props. */
  nativeRouting?: MinisterNativeRouting
  appId?: string
  instanceId?: string
  title?: string
  allow?: string
  sandbox?: string
  referrerPolicy?: IframeHTMLAttributes<HTMLIFrameElement>['referrerPolicy']
  path?: string | null
  routeEpoch?: number
  onNavigate?(path: string, intent: MinisterNavigation): string | boolean | void
  onStatus?(status: MinisterStatus): void
  renderStatus?(status: MinisterStatus, retry: () => void): ReactNode
  portal?: boolean
  height?: number | string
  minHeight?: number
  maxHeight?: number
  onHeight?(height: number): void
  onClient?(client: MinisterHostClient | null): void
  sharedState?: SharedState
  capabilities?: Readonly<Record<string, (value: unknown, context: { signal: AbortSignal }) => unknown>>
  events?: Readonly<Record<string, (value: unknown, client: MinisterHostClient) => void>>
  /** Startup deadline in milliseconds. */
  timeout?: number
  /** Host capability deadline in milliseconds. */
  requestTimeout?: number
}

export function MinisterProvider(props: { children?: ReactNode }): ReactElement
export function MinisterApp(props: MinisterAppProps): ReactElement

export interface MinisterOutletProps {
  name: string
  /** Give each app instance a ShadowRoot. Inject component styles into that root. */
  isolateInstances?: boolean
  css?: string
  nonce?: string
  onContainer?(container: HTMLDivElement | null): void
}

export interface MinisterWrapProps {
  outlet: string
  fallback?: ReactNode
  children?: ReactNode | ((container: HTMLDivElement) => ReactNode)
}

export function MinisterOutlet(props: MinisterOutletProps): ReactElement
export function MinisterWrap(props: MinisterWrapProps): ReactNode

export function useMinisterState(client: Pick<MinisterClient, 'getSnapshot' | 'subscribe'>): MinisterSnapshot
