import React, { useState } from 'react';

export default function SourceDrawer({ chunks }) {
  const [open, setOpen] = useState(false);

  if (!chunks || chunks.length === 0) return null;

  return (
    <div className="source-drawer">
      <button className="drawer-toggle" onClick={() => setOpen(!open)}>
        {open ? '▼' : '▶'} Retrieved Local Chunks ({chunks.length})
      </button>

      {open && (
        <div className="drawer-content">
          {chunks.map((c, idx) => (
            <div key={idx} className="chunk-card">
              <div className="chunk-meta">
                <strong>{c.fileName}</strong>
                <span>Similarity: {(c.score * 100).toFixed(1)}%</span>
              </div>
              <pre>{c.text}</pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
