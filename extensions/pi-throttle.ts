import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const STATUS_KEY = "pi-throttle";
const MAX_TIMER_MS = 2_147_483_647;

function formatSeconds(seconds: number): string {
  return `${seconds.toString()}s`;
}

export default function piThrottle(pi: ExtensionAPI) {
  let throttleSeconds = 0;
  const pendingDelays = new Set<AbortController>();

  const cancelPendingDelays = () => {
    for (const controller of pendingDelays) controller.abort();
    pendingDelays.clear();
  };

  const updateStatus = (ctx: ExtensionContext) => {
    ctx.ui.setStatus(
      STATUS_KEY,
      throttleSeconds > 0 ? `throttle: ${formatSeconds(throttleSeconds)}` : undefined,
    );
  };

  const delay = (milliseconds: number, signal?: AbortSignal): Promise<void> => {
    const controller = new AbortController();
    pendingDelays.add(controller);

    return new Promise((resolve) => {
      let remaining = milliseconds;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = () => {
        if (timer !== undefined) clearTimeout(timer);
        signal?.removeEventListener("abort", finish);
        controller.signal.removeEventListener("abort", finish);
        pendingDelays.delete(controller);
        resolve();
      };

      const scheduleNextChunk = () => {
        if (remaining <= 0) {
          finish();
          return;
        }

        const chunk = Math.min(remaining, MAX_TIMER_MS);
        remaining -= chunk;
        timer = setTimeout(scheduleNextChunk, chunk);
      };

      if (signal?.aborted) {
        finish();
        return;
      }

      signal?.addEventListener("abort", finish, { once: true });
      controller.signal.addEventListener("abort", finish, { once: true });
      scheduleNextChunk();
    });
  };

  pi.registerCommand("throttle", {
    description: "Delay each provider call by a number of seconds (0 disables)",
    handler: async (args, ctx) => {
      const rawSeconds = args.trim();
      const seconds = Number(rawSeconds);

      if (
        rawSeconds.length === 0 ||
        !Number.isFinite(seconds) ||
        seconds < 0 ||
        seconds * 1000 > Number.MAX_SAFE_INTEGER
      ) {
        ctx.ui.notify("Usage: /throttle <non-negative number of seconds>", "error");
        return;
      }

      cancelPendingDelays();
      throttleSeconds = seconds;
      updateStatus(ctx);

      if (seconds === 0) {
        ctx.ui.notify("Provider-call throttling disabled", "info");
      } else {
        ctx.ui.notify(`Provider calls will be delayed by ${formatSeconds(seconds)}`, "info");
      }
    },
  });

  pi.on("before_provider_request", async (_event, ctx) => {
    const milliseconds = throttleSeconds * 1000;
    if (milliseconds > 0) await delay(milliseconds, ctx.signal);
  });

  pi.on("session_start", (_event, ctx) => {
    updateStatus(ctx);
  });

  pi.on("session_shutdown", () => {
    cancelPendingDelays();
  });
}
