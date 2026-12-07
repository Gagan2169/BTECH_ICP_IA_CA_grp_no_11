import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Send } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { WhatsAppMessageHistory } from '../components/settings/WhatsAppMessageHistory';
import { WhatsAppPanel } from '../components/settings/WhatsAppPanel';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorNotice } from '../components/ui/ErrorNotice';
import { Field, TextArea, TextInput } from '../components/ui/Field';
import { Panel } from '../components/ui/Panel';
import { useToast } from '../components/ui/ToastProvider';
import { useWhatsAppActivity } from '../hooks/useWhatsAppActivity';
import { describeApiError } from '../lib/apiError';
import { formatDateTime } from '../lib/date';
import { connectWhatsApp, logoutWhatsApp, sendTestMessage } from '../lib/whatsappApi';

const CONNECTION_LABELS = {
  ready: 'Connected',
  qr_ready: 'Waiting for QR scan',
  initializing: 'Initializing',
  authenticated: 'Initializing',
  not_initialized: 'Not started',
  logged_out: 'Disconnected',
  disconnected: 'Disconnected',
  auth_failure: 'Connection failed',
  error: 'Connection failed',
  unavailable: 'WhatsApp module unavailable',
};

const IGNORED_MESSAGE_LABELS = {
  EMPTY_MESSAGE: 'The received message was empty.',
  FROM_SELF: 'It was sent from the linked bot account, not an authorized self-chat.',
  GROUP_MESSAGE: 'This came from a group chat. Munim only processes direct chats; send the command privately to the linked WhatsApp number.',
  STATUS_BROADCAST: 'Status broadcasts are not processed.',
  OWNER_NOT_CONFIGURED: 'No owner phone is configured.',
  UNAUTHORIZED_SENDER: 'Sender number does not match WHATSAPP_OWNER_NUMBER. For another phone, configure that sender; for self-chat, it must match the linked number.',
  SENDER_ID_UNRESOLVED: 'WhatsApp did not provide a phone number for this chat. Check that the linked WhatsApp Web session is current, then reconnect it.',
  UNSUPPORTED_TYPE: 'This message type is not supported.',
  MISSING_MESSAGE_ID: 'WhatsApp did not provide a message ID.',
  DUPLICATE: 'This message was already processed.',
};

