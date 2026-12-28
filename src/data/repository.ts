import type { AppData } from '../domain/types'

/**
 * The only door to persistence. Implement this against a NestJS API later and
 * swap the export in `data/index.ts`; nothing else in the app has to change.
 */
export interface Repository {
  load(): Promise<AppData | null>
  save(data: AppData): Promise<void>
  /** Called when another tab or device changed the data. Returns an unsubscribe. */
  subscribe(onChange: (data: AppData) => void): () => void
}
