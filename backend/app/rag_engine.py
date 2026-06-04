import os
import json
import shutil
from datetime import datetime
from typing import List, Dict, Any, Tuple, Optional
from pypdf import PdfReader
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI
from langchain_community.vectorstores import FAISS
from backend.app.schemas import Citation, ChatResponse, DocumentItem

class RAGEngine:
    def __init__(self, base_dir: str = "backend"):
        self.base_dir = os.path.abspath(base_dir)
        self.uploads_dir = os.path.join(self.base_dir, "uploads")
        self.faiss_dir = os.path.join(self.base_dir, "faiss_index")
        self.metadata_file = os.path.join(self.base_dir, "documents_metadata.json")
        
        # Ensure directories exist
        os.makedirs(self.uploads_dir, exist_ok=True)
        
        self.embeddings = None
        self.vector_store = None
        self.documents_metadata = {}
        
        self._load_metadata()

    def _init_embeddings(self):
        """Lazy load embeddings once GOOGLE_API_KEY is confirmed to be set."""
        if self.embeddings is None:
            api_key = os.getenv("GOOGLE_API_KEY")
            if not api_key:
                raise ValueError("GOOGLE_API_KEY environment variable is not set. Please set it in the .env file.")
            self.embeddings = GoogleGenerativeAIEmbeddings(
                model="models/gemini-embedding-001",
                google_api_key=api_key
            )

    def _load_metadata(self):
        """Load document metadata list from local JSON file."""
        if os.path.exists(self.metadata_file):
            try:
                with open(self.metadata_file, "r", encoding="utf-8") as f:
                    self.documents_metadata = json.load(f)
            except Exception:
                self.documents_metadata = {}
        else:
            self.documents_metadata = {}

    def _save_metadata(self):
        """Save current document metadata list to local JSON file."""
        with open(self.metadata_file, "w", encoding="utf-8") as f:
            json.dump(self.documents_metadata, f, indent=4, ensure_ascii=False)

    def load_vector_store(self) -> bool:
        """Attempt to load existing FAISS index."""
        try:
            self._init_embeddings()
            if os.path.exists(self.faiss_dir) and os.path.exists(os.path.join(self.faiss_dir, "index.faiss")):
                self.vector_store = FAISS.load_local(
                    self.faiss_dir, 
                    self.embeddings, 
                    allow_dangerous_deserialization=True
                )
                return True
        except Exception as e:
            print(f"Error loading FAISS vector store: {e}")
        return False

    def get_documents(self) -> List[DocumentItem]:
        """Get the list of ingested documents."""
        self._load_metadata()
        docs = []
        for file_name, meta in self.documents_metadata.items():
            docs.append(DocumentItem(
                file_name=file_name,
                page_count=meta.get("page_count", 0),
                file_size_bytes=meta.get("file_size_bytes", 0),
                upload_time=meta.get("upload_time", "")
            ))
        # Sort by upload time descending
        docs.sort(key=lambda x: x.upload_time, reverse=True)
        return docs

    def process_and_add_pdf(self, file_path: str, original_filename: str) -> DocumentItem:
        """Parse a PDF, chunk it, embed it, and add it to the FAISS index."""
        self._init_embeddings()
        
        # 1. Parse PDF pages
        reader = PdfReader(file_path)
        page_count = len(reader.pages)
        raw_documents = []
        
        for idx, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            if text.strip():
                # Store metadata for citation tracing
                raw_documents.append(Document(
                    page_content=text,
                    metadata={
                        "source": original_filename,
                        "page": idx + 1  # 1-indexed page number
                    }
                ))

        # Handle empty/scanned PDFs with no text
        if not raw_documents:
            raise ValueError(f"Could not extract any text from '{original_filename}'. It might be scanned or empty.")

        # 2. Chunk text
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len
        )
        chunks = text_splitter.split_documents(raw_documents)

        # 3. Add to FAISS Index
        if self.vector_store is None:
            # Try to load existing FAISS index first
            if not self.load_vector_store():
                # If loading fails or index doesn't exist, build new one
                self.vector_store = FAISS.from_documents(chunks, self.embeddings)
            else:
                self.vector_store.add_documents(chunks)
        else:
            self.vector_store.add_documents(chunks)

        # Save FAISS index
        self.vector_store.save_local(self.faiss_dir)

        # 4. Copy to permanent upload folder
        permanent_path = os.path.join(self.uploads_dir, original_filename)
        shutil.copy2(file_path, permanent_path)

        # 5. Save metadata
        file_size = os.path.getsize(permanent_path)
        doc_item = DocumentItem(
            file_name=original_filename,
            page_count=page_count,
            file_size_bytes=file_size,
            upload_time=datetime.utcnow().isoformat() + "Z"
        )
        
        self.documents_metadata[original_filename] = {
            "page_count": page_count,
            "file_size_bytes": file_size,
            "upload_time": doc_item.upload_time
        }
        self._save_metadata()

        return doc_item

    def delete_document(self, file_name: str) -> bool:
        """Remove a document, its raw file, and rebuild the FAISS vector store."""
        if file_name not in self.documents_metadata:
            return False

        # 1. Delete the raw PDF
        file_path = os.path.join(self.uploads_dir, file_name)
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                print(f"Error removing raw PDF file: {e}")

        # 2. Update metadata
        del self.documents_metadata[file_name]
        self._save_metadata()

        # 3. Rebuild the FAISS index from remaining documents
        # This guarantees index consistency after deletion
        if os.path.exists(self.faiss_dir):
            try:
                shutil.rmtree(self.faiss_dir)
            except Exception as e:
                print(f"Error removing old FAISS directory: {e}")

        self.vector_store = None

        if self.documents_metadata:
            # Re-ingest remaining documents
            print(f"Rebuilding vector store for remaining documents...")
            self._init_embeddings()
            all_chunks = []
            
            for remaining_file in self.documents_metadata.keys():
                path = os.path.join(self.uploads_dir, remaining_file)
                if os.path.exists(path):
                    reader = PdfReader(path)
                    for idx, page in enumerate(reader.pages):
                        text = page.extract_text() or ""
                        if text.strip():
                            doc = Document(
                                page_content=text,
                                metadata={
                                    "source": remaining_file,
                                    "page": idx + 1
                                }
                            )
                            # Split document page immediately
                            text_splitter = RecursiveCharacterTextSplitter(
                                chunk_size=1000,
                                chunk_overlap=200
                            )
                            chunks = text_splitter.split_documents([doc])
                            all_chunks.extend(chunks)
            
            if all_chunks:
                self.vector_store = FAISS.from_documents(all_chunks, self.embeddings)
                self.vector_store.save_local(self.faiss_dir)
        
        return True

    def query(self, question: str) -> ChatResponse:
        """Execute semantic search and query Gemini LLM with context citations."""
        api_key = os.getenv("GOOGLE_API_KEY")
        if not api_key:
            raise ValueError("GOOGLE_API_KEY environment variable is not set. Please set it in the .env file.")

        # Ensure vector store is loaded
        if self.vector_store is None:
            if not self.load_vector_store():
                return ChatResponse(
                    answer="Please upload one or more PDF documents before chatting. I have no documents in my knowledge base right now.",
                    citations=[]
                )

        # 1. Similarity search (retrieve top 5 relevant chunks)
        try:
            matched_docs = self.vector_store.similarity_search(question, k=5)
        except Exception as e:
            return ChatResponse(
                answer=f"Error performing search in vector store: {str(e)}. Try uploading files again.",
                citations=[]
            )

        if not matched_docs:
            return ChatResponse(
                answer="I couldn't find any relevant sections in the uploaded PDFs to answer your question.",
                citations=[]
            )

        # 2. Construct context and citations list
        context_str_list = []
        citations = []
        seen_citations = set()

        for idx, doc in enumerate(matched_docs):
            source = doc.metadata.get("source", "Unknown Document")
            page = doc.metadata.get("page", 1)
            content = doc.page_content.strip()
            
            # Format context entry for the LLM
            context_str_list.append(f"[Source {idx+1}] File: {source}, Page: {page}\nContent: {content}\n")
            
            # Unique citation identifier
            cit_key = (source, page, content[:50])
            if cit_key not in seen_citations:
                seen_citations.add(cit_key)
                citations.append(Citation(
                    file_name=source,
                    page_number=page,
                    snippet=content
                ))

        context_block = "\n---\n".join(context_str_list)

        # 3. Query ChatGoogleGenerativeAI (Gemini)
        # Custom system prompt ensures strict adherence to context and high-quality responses
        system_instruction = (
            "You are an expert, highly professional AI reading assistant. Your task is to answer "
            "the user's questions utilizing ONLY the provided document context below.\n"
            "Guidelines:\n"
            "1. Answer the question completely, accurately, and professionally based strictly on the context.\n"
            "2. When stating facts or quoting sections, refer to the document name and page number "
            "implicitly or explicitly (e.g. 'According to [Sample.pdf, Page 3]...').\n"
            "3. If the answer cannot be determined or inferred from the provided context, state clearly: "
            "'I cannot find the answer to this question in the uploaded documents.' Do not make up or "
            "hallucinate any information.\n"
            "4. Organize your response beautifully using clean markdown, bullet points, and bold text where appropriate.\n"
        )

        user_prompt = f"Context from uploaded documents:\n{context_block}\n\nQuestion: {question}"

        try:
            llm = ChatGoogleGenerativeAI(
                model="gemini-2.5-flash",
                temperature=0.2,
                google_api_key=api_key,
                convert_system_message_to_human=True
            )
            
            # Use basic standard message structure for langchain
            from langchain_core.messages import SystemMessage, HumanMessage
            messages = [
                SystemMessage(content=system_instruction),
                HumanMessage(content=user_prompt)
            ]
            
            response = llm.invoke(messages)
            answer_text = response.content
        except Exception as e:
            answer_text = f"An error occurred while generating the answer from Google Gemini: {str(e)}"

        return ChatResponse(
            answer=answer_text,
            citations=citations
        )
