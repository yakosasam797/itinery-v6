import type { ReactNode } from "react";
import { Modal } from "@paryatech/ui";
import { SidePanel } from "./l-side-panel.gap";

export type EntryEditorMode = "panel" | "inline" | "modal";

export function EntryEditor({ mode, title, description, onClose, onBack, footer, children }: {
  mode: EntryEditorMode;
  title: string;
  description?: string;
  onClose: () => void;
  onBack?: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  if (mode !== "modal") return <SidePanel mode={mode} title={title} onClose={onClose} onBack={onBack} footer={footer}>
    {children}
  </SidePanel>;

  return <Modal open title={title} description={description} onOpenChange={(open) => { if (!open) onClose(); }}
    onCloseAutoFocus={(event) => event.preventDefault()} footer={footer}>
    {children}
  </Modal>;
}
