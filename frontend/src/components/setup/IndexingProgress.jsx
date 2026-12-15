import React from 'react';

export default function IndexingProgress({ progress }) {
  const pct = progress?.percent || 0;

  return (
    <div className="indexing-progress">
      <div className="progress-header">
        <div className="progress-title-row">
          <div className="spinner-sm" />
          <span>{progress?.title || 'Initializing Local RAG...'}</span>
        </div>
        <span className="progress-pct">{pct}%</span>
      </div>

      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <p className="progress-detail">
        {progress?.detail || 'Preparing browser embedding model...'}
      </p>
    </div>
  );
}
