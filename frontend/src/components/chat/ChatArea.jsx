import React, { useState, useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';
import { MODEL_PROVIDERS } from '../../config/modelsList';
import './chat.css';

export default function ChatArea({
  threadId,
  indexState,
  isSummarizing,
  needsReconnect,
  onReconnect,
  messages,
  setMessages,
  retrieveContext,
}) {
  const [isStreaming, setIsStreaming] = useState(false);
  const feedRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    // Consider user "at bottom" if within 80px of the bottom edge
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 80;
  };

  useEffect(() => {
    const el = feedRef.current;
    if (!el || !shouldAutoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isStreaming]);

  const defaultProviderKey = Object.keys(MODEL_PROVIDERS)[0];
  const activeProvider = indexState.provider || defaultProviderKey;
  const providerConfig =
    MODEL_PROVIDERS[activeProvider] || MODEL_PROVIDERS[defaultProviderKey];
  const activeModel = indexState.model || providerConfig.models[0].id;

  const [threadKey, setThreadKey] = useState('');

  // Load the exact API key stored for this specific threadId (or fallback to last key for this provider)
  useEffect(() => {
    if (!threadId || !activeProvider) return;
    const exactThreadKey = sessionStorage.getItem(`thread_key_${threadId}`);
    const providerFallback = sessionStorage.getItem(`last_key_${activeProvider}`);
    const resolved = exactThreadKey || providerFallback || '';

    setThreadKey(resolved);
    if (resolved && !exactThreadKey) {
      sessionStorage.setItem(`thread_key_${threadId}`, resolved);
    }
  }, [threadId, activeProvider]);

  const readResponseStream = async (response) => {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const interruptMarker = '\n__INTERRUPT__:';
      const markerIdx = buffer.indexOf(interruptMarker);

      if (markerIdx !== -1) {
        const cleanText = buffer.slice(0, markerIdx);
        const jsonPart = buffer.slice(markerIdx + interruptMarker.length);
        try {
          const interruptPayload = JSON.parse(jsonPart);
          setMessages((prev) => {
            const copy = [...prev];
            copy[copy.length - 1] = {
              ...copy[copy.length - 1],
              content: cleanText,
              interrupt: { ...interruptPayload, resolved: false },
            };
            return copy;
          });
        } catch {
          // Wait for remaining JSON bytes if split across TCP packets
        }
      } else {
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            content: buffer,
          };
          return copy;
        });
      }
    }
  };

  const handleSend = async (query) => {
    const userMsg = { role: 'user', content: query };
    const assistantMsg = { role: 'assistant', content: '', sources: [] };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    shouldAutoScrollRef.current = true;
    setIsStreaming(true);

    try {
      const matchedChunks = await retrieveContext(query);
      const chunkTexts = matchedChunks.map((c) => c.text);
      const maxScore =
        matchedChunks.length > 0
          ? Math.max(...matchedChunks.map((c) => c.score || 0))
          : 0;

      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1].sources = matchedChunks;
        return copy;
      });

      const response = await fetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thread_id: threadId,
          query,
          chunks: chunkTexts,
          max_score: maxScore,
          api_key: threadKey,
          provider: activeProvider,
          model: activeModel,
        }),
      });

      if (!response.ok) {
        throw new Error(`Chat API error (${response.status}): ${await response.text()}`);
      }

      await readResponseStream(response);
    } catch (err) {
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          ...copy[copy.length - 1],
          content: `**Error:** ${err.message}`,
        };
        return copy;
      });
    } finally {
      setIsStreaming(false);
    }
  };

  const handleResumeInterrupt = async (decision) => {
    setIsStreaming(true);
    setMessages((prev) => {
      const copy = [...prev];
      copy[copy.length - 1] = {
        ...copy[copy.length - 1],
        content: '',
        interrupt: null,
      };
      return copy;
    });

    try {
      const response = await fetch('/chat/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thread_id: threadId,
          decision,
          api_key: threadKey,
          provider: activeProvider,
          model: activeModel,
        }),
      });

      if (!response.ok) {
        throw new Error(`Resume API error (${response.status}): ${await response.text()}`);
      }

      await readResponseStream(response);
    } catch (err) {
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          ...copy[copy.length - 1],
          content: `**Error:** ${err.message}`,
        };
        return copy;
      });
    } finally {
      setIsStreaming(false);
    }
  };

  const hasPendingInterrupt = messages.some((m) => Boolean(m.interrupt));

  return (
    <main className="chat-container">
      <header className="chat-topbar">
        <div className="topbar-left">
          <span>
            Indexed: <strong>{indexState.pdfCount} Documents</strong> ({indexState.chunks.length} chunks)
          </span>
          {needsReconnect && (
            <button type="button" className="reconnect-btn" onClick={onReconnect}>
              ↻ Re-enable Folder Sync
            </button>
          )}
        </div>

        <div className="topbar-right">
          <div className="model-badge" title="Configured model for this thread">
            <span className="badge-provider">{providerConfig.label}</span>
            <span className="badge-sep">•</span>
            <span className="badge-model">{activeModel}</span>
          </div>
        </div>
      </header>

      <div
        className="messages-feed"
        ref={feedRef}
        onScroll={handleFeedScroll}
      >
        {messages.map((m, idx) => (
          <MessageBubble
            key={idx}
            message={m}
            onResolveInterrupt={handleResumeInterrupt}
          />
        ))}
      </div>

      <ChatInput
        disabled={isStreaming || isSummarizing || hasPendingInterrupt || !threadKey.trim()}
        onSend={handleSend}
      />
    </main>
  );
}
