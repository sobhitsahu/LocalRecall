export const MODEL_PROVIDERS = {
  gemini: {
    label: 'Google Gemini',
    keyPlaceholder: 'AIza...',
    models: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', tier: 'free' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', tier: 'free' },
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', tier: 'paid' },
      { id: 'gemini-4-neon', label: 'Gemini 4 Neon', tier: 'paid' },
      { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', tier: 'paid' },
    ],
    apiKeyUrl: 'https://aistudio.google.com/api-keys',
  },
  groq: {
    label: 'Groq (Ultra-Fast)',
    keyPlaceholder: 'gsk_...',
    models: [
      { id: 'openai/gpt-oss-120b', label: 'GPT OSS 120B (500 tok/s)', tier: 'free' },
      { id: 'openai/gpt-oss-20b', label: 'GPT OSS 20B (1000 tok/s)', tier: 'free' },
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B (450 tok/s)', tier: 'free' },
    ],
    apiKeyUrl: 'https://console.groq.com/keys',
  },
  openrouter: {
    label: 'OpenRouter',
    keyPlaceholder: 'sk-or-...',
    models: [
      { id: 'openrouter/free', label: 'Auto Free Router', tier: 'free' },
      { id: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B', tier: 'free' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'Nemotron 3 Ultra', tier: 'free' },
      { id: 'z-ai/glm-5.3:free', label: 'GLM 5.3', tier: 'free' },
      { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', tier: 'paid' },
      { id: 'anthropic/claude-opus-5.5', label: 'Claude Opus 5.5', tier: 'paid' },
      { id: 'openai/gpt-6.3-astra', label: 'GPT-6.3 Astra', tier: 'paid' },
      { id: 'google/gemini-4-carbon', label: 'Gemini 4 Carbon', tier: 'paid' },
    ],
    apiKeyUrl: 'https://openrouter.ai/workspaces/default/keys',
  },
  openai: {
    label: 'OpenAI (Paid Credits)',
    keyPlaceholder: 'sk-...',
    models: [
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', tier: 'paid' },
      { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', tier: 'paid' },
      { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', tier: 'paid' },
      { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', tier: 'paid' },
    ],
    apiKeyUrl: 'https://platform.openai.com/api-keys',
  },
};
