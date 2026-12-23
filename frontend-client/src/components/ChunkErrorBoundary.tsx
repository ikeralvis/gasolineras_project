import { Component, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  children: ReactNode;
  // Widgets opcionales (p. ej. el asistente de voz) se ocultan en silencio si su chunk falla.
  silent?: boolean;
}

interface State {
  failed: boolean;
}

function ChunkErrorMessage() {
  const { t } = useTranslation();
  return (
    <div role="alert" className="mx-auto max-w-md p-6 text-center">
      <p className="mb-4 text-gray-700">{t("common.chunkError")}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-11 rounded-xl bg-(--color-primary) px-5 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
      >
        {t("common.reload")}
      </button>
    </div>
  );
}

export default class ChunkErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.silent ? null : <ChunkErrorMessage />;
  }
}
