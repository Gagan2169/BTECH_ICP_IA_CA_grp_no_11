import { useConnection } from '../../context/ConnectionContext';
import { formatDateTime, formatDuration } from '../../lib/date';
import { Button } from '../ui/Button';
import { DetailList } from '../ui/DetailList';
import { Drawer } from '../ui/Drawer';

/**
 * Development-facing detail. Everything shown is taken from the request that
 * actually ran; no environment secrets are included.
 */
export const RequestDetailsDrawer = ({ open, onClose }) => {
  const { request, error, message, database, status, check } = useConnection();

  const items = [
    { label: 'Method', value: request?.method, mono: true },
    { label: 'URL', value: request?.url, mono: true, stacked: true },
    { label: 'HTTP status', value: request?.httpStatus ?? 'No response', mono: true },
    { label: 'Duration', value: formatDuration(request?.durationMs), mono: true },
    { label: 'Checked at', value: formatDateTime(request?.checkedAt) },
    { label: 'Response', value: message ?? 'No message returned' },
    {
      label: 'Error',
      value: error ?? 'None',
      tone: error ? 'error' : undefined,
    },
    {
      label: 'Database',
      value: database?.state ?? 'Not probed',
      hint: database?.database ? `Database ${database.database}` : undefined,
    },
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Request details"
      description="Latest call to the health endpoint"
      footer={
        <Button
          variant="secondary"
          onClick={check}
          isLoading={status === 'checking'}
          disabled={status === 'checking'}
          className="w-full"
        >
          Run the check again
        </Button>
      }
    >
      <DetailList items={items} />
      <p className="mt-5 border-t border-rule pt-3 text-[11.5px] leading-relaxed text-ink/40">
        The request uses the base URL from client/.env (VITE_API_BASE_URL). Server secrets are never
        sent to the browser.
      </p>
    </Drawer>
  );
};

export default RequestDetailsDrawer;
