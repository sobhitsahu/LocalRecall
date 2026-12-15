import React from 'react';

export default function ThinkingIndicator({ label = 'Thinking...' }) {
  return (
    <div className="thinking-container">
      <div className="thinking-orb" />
      <span className="thinking-shimmer-text">{label}</span>
      <div className="thinking-wave">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
