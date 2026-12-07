import { Stack } from "expo-router";

import { useReduceMotion } from "@/components/motion";
import { screenAnimation } from "@/components/motionRules";

/** H05: /tent/[placeId] slides in from the right; „none” under reduced motion. */
export default function TentLayout() {
  const reduced = useReduceMotion();
  return <Stack screenOptions={{ headerShown: false, animation: screenAnimation(reduced, "slide_from_right") }} />;
}
