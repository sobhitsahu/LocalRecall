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

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function computeBm25Scores(query, chunks, k1 = 1.5, b = 0.75) {
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) return chunks.map(() => 0);

  const N = chunks.length;
  const docTokens = chunks.map((c) => tokenize(c.text));
  const avgDocLen =
    docTokens.reduce((sum, tokens) => sum + tokens.length, 0) / Math.max(1, N);

  const df = {};
  for (const term of queryTerms) {
    df[term] = 0;
    for (const tokens of docTokens) {
      if (tokens.includes(term)) df[term]++;
    }
  }

  return docTokens.map((tokens) => {
    const docLen = tokens.length;
    const tfMap = {};
    for (const t of tokens) tfMap[t] = (tfMap[t] || 0) + 1;

    let score = 0;
    for (const term of queryTerms) {
      const tf = tfMap[term] || 0;
      if (tf === 0) continue;
      const idf = Math.log(1 + (N - df[term] + 0.5) / (df[term] + 0.5));
      const denom = tf + k1 * (1 - b + b * (docLen / avgDocLen));
      score += idf * ((tf * (k1 + 1)) / denom);
    }
    return score;
  });
}

export function searchTopChunks(queryVector, chunks, topK = 5, queryText = '') {
  if (!chunks?.length) return [];

  // 1. Semantic Vector Ranking
  const vectorRanked = chunks
    .map((chunk, idx) => {
      let dot = 0;
      for (let i = 0; i < queryVector.length; i++) {
        dot += queryVector[i] * chunk.vector[i];
      }
      return { idx, vecScore: dot };
    })
    .sort((a, b) => b.vecScore - a.vecScore);

  // 2. Lexical BM25 Keyword Ranking
  const bm25Raw = queryText ? computeBm25Scores(queryText, chunks) : chunks.map(() => 0);
  const bm25Ranked = bm25Raw
    .map((bmScore, idx) => ({ idx, bmScore }))
    .sort((a, b) => b.bmScore - a.bmScore);

  // 3. Reciprocal Rank Fusion (RRF)
  const rrfK = 60;
  const combined = chunks.map((chunk, idx) => ({
    ...chunk,
    vecScore: 0,
    bmScore: bm25Raw[idx],
    rrfScore: 0,
  }));

  vectorRanked.forEach((item, rank) => {
    combined[item.idx].vecScore = item.vecScore;
    combined[item.idx].rrfScore += 1 / (rrfK + rank + 1);
  });

  bm25Ranked.forEach((item, rank) => {
    if (item.bmScore > 0) {
      combined[item.idx].rrfScore += 1 / (rrfK + rank + 1);
    }
  });

  combined.sort((a, b) => b.rrfScore - a.rrfScore);

  // Display score for SourceDrawer (combines vector similarity + keyword match boost)
  return combined.slice(0, topK).map((item) => ({
    ...item,
    score: Math.min(1, item.vecScore * 0.7 + (item.bmScore > 0 ? 0.3 : 0)),
  }));
}

