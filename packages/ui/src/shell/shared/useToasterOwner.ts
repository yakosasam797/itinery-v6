import { useEffect, useState } from "react";

/*
 * AppShell mounts the Toaster, but a page can briefly hold two shells (route transitions,
 * galleries, docs). Only the first mounted shell renders it so toasts never show twice.
 */
const owners = new Set<object>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function useToasterOwner(): boolean {
  const [token] = useState(() => ({}));
  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => {
    owners.add(token);
    const update = () => setIsOwner(owners.values().next().value === token);
    listeners.add(update);
    notify();
    return () => {
      owners.delete(token);
      listeners.delete(update);
      notify();
    };
  }, [token]);
  return isOwner;
}
