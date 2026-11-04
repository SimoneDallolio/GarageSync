import { useEffect } from "react";

/**
 * Componente Modale riutilizzabile e accessibile per tutta l'applicazione.
 *
 * Caratteristiche:
 * - z-[9999] per sovrapporsi in modo sicuro a mappe Leaflet e header sticky.
 * - Chiusura alla pressione del tasto ESC.
 * - Backdrop con sfocatura e animazione di dissolvenza.
 * - Layout responsive: bottom sheet su mobile, modale centrata su desktop.
 */
export default function Modal({ title, children, onClose, maxWidth = "max-w-lg" }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[9999] grid place-items-end bg-slate-950/40 backdrop-blur-sm transition-opacity sm:place-items-center"
      role="dialog"
      onClick={(e) => {
        // Chiude la modale se si clicca all'esterno del contenitore
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`max-h-[92vh] w-full ${maxWidth} overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-garage-primary">{title}</h2>
          <button
            aria-label="Chiudi"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xl font-bold text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
