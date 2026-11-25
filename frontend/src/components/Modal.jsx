import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Componente Modale riutilizzabile e accessibile per tutta l'applicazione.
 *
 * Struttura a 3 aree:
 * - Header fisso (`shrink-0`) con titolo e pulsante di chiusura `×`
 * - Corpo scrollabile (`flex-1 overflow-y-auto custom-scrollbar`) con scorrimento interno
 * - Footer opzionale (`shrink-0`) fisso in basso con sfondo neutro e bordo superiore
 *
 * Parametri:
 * - `title`: Titolo visualizzato nell'header
 * - `children`: Contenuto principale del form o del modale
 * - `footer`: Elementi JSX per i pulsanti di azione fissi in basso (opzionale)
 * - `onClose`: Callback di chiusura (ESC, click backdrop, click `×`)
 * - `maxWidth`: Classe Tailwind per la larghezza max (default: "max-w-2xl")
 */
export default function Modal({
  title,
  children,
  footer = null,
  onClose,
  maxWidth = "max-w-lg md:max-w-2xl",
}) {
  // Gestione tasto Escape
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Disabilita lo scroll della pagina sottostante quando il modale è aperto
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Contenuto del modale con overlay e layout a colonna
  const modalContent = (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
    >
      {/* Backdrop / Overlay scuro che copre l'intero viewport */}
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Contenitore effettivo del Modale con layout flessibile a colonna */}
      <div
        className={`relative z-50 flex max-h-[90vh] sm:max-h-[85vh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-[20px] bg-white shadow-2xl sm:rounded-[20px]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header fisso */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-garage-primary">{title}</h2>
          <button
            aria-label="Chiudi"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xl font-bold text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        {/* Corpo con scorrimento interno dedicato */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {children}
        </div>

        {/* Footer fisso opzionale */}
        {footer && (
          <div className="shrink-0 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(modalContent, document.body)
    : modalContent;
}
