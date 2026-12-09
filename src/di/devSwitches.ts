/**
 * Demo switch for the defence: the next write fails once, so the optimistic
 * rollback can be shown on a phone. Visible in dev builds and in the demo APK
 * (EXPO_PUBLIC_DEMO_SWITCHES=1 in eas.json, profile "preview").
 */
export const DEMO_SWITCHES_ENABLED =
  __DEV__ || process.env.EXPO_PUBLIC_DEMO_SWITCHES === "1";

let failNext = false;

/** Arms the switch: the next guarded write throws once. */
export function failNextWrite(): void {
  failNext = true;
}

function throwIfArmed(): void {
  if (!failNext) return;
  failNext = false;
  throw new Error("Write failed (demo switch).");
}

/**
 * Returns the same object, but the listed methods throw once when the switch
 * is armed. Reads and other methods pass through untouched.
 */
export function withWriteSwitch<T extends object>(
  target: T,
  writes: readonly (keyof T)[],
): T {
  return new Proxy(target, {
    get(object, property, receiver) {
      const value: unknown = Reflect.get(object, property, receiver);
      if (typeof value !== "function") return value;
      const method = value.bind(object) as (...args: unknown[]) => unknown;
      if (!writes.includes(property as keyof T)) return method;
      return async (...args: unknown[]) => {
        throwIfArmed();
        return method(...args);
      };
    },
  });
}
