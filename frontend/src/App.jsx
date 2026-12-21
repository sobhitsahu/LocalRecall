import { useState, useEffect } from 'react';
import Sidebar from './components/sidebar/Sidebar';
import WelcomeHero from './components/setup/Welcome';
import FolderConfigCard from './components/setup/FolderConfigCard';
import ChatArea from './components/chat/ChatArea';
import { MODEL_PROVIDERS } from './config/modelsList';
import {
  loadThreadList,
  saveThreadList,
  deleteThreadIndex,
  loadThreadMessages,
  saveThreadMessages,
  deleteThreadMessages,
} from './services/indexedDb';
import { useLocalRag } from './hooks/useLocalRag';
import { GoogleOAuthProvider, GoogleLogin, googleLogout } from '@react-oauth/google';

const DEFAULT_PROVIDER = Object.keys(MODEL_PROVIDERS)[0];
const DEFAULT_MODEL = MODEL_PROVIDERS[DEFAULT_PROVIDER].models[0].id;

export default function App() {
  const [threads, setThreads] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [provider, setProvider] = useState(DEFAULT_PROVIDER);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [apiKey, setApiKey] = useState('');
  const [messagesByThread, setMessagesByThread] = useState({});

  // Auth states
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('lr_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [googleClientId, setGoogleClientId] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authError, setAuthError] = useState('');
  useEffect(() => {
    fetch('/api/auth/config')
      .then((res) => res.json())
      .then((data) => {
        if (data.googleClientId) setGoogleClientId(data.googleClientId);
      })
      .catch((err) => console.error('Failed to load auth config:', err));
  }, []);

  // Restore existing threads on load/refresh; only show WelcomeHero when 0 threads exist
  useEffect(() => {
    loadThreadList().then((saved) => {
      if (saved.length > 0) {
        setThreads(saved);
        setActiveId(saved[0].id);
      } else {
        setThreads([]);
        setActiveId(null);
      }
    });
  }, []);

  // Load persisted messages & session API key when a thread is selected
  useEffect(() => {
    if (!activeId) return;

    loadThreadMessages(activeId).then((savedMsgs) => {
      setMessagesByThread((prev) => ({
        ...prev,
        [activeId]: savedMsgs,
      }));
    });

    const savedThreadKey = sessionStorage.getItem(`thread_key_${activeId}`) || '';
    setApiKey(savedThreadKey);
  }, [activeId]);

  const handleProviderChange = (nextProvider) => {
    setProvider(nextProvider);
    const firstModel = MODEL_PROVIDERS[nextProvider]?.models?.[0]?.id || '';
    setModel(firstModel);

    // Toogle to irritate user into buying subcription instead of staying on BYOK
    setApiKey('')
    // const existingForThread = activeId ? sessionStorage.getItem(`thread_key_${activeId}`) : '';
    // const lastUsedForProvider = sessionStorage.getItem(`last_key_${nextProvider}`) || '';
    // const nextKey = existingForThread || lastUsedForProvider;
    if (activeId) {
      sessionStorage.setItem(`thread_key_${activeId}`, '');
    }
  };

  const handleApiKeyChange = (val) => {
    setApiKey(val);
    if (activeId) {
      sessionStorage.setItem(`thread_key_${activeId}`, val);
    }
    if (provider) {
      sessionStorage.setItem(`last_key_${provider}`, val);
    }
  };
  
  const handleGoogleLoginSuccess = async (credentialResponse) => {
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: credentialResponse.credential }),
      });
      if (!res.ok) throw new Error('Verification failed');

      const userData = await res.json();
      localStorage.setItem('lr_user', JSON.stringify(userData));
      setUser(userData);
      setShowAuthModal(false);
      executeCreateThread();
    } catch (err) {
      setAuthError('Sign-in failed. Please try again.');
    }
  };

  const handleSignOut = async () => {
    googleLogout();
    localStorage.removeItem('lr_user');
    setUser(null);
    // To delete all threads too.
    for (const t of threads) {
      sessionStorage.removeItem(`thread_key_${t.id}`);
      await deleteThreadIndex(t.id);
      await deleteThreadMessages(t.id);
    }
    await saveThreadList([]);
    setThreads([]);
    setMessagesByThread({});
    setActiveId(null);
    setApiKey('');
  };

  const executeCreateThread = () => {
    const newId = crypto.randomUUID();
    const newThread = { id: newId, title: 'New Chat' };
    const updated = [newThread, ...threads];
    setThreads(updated);
    setActiveId(newId);
    saveThreadList(updated);
    setProvider(DEFAULT_PROVIDER);
    setModel(DEFAULT_MODEL);
    setApiKey('');
  };

  const createThread = () => {
    if (!user) {
      setAuthError('');
      setShowAuthModal(true);
      return;
    }
    executeCreateThread();
  };

  const deleteThread = async (id) => {
    const updated = threads.filter((t) => t.id !== id);
    setThreads(updated);
    sessionStorage.removeItem(`thread_key_${id}`);
    setMessagesByThread((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });

    await saveThreadList(updated);
    await deleteThreadIndex(id);
    await deleteThreadMessages(id);

    if (activeId === id) {
      setActiveId(updated.length > 0 ? updated[0].id : null);
    }
  };

  const rag = useLocalRag(activeId, provider, model, apiKey);

  const setActiveMessages = (updater) => {
    setMessagesByThread((prev) => {
      const current = prev[activeId] || [];
      const next = typeof updater === 'function' ? updater(current) : updater;
      saveThreadMessages(activeId, next);
      return { ...prev, [activeId]: next };
    });
  };

  const handleFolderSelected = () => {
    rag.pickAndIndexFolder({
      onSummaryStart: () => {
        setActiveMessages([
          {
            role: 'assistant',
            isSummarizing: true,
            content: 'Summarizing your documents...',
            sources: [],
          },
        ]);
      },
      onSummaryReady: ({ summary, threadTitle }) => {
        if (summary) {
          setActiveMessages([{ role: 'assistant', content: summary, sources: [] }]);
        }
        if (threadTitle) {
          setThreads((prev) => {
            const updated = prev.map((t) =>
              t.id === activeId ? { ...t, title: threadTitle } : t
            );
            saveThreadList(updated);
            return updated;
          });
        }
      },
      onSummaryError: (errMsg) => {
        setActiveMessages([
          {
            role: 'assistant',
            content: `Your Documents are indexed locally and ready! *(Could not generate auto-summary: ${errMsg})*`,
            sources: [],
          },
        ]);
      },

    });
  };


  return (
    <div className="app-layout">
      <Sidebar
        threads={threads}
        activeId={activeId}
        onSelectThread={setActiveId}
        onCreateThread={createThread}
        onDeleteThread={deleteThread}
        user={user}
        onSignOut={handleSignOut}
      />

      {!activeId ? (
        <WelcomeHero onCreateThread={createThread} />
      ) : rag.isLoadingThread ? (
        <div className="setup-wrapper" />
      ) : !rag.indexState ? (
        <FolderConfigCard
          isIndexing={rag.isIndexing}
          progress={rag.progress}
          provider={provider}
          model={model}
          apiKey={apiKey}
          onProviderChange={handleProviderChange}
          onModelChange={setModel}
          onApiKeyChange={handleApiKeyChange}
          onSelectFolder={handleFolderSelected}
        />
      ) : (
        <ChatArea
          threadId={activeId}
          indexState={rag.indexState}
          isSummarizing={rag.isSummarizing}
          needsReconnect={rag.needsReconnect}
          onReconnect={rag.reconnectFolder}
          messages={messagesByThread[activeId] || []}
          setMessages={setActiveMessages}
          retrieveContext={rag.retrieveContext}
        />
      )}
      {showAuthModal && (
        <div className="auth-modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Sign in to start a thread</h3>
            <p>Continue with Google to create your local workspace.</p>
            {googleClientId ? (
              <GoogleOAuthProvider clientId={googleClientId}>
                <GoogleLogin
                  onSuccess={handleGoogleLoginSuccess}
                  onError={() => setAuthError('Google sign-in was cancelled or failed.')}
                />
              </GoogleOAuthProvider>
            ) : (
              <small>Loading Google Sign-In...</small>
            )}
            <small className="auth-privacy-note">
              We store your email, basic device info, and approximate region to manage workspace access.
            </small>
            {authError && <small className="warning-text">{authError}</small>}
          </div>
        </div>
      )}
    </div>
  );
}
