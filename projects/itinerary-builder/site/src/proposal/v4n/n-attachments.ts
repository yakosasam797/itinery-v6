import type { IconName } from "@paryatech/ui";
import { uid } from "../model";

const fileTypes = {
  pdf: { label: "PDF", icon: "file-text" },
  doc: { label: "Word", icon: "file-text" },
  docx: { label: "Word", icon: "file-text" },
  xls: { label: "Excel", icon: "table" },
  xlsx: { label: "Excel", icon: "table" },
  csv: { label: "CSV", icon: "table" },
  ppt: { label: "PowerPoint", icon: "layout-grid" },
  pptx: { label: "PowerPoint", icon: "layout-grid" },
  txt: { label: "Text", icon: "file-text" },
  jpg: { label: "JPEG", icon: "image" },
  jpeg: { label: "JPEG", icon: "image" },
  png: { label: "PNG", icon: "image" },
  webp: { label: "WebP", icon: "image" },
} satisfies Record<string, { label: string; icon: IconName }>;

export const attachmentAccept = Object.keys(fileTypes).map((ext) => `.${ext}`).join(",");
export const attachmentSizeLimit = 10_000_000;

export interface ProposalAttachment {
  id: string;
  proposalId: string;
  name: string;
  size: number;
  addedAt: string;
  addedBy: string;
  blob?: Blob;
  removedAt?: string;
  removedBy?: string;
}

export function attachmentType(name: string): { label: string; icon: IconName } {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return name.includes(".") && Object.hasOwn(fileTypes, ext)
    ? fileTypes[ext as keyof typeof fileTypes]
    : { label: "File", icon: "file" };
}

const storeName = "attachments";
const proposalIndex = "by-proposal";

function openAttachmentDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("parya.proposal-attachments", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName, { keyPath: "id" });
      store.createIndex(proposalIndex, "proposalId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, result: (value: T) => void) => void,
): Promise<T> {
  const db = await openAttachmentDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      let value: T;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(transaction.error);
      run(transaction.objectStore(storeName), (result) => { value = result; });
    });
  } finally {
    db.close();
  }
}

export function proposalAttachments(proposalId: string) {
  return transact<ProposalAttachment[]>("readonly", (store, result) => {
    const request = store.index(proposalIndex).getAll(proposalId);
    request.onsuccess = () => result(request.result);
  });
}

export function addProposalAttachment(proposalId: string, file: File, actor: string) {
  if (attachmentType(file.name).label === "File" || file.size > attachmentSizeLimit) {
    return Promise.reject(new Error("Choose a supported file up to 10 MB."));
  }
  const attachment: ProposalAttachment = {
    id: uid(), proposalId, name: file.name, size: file.size,
    addedAt: new Date().toISOString(), addedBy: actor, blob: file,
  };
  return transact<ProposalAttachment>("readwrite", (store, result) => {
    store.add(attachment);
    result(attachment);
  });
}

export function removeProposalAttachment(proposalId: string, id: string, actor: string) {
  return transact<ProposalAttachment | undefined>("readwrite", (store, result) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const attachment: ProposalAttachment | undefined = request.result;
      if (!attachment || attachment.proposalId !== proposalId) return;
      if (attachment.removedAt) {
        result(attachment);
        return;
      }
      const { blob: _blob, ...metadata } = attachment;
      const removed = { ...metadata, removedAt: new Date().toISOString(), removedBy: actor };
      store.put(removed);
      result(removed);
    };
  });
}
