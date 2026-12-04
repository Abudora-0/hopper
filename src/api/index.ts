import { createHttpApi } from "./http";
import { createMockApi } from "./mock";
import { createTauriApi } from "./tauri";
import type { HopperApi } from "./types";

const inTauri = "__TAURI_INTERNALS__" in window;

// Outside Tauri, a production build is the browser view served by Hopper
// itself; the dev server shows sample data instead.
export const api: HopperApi = inTauri ? createTauriApi() : import.meta.env.DEV ? createMockApi() : createHttpApi();
export { OFFLINE, UNPAIRED } from "./http";
export type * from "./types";
