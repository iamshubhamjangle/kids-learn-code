// Runs kids' code off the main thread, so a slow program never freezes the page.
import { execute, judge } from "./engine.mjs";

self.onmessage = (event: MessageEvent) => {
  const { id, type, payload } = event.data;
  try {
    const result = type === "judge" ? judge(payload) : execute(payload.code, payload.stdin ?? "");
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, crash: String(err) });
  }
};
