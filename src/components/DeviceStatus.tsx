import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
let promptEvent: InstallPrompt | null = null;
const listeners = new Set<() => void>();
function change(value: InstallPrompt | null) {
  promptEvent = value;
  listeners.forEach((listener) => listener());
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  change(event as InstallPrompt);
});
window.addEventListener("appinstalled", () => change(null));

export function DeviceStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  return offline ? (
    <div
      role="alert"
      className="fixed inset-x-0 top-0 z-[70] bg-amber-200 text-slate-950 flex items-center justify-center gap-2 px-3 py-2 text-sm pt-[max(env(safe-area-inset-top),8px)]"
    >
      <WifiOff size={18} />
      Offline. Reconnect before saving. Changes are not queued.
    </div>
  ) : null;
}
export function InstallApp() {
  const [canInstall, update] = useState(!!promptEvent);
  const [text, say] = useState("");
  useEffect(() => {
    const check = () => update(!!promptEvent);
    listeners.add(check);
    check();
    return () => {
      listeners.delete(check);
    };
  }, []);
  if (!canInstall && !text) return null;
  return (
    <div className="text-center text-sm">
      {canInstall && (
        <button
          type="button"
          className="min-h-11 underline underline-offset-4"
          onClick={async () => {
            const event = promptEvent;
            if (!event) return;
            change(null);
            try {
              await event.prompt();
              const result = await event.userChoice;
              say(
                result.outcome === "accepted"
                  ? "Installation requested."
                  : "Installation dismissed.",
              );
            } catch {
              say("Use your browser menu to install if available.");
            }
          }}
        >
          Install Project Compass
        </button>
      )}
      <p role="status">{text}</p>
    </div>
  );
}
