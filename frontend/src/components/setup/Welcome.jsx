import React from 'react';
import './setup.css';
import NeuralBackground from './NeuralBackground';

export default function WelcomeHero({ onCreateThread }) {
  return (
    <div className="setup-wrapper">
      <NeuralBackground />
      <div className="welcome-hero">
        <img
          src="/static/logo.png"
          alt="LocalRecall"
          className="hero-logo"
        />
        <div className="hero-badge">100% Local • Zero File Uploads • Privacy-First</div>
        <h1 className="hero-title">Local<span className="brand-recall">Recall</span></h1>
        <p className="hero-description">
          Chat with your local study Documents without uploading a single file to the cloud.
          LocalRecall reads your selected folder, splits text, generates embeddings via WebGPU,
          and stores your vector database directly inside your browser&apos;s IndexedDB.
        </p>

        <div className="hero-features">
          <div className="hero-feature-item">
            <strong>🔒 Private by Design</strong>
            <span>Documents stay local—only relevant context chunks are sent.</span>
          </div>
          <div className="hero-feature-item">
            <strong>⚡ Live Folder Sync</strong>
            <span>Automatically detects added, edited, or deleted Documents.</span>
          </div>
          <div className="hero-feature-item">
            <strong>🔑 Bring Your Own Key</strong>
            <span>Use your own Gemini or OpenAI API key per conversation thread.</span>
          </div>
        </div>

        <button
          type="button"
          className="primary-folder-btn hero-cta-btn"
          onClick={onCreateThread}
        >
          + Start a New Conversation
        </button>
      </div>
    </div>
  );
}
