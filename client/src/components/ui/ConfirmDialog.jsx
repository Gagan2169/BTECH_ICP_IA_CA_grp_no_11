import { Button } from './Button';
import { Modal } from './Modal';

/**
 * Confirmation for actions that change money or visibility. The consequence is
 * stated in the body, not hidden behind a generic "Are you sure?".
 */
export const ConfirmDialog = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  isLoading = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    description={description}
    size="sm"
    footer={
      <>
        <Button variant="quiet" size="sm" onClick={onClose} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          size="sm"
          onClick={onConfirm}
          isLoading={isLoading}
          disabled={isLoading}
        >
          {confirmLabel}
        </Button>
      </>
    }
  >
    {details ? <div className="text-[13px] leading-relaxed text-ink/70">{details}</div> : null}
  </Modal>
);

export default ConfirmDialog;
