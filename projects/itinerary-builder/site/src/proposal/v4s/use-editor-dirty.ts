import { useLayoutEffect } from "react";

/** Let the record guard navigation while a form has unapplied changes. */
export function useEditorDirty(setDirty: ((dirty: boolean) => void) | undefined, dirty: boolean) {
  useLayoutEffect(() => {
    if (!setDirty) return;
    setDirty(dirty);
    return () => { if (dirty) setDirty(false); };
  }, [dirty, setDirty]);
}
