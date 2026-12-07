import { randomUUID } from "expo-crypto";

import type { IIdGenerator } from "../../domain/repositories/IIdGenerator";

export class ExpoIdGenerator implements IIdGenerator {
  generate(): string {
    return randomUUID();
  }
}
