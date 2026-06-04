from pydantic import BaseModel, Field
from typing import List, Optional

class Citation(BaseModel):
    file_name: str = Field(..., description="The name of the source PDF file")
    page_number: int = Field(..., description="The page number in the source PDF file (1-indexed)")
    snippet: str = Field(..., description="The matching text snippet from the document")

class ChatRequest(BaseModel):
    question: str = Field(..., description="The user's conversational query")

class ChatResponse(BaseModel):
    answer: str = Field(..., description="The generated answer from the AI")
    citations: List[Citation] = Field(default=[], description="List of document citations supporting the answer")

class DocumentItem(BaseModel):
    file_name: str = Field(..., description="Name of the PDF file")
    page_count: int = Field(..., description="Total page count of the PDF")
    file_size_bytes: int = Field(..., description="Size of the file in bytes")
    upload_time: str = Field(..., description="ISO timestamp of when the file was uploaded")

class DocumentListResponse(BaseModel):
    documents: List[DocumentItem] = Field(..., description="List of all active documents in the vector store")
