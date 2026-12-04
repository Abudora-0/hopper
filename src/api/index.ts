import { createMockApi } from "./mock";
import { createTauriApi } from "./tauri";
import type { HopperApi } from "./types";

const inTauri = "__TAURI_INTERNALS__" in window;

export const api: HopperApi = inTauri ? createTauriApi() : createMockApi();
export type * from "./types";
