import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Componente Modale riutilizzabile e accessibile per tutta l'applicazione.
 *
 * Caratteristiche:
 * - Rendering tramite createPortal direttamente in document.body per garantire
 *   che l'overlay copra al 100% l'intero viewport senza ereditare padding,
 *   margini o contesti di stacking dal container padre.
 * - Backdrop a schermo intero fixed inset-0 z-50 bg-black/60 backdrop-blur-sm.
 * - Wrapper di posizionamento flex items-end sm:items-center justify-center p-0 sm:p-4.
 * - Blocco dello scroll sul body (`overflow-hidden`) a modale aperta per evitare
 *   strisce o barre di scorrimento anomale.
 * - Chiusura tramite ESC e click all'esterno.
 */
export default function Modal({ title, children, onClose, maxWidth = "max-w-lg" }) {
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

      {/* Contenitore effettivo del Modale */}
      <div
        className={`relative z-50 max-h-[92vh] w-full ${maxWidth} overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl`}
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

  return typeof document !== "undefined"
    ? createPortal(modalContent, document.body)
    : modalContent;
}
