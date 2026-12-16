import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import SourceDrawer from './SourceDrawer';
import ThinkingIndicator from './ThinkingIndicator';

export default function MessageBubble({ message, onResolveInterrupt }) {
  const isUser = message.role === 'user';
  const isEmptyStreaming =
    !isUser &&
    !message.isSummarizing &&
    !message.interrupt &&
    (!message.content || message.content.length === 0);

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-bubble">
        {isUser ? (
          <p>{message.content}</p>
        ) : message.isSummarizing ? (
          <ThinkingIndicator label="Analyzing your documents & summarizing key topics..." />
        ) : isEmptyStreaming ? (
          <ThinkingIndicator label="Searching local chunks & thinking..." />
        ) : message.interrupt ? (
          <div className="hitl-card">
            <p className="hitl-question">{message.interrupt.question}</p>
            <div className="hitl-actions">
              <button
                type="button"
                className="hitl-btn approve"
                disabled={message.interrupt.resolved}
                onClick={() => onResolveInterrupt?.('approve')}
              >
                Yes, Search Online
              </button>
              <button
                type="button"
                className="hitl-btn reject"
                disabled={message.interrupt.resolved}
                onClick={() => onResolveInterrupt?.('reject')}
              >
                No, Answer Offline
              </button>
            </div>
          </div>
        ) : (
          <>
            <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
              {message.content}
            </ReactMarkdown>
            <SourceDrawer chunks={message.sources} />
          </>
        )}
      </div>
    </div>
  );
}
