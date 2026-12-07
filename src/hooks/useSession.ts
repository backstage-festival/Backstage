import { DEMO_CREW_ID, FESTIVAL_EVENT_ID } from "@/config/festival";
import { useAuthStore } from "@/store";

export interface Session {
  readonly userId: string;
  readonly eventId: string;
  readonly crewId: string;
}

/**
 * Who is using the app and for which festival / crew. Screens never read
 * auth directly. The tabs redirect to login without a user, so an empty
 * userId only reaches loaders that run before login – they find no rows.
 */
export function useSession(): Session {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  return {
    userId: userId ?? "",
    eventId: FESTIVAL_EVENT_ID,
    crewId: DEMO_CREW_ID,
  };
}
