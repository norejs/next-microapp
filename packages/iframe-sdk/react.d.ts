import type { IframeHTMLAttributes, ReactElement, ReactNode, RefObject } from 'react'
import type { ConnectMinisterOptions, MinisterClient, MinisterSnapshot, SharedState } from './client.js'

export interface MinisterStatus {
  readonly phase: 'loading' | 'loaded' | 'connecting' | 'ready' | 'failed' | 'disposed'
  readonly appId?: string
  readonly instanceId: string
  readonly code?: 'START_TIMEOUT' | 'INCOMPATIBLE_PROTOCOL'
  readonly appVersion?: string
  readonly route?: Readonly<{
    phase: 'inactive' | 'pending' | 'synced' | 'failed'
    path?: string
    code?: 'NATIVE_ROUTE_UNAVAILABLE'
  }>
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

export interface MFrameUrlProps {
  /** With nativeRouting, pass the same-origin child base URL without search or hash. */
  url: string
  src?: never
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

export type HostLocation = Readonly<{ path: string; revision: number }>

export type HostNavigation =
  | { action: 'push' | 'replace'; path: string }
  | { action: 'go'; delta: number }

export interface HostNavigationPort {
  getSnapshot(): HostLocation
  subscribe(listener: () => void): () => void
  navigate(intent: HostNavigation): boolean
}

export interface MinisterProviderProps {
  children?: ReactNode
  navigation?: HostNavigationPort
  /** State sent to each MFrame using src in this scope. Pass an empty object to clear it without disconnecting. */
  sharedState?: SharedState
}

export interface MFrameSourceProps extends Omit<MFrameUrlProps,
  'url' | 'src' | 'mode' | 'nativeRouting' | 'path' | 'routeEpoch' | 'onNavigate' | 'sharedState' | 'onClient'>,
  Pick<IframeHTMLAttributes<HTMLIFrameElement>, 'className' | 'style'> {
  src: string
  url?: never
  connected?: boolean
  active?: boolean
  routing?: { mode?: 'native' | 'controlled'; base: string; fallback?: string }
}

export type MFrameProps = MFrameSourceProps | MFrameUrlProps
export function MFrame(props: MFrameProps): ReactElement
/** @deprecated Use MFrameProps. */
export interface MinisterAppProps extends MFrameUrlProps {}
/** @deprecated Use MFrameSourceProps. */
export interface MicroAppProps extends MFrameSourceProps {}
/** @deprecated Use MFrame with src. */
export function MicroApp(props: MicroAppProps): ReactElement
export function MinisterProvider(props: MinisterProviderProps): ReactElement
export function useMinisterNavigate(): HostNavigationPort['navigate']
/** @deprecated Use MFrame. */
export function MinisterApp(props: MFrameProps): ReactElement

export interface MinisterChildProviderProps extends Pick<ConnectMinisterOptions, 'hostOrigin' | 'appVersion' | 'urls'> {
  children?: ReactNode
  contentRef?: RefObject<Element | null>
}

export function MinisterChildProvider(props: MinisterChildProviderProps): ReactElement
export function useMinisterSharedState(): SharedState
export function useMinisterActions(): Pick<MinisterClient, 'emit' | 'invoke'>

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

export {
  MinisterProvider as MFrameProvider,
  MinisterChildProvider as MFrameChildProvider,
  MinisterOutlet as MFrameOutlet,
  MinisterWrap as MFrameWrap,
  useMinisterActions as useMFrameActions,
  useMinisterNavigate as useMFrameNavigate,
  useMinisterSharedState as useMFrameSharedState,
  useMinisterState as useMFrameState,
}

export type {
  MinisterProviderProps as MFrameProviderProps,
  MinisterChildProviderProps as MFrameChildProviderProps,
  MinisterOutletProps as MFrameOutletProps,
  MinisterWrapProps as MFrameWrapProps,
}
