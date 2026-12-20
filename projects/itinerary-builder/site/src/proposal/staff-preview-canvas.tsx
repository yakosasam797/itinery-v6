import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Icon, IconButton, SegmentedControl, TextLink } from "@paryatech/ui";
import "./staff-preview-canvas.css";

const devices = [
  { value: "desktop", label: "Desktop" },
  { value: "mobile", label: "Mobile" },
];

export function JourneyCustomerPreviewCanvas({ backHref, children }: {
  backHref: string;
  children: ReactNode;
}) {
  const [mobile, setMobile] = useState(false);

  return <main className="customer-preview-full" data-preview-device={mobile ? "mobile" : "desktop"}>
    <header className="journey-customer-preview__toolbar">
      <TextLink className="journey-customer-preview__back" href={backHref}>
        <Icon name="arrow-left" size="md" />
        Back to proposal preview
      </TextLink>
      <IconButton icon="devices" size="sm" variant={mobile ? "primary" : "outline"}
        label={mobile ? "View desktop preview" : "View mobile preview"} onClick={() => setMobile((current) => !current)} />
    </header>
    <div className="cx-public journey-customer-preview__frame">{children}</div>
  </main>;
}

export function StaffPreviewCanvas({ children, clientToolbar, defaultDevice = "desktop" }: {
  children: ReactNode;
  clientToolbar?: { back: ReactNode; picker?: ReactNode };
  defaultDevice?: "desktop" | "mobile";
}) {
  const [selectedDevice, setDevice] = useState<string>();
  const device = selectedDevice ?? defaultDevice;
  const toolbar = clientToolbar && (clientToolbar.picker ? "examples" : "record");

  return (
    <div className="customer-preview-canvas" data-device={device} data-client-preview={toolbar}
      data-theme={clientToolbar ? undefined : "light"}>
      <div className="customer-preview-canvas__toolbar">
        {clientToolbar && <div className="customer-preview-canvas__back">{clientToolbar.back}</div>}
        {clientToolbar?.picker}
        <SegmentedControl aria-label="Preview device" size="sm" className="customer-preview-canvas__device"
          options={devices} value={device} onValueChange={setDevice} />
      </div>
      <div className="customer-preview-canvas__frame">{children}</div>
    </div>
  );
}

export function V4PreviewCanvas({ children, device, documentRef, fitViewport, actualSize = false }: {
  children: ReactNode;
  device: string;
  documentRef: RefObject<HTMLDivElement | null>;
  fitViewport?: boolean;
  actualSize?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = frame.current;
    const document = documentRef.current;
    if (!viewport || !document) return;
    let animation = 0;
    const resize = () => {
      if (fitViewport) {
        viewport.style.setProperty("--v4-frame-top", `${Math.max(0, viewport.getBoundingClientRect().top)}px`);
      }
      const scale = actualSize ? 1 : viewport.clientWidth / document.offsetWidth;
      viewport.style.setProperty("--v4-document-scale", String(scale));
      viewport.style.setProperty("--v4-document-height", `${document.offsetHeight * scale}px`);
    };
    const scheduleResize = () => {
      cancelAnimationFrame(animation);
      animation = requestAnimationFrame(resize);
    };
    const observer = new ResizeObserver(fitViewport ? scheduleResize : resize);
    observer.observe(viewport);
    observer.observe(document);
    if (fitViewport) {
      const preview = viewport.closest(".v4-preview");
      if (preview) observer.observe(preview);
      window.addEventListener("resize", scheduleResize);
    }
    resize();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animation);
      if (fitViewport) window.removeEventListener("resize", scheduleResize);
    };
  }, [actualSize, device, documentRef, fitViewport]);
  return <div className="v4-preview-canvas" data-device={device} data-actual-size={actualSize || undefined}>
    <div ref={frame} className="v4-preview-frame" role={actualSize ? "region" : undefined} aria-label={actualSize ? "Desktop preview at actual size" : undefined} tabIndex={actualSize ? 0 : undefined}>
      <div ref={documentRef} data-staff-document data-theme="light">{children}</div>
    </div>
  </div>;
}
