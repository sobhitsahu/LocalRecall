import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;

let embedderPromise = null;

async function getEmbedder(onDownloadProgress) {
  if (!embedderPromise) {
    embedderPromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
      device: 'webgpu',
      progress_callback: onDownloadProgress,
    }).catch(() =>
      pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        device: 'wasm',
        progress_callback: onDownloadProgress,
      })
    );
  }
  return embedderPromise;
}

export async function embedBatch(texts, batchSize = 16, onBatchProgress, onDownloadProgress) {
  const embedder = await getEmbedder(onDownloadProgress);
  const vectors = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const slice = texts.slice(i, i + batchSize);
    const output = await embedder(slice, { pooling: 'mean', normalize: true });
    vectors.push(...output.tolist());

    const ratio = Math.min(1, (i + slice.length) / texts.length);
    onBatchProgress?.(ratio, i + slice.length, texts.length);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  return vectors;
}

export function searchTopChunks(queryVector, chunks, topK = 5) {
  if (!chunks?.length) return [];

  const scored = chunks.map((chunk) => {
    let dot = 0;
    for (let i = 0; i < queryVector.length; i++) {
      dot += queryVector[i] * chunk.vector[i];
    }
    return { ...chunk, score: dot };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
