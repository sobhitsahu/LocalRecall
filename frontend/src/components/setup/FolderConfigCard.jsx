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

  const freeModels = providerConfig.models.filter((m) => m.tier === 'free');
  const paidModels = providerConfig.models.filter((m) => m.tier === 'paid');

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
                  {freeModels.length > 0 && (
                    <optgroup label="Free Tier">
                      {freeModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {paidModels.length > 0 && (
                    <optgroup label="Paid / Credits Required">
                      {paidModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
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
                {providerConfig.apiKeyUrl && (
                  <a
                    href={providerConfig.apiKeyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="provider-key-icon-btn"
                    title={`Get ${providerConfig.label} API Key`}
                    aria-label={`Get ${providerConfig.label} API Key`}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
                    </svg>
                  </a>
                )}
              </small>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
