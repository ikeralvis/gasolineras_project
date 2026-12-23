import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { pickSnap, rubberband, snapHeights, type SheetSnap } from "./sheetSnap";

interface BottomSheetProps {
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  /** Cabecera fija: es también la zona que se arrastra. */
  header: ReactNode;
  children: ReactNode;
  label: string;
}

/**
 * Hoja inferior con tres alturas. En móvil se arrastra desde la cabecera y el contenido
 * hace scroll solo cuando está desplegada; en escritorio es un panel lateral fijo.
 */
export default function BottomSheet({ snap, onSnapChange, header, children, label }: Readonly<BottomSheetProps>) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState(480);
  const [dragVisible, setDragVisible] = useState<number | null>(null);
  const visibleRef = useRef(0);
  const dragRef = useRef<{ startY: number; startVisible: number; lastY: number; lastT: number; velocity: number } | null>(null);

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const measure = () => setTotal(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const heights = snapHeights(total);
  const visible = dragVisible ?? heights[snap];
  // Negativo solo al estirar por encima del tope; en reposo nunca baja de cero.
  const offsetY = dragVisible === null ? Math.max(0, total - visible) : total - visible;

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    (event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId);
    // Se parte de donde está la hoja en pantalla, no del destino: así se puede agarrar a mitad de animación.
    const el = sheetRef.current;
    const onScreen = el && typeof DOMMatrixReadOnly !== "undefined"
      ? total - new DOMMatrixReadOnly(getComputedStyle(el).transform).m42
      : heights[snap];
    visibleRef.current = onScreen;
    setDragVisible(onScreen);
    dragRef.current = {
      startY: event.clientY,
      startVisible: onScreen,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
    };
  }, [heights, snap, total]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dt = Math.max(1, event.timeStamp - drag.lastT);
    // Media móvil para que un tirón final no dependa de un solo evento.
    drag.velocity = 0.6 * ((drag.lastY - event.clientY) / dt) + 0.4 * drag.velocity;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    const next = drag.startVisible + (drag.startY - event.clientY);
    visibleRef.current = rubberband(next, heights.peek, heights.full);
    setDragVisible(visibleRef.current);
  }, [heights]);

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    onSnapChange(pickSnap(visibleRef.current, drag.velocity, heights));
    setDragVisible(null);
  }, [heights, onSnapChange]);

  useEffect(() => () => { dragRef.current = null; }, []);

  const dragging = dragVisible !== null;

  return (
    // El contenedor recorta lo que baja de la barra inferior: así la hoja nunca se pinta por debajo.
    <div className="pointer-events-none absolute inset-x-0 top-0 bottom-(--tg-nav-space) z-[600] overflow-hidden md:bottom-0 md:overflow-visible">
    <section
      ref={sheetRef}
      aria-label={label}
      className="tg-sheet pointer-events-auto absolute inset-x-0 bottom-0 flex h-[calc(100%-6.5rem-env(safe-area-inset-top,0px))] flex-col rounded-t-3xl [transform:translateY(var(--sheet-y))] md:inset-x-auto md:bottom-4 md:left-4 md:top-4 md:h-auto md:w-[26rem] md:rounded-3xl md:[transform:none]"
      style={{
        ["--sheet-y" as string]: `${offsetY}px`,
        transition: dragging ? "none" : "transform 380ms var(--tg-ease)",
        willChange: "transform",
      }}
    >
      <div
        className="shrink-0 cursor-grab touch-none select-none active:cursor-grabbing md:cursor-default md:touch-auto"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-line-strong md:hidden" aria-hidden="true" />
        {header}
      </div>
      <div
        className={`min-h-0 flex-1 overscroll-contain px-3 md:!pb-4 ${snap === "peek" ? "overflow-hidden md:overflow-y-auto" : "overflow-y-auto"}`}
        // La parte de la hoja que queda fuera de pantalla se compensa para poder llegar al final del contenido.
        style={{ paddingBottom: Math.max(0, offsetY) + 16 }}
      >
        {children}
      </div>
    </section>
    </div>
  );
}
