export type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue }

export type SharedState = Readonly<Record<string, JsonValue>>

export type MinisterClientErrorCode =
  | 'NOT_READY'
  | 'UNKNOWN_CAPABILITY'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'DISCONNECTED'
  | 'CAPABILITY_FAILED'
  | 'INCOMPATIBLE_PROTOCOL'

export interface MinisterClientError extends Error {
  readonly code: MinisterClientErrorCode
}

export interface MinisterSnapshot {
  readonly status: 'connecting' | 'ready' | 'disconnected'
  readonly state: SharedState
  readonly route: string | null
  readonly routeEpoch: number
  readonly routeRevision: number
  readonly routeAction?: MinisterRouteUpdate['action']
}

export interface MinisterRouteUpdate {
  readonly action: 'push' | 'replace' | 'pop'
  readonly id?: number
  readonly epoch: number
  readonly revision: number
}

export interface ConnectMinisterOptions {
  /** Required for an iframe client. Optional when the app opens independently. */
  hostOrigin?: string
  appVersion?: string
  urls?: MinisterUrlOptions
  onRoute?(path: string, update: MinisterRouteUpdate): void
  onDispose?(): void
}

export interface MinisterUrlOptions {
  /** Host pathname prefix used for shareable links, such as '/catalog' or '/'. */
  hostBase?: string
  /** HTTP(S) directory URL, relative to the child origin when omitted or relative. */
  assetBase?: string | URL
  /** HTTP(S) directory URL, relative to the child origin when omitted or relative. */
  apiBase?: string | URL
}

export interface MinisterUrls {
  /** Available when hostBase is configured. Takes a pathname beginning with '/'. */
  readonly permalink?: (path: string) => string
  asset(path: string | URL): string
  api(path: string | URL): string
}

export interface MinisterInvokeOptions {
  signal?: AbortSignal
  /** Timeout in milliseconds. */
  timeout?: number
}

export interface MinisterClient {
  readonly embedded: boolean
  readonly urls: MinisterUrls
  navigate(path: string, options?: { replace?: boolean }): number | undefined
  go(delta: number): number | undefined
  emit(name: string, value?: unknown): boolean
  on(name: string, callback: (value: unknown) => void): () => void
  invoke(name: string, value?: unknown, options?: MinisterInvokeOptions): Promise<unknown>
  observeHeight(element: Element): () => void
  getSnapshot(): MinisterSnapshot
  subscribe(callback: () => void): () => void
  dispose(): void
}

export function connectMFrame(options?: ConnectMinisterOptions): MinisterClient
export { connectMFrame as connectMinister }
export type { ConnectMinisterOptions as ConnectMFrameOptions, MinisterClient as MFrameClient }
