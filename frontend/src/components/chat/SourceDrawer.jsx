import React, { useState } from 'react';

export default function SourceDrawer({ chunks }) {
  const [open, setOpen] = useState(false);

  if (!chunks || chunks.length === 0) return null;

  const getMatchBadge = (c) => {
    const hasKeyword = (c.bmScore || 0) > 0;
    const hasSemantic = (c.vecScore || 0) >= 0.35;
    if (hasKeyword && hasSemantic) return 'Hybrid Match';
    if (hasKeyword) return 'Keyword Match';
    return 'Semantic Match';
  };

  return (
    <div className="source-drawer">
      <button type="button" className="drawer-toggle" onClick={() => setOpen(!open)}>
        {open ? '▼' : '▶'} Retrieved Local Chunks ({chunks.length})
      </button>

      {open && (
        <div className="drawer-content">
          {chunks.map((c, idx) => (
            <div key={idx} className="chunk-card">
              <div className="chunk-meta">
                <strong>{c.fileName}</strong>
                <span>
                  {getMatchBadge(c)} • Relevance: {(c.score * 100).toFixed(1)}%
                </span>
              </div>
              <pre>{c.text}</pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
