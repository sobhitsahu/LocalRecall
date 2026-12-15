import React from 'react';

export default function ThreadItem({ thread, isActive, onSelect, onDelete }) {
  return (
    <div
      onClick={() => onSelect(thread.id)}
      className={`thread-item ${isActive ? 'active' : ''}`}
    >
      <span className="thread-title">{thread.title || 'New Study Thread'}</span>
      <button
        type="button"
        className="delete-thread-btn"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(thread.id);
        }}
        title="Delete conversation"
      >
        ×
      </button>
    </div>
  );
}
