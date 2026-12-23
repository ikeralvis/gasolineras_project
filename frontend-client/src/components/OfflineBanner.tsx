import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { readSavedMarkers } from "../lib/offline";

export default function OfflineBanner() {
  const { t, i18n } = useTranslation();
  const [offline, setOffline] = useState(() => navigator.onLine === false);

  useEffect(() => {
    const update = () => setOffline(navigator.onLine === false);
    globalThis.addEventListener("online", update);
    globalThis.addEventListener("offline", update);
    return () => {
      globalThis.removeEventListener("online", update);
      globalThis.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  const at = readSavedMarkers()?.at;
  const when = at
    ? new Date(at).toLocaleString(i18n.language, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })
    : null;

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tg-nav-space)+0.5rem)] z-[1000] flex justify-center px-3">
      <p className="m-0 rounded-full bg-slate-900 px-4 py-2 text-center text-sm font-semibold text-white">
        {when ? t("common.offlineSince", { when }) : t("common.offline")}
      </p>
    </div>
  );
}
