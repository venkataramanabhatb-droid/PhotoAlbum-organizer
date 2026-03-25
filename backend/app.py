import threading
import os
import signal
import sys
from flask import Flask, request, jsonify
from flask_cors import CORS
import face_recognition
from face_processor import processor

app = Flask(__name__)
CORS(app)

current_target_encoding = None
progress_status = {"current": 0, "total": 0, "filename": "Waiting...", "is_running": False}
last_results = {}

# HANDLE CTRL+C
def signal_handler(sig, frame):
    print('\n👋 Ctrl+C detected! Stopping everything...')
    processor.stop_requested = True
    sys.exit(0)

signal.signal(signal.SIGINT, signal_handler)

def run_scan_in_background(folder_path, target_enc):
    global last_results, progress_status
    progress_status["is_running"] = True
    last_results = processor.scan_folder(folder_path, target_enc, progress_status)
    progress_status["is_running"] = False

@app.route('/api/scan', methods=['POST'])
def start_scan():
    data = request.json
    folder = data.get('folder_path')
    if not folder or not os.path.isdir(folder):
        return jsonify({'error': 'Invalid path'}), 400
    
    thread = threading.Thread(target=run_scan_in_background, args=(folder, current_target_encoding))
    thread.daemon = True # Daemon makes sure it dies when app dies
    thread.start()
    return jsonify({"status": "started"})

# HANDLE BROWSER REFRESH (Front-end should call this on 'beforeunload')
@app.route('/api/stop', methods=['POST'])
def stop_scan():
    processor.stop_requested = True
    progress_status["is_running"] = False
    return jsonify({"status": "stopping"})

@app.route('/api/progress', methods=['GET'])
def get_progress():
    return jsonify(progress_status)

@app.route('/api/results', methods=['GET'])
def get_results():
    return jsonify(last_results)

# (Add your other routes here: upload_reference, cleanup)

if __name__ == '__main__':
    # Use threaded=True to allow the /stop call to get through while scanning
    app.run(debug=True, port=5000, threaded=True)