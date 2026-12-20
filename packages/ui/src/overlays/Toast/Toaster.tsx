import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Portal, Toast } from "radix-ui";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Button, IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { dismissToast, getToasts, subscribeToasts } from "./store";
import type { ToastRecord, ToastTone } from "./store";

const TONE_ICON: Record<ToastTone, IconName> = {
  success: "check-circle",
  info: "info",
  warning: "alert-triangle",
  danger: "x-circle",
};

/** Auto-dismiss delay. Hovering or focusing the stack pauses it (Radix). */
const DURATION_MS = 5000;
/** Matches --pt-motion-base: time for the exit animation before the record is dropped. */
const EXIT_MS = 180;

export interface ToasterProps {
  className?: string;
}

/**
 * Renders toasts raised with `toast()`: bottom-right stack, 360px, polite live region
 * (danger toasts are announced assertively). Mount once — AppShell already does.
 */
export function Toaster({ className }: ToasterProps) {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getToasts);
  return (
    <Toast.Provider duration={DURATION_MS} swipeDirection="right" label="Notification">
      {toasts.map((record) => (
        <ToastItem key={record.id} record={record} />
      ))}
      {/* Portalled so a transformed / container-query ancestor cannot trap position: fixed. */}
      <Portal.Root>
        <Toast.Viewport className={cx("pt-toaster", className)} />
      </Portal.Root>
    </Toast.Provider>
  );
}

function ToastItem({ record }: { record: ToastRecord }) {
  const [open, setOpen] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) timer.current = setTimeout(() => dismissToast(record.id), EXIT_MS);
  };

  return (
    <Toast.Root
      open={open}
      onOpenChange={handleOpenChange}
      type={record.tone === "danger" ? "foreground" : "background"}
      className={cx("pt-toast", `pt-toast--${record.tone}`)}
      data-tone={record.tone}
    >
      <Icon name={TONE_ICON[record.tone]} size="lg" className="pt-toast__icon" />
      <div className="pt-toast__content">
        <Toast.Title className="pt-toast__title">{record.title}</Toast.Title>
        {record.description && <Toast.Description className="pt-toast__description">{record.description}</Toast.Description>}
        {record.action && (
          <div className="pt-toast__actions">
            <Toast.Action asChild altText={record.action.label}>
              <Button variant="link" size="xs" onClick={record.action.onClick}>
                {record.action.label}
              </Button>
            </Toast.Action>
          </div>
        )}
      </div>
      <Toast.Close asChild>
        <IconButton icon="x" label="Dismiss" variant="ghost" size="xs" tooltip={false} className="pt-toast__close" />
      </Toast.Close>
    </Toast.Root>
  );
}
