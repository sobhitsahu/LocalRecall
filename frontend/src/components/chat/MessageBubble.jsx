import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import SourceDrawer from './SourceDrawer';
import ThinkingIndicator from './ThinkingIndicator';

export default function MessageBubble({ message }) {
  const isUser = message.role === 'user';
  const isEmptyStreaming =
    !isUser && !message.isSummarizing && (!message.content || message.content.length === 0);

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-bubble">
        {isUser ? (
          <p>{message.content}</p>
        ) : message.isSummarizing ? (
          <ThinkingIndicator label="Analyzing your Documents & summarizing key topics..." />
        ) : isEmptyStreaming ? (
          <ThinkingIndicator label="Retrieving local chunks & thinking..." />
        ) : (
          <>
            <ReactMarkdown
              remarkPlugins={[remarkMath]}
              rehypePlugins={[rehypeKatex]}
            >
              {message.content}</ReactMarkdown>
            <SourceDrawer chunks={message.sources} />
          </>
        )}
      </div>
    </div>
  );
}
