/**
 * C03 visible texts, pure – no React. At 200 % (compact) the bar keeps one
 * line, so its height stays size.connectionBar[2] = 56 (K: „ConnectionBar 56”).
 * The full sentence is always in the bar's accessibilityLabel, so TalkBack
 * loses nothing when the visible text gets shorter.
 *
 * Widths at 200 % (IBM Plex Mono Bold 22, 13,2 dp a glyph; 360 dp phone ≈ 301 dp
 * for text): „OFFLINE · DANE Z 14:05” 290 + „1 W KOLEJCE” 145 wrapped to three
 * lines. Compact: „OFFLINE · 14:05” 198 + clock icon and „1” ≈ 41.
 */
import { strings } from "@/strings";
import type { ConnectionBarState, ConnectionBarSyncKind } from "@/types/components";

export interface ConnectionBarTextInput {
  readonly state: ConnectionBarState;
  /** „Dane z 14:05”. */
  readonly detail: string;
  /** Compact detail („14:05”); falls back to `detail`. */
  readonly compactDetail?: string | undefined;
  readonly queued: number;
  readonly done: number;
  readonly total: number;
  readonly trailing?: string | undefined;
  readonly syncKind: ConnectionBarSyncKind;
}

export interface ConnectionBarText {
  /** State word, or what is being synced. */
  readonly lead: string;
  /** After the separator; null while syncing. */
  readonly detail: string | null;
  /** „3 w kolejce”; compact: „3” next to the clock icon. null = nothing queued (or syncing). */
  readonly queue: string | null;
  readonly queueIcon: boolean;
  /** Sync progress „1/3”, or the trailing label. */
  readonly right: string | null;
}

export function connectionBarText(input: ConnectionBarTextInput, compact: boolean): ConnectionBarText {
  const { state, detail, compactDetail, queued, done, total, trailing, syncKind } = input;
  if (state === "syncing") {
    const lead =
      syncKind === "datasets"
        ? strings.dataPack.bar.downloading
        : compact
          ? strings.connection.compact.sending
          : strings.connection.sending(total);
    return { lead, detail: null, queue: null, queueIcon: false, right: strings.connection.progress(done, total) };
  }
  const showQueue = queued > 0;
  return {
    lead: state === "online" ? strings.connection.online : strings.connection.offline,
    detail: compact ? (compactDetail ?? detail) : detail,
    queue: showQueue ? (compact ? String(queued) : strings.connection.queued(queued)) : null,
    queueIcon: showQueue && compact,
    right: trailing ?? null,
  };
}
