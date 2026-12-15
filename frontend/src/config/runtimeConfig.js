const cfg = window.__RAG_CONFIG__ || {};

export const RUNTIME_CONFIG = {
  topK: Number(cfg.topK),
  chunkSize: Number(cfg.chunkSize),
  chunkOverlap: Number(cfg.chunkOverlap),
  pollIntervalMs: Number(cfg.pollIntervalMs),
};
