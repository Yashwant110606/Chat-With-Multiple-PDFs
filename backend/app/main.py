import os
import tempfile
from typing import List
from fastapi import FastAPI, UploadFile, File, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

# Load env variables from .env file - Trigger Reload
load_dotenv(dotenv_path=os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

from backend.app.schemas import ChatRequest, ChatResponse, DocumentListResponse, DocumentItem
from backend.app.rag_engine import RAGEngine

app = FastAPI(
    title="Multi-PDF Chat RAG API",
    description="Backend API powering the local LangChain + FAISS + Gemini PDF Chatbot",
    version="1.0.0"
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For local development ease; specify exact frontend URL in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize RAGEngine
# Set base_dir relative to this main.py file (which is in backend/app)
app_dir = os.path.dirname(os.path.abspath(__file__))
backend_dir = os.path.dirname(app_dir)
rag_engine = RAGEngine(base_dir=backend_dir)

@app.get("/api/health", tags=["Health"])
def health_check():
    """Verify backend and API status and API key loaded state."""
    api_key_set = bool(os.getenv("GOOGLE_API_KEY"))
    return {
        "status": "healthy",
        "gemini_configured": api_key_set,
        "message": "FastAPI server is running and ready." if api_key_set else "FastAPI is running, but GOOGLE_API_KEY is missing."
    }

@app.get("/api/documents", response_model=DocumentListResponse, tags=["Documents"])
def list_documents():
    """Retrieve list of all uploaded and processed PDF documents."""
    try:
        docs = rag_engine.get_documents()
        return DocumentListResponse(documents=docs)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch documents: {str(e)}"
        )

@app.post("/api/upload", response_model=List[DocumentItem], status_code=status.HTTP_201_CREATED, tags=["Documents"])
async def upload_documents(files: List[UploadFile] = File(...)):
    """Upload one or more PDF files to parse, chunk, embed, and store in FAISS vector database."""
    if not os.getenv("GOOGLE_API_KEY"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GOOGLE_API_KEY is not configured in backend/.env. Please configure it to enable embeddings generation."
        )

    processed_docs = []
    errors = []

    for file in files:
        if not file.filename.lower().endswith(".pdf"):
            errors.append(f"'{file.filename}' is not a PDF file.")
            continue
            
        try:
            # Write to a temporary file
            with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as tmp:
                content = await file.read()
                tmp.write(content)
                tmp_path = tmp.name

            try:
                # Ingest through RAGEngine
                doc_item = rag_engine.process_and_add_pdf(tmp_path, file.filename)
                processed_docs.append(doc_item)
            finally:
                # Cleanup temp file
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
                    
        except Exception as e:
            errors.append(f"Failed to process '{file.filename}': {str(e)}")

    if errors and not processed_docs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Upload failed: {'; '.join(errors)}"
        )
        
    return processed_docs

@app.delete("/api/documents/{file_name}", tags=["Documents"])
def delete_document(file_name: str):
    """Delete a document by name, removing its vectors and recreating the FAISS index."""
    try:
        success = rag_engine.delete_document(file_name)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Document '{file_name}' not found."
            )
        return {"status": "success", "message": f"Document '{file_name}' successfully deleted."}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error deleting document: {str(e)}"
        )

@app.post("/api/chat", response_model=ChatResponse, tags=["Chat"])
def chat(request: ChatRequest):
    """Query the PDF documents knowledge base using Gemini RAG."""
    if not os.getenv("GOOGLE_API_KEY"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GOOGLE_API_KEY is not configured in backend/.env. Please configure it to enable RAG Chat."
        )

    try:
        response = rag_engine.query(request.question)
        return response
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error processing chat query: {str(e)}"
        )
