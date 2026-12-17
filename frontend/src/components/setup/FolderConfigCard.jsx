import React from 'react';
import IndexingProgress from './IndexingProgress';
import { MODEL_PROVIDERS } from '../../config/modelsList';
import './setup.css';
import NeuralBackground from './NeuralBackground';

export default function FolderConfigCard({
  isIndexing,
  progress,
  provider,
  model,
  apiKey,
  onProviderChange,
  onModelChange,
  onApiKeyChange,
  onSelectFolder,
}) {
  const providerConfig = MODEL_PROVIDERS[provider] || MODEL_PROVIDERS.gemini;
  const hasKey = Boolean(apiKey && apiKey.trim().length > 0);

  return (
    <div className="setup-wrapper">
      <NeuralBackground />
      <div className="setup-card">
        <h3>
          {isIndexing
            ? 'Building Knowledge Base...'
            : 'Configure Knowledge Base'}
        </h3>

        {isIndexing ? (
          <IndexingProgress progress={progress} />
        ) : (
          <div className="config-form">
            <div className="config-row">
              <div className="field-group">
                <label>LLM Provider</label>
                <select
                  value={provider}
                  onChange={(e) => onProviderChange(e.target.value)}
                >
                  {Object.entries(MODEL_PROVIDERS).map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label>Model</label>
                <select
                  value={model}
                  onChange={(e) => onModelChange(e.target.value)}
                >
                  {providerConfig.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-group">
              <label>{providerConfig.label} API Key</label>
              <input
                type="password"
                placeholder={providerConfig.keyPlaceholder}
                value={apiKey}
                onChange={(e) => onApiKeyChange(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="primary-folder-btn"
              disabled={!hasKey}
              onClick={onSelectFolder}
            >
              Choose Local Folder &amp; Build Local Vector DB
            </button>

            {!hasKey && (
              <small className="warning-text">
                Enter your {providerConfig.label} API key above to unlock folder indexing.
              </small>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
