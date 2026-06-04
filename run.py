import os
import sys
import subprocess
import threading
import time
import signal

# Text color utility using standard terminal escape codes
class Colors:
    CYAN = '\033[96m'
    INDIGO = '\033[94m'
    YELLOW = '\033[93m'
    GREEN = '\033[92m'
    RED = '\033[91m'
    END = '\033[0m'
    BOLD = '\033[1m'

def log(tag, message, color=Colors.END):
    print(f"{color}{Colors.BOLD}[{tag}]{Colors.END} {message}")

def check_dependencies():
    """Verify that node modules are installed in frontend; trigger npm install if missing."""
    frontend_dir = os.path.abspath("frontend")
    node_modules_path = os.path.join(frontend_dir, "node_modules")
    
    if not os.path.exists(node_modules_path):
        log("SYSTEM", "Frontend dependencies not found. Installing now via npm install...", Colors.YELLOW)
        try:
            # Run npm install on shell to handle Windows PATH resolutions properly
            subprocess.run("npm install", cwd=frontend_dir, shell=True, check=True)
            log("SYSTEM", "Frontend dependencies successfully installed!", Colors.GREEN)
        except Exception as e:
            log("ERROR", f"Failed to run 'npm install': {e}. Please run it manually inside the 'frontend' directory.", Colors.RED)
            sys.exit(1)
    else:
        log("SYSTEM", "Frontend dependencies verified (node_modules exists).", Colors.GREEN)

def run_backend():
    """Run the FastAPI backend server using the virtual environment interpreter."""
    cwd = os.path.abspath(".")
    
    # Locate virtual environment python on Windows
    python_exe = os.path.join(cwd, ".venv", "Scripts", "python.exe")
    if not os.path.exists(python_exe):
        python_exe = "python"  # Fallback to system python
        
    log("SYSTEM", f"Starting FastAPI backend using: {python_exe}...", Colors.CYAN)
    
    # Command to run uvicorn
    # Using python -m uvicorn instead of uvicorn.exe to prevent path problems
    cmd = [python_exe, "-m", "uvicorn", "backend.app.main:app", "--port", "8000", "--host", "127.0.0.1", "--reload"]
    
    backend_proc = subprocess.Popen(
        cmd,
        cwd=cwd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1
    )
    
    # Stream stdout/stderr
    for line in iter(backend_proc.stdout.readline, ""):
        log("BACKEND", line.strip(), Colors.CYAN)
        
    backend_proc.wait()

def run_frontend():
    """Run the Vite React development server using npm run dev."""
    frontend_dir = os.path.abspath("frontend")
    log("SYSTEM", "Starting Vite React frontend dev server...", Colors.INDIGO)
    
    cmd = "npm run dev"
    
    frontend_proc = subprocess.Popen(
        cmd,
        cwd=frontend_dir,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1
    )
    
    # Stream stdout/stderr
    for line in iter(frontend_proc.stdout.readline, ""):
        log("FRONTEND", line.strip(), Colors.INDIGO)
        
    frontend_proc.wait()

def main():
    log("SYSTEM", "==========================================================", Colors.GREEN)
    log("SYSTEM", "🚀 Starting Chat with Multiple PDF Application Suite 🚀", Colors.GREEN + Colors.BOLD)
    log("SYSTEM", "==========================================================", Colors.GREEN)
    
    # 1. Validate frontend modules
    check_dependencies()
    
    # 2. Check if .env exists
    env_path = os.path.join("backend", ".env")
    if not os.path.exists(env_path):
        log("WARNING", "backend/.env file is missing! Creating default template...", Colors.YELLOW)
        try:
            with open(env_path, "w") as f:
                f.write("GOOGLE_API_KEY=\nPORT=8000\nHOST=127.0.0.1\n")
        except Exception as e:
            log("ERROR", f"Could not create .env: {e}", Colors.RED)

    # Read .env variables to log state
    google_key_set = False
    if os.path.exists(env_path):
        with open(env_path, "r") as f:
            for line in f:
                if line.startswith("GOOGLE_API_KEY") and "=" in line:
                    val = line.split("=")[1].strip()
                    if val and val != "your_gemini_api_key_here":
                        google_key_set = True
                        break

    if not google_key_set:
        log("IMPORTANT", "GOOGLE_API_KEY is currently empty in backend/.env!", Colors.RED + Colors.BOLD)
        log("IMPORTANT", "Please open 'backend/.env' and paste your Gemini API key from AI Studio to activate the AI Chatbot.", Colors.YELLOW)
        print()

    # Threads for concurrent execution
    threads = []
    
    # Start Backend
    t_backend = threading.Thread(target=run_backend, daemon=True)
    t_backend.start()
    threads.append(t_backend)
    
    # Wait brief moment for backend port binding
    time.sleep(1.5)
    
    # Start Frontend
    t_frontend = threading.Thread(target=run_frontend, daemon=True)
    t_frontend.start()
    threads.append(t_frontend)
    
    log("SYSTEM", "Application processes successfully spawned concurrently.", Colors.GREEN)
    log("SYSTEM", "👉 Web App Front-End: http://localhost:5173", Colors.GREEN + Colors.BOLD)
    log("SYSTEM", "👉 Back-End API Docs: http://localhost:8000/docs", Colors.GREEN + Colors.BOLD)
    log("SYSTEM", "Press Ctrl+C to terminate both servers.", Colors.YELLOW)
    
    # Monitor threads
    try:
        while True:
            time.sleep(0.5)
    except KeyboardInterrupt:
        log("SYSTEM", "Shutdown requested. Terminating all processes...", Colors.RED)
        sys.exit(0)

if __name__ == "__main__":
    main()
