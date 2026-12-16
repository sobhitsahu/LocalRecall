import { useState, useEffect, useRef } from 'react';
import { loadThreadIndex, saveThreadIndex } from '../services/indexedDb';
import { indexDirectoryHandle } from '../services/pdfIndexer';
import { embedBatch, searchTopChunks } from '../services/embeddings';
import { RUNTIME_CONFIG } from '../config/runtimeConfig';

export function useLocalRag(threadId, provider, model, apiKey) {
  const [indexState, setIndexState] = useState(null);
  const [isLoadingThread, setIsLoadingThread] = useState(true);
  const [progress, setProgress] = useState({ percent: 0, title: '', detail: '' });
  const [isIndexing, setIsIndexing] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const pollRef = useRef(null);

  useEffect(() => {
    let active = true;
    clearInterval(pollRef.current);
    setIsLoadingThread(true);
    setIndexState(null);
    setIsSummarizing(false);
    setNeedsReconnect(false);

    async function init() {
      if (!threadId) {
        if (active) setIsLoadingThread(false);
        return;
      }
      try {
        const saved = await loadThreadIndex(threadId);
        if (!active) return;
        if (!saved) {
          setIndexState(null);
          return;
        }
        setIndexState(saved);

        const perm = await saved.dirHandle?.queryPermission({ mode: 'read' });
        if (perm === 'granted') {
          startPolling(saved);
        } else {
          setNeedsReconnect(true);
        }
      } finally {
        if (active) setIsLoadingThread(false);
      }
    }
    init();

    return () => {
      active = false;
      clearInterval(pollRef.current);
    };
  }, [threadId]);

  const startPolling = (initialData) => {
    let latestData = initialData;
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      if (!latestData?.dirHandle) return;
      const perm = await latestData.dirHandle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') return;

      const updated = await indexDirectoryHandle(latestData.dirHandle, latestData);
      if (updated.changed) {
        latestData = {
          ...updated,
          provider: latestData.provider,
          model: latestData.model,
        };
        await saveThreadIndex(threadId, latestData);
        setIndexState(latestData);
      }
    }, RUNTIME_CONFIG.pollIntervalMs);
  };

  const pickAndIndexFolder = async ({ onSummaryStart, onSummaryReady, onSummaryError } = {}) => {
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
      setIsIndexing(true);
      setProgress({
        percent: 5,
        title: 'Scanning Folder',
        detail: 'Looking for Text documents...',
      });

      const result = await indexDirectoryHandle(dirHandle, null, (prog) => {
        setProgress({ ...prog });
      });

      const enrichedResult = {
        ...result,
        provider,
        model,
      };

      if (enrichedResult.pdfCount === 0) {
        alert('No Text-Like files were found in the selected folder.');
        return;
      }

      await saveThreadIndex(threadId, enrichedResult);
      setIndexState(enrichedResult);
      setNeedsReconnect(false);
      startPolling(enrichedResult);

      // Exit setup loader immediately so ChatArea opens right away
      setIsIndexing(false);
      setProgress({ percent: 0, title: '', detail: '' });

      if (enrichedResult.chunks.length > 0 && apiKey) {
        setIsSummarizing(true);
        onSummaryStart?.();

        try {
          const byFile = {};
          for (const chunk of enrichedResult.chunks) {
            byFile[chunk.fileName] = byFile[chunk.fileName] || [];
            if (byFile[chunk.fileName].length < 2) {
              byFile[chunk.fileName].push(chunk.text);
            }
          }
          const samples = Object.values(byFile).flat().slice(0, 10);

          const res = await fetch('/summarize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              samples,
              pdf_count: enrichedResult.pdfCount,
              chunk_count: enrichedResult.chunks.length,
              api_key: apiKey,
              provider,
              model,
            }),
          });

          if (!res.ok) {
            throw new Error(`Summary API error (${res.status}): ${await res.text()}`);
          }

          const data = await res.json();
          onSummaryReady?.({
            summary: data.summary,
            threadTitle: data.thread_title,
          });
        } catch (sumErr) {
          console.error('Summary generation failed:', sumErr);
          onSummaryError?.(sumErr.message);
        } finally {
          setIsSummarizing(false);
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Indexing failed:', err);
        alert(`Error indexing folder: ${err.message}`);
      }
    } finally {
      setIsIndexing(false);
      setIsSummarizing(false);
      setProgress({ percent: 0, title: '', detail: '' });
    }
  };

  const reconnectFolder = async () => {
    if (!indexState?.dirHandle) return;
    const perm = await indexState.dirHandle.requestPermission({ mode: 'read' });
    if (perm === 'granted') {
      setNeedsReconnect(false);

      // Immediately check for any Files added/edited/deleted while tab was closed
      const updated = await indexDirectoryHandle(indexState.dirHandle, indexState);
      if (updated.changed) {
        const latestData = {
          ...updated,
          provider: indexState.provider,
          model: indexState.model,
        };
        await saveThreadIndex(threadId, latestData);
        setIndexState(latestData);
        startPolling(latestData);
      } else {
        startPolling(indexState);
      }
    }
  };

  const retrieveContext = async (query) => {
    if (!indexState?.chunks?.length) return [];
    const [qVec] = await embedBatch([query]);
    return searchTopChunks(qVec, indexState.chunks, RUNTIME_CONFIG.topK, query);
  };

  return {
    indexState,
    isLoadingThread,
    isIndexing,
    isSummarizing,
    progress,
    needsReconnect,
    pickAndIndexFolder,
    reconnectFolder,
    retrieveContext,
  };
}
