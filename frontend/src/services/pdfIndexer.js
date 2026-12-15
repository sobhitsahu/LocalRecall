import { embedBatch } from './embeddings';
import { RUNTIME_CONFIG } from '../config/runtimeConfig';
import { isSupportedFile, extractDocumentText } from './fileExtractors';

function chunkText(
  text,
  size = RUNTIME_CONFIG.chunkSize || 800,
  overlap = RUNTIME_CONFIG.chunkOverlap || 150
) {
  const step = Math.max(1, size - overlap);
  const chunks = [];
  for (let start = 0; start < text.length; start += step) {
    chunks.push(text.slice(start, start + size));
  }
  return chunks;
}

async function* walkSupportedEntries(dirHandle, prefix = '') {
  for await (const entry of dirHandle.values()) {
    // Skip hidden folders/files like .git or .DS_Store
    if (entry.name.startsWith('.')) continue;

    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (entry.kind === 'directory') {
      yield* walkSupportedEntries(entry, relativePath);
    } else if (entry.kind === 'file' && isSupportedFile(entry.name)) {
      yield { entry, relativePath };
    }
  }
}

export async function indexDirectoryHandle(dirHandle, existingData = null, onProgress) {
  const existingChunks = existingData?.chunks || [];
  const prevTimestamps = existingData?.fileTimestamps || {};
  const nextTimestamps = {};
  const retainedChunks = [];
  const filesToProcess = [];

  onProgress?.({
    percent: 5,
    title: 'Scanning Folder & Subfolders',
    detail: 'Discovering PDFs, Word, PowerPoint & Excel documents...',
  });

  for await (const { entry, relativePath } of walkSupportedEntries(dirHandle)) {
    const file = await entry.getFile();
    nextTimestamps[relativePath] = file.lastModified;

    if (prevTimestamps[relativePath] === file.lastModified) {
      retainedChunks.push(
        ...existingChunks.filter((c) => c.fileName === relativePath)
      );
    } else {
      filesToProcess.push({ file, relativePath });
    }
  }

  const newChunks = [];
  const totalFiles = filesToProcess.length;

  for (let i = 0; i < totalFiles; i++) {
    const { file, relativePath } = filesToProcess[i];
    const basePct = 10 + Math.round((i / totalFiles) * 75);

    onProgress?.({
      percent: basePct,
      title: `Extracting Document (${i + 1}/${totalFiles})`,
      detail: `Reading text from ${relativePath}...`,
    });

    const rawText = await extractDocumentText(file);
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
            detail: `${relativePath}: ${done}/${total} chunks vectorized`,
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
          id: `${relativePath}_${idx}`,
          fileName: relativePath,
          text: `[Source: ${relativePath}]\n${text}`,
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
