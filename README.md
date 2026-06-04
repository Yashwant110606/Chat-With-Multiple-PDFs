# Chat with Multiple PDF - Premium RAG Assistant

An enterprise-grade, full-stack **Retrieval-Augmented Generation (RAG)** chatbot application. It enables users to upload multiple PDF documents and perform highly accurate semantic Q&A queries against the content. 

This application uses a local **FAISS** vector store for instant, free search indexing, **LangChain** for robust document chunking/ingestion, and **Google Gemini (gemini-1.5-flash)** as the core LLM to summarize and formulate answers with **exact page-number citations**.

---

## 🌟 Highlights & Key Features

*   **Multi-PDF Drag & Drop Ingestion**: Process multiple complex documents in parallel with visual upload indicators.
*   **Dynamic Vector DB Rebuilding**: Delete individual documents directly in the sidebar, which instantly removes their vectors and cleanly rebuilds the vector index.
*   **Exact Quote Citations**: Every AI response includes clickable source buttons that list the file name and page number. Clicking a citation opens a slide-in modal showing the exact text excerpt.
*   **Premium Glassmorphic Aesthetics**: Stunning modern dark mode interface built with custom pure-CSS backdrop blurs, glow borders, and interactive transitions.
*   **One-Click Parallel Orchestration**: Launches both backend servers and frontend assets simultaneously with a single `python run.py` call, automatically checking and installing missing dependencies.

---

## 🏗️ Technical Architecture

```mermaid
graph TD
    subgraph Frontend [React Frontend (Vite)]
        UI[Glassmorphic Dashboard]
        Upload[Drag-and-Drop Uploader]
        DocList[Document Management Sidebar]
        Chat[Chatbot Interface with Citations]
      style UI fill:#0c1122,stroke:#06b6d4,stroke-width:2px
    end

    subgraph Backend [FastAPI Backend]
        API[FastAPI Server]
        PDF[PDF Parser (pypdf)]
        Splitter[RecursiveCharacterTextSplitter]
        Embed[GoogleGenerativeAIEmbeddings]
        VS[FAISS Vector Store]
        LLM[ChatGoogleGenerativeAI (Gemini-1.5-Flash)]
      style API fill:#0f172a,stroke:#4f46e5,stroke-width:2px
    end

    Upload -->|POST /api/upload| API
    API -->|Parse & Chunk| PDF
    PDF -->|Generate Vectors| Embed
    Embed -->|Store| VS
    Chat -->|POST /api/chat| API
    API -->|Semantic Search| VS
    VS -->|Retrieve Chunks| LLM
    LLM -->|Answer + Citations| Chat
```

---

## 📁 Repository Structure

```
d:\Chat with multiple pdf/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py            # FastAPI main server & routes
│   │   ├── rag_engine.py      # PDF extraction, chunking, FAISS, Gemini RAG
│   │   └── schemas.py         # Pydantic schemas for verification
│   ├── requirements.txt       # Python dependencies list
│   └── .env                   # Configuration variables (API Keys, Port settings)
├── frontend/
│   ├── index.html             # Vite entry HTML with premium typography
│   ├── package.json           # Frontend package dependencies (React, Icons)
│   ├── vite.config.js         # Proxy configurations for CORS
│   └── src/
│       ├── main.jsx           # React app bootstrap
│       ├── App.jsx            # State management, uploader, conversation logs
│       └── App.css            # Dark mode neon glassmorphic stylesheet
├── run.py                     # Parallel execution manager script
└── README.md                  # Set up and architectural guides
```

---

## ⚡ Quick Start Setup Guide

### Prerequisites
1.  **Python 3.10+** (installed on system path)
2.  **Node.js (v18+)** (for React/Vite compilation)

---

### Step 1: Configure the Google Gemini API Key
To query the LLM and generate embeddings, you need a Google Gemini API Key.
1.  Obtain an API key from [Google AI Studio](https://aistudio.google.com/).
2.  Open the `backend/.env` file.
3.  Fill in the key on the first line:
    ```env
    GOOGLE_API_KEY=your_actual_gemini_api_key_here
    ```

---

### Step 2: Launch the Application
Start the entire full-stack application suite using the unified `run.py` orchestrator script. 
In your terminal, navigate to the project directory and execute:

```powershell
python run.py
```

This single command will:
1.  Verify the backend virtual environment is operational.
2.  Scan your `frontend` directory and automatically execute `npm install` if frontend packages are not yet installed.
3.  Launch the FastAPI server on `http://127.0.0.1:8000` with hot-reloading active.
4.  Launch the Vite React frontend on `http://localhost:5173`.
5.  Open your browser and navigate to the web page!

---

## 🧠 Core RAG Algorithms & Implementation Details

1.  **Text Splitting**: PDF files uploaded via the FastAPI endpoints are parsed with `pypdf`. The full text is split using `RecursiveCharacterTextSplitter` with a `chunk_size` of `1000` characters and a `chunk_overlap` of `200` characters. This size balances fine-grained semantic search context with LLM processing rate limits.
2.  **Embeddings**: Each split chunk is embedded using the `models/gemini-embedding-001` embedding model via `GoogleGenerativeAIEmbeddings`.
3.  **Local Indexing**: Chunk vectors are stored in a local **FAISS (Facebook AI Similarity Search)** index. When new files are uploaded, vectors are appended instantly.
4.  **Citations**: When you ask a query, the backend executes a similarity search ($k=5$) against the FAISS index to find the most relevant document chunks. The model (`gemini-1.5-flash`) is provided with these exact chunks and strictly formatted guidelines to ensure it answers truthfully, referencing facts with sources. The backend merges the textual answer with details of the supporting chunks, which the frontend displays as interactive citation bubbles.
