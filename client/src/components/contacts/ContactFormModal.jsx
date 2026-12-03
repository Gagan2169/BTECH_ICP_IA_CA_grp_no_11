import { useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import { Field, TextArea, TextInput } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/ToastProvider';
import { createContact, updateContact } from '../../lib/contactsApi';
import { describeApiError } from '../../lib/apiError';

/** Add or edit a customer. Name is required; phone and notes are optional. */
export const ContactFormModal = ({ open, onClose, contact = null, onSaved }) => {
  const toast = useToast();
  const isEdit = Boolean(contact);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(contact?.name ?? '');
    setPhone(contact?.phone ?? '');
    setNotes(contact?.notes ?? '');
    setErrors({});
    setIsSaving(false);
  }, [open, contact]);

  const submit = async (event) => {
    event.preventDefault();

    if (!name.trim()) {
      setErrors({ name: 'A name is required.' });
      return;
    }

    setErrors({});
    setIsSaving(true);

    const payload = {
      name: name.trim(),
      phone: phone.trim() || null,
      notes: notes.trim() || '',
    };

    try {
      const saved = isEdit
        ? await updateContact(contact.id, payload)
        : await createContact(payload);

      toast.success(isEdit ? `${saved.name} updated.` : `${saved.name} added to your khata.`);
      onSaved?.(saved);
      onClose();
    } catch (error) {
      toast.error(describeApiError(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit customer' : 'Add contact'}
      description={
        isEdit
          ? 'Name, phone and notes only. Balances change through transactions.'
          : 'New customers start with a zero balance.'
      }
      footer={
        <>
          <Button variant="quiet" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button size="sm" onClick={submit} isLoading={isSaving} disabled={isSaving}>
            {isEdit ? 'Save changes' : 'Add contact'}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label="Name" htmlFor="contact-name" required error={errors.name}>
          <TextInput
            id="contact-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ramesh Kumar"
            autoComplete="off"
            maxLength={120}
            autoFocus
          />
        </Field>

        <Field
          label="Phone number"
          htmlFor="contact-phone"
          hint="Used to match WhatsApp messages and search."
        >
          <TextInput
            id="contact-phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="919876543210"
            inputMode="tel"
            autoComplete="off"
            maxLength={20}
            className="tabular-nums"
          />
        </Field>

        <Field label="Notes" htmlFor="contact-notes" hint="Optional. Shop, area, what they usually buy.">
          <TextArea
            id="contact-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Sector 4 kirana, pays on Sunday"
            maxLength={500}
          />
        </Field>
      </form>
    </Modal>
  );
};

export default ContactFormModal;
