# LocalRecall

> **Chat with a local folder of documents that stays synced in real time.**

LocalRecall turns any local directory—including nested subfolders—into a private, browser-hosted knowledge base. Select a folder containing **PDFs (`.pdf`), Word files (`.docx`), PowerPoint decks (`.pptx`), or Excel/CSV spreadsheets (`.xlsx`, `.xls`, `.csv`)**, and LocalRecall extracts text, generates vector embeddings locally, and lets you chat with cited answers.

---

## Key Features

- **Zero File Uploads:** Reads documents directly from your laptop via the browser's File System Access API without uploading source files to any server.
- **Multi-Format & Subfolder Support:** Recursively scans nested subdirectories and parses `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.xls`, and `.csv` files.
- **Live Folder Sync:** Polls your selected folder (default every 6 seconds via `POLL_INTERVAL_MS`) to automatically index new, edited, or deleted files.
- **100% Browser Vector Store:** Uses `Transformers.js` (`Xenova/all-MiniLM-L6-v2` via WebGPU/WASM) and stores chunks, embeddings, and chat threads locally in **IndexedDB**.
- **Per-Thread LLM Setup:** Configure your API key and model per conversation thread with automatic topic summarization and source drawers.

---

## Architecture Overview

1. **Folder Selection:** Browser grants read access to your chosen local directory.
2. **Local Extraction:** Extracts text in-browser using **PDF.js** (`.pdf`), **Mammoth** (`.docx`), **JSZip** (`.pptx`), and **SheetJS** (`.xlsx`, `.xls`, `.csv`).
3. **Chunking & Embeddings:** Splits text into overlapping chunks and computes vectors locally on WebGPU (with WASM fallback).
4. **IndexedDB Persistence:** Saves vector indexes and conversation history locally in your browser.
5. **Streamed RAG Chat:** Retrieves top matching chunks (`TOP_K`) and sends them alongside your query and API key to the FastAPI + LangGraph backend.

<img width="1201" height="618" alt="localrecall_architecture" src="https://github.com/user-attachments/assets/3de9f88b-8e28-43db-b4d1-02c045b0f76f" />

---

## Privacy & Security

- **Local Files Stay Local:** Original documents, parsed text, and vector embeddings remain inside your browser's IndexedDB.
- **LLM API Requests:** Only the top retrieved text snippets, your prompt, and your session API key are sent to the FastAPI backend to stream answers from your chosen LLM provider.
- **Server Checkpoints:** FastAPI uses SQLite (`chatbot.db`) for LangGraph conversation checkpoints; secure your server environment and never commit `.env` or `chatbot.db` to Git.

---

## Prerequisites

- **Browser:** Desktop Chrome, Edge, or Brave (required for `showDirectoryPicker` File System Access API)
- **Runtime:** Python 3.11+ and Node.js / npm
- **API Key:** A valid API key for your configured provider (e.g., Google Gemini)
- **HTTPS:** Required on deployed hosts (such as Railway) so the browser enables local directory access

---

## Environment Variables

Create a `.env` file in the project root (or set these variables in your cloud deployment dashboard):

```env
TOP_K=5
CHUNK_SIZE=800
CHUNK_OVERLAP=150
POLL_INTERVAL_MS=6000
```

---

## Run Locally

```bash
# 1. Clone the repository
git clone https://github.com
cd LocalRecall

# 2. Set up Python backend
python -m venv .venv
source .venv/bin/activate  # On Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 3. Build React frontend into static/
cd frontend
npm install
npm run build
cd ..

# 4. Start FastAPI server
python -m uvicorn main:app --reload
```

Open `http://127.0.0.1:8000` in Chrome or Edge to start.
