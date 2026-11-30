import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  fetchConversations,
  startConversation,
  fetchMessages,
  sendMessage,
  deleteConversation,
  clearConversationHistory
} from '../services/messageService';

const POLL_MS = 5000;

const formatTime = (iso) => {
  if (!iso) return '';

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

export default function Messages() {
  const { user, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialConvId = searchParams.get('conversation');

  const [conversations, setConversations] = useState([]);
  const [conversationsLoaded, setConversationsLoaded] = useState(false);
  const [activeId, setActiveId] = useState(initialConvId || null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [starting, setStarting] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const bottomRef = useRef(null);
  const messageListRef = useRef(null);
  const pollEpochRef = useRef(0);

  const selectConversation = useCallback(
    (conversationId) => {
      setActiveId(conversationId || null);
      if (conversationId) {
        setSearchParams({ conversation: conversationId }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
    },
    [setSearchParams]
  );

  const loadConversations = useCallback(async () => {
    if (!token) return;
    const epoch = pollEpochRef.current;

    try {
      const data = await fetchConversations(token);
      if (epoch !== pollEpochRef.current) return;
      setConversations(data.conversations || []);
      setConversationsLoaded(true);
    } catch (err) {
      if (epoch !== pollEpochRef.current) return;
      setError(err.error || err.message || 'Failed to load conversations.');
    }
  }, [token]);

  useEffect(() => {
    if (!user || !token) return undefined;

    loadConversations();

    const timer = setInterval(loadConversations, POLL_MS);

    return () => clearInterval(timer);
  }, [user, token, loadConversations]);

  // Redirect away from an active chat if it no longer exists in loaded conversations
  useEffect(() => {
    if (!conversationsLoaded || !activeId) return;
    const stillExists = conversations.some((c) => c.id === activeId);
    if (!stillExists) {
      setMessages([]);
      setDraft('');
      selectConversation(null);
    }
  }, [conversations, conversationsLoaded, activeId, selectConversation]);

  // Close confirmation modal on Escape key
  useEffect(() => {
    if (!confirmModal) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !deleting) {
        setConfirmModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmModal, deleting]);

  useEffect(() => {
    if (!activeId || !token) return undefined;

    let cancelled = false;
    let latest = null;

    setMessages([]);

    const load = async () => {
      try {
        const data = await fetchMessages(token, activeId, latest);

        const incoming = data.messages || [];

        if (cancelled || incoming.length === 0) return;

        latest = incoming[incoming.length - 1].createdAt;

        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));

          return [...prev, ...incoming.filter((m) => !seen.has(m.id))];
        });
      } catch (err) {
        if (!cancelled) {
          setError(err.error || err.message || 'Failed to load messages.');
        }
      }
    };

    load();

    const timer = setInterval(load, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeId, token]);

  useEffect(() => {
    if (!activeId) return;

    const container = messageListRef.current;

    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, activeId]);

  const handleSend = async (e) => {
    e.preventDefault();

    if (!draft.trim() || !activeId || sending) return;

    setSending(true);
    setError('');
    setStatusMessage('');

    try {
      const { message } = await sendMessage(token, activeId, draft);

      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message]
      );

      setDraft('');
      loadConversations();
    } catch (err) {
      setError(err.error || err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleStart = async (e) => {
    e.preventDefault();

    if (!newEmail.trim() || starting) return;

    setStarting(true);
    setError('');
    setStatusMessage('');

    try {
      const { conversation } = await startConversation(
        token,
        newEmail.trim(),
        newMessage
      );

      setNewEmail('');
      setNewMessage('');

      await loadConversations();
      selectConversation(conversation.id);
    } catch (err) {
      setError(err.error || err.message || 'Failed to start conversation.');
    } finally {
      setStarting(false);
    }
  };

  const openDeleteSingleModal = (conversation) => {
    setError('');
    setStatusMessage('');
    setConfirmModal({
      type: 'single',
      conversationId: conversation.id,
      recipientEmail: conversation.otherUser?.email || 'this user'
    });
  };

  const openClearHistoryModal = () => {
    setError('');
    setStatusMessage('');
    setConfirmModal({
      type: 'clear',
      count: conversations.length
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmModal || deleting || !token) return;

    setDeleting(true);
    setError('');

    try {
      if (confirmModal.type === 'single') {
        const targetId = confirmModal.conversationId;
        const result = await deleteConversation(token, targetId);

        pollEpochRef.current += 1;
        setConversations((prev) => prev.filter((c) => c.id !== targetId));

        if (activeId === targetId) {
          setMessages([]);
          setDraft('');
          selectConversation(null);
        }

        setStatusMessage(
          result.message || 'Conversation removed from your chat history.'
        );
      } else {
        const result = await clearConversationHistory(token);

        pollEpochRef.current += 1;
        setConversations([]);
        setMessages([]);
        setDraft('');
        selectConversation(null);

        setStatusMessage(
          result.message || 'Chat history cleared successfully.'
        );
      }

      setConfirmModal(null);
    } catch (err) {
      setError(
        err.error ||
          err.message ||
          (confirmModal.type === 'single'
            ? 'Failed to delete conversation.'
            : 'Failed to clear chat history.')
      );
      setConfirmModal(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  const active = conversations.find((c) => c.id === activeId);

  return (
    <main className="cc-messages-page">
      <header className="cc-messages-page-header">
        <div>
          <h1>Messages</h1>
          <p>Connect and communicate with other CareerConnect users.</p>
        </div>
      </header>

      {error && (
        <div className="cc-messages-alert" role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="cc-messages-status" role="status" aria-live="polite">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss notice"
          >
            ×
          </button>
        </div>
      )}

      <div className="cc-messages-layout">
        <aside className="cc-messages-sidebar" aria-label="Conversations">
          <div className="cc-messages-new">
            <h2>New conversation</h2>
            <p>Start a conversation with another user.</p>

            <form onSubmit={handleStart}>
              <label htmlFor="cc-recipient-email">Recipient email</label>

              <input
                id="cc-recipient-email"
                type="email"
                placeholder="name@example.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                autoComplete="off"
                required
              />

              <label htmlFor="cc-first-message">
                First message
                <span className="cc-messages-optional"> (optional)</span>
              </label>

              <textarea
                id="cc-first-message"
                placeholder="Write your first message..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                maxLength={2000}
                rows={3}
              />

              <button
                className="cc-messages-primary-button"
                type="submit"
                disabled={starting}
              >
                {starting ? 'Starting...' : '+ Start conversation'}
              </button>
            </form>
          </div>

          <div className="cc-messages-list">
            <div className="cc-messages-list-header">
              <div className="cc-messages-list-title">
                <h2>Conversations</h2>
                <span className="cc-messages-list-count">
                  {conversations.length}
                </span>
              </div>

              {conversations.length > 0 && (
                <button
                  type="button"
                  className="cc-messages-clear-button"
                  onClick={openClearHistoryModal}
                  disabled={deleting}
                >
                  Clear History
                </button>
              )}
            </div>

            {conversations.length === 0 ? (
              <div className="cc-messages-list-empty">
                No conversations yet.
              </div>
            ) : (
              conversations.map((c) => {
                const selected = c.id === activeId;
                const unread = Number(c.unreadCount) || 0;
                const otherEmail = c.otherUser?.email || 'Unknown user';

                return (
                  <div
                    key={c.id}
                    className={
                      'cc-messages-conversation-item' +
                      (selected ? ' is-active' : '')
                    }
                  >
                    <button
                      type="button"
                      className={
                        'cc-messages-conversation' +
                        (selected ? ' is-active' : '')
                      }
                      aria-pressed={selected}
                      onClick={() => {
                        selectConversation(c.id);
                        setError('');
                        setStatusMessage('');
                      }}
                    >
                      <span className="cc-messages-avatar">
                        {otherEmail.charAt(0).toUpperCase()}
                      </span>

                      <span className="cc-messages-conversation-info">
                        <span className="cc-messages-conversation-email">
                          {otherEmail}
                        </span>

                        <span className="cc-messages-conversation-role">
                          {c.otherUser?.role || 'User'}
                        </span>

                        <span className="cc-messages-conversation-preview">
                          {c.lastMessage
                            ? c.lastMessage.body.slice(0, 60)
                            : 'No messages yet'}
                        </span>
                      </span>

                      {unread > 0 && (
                        <span
                          className="cc-messages-unread"
                          aria-label={`${unread} unread messages`}
                        >
                          {unread}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      className="cc-messages-delete-icon-btn"
                      aria-label={`Delete conversation with ${otherEmail}`}
                      title="Delete conversation"
                      onClick={() => openDeleteSingleModal(c)}
                      disabled={deleting}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        <section className="cc-messages-thread" aria-label="Message thread">
          {!active ? (
            <div className="cc-messages-placeholder">
              <div className="cc-messages-placeholder-icon" aria-hidden="true">
                ✉
              </div>
              <h2>Your conversations</h2>
              <p>
                Select a conversation from the list, or start a new one to begin
                messaging.
              </p>
            </div>
          ) : (
            <>
              <div className="cc-messages-thread-header">
                <div className="cc-messages-thread-header-left">
                  <div className="cc-messages-avatar">
                    {(active.otherUser?.email || '?').charAt(0).toUpperCase()}
                  </div>

                  <div className="cc-messages-thread-user">
                    <h2>{active.otherUser?.email || 'Unknown user'}</h2>
                    <p>{active.otherUser?.role || 'User'}</p>
                  </div>
                </div>

                <button
                  type="button"
                  className="cc-messages-thread-delete-btn"
                  onClick={() => openDeleteSingleModal(active)}
                  disabled={deleting}
                >
                  <TrashIcon />
                  <span>Delete Chat</span>
                </button>
              </div>

              <div
                ref={messageListRef}
                className="cc-messages-thread-body"
                role="log"
                aria-label="Conversation messages"
                aria-live="polite"
                aria-relevant="additions"
              >
                {messages.length === 0 && (
                  <p className="cc-messages-thread-empty">
                    No messages yet. Say hello!
                  </p>
                )}

                {messages.map((m) => {
                  const mine = String(m.senderId) === String(user.id);

                  return (
                    <div
                      key={m.id}
                      className={
                        'cc-messages-message-row' + (mine ? ' is-mine' : '')
                      }
                    >
                      <div
                        className={
                          'cc-messages-bubble' + (mine ? ' is-mine' : '')
                        }
                      >
                        {m.body}
                      </div>

                      <time className="cc-messages-time" dateTime={m.createdAt}>
                        {formatTime(m.createdAt)}
                      </time>
                    </div>
                  );
                })}

                <div ref={bottomRef} />
              </div>

              <form className="cc-messages-composer" onSubmit={handleSend}>
                <input
                  aria-label="Type a message"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type a message..."
                  maxLength={2000}
                />

                <button
                  type="submit"
                  className="cc-messages-primary-button"
                  disabled={sending || !draft.trim()}
                >
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {confirmModal && (
        <div
          className="cc-messages-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cc-messages-confirm-title"
          aria-describedby="cc-messages-confirm-desc"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setConfirmModal(null);
            }
          }}
        >
          <div className="cc-messages-modal">
            <h2 id="cc-messages-confirm-title">
              {confirmModal.type === 'single'
                ? 'Delete conversation?'
                : 'Clear entire chat history?'}
            </h2>

            <p id="cc-messages-confirm-desc">
              {confirmModal.type === 'single' ? (
                <>
                  This will remove your conversation with{' '}
                  <strong>{confirmModal.recipientEmail}</strong> from your inbox
                  and hide all previous messages for your account. The other
                  participant will keep their copy unless they also delete the
                  conversation, at which point it is permanently erased from the
                  database.
                </>
              ) : (
                <>
                  This will remove all{' '}
                  <strong>
                    {confirmModal.count} conversation
                    {confirmModal.count === 1 ? '' : 's'}
                  </strong>{' '}
                  from your inbox and clear your chat history. Other
                  participants will keep their copies unless they also delete a
                  thread, at which point it is permanently erased from the
                  database.
                </>
              )}
            </p>

            <div className="cc-messages-modal-actions">
              <button
                type="button"
                className="cc-messages-modal-cancel"
                onClick={() => setConfirmModal(null)}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                type="button"
                className="cc-messages-modal-confirm"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting
                  ? confirmModal.type === 'single'
                    ? 'Deleting...'
                    : 'Clearing...'
                  : confirmModal.type === 'single'
                    ? 'Delete Conversation'
                    : 'Clear All History'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
