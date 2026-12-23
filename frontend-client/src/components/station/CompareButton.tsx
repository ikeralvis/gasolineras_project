import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LuCheck, LuScale } from "react-icons/lu";
import { MAX_COMPARE, useCompare } from "../../hooks/useCompare";

/** Añade o quita la gasolinera de la comparación y enlaza a ella cuando hay dos o más. */
export default function CompareButton({ ideess }: Readonly<{ ideess: string }>) {
  const { t } = useTranslation();
  const { ids, has, full, toggle } = useCompare();
  const added = has(ideess);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => toggle(ideess)}
        aria-pressed={added}
        disabled={!added && full}
        className={`tg-press inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ring-1 disabled:opacity-50 ${
          added ? "bg-(--color-primary-soft) text-(--color-primary) ring-(--color-primary)" : "bg-surface text-fg-2 ring-line"
        }`}
      >
        {added ? <LuCheck className="h-4 w-4" aria-hidden="true" /> : <LuScale className="h-4 w-4" aria-hidden="true" />}
        {t(added ? "compare.added" : "compare.add")}
      </button>
      {ids.length > 1 && (
        <Link to="/comparar" className="tg-press inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-(--color-primary) px-4 text-sm font-semibold text-white">
          {t("compare.see", { n: ids.length })}
        </Link>
      )}
      {!added && full && <p className="w-full text-xs text-fg-muted">{t("compare.full", { max: MAX_COMPARE })}</p>}
    </div>
  );
}
