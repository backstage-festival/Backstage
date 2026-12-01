import { useEffect, useRef } from "react";
import { AccessibilityInfo } from "react-native";

import { advanceAnnouncement, type AnnouncementSnapshot } from "./prepareRows";

/**
 * Speaks S02 download events with TalkBack while the modal is mounted (the
 * hook lives in the modal only). With the modal closed the ConnectionBar above
 * the tabs takes over as a polite live region. What to say is decided by the
 * pure advanceAnnouncement(); this hook only keeps its memory and speaks.
 */
export function usePrepareAnnouncements(snapshot: AnnouncementSnapshot): void {
  const previous = useRef<AnnouncementSnapshot | null>(null);
  const { variant, doneCount, total, currentKind, currentPercent } = snapshot;

  useEffect(() => {
    const next: AnnouncementSnapshot = {
      variant,
      doneCount,
      total,
      currentKind,
      currentPercent,
      lastAnnouncedAtMs: null,
      announcedStep: null,
    };
    const { text, state } = advanceAnnouncement(previous.current, next, Date.now());
    previous.current = state;
    if (text !== null) AccessibilityInfo.announceForAccessibility(text);
  }, [variant, doneCount, total, currentKind, currentPercent]);
}
