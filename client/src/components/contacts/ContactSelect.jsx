import { useContacts } from '../../hooks/useContacts';
import { SelectInput } from '../ui/Field';

/**
 * A plain select over the owner's active customers, with the balance shown so
 * the right person is picked when two names are similar.
 */
export const ContactSelect = ({ id, value, onChange, contacts: provided, includeArchived = false }) => {
  const query = useContacts({ includeInactive: includeArchived });
  const contacts = provided ?? query.data?.contacts ?? [];

  return (
    <SelectInput id={id} value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
      <option value="">
        {query.status === 'loading' && !provided ? 'Loading customers…' : 'Choose a customer'}
      </option>
      {contacts.map((contact) => (
        <option key={contact.id} value={contact.id}>
          {contact.name}
          {contact.phone ? ` · ${contact.phone}` : ''}
          {contact.isActive === false ? ' (archived)' : ''}
        </option>
      ))}
    </SelectInput>
  );
};

export default ContactSelect;
