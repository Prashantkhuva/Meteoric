// Tiny store so any CTA (navbar, contact page, ...) can open the enquiry modal that Navbar mounts.
// Same pattern as cal-modal-store.
let listener: (() => void) | null = null;
let pending = false;

export function openRequestModal() {
  if (listener) listener();
  else pending = true;
}

export function registerRequestModal(fn: () => void) {
  listener = fn;
  if (pending) {
    pending = false;
    fn();
  }
  return () => {
    if (listener === fn) listener = null;
  };
}
