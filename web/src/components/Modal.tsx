import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Button, Dialog, DialogBody, DialogContent, DialogSurface, DialogTitle } from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";

type ModalProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  busy?: boolean;
  className?: string;
  closeLabel?: string;
  children: ReactNode;
};

export function Modal({ open, title, onClose, busy, className = "", closeLabel = "关闭", children }: ModalProps) {
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) surface.current?.querySelector<HTMLInputElement>('input:not([type="file"]):enabled')?.focus();
  }, [open]);

  return (
    <Dialog inertTrapFocus open={open} onOpenChange={(_, data) => { if (!data.open && !busy) onClose(); }}>
      <DialogSurface ref={surface} className={`qrai-modal ${className}`}>
        <DialogBody>
          <DialogTitle action={
            <Button appearance="subtle" aria-label={closeLabel} icon={<DismissRegular/>} disabled={busy} onClick={onClose}/>
          }>{title}</DialogTitle>
          <DialogContent>{children}</DialogContent>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
