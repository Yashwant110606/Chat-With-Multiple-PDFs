import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, 
  MessageSquare, 
  Trash2, 
  FileText, 
  HelpCircle, 
  Send, 
  Loader2, 
  AlertCircle, 
  CheckCircle,
  Clock,
  Layers,
  Sparkles,
  BookOpen,
  ArrowRight,
  ExternalLink,
  Info
} from 'lucide-react';

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [chatHistory, setChatHistory] = useState([
    {
      sender: 'ai',
      answer: "Hi! I'm your Intelligent PDF Assistant. 🌟\n\nUpload some PDF documents in the sidebar, and I'll build a custom knowledge base for you. You can then ask me complex questions, and I'll extract answers directly from your documents with full citations and page numbers!",
      citations: []
    }
  ]);
  const [question, setQuestion] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [selectedCitation, setSelectedCitation] = useState(null);
  const [backendHealth, setBackendHealth] = useState({ status: 'checking', gemini_configured: false });
  const [uploadError, setUploadError] = useState('');

  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);

  // Check Backend Status & Fetch Document List on mount
  useEffect(() => {
    checkHealth();
    fetchDocuments();
  }, []);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isSearching]);

  const checkHealth = async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = await res.json();
        setBackendHealth({ status: 'healthy', gemini_configured: data.gemini_configured });
      } else {
        setBackendHealth({ status: 'error', gemini_configured: false });
      }
    } catch (err) {
      setBackendHealth({ status: 'error', gemini_configured: false });
    }
  };

  const fetchDocuments = async () => {
    try {
      const res = await fetch('/api/documents');
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
      }
    } catch (err) {
      console.error("Error fetching documents:", err);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setUploadError('');

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await uploadFiles(e.dataTransfer.files);
    }
  };

  const handleFileInput = async (e) => {
    setUploadError('');
    if (e.target.files && e.target.files[0]) {
      await uploadFiles(e.target.files);
    }
  };

  const uploadFiles = async (files) => {
    const pdfFiles = Array.from(files).filter(file => file.name.endsWith('.pdf'));
    
    if (pdfFiles.length === 0) {
      setUploadError("Please upload PDF documents only.");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    pdfFiles.forEach(file => {
      formData.append('files', file);
    });

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        const data = await res.json();
        // Update document list
        await fetchDocuments();
        // Notify chat
        const uploadedNames = data.map(d => d.file_name).join(', ');
        setChatHistory(prev => [
          ...prev,
          {
            sender: 'ai',
            answer: `Successfully ingested and indexed **${data.length} document(s)**:\n\n* ${data.map(d => `${d.file_name} (${d.page_count} pages)`).join('\n* ')}\n\nMy vector database is updated! You can start querying their content now. 🚀`,
            citations: []
          }
        ]);
      } else {
        const errData = await res.json();
        setUploadError(errData.detail || "Failed to process files.");
      }
    } catch (err) {
      setUploadError("Error connecting to server. Make sure backend is running.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const deleteDocument = async (fileName) => {
    if (!confirm(`Are you sure you want to remove "${fileName}" from the knowledge base? This will rebuild the vector index.`)) return;

    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(fileName)}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        await fetchDocuments();
        setChatHistory(prev => [
          ...prev,
          {
            sender: 'ai',
            answer: `Removed document **${fileName}** from active knowledge base. The FAISS vector database has been successfully updated and rebuilt.`,
            citations: []
          }
        ]);
      } else {
        alert("Failed to delete document.");
      }
    } catch (err) {
      alert("Error deleting document.");
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;

    const currentQuestion = question;
    setQuestion('');
    setChatHistory(prev => [...prev, { sender: 'user', answer: currentQuestion }]);
    setIsSearching(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: currentQuestion })
      });

      if (res.ok) {
        const data = await res.json();
        setChatHistory(prev => [
          ...prev,
          {
            sender: 'ai',
            answer: data.answer,
            citations: data.citations
          }
        ]);
      } else {
        const errData = await res.json();
        setChatHistory(prev => [
          ...prev,
          {
            sender: 'ai',
            answer: `⚠️ **Error response from backend:** ${errData.detail || 'Failed to complete retrieval.'}`,
            citations: []
          }
        ]);
      }
    } catch (err) {
      setChatHistory(prev => [
        ...prev,
        {
          sender: 'ai',
          answer: "❌ **Connection Error:** Could not contact the backend server. Please verify both backend processes are running.",
          citations: []
        }
      ]);
    } finally {
      setIsSearching(false);
    }
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Convert markdown-style bold/bullet tags to basic HTML/JSX simply
  const renderFormattedText = (text) => {
    if (!text) return '';
    
    // Split into lines to parse list items and bold tags
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      let element = line;
      
      // Handle Bold **text**
      const boldRegex = /\*\*(.*?)\*\*/g;
      let match;
      const parts = [];
      let lastIndex = 0;
      
      while ((match = boldRegex.exec(line)) !== null) {
        // text before bold
        if (match.index > lastIndex) {
          parts.push(line.substring(lastIndex, match.index));
        }
        // bold text
        parts.push(<strong key={match.index} className="text-neon-cyan">{match[1]}</strong>);
        lastIndex = boldRegex.lastIndex;
      }
      
      if (lastIndex < line.length) {
        parts.push(line.substring(lastIndex));
      }
      
      const content = parts.length > 0 ? parts : line;

      // Handle Bullet points starting with *
      if (line.trim().startsWith('* ')) {
        const cleanContent = line.replace(/^\s*\*\s+/, '');
        // Recursive bold parser for bullet lines
        const bulletParts = [];
        let bMatch;
        let bLastIdx = 0;
        while ((bMatch = boldRegex.exec(cleanContent)) !== null) {
          if (bMatch.index > bLastIdx) {
            bulletParts.push(cleanContent.substring(bLastIdx, bMatch.index));
          }
          bulletParts.push(<strong key={bMatch.index} className="text-neon-cyan">{bMatch[1]}</strong>);
          bLastIdx = boldRegex.lastIndex;
        }
        if (bLastIdx < cleanContent.length) {
          bulletParts.push(cleanContent.substring(bLastIdx));
        }
        return (
          <li key={idx} className="ml-5 list-disc my-1 text-gray-300">
            {bulletParts.length > 0 ? bulletParts : cleanContent}
          </li>
        );
      }
      
      return (
        <p key={idx} className="my-1.5 leading-relaxed text-gray-200">
          {content}
        </p>
      );
    });
  };

  return (
    <div className="app-container min-h-screen flex flex-col">
      {/* Background radial glow */}
      <div className="fixed inset-0 bg-radial-pattern pointer-events-none z-0"></div>

      {/* Header */}
      <header className="header-glass border-b border-white/10 py-4 px-6 sticky top-0 z-40 backdrop-blur-md flex justify-between items-center">
        <div className="flex items-center space-x-3">
          <div className="bg-gradient-to-tr from-cyan-500 to-indigo-600 p-2.5 rounded-xl shadow-lg shadow-indigo-500/25">
            <Sparkles className="h-6 w-6 text-white animate-pulse" />
          </div>
          <div>
            <h1 className="font-outfit text-xl font-bold bg-clip-text text-gradient">
              RAG PDF Assistant
            </h1>
            <p className="text-xs text-gray-400">Enterprise Semantic QA Engine</p>
          </div>
        </div>

        {/* Global Status Info */}
        <div className="flex items-center space-x-4">
          <div className="hidden sm:flex items-center space-x-2 text-xs text-gray-400 bg-white/5 py-1.5 px-3 rounded-full border border-white/10">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            <span>Vector Store: <b>{documents.length} Docs</b></span>
          </div>

          <div className="flex items-center space-x-1.5 bg-white/5 py-1.5 px-3 rounded-full border border-white/10 text-xs">
            {backendHealth.status === 'healthy' ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
                <span className="text-gray-300">Backend Connected</span>
              </>
            ) : backendHealth.status === 'checking' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
                <span className="text-gray-400">Checking API...</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                <span className="text-rose-400">API Offline</span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Grid Dashboard */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 z-10 overflow-hidden">
        {/* LEFT COLUMN: Sidebar (4 cols) */}
        <section className="lg:col-span-4 flex flex-col gap-6 overflow-y-auto max-h-[calc(100vh-130px)] pr-0 lg:pr-2">
          
          {/* 1. API Key Alert Panel */}
          {!backendHealth.gemini_configured && backendHealth.status !== 'checking' && (
            <div className="glass-panel border-rose-500/25 bg-rose-950/10 p-4 rounded-2xl flex flex-col gap-2.5">
              <div className="flex items-start space-x-2.5">
                <AlertCircle className="h-5 w-5 text-rose-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-outfit text-sm font-semibold text-rose-300">Missing Gemini API Key</h4>
                  <p className="text-xs text-gray-400 mt-1">
                    To make embeddings and run the RAG model, set `GOOGLE_API_KEY` inside the `backend/.env` file.
                  </p>
                </div>
              </div>
              <a 
                href="https://aistudio.google.com/" 
                target="_blank" 
                rel="noreferrer"
                className="text-xs text-rose-300 hover:text-rose-200 transition flex items-center space-x-1 self-end hover:underline"
              >
                <span>Get API key from Google Studio</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {/* 2. Drag & Drop PDF Uploader */}
          <div 
            className={`glass-panel border-2 border-dashed rounded-2xl p-6 text-center transition duration-200 flex flex-col items-center justify-center min-h-[220px] ${
              dragActive 
                ? 'border-cyan-500 bg-cyan-950/10' 
                : 'border-white/10 hover:border-white/20 bg-white/5'
            }`}
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
          >
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              multiple
              accept=".pdf"
              onChange={handleFileInput}
            />
            
            {isUploading ? (
              <div className="flex flex-col items-center space-y-3">
                <Loader2 className="h-10 w-10 text-cyan-400 animate-spin" />
                <h4 className="font-outfit font-medium text-sm text-cyan-200">Processing Document Chunks...</h4>
                <p className="text-xs text-gray-400">Extracting PDF text and generating FAISS vector embeddings</p>
              </div>
            ) : (
              <div className="flex flex-col items-center cursor-pointer" onClick={() => fileInputRef.current.click()}>
                <div className="bg-cyan-500/10 p-3 rounded-full border border-cyan-500/20 mb-3 text-cyan-400 hover:scale-105 transition duration-200">
                  <Upload className="h-6 w-6" />
                </div>
                <h3 className="font-outfit text-sm font-semibold text-gray-200">Upload PDF Documents</h3>
                <p className="text-xs text-gray-400 mt-1 max-w-[240px]">
                  Drag and drop files here, or <span className="text-cyan-400 hover:underline">browse files</span>.
                </p>
                <p className="text-[10px] text-gray-500 mt-2">Supports multi-file select, PDF format only.</p>
              </div>
            )}

            {uploadError && (
              <div className="mt-3.5 text-xs text-rose-400 bg-rose-950/20 border border-rose-500/10 py-1.5 px-3 rounded-lg flex items-center space-x-1.5">
                <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}
          </div>

          {/* 3. Ingested Documents List Sidebar */}
          <div className="glass-panel border-white/10 bg-white/5 rounded-2xl flex-1 flex flex-col min-h-[300px] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <BookOpen className="h-4.5 w-4.5 text-indigo-400" />
                <h3 className="font-outfit text-sm font-semibold text-gray-200">Document Knowledge</h3>
              </div>
              <span className="text-[10px] bg-indigo-500/15 text-indigo-300 font-medium py-0.5 px-2 rounded-full border border-indigo-500/10">
                {documents.length} Files
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2 max-h-[400px]">
              {documents.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-gray-500">
                  <FileText className="h-10 w-10 text-gray-600 mb-2.5 stroke-[1.25]" />
                  <p className="text-xs font-outfit">No active documents</p>
                  <p className="text-[10px] text-gray-600 mt-1">Upload files to populate active knowledge</p>
                </div>
              ) : (
                documents.map((doc, idx) => (
                  <div 
                    key={idx} 
                    className="group border border-white/5 hover:border-white/10 bg-white/2 hover:bg-white/5 p-3 rounded-xl flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center space-x-2.5 overflow-hidden">
                      <div className="bg-indigo-500/10 p-2 rounded-lg border border-indigo-500/15 text-indigo-400 group-hover:bg-indigo-500/15 transition flex-shrink-0">
                        <FileText className="h-4.5 w-4.5" />
                      </div>
                      <div className="overflow-hidden text-left">
                        <h4 className="text-xs font-semibold text-gray-200 truncate pr-1" title={doc.file_name}>
                          {doc.file_name}
                        </h4>
                        <div className="flex items-center space-x-2 mt-1 text-[10px] text-gray-400">
                          <span className="bg-white/5 px-1.5 py-0.2 rounded border border-white/5 font-semibold text-gray-300">
                            {doc.page_count} pgs
                          </span>
                          <span>•</span>
                          <span>{formatSize(doc.file_size_bytes)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => deleteDocument(doc.file_name)}
                      className="opacity-0 group-hover:opacity-100 hover:bg-rose-500/15 text-gray-400 hover:text-rose-400 p-1.5 rounded-lg border border-transparent hover:border-rose-500/10 transition flex-shrink-0"
                      title="Remove document"
                    >
                      <Trash2 className="h-4.5 w-4.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Chat Area (8 cols) */}
        <section className="lg:col-span-8 glass-panel border-white/10 bg-white/5 rounded-2xl flex flex-col overflow-hidden max-h-[calc(100vh-130px)] min-h-[500px]">
          
          {/* Header Status */}
          <div className="px-5 py-4 border-b border-white/10 bg-white/2 flex items-center space-x-2">
            <MessageSquare className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="font-outfit text-sm font-semibold text-gray-200">Conversational QA</h3>
              <p className="text-[10px] text-gray-400">
                {documents.length > 0 
                  ? `Knowledge synced with ${documents.length} PDF(s). Ask anything.`
                  : "Upload PDFs in the left panel to begin."
                }
              </p>
            </div>
          </div>

          {/* Chat Logs Window */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[550px]">
            {chatHistory.map((chat, idx) => (
              <div 
                key={idx} 
                className={`flex ${chat.sender === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`}
              >
                <div 
                  className={`max-w-[85%] p-4 rounded-2xl text-sm leading-relaxed ${
                    chat.sender === 'user' 
                      ? 'bg-gradient-to-tr from-cyan-600 to-indigo-600 text-white rounded-br-none shadow-md shadow-indigo-500/10 border border-white/10' 
                      : 'bg-white/4 text-gray-200 rounded-bl-none border border-white/5 shadow-sm text-left'
                  }`}
                >
                  {/* Message body */}
                  <div className="whitespace-pre-line text-left">
                    {chat.sender === 'ai' ? renderFormattedText(chat.answer) : chat.answer}
                  </div>

                  {/* Citations panel */}
                  {chat.sender === 'ai' && chat.citations && chat.citations.length > 0 && (
                    <div className="mt-4 pt-3.5 border-t border-white/5 text-left">
                      <div className="flex items-center space-x-1.5 text-xs font-semibold text-indigo-300 mb-2">
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Sources Referenced ({chat.citations.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {chat.citations.map((citation, citIdx) => (
                          <button
                            key={citIdx}
                            onClick={() => setSelectedCitation(citation)}
                            className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 hover:text-white border border-indigo-500/15 py-1 px-2.5 rounded-lg text-xs transition duration-150 flex items-center space-x-1"
                          >
                            <span className="truncate max-w-[120px]">{citation.file_name}</span>
                            <span className="bg-indigo-500/20 px-1 rounded text-[10px] font-bold">
                              Pg {citation.page_number}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSearching && (
              <div className="flex justify-start animate-pulse">
                <div className="bg-white/4 border border-white/5 p-4 rounded-2xl rounded-bl-none max-w-[80%] flex items-center space-x-3 text-left">
                  <div className="flex space-x-1">
                    <span className="h-2 w-2 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="h-2 w-2 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="h-2 w-2 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </div>
                  <span className="text-xs text-gray-400 font-outfit">Retrieving facts & synthesizing...</span>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* User Input Area */}
          <form onSubmit={handleSearch} className="p-4 border-t border-white/10 bg-white/2 flex gap-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={isSearching || documents.length === 0}
              placeholder={
                documents.length === 0 
                  ? "Please upload PDF documents first to unlock conversation..."
                  : "Ask a question about the uploaded PDFs..."
              }
              className="flex-1 bg-black/20 border border-white/10 focus:border-cyan-500/50 rounded-xl px-4 py-3 text-sm text-gray-200 placeholder-gray-500 outline-none transition disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isSearching || !question.trim() || documents.length === 0}
              className="bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white rounded-xl px-5 py-3 text-sm font-semibold transition shadow-lg shadow-indigo-500/15 disabled:opacity-40 disabled:pointer-events-none flex items-center space-x-1.5"
            >
              <span>Ask</span>
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      </main>

      {/* Citation Sidebar Detail Modal / Panel */}
      {selectedCitation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel border-white/10 bg-[#0d1321] max-w-2xl w-full rounded-2xl overflow-hidden shadow-2xl animate-scale-up">
            <div className="px-5 py-4 border-b border-white/10 flex justify-between items-center bg-white/2">
              <div className="flex items-center space-x-2">
                <FileText className="h-5 w-5 text-indigo-400" />
                <div>
                  <h3 className="font-outfit text-sm font-semibold text-gray-200">Source Document Citation</h3>
                  <p className="text-[10px] text-gray-400 truncate max-w-[400px]" title={selectedCitation.file_name}>
                    {selectedCitation.file_name}
                  </p>
                </div>
              </div>
              <span className="bg-indigo-500/15 border border-indigo-500/20 text-indigo-300 text-xs px-2.5 py-1 rounded-full font-bold">
                Page {selectedCitation.page_number}
              </span>
            </div>

            <div className="p-5 max-h-[300px] overflow-y-auto text-left">
              <div className="flex items-center space-x-1 text-xs font-semibold text-cyan-400 mb-2">
                <Info className="h-3.5 w-3.5" />
                <span>Exact Text Snippet Ingested</span>
              </div>
              <blockquote className="bg-black/30 border-l-2 border-cyan-500 p-4 rounded-r-xl text-gray-300 text-sm leading-relaxed italic whitespace-pre-wrap">
                "{selectedCitation.snippet}"
              </blockquote>
            </div>

            <div className="px-5 py-3 border-t border-white/10 bg-white/2 flex justify-end">
              <button
                onClick={() => setSelectedCitation(null)}
                className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-gray-300 hover:text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
              >
                Close citation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
