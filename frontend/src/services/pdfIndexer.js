import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { embedBatch } from './embeddings';
import { RUNTIME_CONFIG } from '../config/runtimeConfig';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;


function chunkText(text, size = RUNTIME_CONFIG.chunkSize, overlap = RUNTIME_CONFIG.chunkOverlap) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    chunks.push(text.slice(start, start + size));
    start += size - overlap;
  }
  return chunks;
}

async function extractPdfText(file) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  let fullText = '';

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    fullText += content.items.map((item) => item.str).join(' ') + '\n';
  }
  return fullText;
}

export async function indexDirectoryHandle(dirHandle, existingData = null, onProgress) {
  const existingChunks = existingData?.chunks || [];
  const prevTimestamps = existingData?.fileTimestamps || {};
  const nextTimestamps = {};
  const retainedChunks = [];
  const filesToProcess = [];

  onProgress?.({ percent: 5, title: 'Scanning Folder', detail: 'Checking local PDF files...' });

  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.pdf')) {
      const file = await entry.getFile();
      nextTimestamps[entry.name] = file.lastModified;

      if (prevTimestamps[entry.name] === file.lastModified) {
        retainedChunks.push(...existingChunks.filter((c) => c.fileName === entry.name));
      } else {
        filesToProcess.push(file);
      }
    }
  }

  const newChunks = [];
  const totalFiles = filesToProcess.length;

  for (let i = 0; i < totalFiles; i++) {
    const file = filesToProcess[i];
    const basePct = 10 + Math.round((i / totalFiles) * 75);

    onProgress?.({
      percent: basePct,
      title: `Extracting PDF (${i + 1}/${totalFiles})`,
      detail: `Reading text from ${file.name}...`,
    });

    const rawText = await extractPdfText(file);
    const textPieces = chunkText(rawText);

    if (textPieces.length > 0) {
      const vectors = await embedBatch(
        textPieces,
        16,
        (ratio, done, total) => {
          const fileSpan = 75 / totalFiles;
          const currentPct = Math.round(basePct + fileSpan * (0.2 + 0.8 * ratio));

          onProgress?.({
            percent: Math.min(89, currentPct),
            title: `Embedding Chunks (${i + 1}/${totalFiles})`,
            detail: `${file.name}: ${done}/${total} chunks vectorized`,
          });
        },
        (dl) => {
          if (dl.status === 'progress') {
            onProgress?.({
              percent: Math.min(25, Math.round((dl.progress || 0) * 0.25)),
              title: 'Loading Local Embedding Model (One-time)',
              detail: `Downloading ${dl.file}: ${Math.round(dl.progress || 0)}%`,
            });
          }
        }
      );

      textPieces.forEach((text, idx) => {
        newChunks.push({
          id: `${file.name}_${idx}`,
          fileName: file.name,
          text: `[Source: ${file.name}]\n${text}`,
          vector: vectors[idx],
        });
      });
    }
  }

  onProgress?.({
    percent: 90,
    title: 'Saving to IndexedDB',
    detail: 'Writing local vector store to browser storage...',
  });

  const allChunks = [...retainedChunks, ...newChunks];
  return {
    dirHandle,
    chunks: allChunks,
    fileTimestamps: nextTimestamps,
    pdfCount: Object.keys(nextTimestamps).length,
    changed:
      filesToProcess.length > 0 ||
      Object.keys(prevTimestamps).length !== Object.keys(nextTimestamps).length,
  };
}
