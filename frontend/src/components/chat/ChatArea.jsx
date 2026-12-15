import React, { useState, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';
import { MODEL_PROVIDERS } from '../../config/modelsList';
import './chat.css';

export default function ChatArea({
  threadId,
  indexState,
  needsReconnect,
  onReconnect,
  messages,
  setMessages,
  retrieveContext,
}) {
  const [isStreaming, setIsStreaming] = useState(false);

  const activeProvider = indexState.provider;
  const activeModel = indexState.model;
  const providerConfig = MODEL_PROVIDERS[activeProvider] || {
    label: activeProvider,
    keyPlaceholder: 'API Key...',
  };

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

  const handleInlineKeyChange = (val) => {
    setThreadKey(val);
    sessionStorage.setItem(`thread_key_${threadId}`, val);
    sessionStorage.setItem(`last_key_${activeProvider}`, val);
  };

  const handleSend = async (query) => {
    const userMsg = { role: 'user', content: query };
    const assistantMsg = { role: 'assistant', content: '', sources: [] };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    try {
      const matchedChunks = await retrieveContext(query);
      const chunkTexts = matchedChunks.map((c) => c.text);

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
          api_key: threadKey,
          provider: activeProvider,
          model: activeModel,
        }),
      });

      if (!response.ok) {
        throw new Error(`Chat API error (${response.status}): ${await response.text()}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const token = decoder.decode(value, { stream: true });

        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            content: copy[copy.length - 1].content + token,
          };
          return copy;
        });
      }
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

      <div className="messages-feed">
        {messages.map((m, idx) => (
          <MessageBubble key={idx} message={m} />
        ))}
      </div>

      <ChatInput disabled={isStreaming || !threadKey.trim()} onSend={handleSend} />
    </main>
  );
}
