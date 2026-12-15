import React from 'react';
import ReactMarkdown from 'react-markdown';
import SourceDrawer from './SourceDrawer';

export default function MessageBubble({ message }) {
  const isUser = message.role === 'user';

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-bubble">
        {isUser ? (
          <p>{message.content}</p>
        ) : (
          <>
            <ReactMarkdown>{message.content}</ReactMarkdown>
            <SourceDrawer chunks={message.sources} />
          </>
        )}
      </div>
    </div>
  );
}
