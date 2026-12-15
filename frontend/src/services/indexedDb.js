import { get, set, del } from 'idb-keyval';

export async function saveThreadList(threads) {
  await set('raginbox_threads', threads);
}

export async function loadThreadList() {
  return (await get('raginbox_threads')) || [];
}

export async function saveThreadIndex(threadId, data) {
  // data = { dirHandle, chunks: [{ id, fileName, text, vector }], fileTimestamps: {} }
  await set(`raginbox_index_${threadId}`, data);
}

export async function loadThreadIndex(threadId) {
  return await get(`raginbox_index_${threadId}`);
}

export async function deleteThreadIndex(threadId) {
  await del(`raginbox_index_${threadId}`);
}

export async function saveThreadMessages(threadId, messages) {
  if (!threadId) return;
  await set(`raginbox_msgs_${threadId}`, messages);
}

export async function loadThreadMessages(threadId) {
  if (!threadId) return [];
  return (await get(`raginbox_msgs_${threadId}`)) || [];
}

export async function deleteThreadMessages(threadId) {
  if (!threadId) return;
  await del(`raginbox_msgs_${threadId}`);
}