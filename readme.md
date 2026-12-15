# QuickRAG

> **Chat with a folder of PDFs that stays up to date.**

QuickRAG turns a folder of PDFs into a searchable AI knowledge base. Choose a folder, let QuickRAG index its PDFs in your browser, and ask questions in natural language. While the app is open and has folder access, it checks for added, changed, or removed PDFs and refreshes the index.

## Why QuickRAG?

Most PDF chat tools start with uploading files one at a time. QuickRAG is built around a folder you already use:

- **Choose a folder, not a pile of uploads.** Index PDFs directly inside a selected folder.
- **Keep the index current.** QuickRAG checks the selected folder about every six seconds while the app is open and permission is available.
- **Index locally.** PDF text extraction and embeddings run in your browser.
- **Pick up where you left off.** Document indexes and chat threads are stored in browser storage.
- **Ask questions with sources.** QuickRAG retrieves relevant passages and shows the matching document excerpts.

## How it works

1. Select a folder using your browser’s folder picker.
2. QuickRAG extracts text from its PDF files with PDF.js.
3. It splits the text into overlapping chunks and creates embeddings locally with Transformers.js.
4. The index is saved in IndexedDB in your browser.
5. When you ask a question, QuickRAG finds the most relevant chunks and uses them as context for an AI response.

The current implementation uses the `Xenova/all-MiniLM-L6-v2` embedding model, with WebGPU when available and a WASM fallback.

## Privacy and data handling

QuickRAG reads PDFs through the browser’s File System Access API; the indexing flow does not upload the original PDF files. Extracted text and embeddings are stored in browser storage.

**AI answers are different:** retrieved text excerpts and your API key are sent to the QuickRAG backend and used for the configured AI provider. Check that provider’s data policies before using confidential documents.

The backend also uses a SQLite-backed LangGraph checkpointer. The current chat state includes the API key, so treat the backend and its `chatbot.db` file as sensitive until key persistence has been reviewed.

## Requirements

- Desktop Chrome or Edge with folder access enabled
- Python and Node.js/npm
- A Gemini API key
- Internet access for the AI provider and the initial embedding-model download

Folder access requires a secure browser context. `localhost` is suitable for local development; deployed sites should use HTTPS.

## Run locally

```bash
git clone https://github.com/sobhitsahu/QuickRAG.git
cd QuickRAG

python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cd frontend
npm install
npm run build
cd ..

uvicorn main:app --reload