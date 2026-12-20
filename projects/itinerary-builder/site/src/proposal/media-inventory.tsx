import { useId, useState, useSyncExternalStore, type DragEvent } from "react";
import { Icon } from "../../../src/index";
import { images, uid } from "./model";

type MediaKind = "image" | "video" | "document";
interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  url: string;
  mime: string;
}
let assets: MediaAsset[] = [
  {
    id: "bali-cover",
    name: "Bali destination cover",
    kind: "image",
    url: images.cover,
    mime: "image/jpeg",
  },
  {
    id: "resort-exterior",
    name: "Resort exterior",
    kind: "image",
    url: images.stay,
    mime: "image/jpeg",
  },
  {
    id: "temple-visit",
    name: "Temple visit",
    kind: "image",
    url: images.temple,
    mime: "image/jpeg",
  },
  {
    id: "coastal-sunset",
    name: "Coastal sunset",
    kind: "image",
    url: images.coast,
    mime: "image/jpeg",
  },
];
const listeners = new Set<() => void>();
export function storeMediaAsset(name: string, kind: MediaKind, url: string, mime: string): MediaAsset {
  const asset = { id: uid(), name, kind, url, mime };
  assets = [...assets, asset];
  listeners.forEach((listener) => listener());
  return asset;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const allowed = {
  image: ["image/jpeg", "image/png", "image/webp"],
  video: ["video/mp4", "video/webm"],
  document: [
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
};
export function MediaInventory({
  label,
  value,
  onChange,
  kind = "image",
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  kind?: MediaKind;
}) {
  const id = useId();
  const items = useSyncExternalStore(subscribe, () => assets);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const acceptAsset = (asset: MediaAsset) => {
    if (asset.kind !== kind) {
      setError(`Choose a ${kind} from the inventory.`);
      return;
    }
    onChange(asset.url);
    setError("");
  };
  const readFile = (file: File) => {
    if (!allowed[kind].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError(
        `Choose a supported ${kind} file smaller than 2 MB for this local workspace.`,
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const asset = storeMediaAsset(file.name, kind, String(reader.result), file.type);
      acceptAsset(asset);
    };
    reader.onerror = () =>
      setError("This file could not be read. Try another file.");
    reader.readAsDataURL(file);
  };
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      readFile(file);
      return;
    }
    try {
      const asset = JSON.parse(
        event.dataTransfer.getData("application/x-parya-media"),
      ) as MediaAsset;
      if (assets.some((item) => item.id === asset.id)) acceptAsset(asset);
      else setError("Drag a file or choose media from this inventory.");
    } catch {
      setError("Drag a file or choose media from this inventory.");
    }
  };
  return (
    <section className="ps-media-inventory" aria-label={label}>
      <h3>{label}</h3>
      <div
        className={`ps-media-drop ${over ? "is-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        data-testid={`media-drop-${kind}`}
      >
        <Icon name="upload" />
        <div>
          <strong>Drop a {kind} here</strong>
          <p>Upload from your device or drag from the media inventory below.</p>
          <label htmlFor={id}>Choose file</label>
          <input
            id={id}
            aria-label={`Upload ${label}`}
            type="file"
            accept={allowed[kind].join(",")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) readFile(file);
              event.target.value = "";
            }}
          />
        </div>
      </div>
      {value && (
        <div className="ps-media-selected">
          <Icon name="check-circle" size="sm" />
          {kind === "image" ? (
            <img src={value} alt="Selected inventory media" />
          ) : kind === "video" ? (
            <video controls preload="metadata" src={value} />
          ) : (
            <span>Document attached</span>
          )}
          <button type="button" onClick={() => onChange("")}>
            Remove {kind}
          </button>
        </div>
      )}
      <div className="ps-media-stock-heading">
        <span>Media inventory</span>
        <small>Click to use, or drag to the upload area</small>
      </div>
      <div className="ps-media-stock">
        {items
          .filter((asset) => asset.kind === kind)
          .map((asset) => (
            <button
              key={asset.id}
              type="button"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "copy";
                event.dataTransfer.setData(
                  "application/x-parya-media",
                  JSON.stringify(asset),
                );
              }}
              aria-label={`Use ${asset.name}`}
              onClick={() => acceptAsset(asset)}
            >
              {kind === "image" ? (
                <img src={asset.url} alt="" />
              ) : (
                <Icon name={kind === "video" ? "devices" : "file-text"} />
              )}
              <span>{asset.name}</span>
            </button>
          ))}
      </div>
      {items.filter((asset) => asset.kind === kind).length === 0 && (
        <p className="ps-media-no-assets">
          No {kind}s in this example inventory yet. Upload one to add it.
        </p>
      )}
      {error && (
        <p className="ps-error" role="alert">
          {error}
        </p>
      )}
      <small className="ps-media-local-note">
        Local demo: up to 2 MB per file. CRM media storage is not connected.
      </small>
    </section>
  );
}
