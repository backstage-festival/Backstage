import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { useSystemReduceMotion } from "@/components/motion";
import { screenAnimation } from "@/components/motionRules";
import { useConnectionMonitor } from "@/hooks/useConnectionBar";
import { useSettingsLoader } from "@/hooks/useSettingsLoader";
import { selectIsSignedIn, useAuthStore, useSettingsStore } from "@/store";
import { fontAssets } from "@/theme/fontAssets";
import { ThemeProvider } from "@/theme/ThemeProvider";

// Splash zostaje, dopóki fonty się nie wczytają (albo nie zawiodą).
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Network state for the ConnectionBar and outbox sync – once per app run.
  useConnectionMonitor();
  useSettingsLoader();
  // Separate selectors: each returns a primitive, so no new objects per render.
  const highContrast = useSettingsStore((state) => state.highContrast);
  const colorVisionMode = useSettingsStore((state) => state.colorVisionMode);
  const textSize = useSettingsStore((state) => state.textSize);
  const reduceMotion = useSettingsStore((state) => state.reduceMotion);
  // Real data needs a real user: every user row in SQLite references users(id).
  const signedIn = useAuthStore(selectIsSignedIn);
  // This layout renders ThemeProvider, so useReduceMotion() is not available here:
  // same precedence by hand – the app setting (S10) wins, null = system setting.
  const systemReduceMotion = useSystemReduceMotion();
  const reduced = reduceMotion ?? systemReduceMotion;

  useEffect(() => {
    if (fontError) {
      console.warn(
        "Nie udało się wczytać fontów, używam systemowego.",
        fontError,
      );
    }
    if (fontsLoaded || fontError) {
      SplashScreen.hide();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider
      highContrast={highContrast}
      colorVisionMode={colorVisionMode}
      textSize={textSize}
      reduceMotion={reduceMotion}
    >
      <StatusBar style="light" />
      {/* H05: every transition is „none” under reduced motion. */}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: screenAnimation(reduced, "slide_from_right"),
        }}
      >
        {/* Without a user the guarded screens are unavailable and the router shows (auth). */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="prepare"
            options={{
              presentation: "modal",
              animation: screenAnimation(reduced, "slide_from_bottom"),
            }}
          />
          <Stack.Screen
            name="performance/[id]"
            options={{
              presentation: "modal",
              animation: screenAnimation(reduced, "slide_from_bottom"),
            }}
          />
          <Stack.Screen name="badges" />
          <Stack.Screen name="settings/accessibility" />
        </Stack.Protected>
        <Stack.Screen
          name="(auth)"
          options={{ animation: screenAnimation(reduced, "fade") }}
        />
      </Stack>
    </ThemeProvider>
  );
}
