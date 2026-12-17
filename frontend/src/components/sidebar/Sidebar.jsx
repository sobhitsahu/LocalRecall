import React from 'react';
import ThreadItem from './ThreadItem';
import './sidebar.css';

export default function Sidebar({
  threads,
  activeId,
  onSelectThread,
  onCreateThread,
  onDeleteThread,
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="brand-row">
          <img
            src="/static/logo.png"
            alt="LocalRecall Logo"
            className="brand-logo"
          />
          <h2>Local<span className="brand-recall">Recall</span></h2>
        </div>
        <button type="button" className="new-chat-btn" onClick={onCreateThread}>
          My Conversations +
        </button>
      </div>

      <div className="thread-list">
        {threads.map((t) => (
          <ThreadItem
            key={t.id}
            thread={t}
            isActive={t.id === activeId}
            onSelect={onSelectThread}
            onDelete={onDeleteThread}
          />
        ))}
      </div>
    </aside>
  );
}
