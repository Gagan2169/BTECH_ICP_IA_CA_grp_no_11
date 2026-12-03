import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send, RotateCw } from 'lucide-react';
import { submitChatInput } from '../../lib/chatInputApi';
import { describeApiError } from '../../lib/apiError';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';

const createRequestId = () => {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  throw new Error('This browser cannot create a secure request id. Update your browser and try again.');
};

export const ChatInputCard = ({ onProcessed }) => {
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [pendingRetry, setPendingRetry] = useState(null);
  const [requestError, setRequestError] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isSending]);

  const processPayload = async (payload) => {
    setIsSending(true);
    setRequestError(null);
    try {
      const result = await submitChatInput(payload);
      setPendingRetry(result.processing ? payload : null);
      setMessages((current) => [...current, {
        role: 'assistant',
        text: result.reply || 'Command processed.',
        result,
        retryable: Boolean(result.processing),
        processing: Boolean(result.processing),
      }]);
      onProcessed?.();
    } catch (error) {
      const message = describeApiError(error);
      setPendingRetry(payload);
      setRequestError(message);
      setMessages((current) => [...current, {
        role: 'assistant',
        text: message,
        retryable: true,
      }]);
    } finally {
      setIsSending(false);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || isSending || pendingRetry) return;

    let payload;
    try {
      payload = { text, idempotencyKey: createRequestId() };
    } catch (error) {
      setRequestError(error.message);
      return;
    }

    setDraft('');
    setRequestError(null);
    setMessages((current) => [...current, { role: 'user', text }]);
    await processPayload(payload);
  };

  const retryMessage = async () => {
    if (!pendingRetry || isSending) return;
    setMessages((current) => current.filter((message) => !message.retryable));
    await processPayload(pendingRetry);
  };

  return (
    <Panel className="mt-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
          <MessageCircle className="size-[18px]" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[13px] font-semibold text-ink">Chat with Munim</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink/50">
            Type a Hindi or Hinglish command. Each message is handled separately; unclear entries wait for your confirmation.
          </p>
        </div>
      </div>

      <div className="mt-4 max-h-80 min-h-24 space-y-3 overflow-y-auto rounded-container border border-rule bg-paper-soft p-3">
        {messages.length === 0 ? (
          <p className="text-[12px] leading-relaxed text-ink/50">
            Try “Ramesh ko 500 rupaye udhaar diye” or “Sita ka balance batao”.
          </p>
        ) : null}
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed ${
                message.role === 'user'
                  ? 'bg-brand text-white'
                  : 'border border-rule bg-paper text-ink'
              }`}
            >
              <p className="whitespace-pre-wrap break-words">{message.text}</p>
              {message.result?.error ? (
                <p className="mt-2 break-words border-t border-rule pt-2 text-[11px] text-scarlet-deep">
                  Processing detail: {message.result.error}
                </p>
              ) : null}
              {message.retryable ? (
                <button
                  type="button"
                  onClick={retryMessage}
                  disabled={isSending}
                  className="mt-2 inline-flex items-center gap-1.5 font-semibold underline underline-offset-2 disabled:opacity-50"
                >
                  <RotateCw className="size-3.5" aria-hidden="true" />
                  {isSending ? 'Checking…' : message.processing ? 'Check status' : 'Retry safely'}
                </button>
              ) : null}
              {message.result?.status === 'NEEDS_CONFIRMATION' ? (
                <Link
                  to="/pending-actions"
                  className="mt-2 block font-semibold underline underline-offset-2"
                >
                  Review in Pending Actions
                </Link>
              ) : null}
              {message.result?.contactCreated && message.result.contactId ? (
                <Link
                  to={`/contacts/${message.result.contactId}`}
                  className="mt-2 block font-semibold underline underline-offset-2"
                >
                  Add this customer’s phone number
                </Link>
              ) : null}
            </div>
          </div>
        ))}
        {isSending ? (
          <p role="status" className="text-[11.5px] text-ink/45">Munim is processing…</p>
        ) : null}
        <div ref={messagesEndRef} />
      </div>

      {requestError ? (
        <p role="alert" className="mt-2 text-[11.5px] text-scarlet-deep">
          {pendingRetry
            ? 'The request may have reached the server. Retry safely before sending another command.'
            : requestError}
        </p>
      ) : null}

      <form onSubmit={sendMessage} className="mt-3 flex items-end gap-2">
        <label className="sr-only" htmlFor="chat-command">Message Munim</label>
        <textarea
          id="chat-command"
          rows="2"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Apna command yahan likhein…"
          maxLength={1000}
          disabled={isSending || Boolean(pendingRetry)}
          className="min-h-11 flex-1 resize-y rounded-container border border-rule bg-paper px-3 py-2 text-[12.5px] text-ink placeholder:text-ink/40 disabled:opacity-60"
        />
        <Button
          type="submit"
          size="sm"
          disabled={!draft.trim() || isSending || Boolean(pendingRetry)}
          aria-label="Send message"
        >
          <Send className="size-3.5" aria-hidden="true" />
          Send
        </Button>
      </form>
    </Panel>
  );
};

export default ChatInputCard;
