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

export interface MinisterAppProps {
  url: string
  mode?: 'plain' | 'connected'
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
