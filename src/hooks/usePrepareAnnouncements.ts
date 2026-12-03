import { useEffect, useRef } from "react";
import { AccessibilityInfo } from "react-native";

import { type AnnouncementSnapshot, prepareAnnouncement } from "./prepareRows";

/**
 * Speaks S02 download events with TalkBack while the modal is mounted (the
 * hook lives in the modal only). With the modal closed the ConnectionBar above
 * the tabs takes over as a polite live region. What to say is decided by the
 * pure prepareAnnouncement(); this hook only keeps the previous snapshot and speaks.
 */
export function usePrepareAnnouncements(snapshot: AnnouncementSnapshot): void {
  const previous = useRef<AnnouncementSnapshot | null>(null);
  const { variant, doneCount, total, saving, currentKind } = snapshot;

  useEffect(() => {
    const next: AnnouncementSnapshot = { variant, doneCount, total, saving, currentKind };
    const text = prepareAnnouncement(previous.current, next);
    previous.current = next;
    if (text !== null) AccessibilityInfo.announceForAccessibility(text);
  }, [variant, doneCount, total, saving, currentKind]);
}
