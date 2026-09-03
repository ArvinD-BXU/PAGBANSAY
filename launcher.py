import os
import sys
import time
import threading
import uvicorn
import webview
import socket
import base64
from api.main import app

server = None

class Api:
    def save_file_dialog(self, filename, b64_data):
        """Native Save As dialog triggered by the Frontend."""
        window = webview.active_window()
        if not window:
            return False
            
        file_types = ('Excel Files (*.xlsx)', 'All files (*.*)')
        dest_path = window.create_file_dialog(
            webview.SAVE_DIALOG, 
            directory='', 
            save_filename=filename,
            file_types=file_types
        )
        
        if dest_path and len(dest_path) > 0:
            try:
                target = dest_path if isinstance(dest_path, str) else dest_path[0]
                with open(target, 'wb') as f:
                    f.write(base64.b64decode(b64_data))
                return True
            except Exception as e:
                print(f"Error saving file: {e}")
                return False
        return False
    
    def save_exported_file(self, temp_path, suggested_filename):
        """Copy a server-side temp file to the user's chosen location via native Save As dialog."""
        import shutil
        window = webview.active_window()
        if not window:
            return {"success": False, "error": "No active window"}
        
        if not os.path.exists(temp_path):
            return {"success": False, "error": "Temp file not found"}
            
        file_types = ('Excel Files (*.xlsx)', 'All files (*.*)')
        dest_path = window.create_file_dialog(
            webview.SAVE_DIALOG, 
            directory='', 
            save_filename=suggested_filename,
            file_types=file_types
        )
        
        if dest_path:
            try:
                target = dest_path if isinstance(dest_path, str) else dest_path[0]
                shutil.copy2(temp_path, target)
                # Clean up the temp file
                try:
                    os.remove(temp_path)
                except OSError:
                    pass  # Temp file already gone or locked -- not fatal, the copy already succeeded
                return {"success": True, "saved_to": target}
            except Exception as e:
                print(f"Error saving exported file: {e}")
                return {"success": False, "error": str(e)}
        return {"success": False, "error": "User cancelled"}

    def save_csv_file(self, temp_path, suggested_filename):
        """Copy a server-side temp CSV file to the user's chosen location via native Save As dialog."""
        import shutil
        window = webview.active_window()
        if not window:
            return {"success": False, "error": "No active window"}
        
        if not os.path.exists(temp_path):
            return {"success": False, "error": "Temp file not found"}
            
        file_types = ('CSV Files (*.csv)', 'All files (*.*)')
        dest_path = window.create_file_dialog(
            webview.SAVE_DIALOG, 
            directory='', 
            save_filename=suggested_filename,
            file_types=file_types
        )
        
        if dest_path:
            try:
                target = dest_path if isinstance(dest_path, str) else dest_path[0]
                shutil.copy2(temp_path, target)
                # Clean up the temp file
                try:
                    os.remove(temp_path)
                except OSError:
                    pass  # Temp file already gone or locked -- not fatal, the copy already succeeded
                return {"success": True, "saved_to": target}
            except Exception as e:
                print(f"Error saving CSV file: {e}")
                return {"success": False, "error": str(e)}
        return {"success": False, "error": "User cancelled"}

    def quit_application(self):
        """Close the desktop window; its closing hook stops the local server."""
        window = webview.active_window()
        if not window:
            return {"success": False, "error": "No active application window"}
        try:
            window.destroy()
            return {"success": True}
        except Exception as e:
            print(f"Error closing application: {e}")
            return {"success": False, "error": str(e)}

def find_free_port():
    """Finds an available port on the system."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]

def start_server(port):
    """Run the FastAPI server locally without blocking."""
    global server
    # We run this in a separate thread to ensure clean tear-down of the server in the same process
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error")
    server = uvicorn.Server(config)
    server.run()

def main():
    # If users want to hide the console terminal completely, they should launch this file
    # using `pythonw launcher.py` rather than `python launcher.py`.
    
    port = find_free_port()
    
    # 1. Start the FastAPI backend in a background thread
    server_thread = threading.Thread(target=start_server, args=(port,), daemon=True)
    server_thread.start()
    
    # 2. Give the server a moment to bind to the port
    time.sleep(1.5)
    
    api = Api()
    
    # 3. Launch the native desktop window using PyWebView
    # 'edgechromium' is the modern standard for Windows
    window = webview.create_window(
        title="Butuan City PWD Federation",
        url=f"http://127.0.0.1:{port}",
        width=1280,
        height=800,
        min_size=(1024, 768),
        background_color="#FFFFFF",
        js_api=api
    )
    
    def on_closing():
        global server
        if server:
            server.should_exit = True
            
    window.events.closing += on_closing
    
    # This call blocks until the window is closed by the user
    webview.start(gui="edgechromium")
    
    # 4. Wait for server thread to gracefully shutdown
    if server:
        server.should_exit = True
    server_thread.join(timeout=3)

if __name__ == "__main__":
    main()
