import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export default function Dialog({ children, close, title = "panel-title", variant }: {
  children: ReactNode;
  close: () => void;
  title?: string;
  variant?: "compare" | "photo" | "journal" | "quiz" | "zoom";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = ref.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={title} data-view={variant}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="panel">
        <button aria-label="Tutup" className="close" onClick={close}><X /></button>
        {children}
      </div>
    </dialog>
  );
}