export const WhatsAppPage = () => {
  const toast = useToast();
  const { data, status, error, reload } = useWhatsAppActivity();

  const [logoutOpen, setLogoutOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');

  const connection = data?.connection;
  const isConnected = Boolean(connection?.connected);

  const reconnect = async () => {
    setIsBusy(true);
    try {
      await connectWhatsApp();
      toast.info('WhatsApp client is starting. Refresh in a moment for its state.');
      await reload();
    } catch (connectError) {
      toast.error(describeApiError(connectError));
    } finally {
      setIsBusy(false);
    }
  };

  const disconnect = async () => {
    setIsBusy(true);
    try {
      await logoutWhatsApp();
      toast.success('WhatsApp session cleared on the server.');
      setLogoutOpen(false);
      await reload();
    } catch (logoutError) {
      toast.error(describeApiError(logoutError));
    } finally {
      setIsBusy(false);
    }
  };

  const submitTest = async (event) => {
    event.preventDefault();
    setIsBusy(true);
    try {
      const result = await sendTestMessage({ to: to.trim(), text: message.trim() });
      toast.success(`Test message sent to ${result.to}.`);
      setMessage('');
    } catch (sendError) {
      toast.error(describeApiError(sendError));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="WhatsApp"
        description="Connection state, the linked number and what the bot processed last."
        actions={
          <Button size="sm" variant="secondary" onClick={reload} isLoading={status === 'refreshing'}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh status
          </Button>
        }
      />

      {error ? <ErrorNotice message={error} onRetry={reload} className="mt-4" /> : null}

      <Panel className="mt-4 overflow-hidden">
        <div className="grid divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/40">Connection</p>
            <p className="mt-1.5 flex items-center gap-2 text-[14px] font-semibold text-ink">
              <span
                className={`size-1.5 rounded-full ${
                  isConnected ? 'bg-credit' : connection?.status === 'error' ? 'bg-scarlet' : 'bg-ink/30'
                }`}
                aria-hidden="true"
              />
              {CONNECTION_LABELS[connection?.status] ?? 'Reading status…'}
            </p>
            <p className="mt-1 text-[11.5px] tabular-nums text-ink/45">
              {connection?.linkedNumber ? `Linked: ${connection.linkedNumber}` : 'No linked number reported'}
            </p>
            {isConnected ? (
              <p className="mt-1 text-[11.5px] text-ink/45">
                {connection.selfChatEnabled
                  ? 'Self-chat is enabled for the linked account. Messages from another phone must still match WHATSAPP_OWNER_NUMBER.'
                  : connection.ownerConfigured
                    ? 'Self-chat requires WHATSAPP_OWNER_NUMBER to match the linked number. For another phone, configure that sender number.'
                    : 'Set WHATSAPP_OWNER_NUMBER to the sending phone, then restart the server.'}
              </p>
            ) : null}
            {connection?.connectedAt ? (
              <p className="text-[11.5px] text-ink/35">Since {formatDateTime(connection.connectedAt)}</p>
            ) : null}
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/40">
              Last message received
            </p>
            {data?.lastMessage ? (
              <>
                <p className="mt-1.5 text-[14px] font-semibold text-ink">
                  {formatDateTime(data.lastMessage.receivedAt) ?? '—'}
                </p>
                <p className="mt-1 text-[11.5px] text-ink/45">
                  {data.lastMessage.kind} · {data.lastMessage.senderNumber || 'unknown sender'} ·{' '}
                  {data.lastMessage.status}
                </p>
              </>
            ) : (
              <p className="mt-1.5 text-[13px] text-ink/45">No message stored yet</p>
            )}
            <p className="mt-1 text-[11px] text-ink/40">
              Events seen since restart: {connection?.incomingEventCount ?? 0} · skipped: {connection?.ignoredMessageCount ?? 0}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/40">
              Last successful processing
            </p>
            <p className="mt-1.5 text-[14px] font-semibold text-ink">
              {data?.lastProcessing?.lastSuccessAt
                ? formatDateTime(data.lastProcessing.lastSuccessAt)
                : 'None yet'}
            </p>
            <p className="mt-1 text-[11.5px] text-ink/45">
              {data?.lastProcessing
                ? `${data.lastProcessing.totalCount} messages · ${data.lastProcessing.failedCount} failed`
                : '—'}
            </p>
            <p className="mt-1 text-[11.5px] text-ink/45">
              {data?.pendingCount ? `${data.pendingCount} waiting for confirmation` : 'Nothing pending'}
            </p>
          </div>
        </div>

        {connection?.lastIgnoredMessage ? (
          <p className="border-t border-rule bg-debit-soft px-5 py-2.5 text-[11.5px] leading-relaxed text-ink/70">
            Latest skipped message: {IGNORED_MESSAGE_LABELS[connection.lastIgnoredMessage.reason] ?? connection.lastIgnoredMessage.reason}
            {' '}Received {formatDateTime(connection.lastIgnoredMessage.receivedAt) ?? 'recently'}.
            {connection.ignoredMessageCount
              ? ` ${connection.ignoredMessageCount} skipped since the server started.`
              : ''}
          </p>
        ) : null}

        {connection?.lastError ? (
          <p className="border-t border-rule bg-scarlet-soft px-5 py-2.5 text-[11.5px] leading-relaxed text-scarlet-deep">
            {connection.lastError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-rule px-5 py-3">
          <Button size="sm" onClick={reconnect} isLoading={isBusy} disabled={isBusy}>
            {isConnected ? 'Restart client' : 'Start client'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setLogoutOpen(true)}
            disabled={isBusy || !connection}
          >
            Log out session
          </Button>
          <Link
            to="/pending-actions"
            className="text-[12px] font-semibold text-ink/55 underline decoration-ink/25 underline-offset-2 hover:text-ink"
          >
            Pending actions
          </Link>
          <Link
            to="/voice-logs"
            className="text-[12px] font-semibold text-ink/55 underline decoration-ink/25 underline-offset-2 hover:text-ink"
          >
            Voice logs
          </Link>
        </div>
      </Panel>

      <WhatsAppMessageHistory />

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <WhatsAppPanel />

        <Panel className="p-5">
          <h2 className="text-[13px] font-semibold text-ink">Send a test message</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink/45">
            Goes out through the same client the bot uses. Leave the number empty to message the
            configured owner number.
          </p>

          <form className="mt-3 flex flex-col gap-3" onSubmit={submitTest} noValidate>
            <Field label="Recipient number" htmlFor="test-to" hint="Digits with country code, e.g. 918869860656">
              <TextInput
                id="test-to"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                placeholder="918869860656"
                inputMode="tel"
                autoComplete="off"
                className="tabular-nums"
              />
            </Field>

            <Field label="Message" htmlFor="test-message">
              <TextArea
                id="test-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={3}
                placeholder="Munim AI test message."
                maxLength={500}
              />
            </Field>

            <Button size="sm" type="submit" isLoading={isBusy} disabled={isBusy || !isConnected}>
              <Send className="size-3.5" aria-hidden="true" />
              Send test message
            </Button>
            {!isConnected ? (
              <p className="text-[11.5px] text-ink/45">
                The client is not connected, so sending is unavailable.
              </p>
            ) : null}
          </form>
        </Panel>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={disconnect}
        title="Log out the WhatsApp session?"
        description="The saved session is deleted from the server disk. You will have to scan the QR again."
        confirmLabel="Log out"
        tone="danger"
        isLoading={isBusy}
      />
    </>
  );
};

export default WhatsAppPage;
