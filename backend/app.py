import threading
import os
import signal
import sys
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
import face_recognition
from face_processor import processor
from PIL import Image

# --- GPU ACTIVATION ---
site_pkgs = r"C:\Users\Venkataramana Bhat B\AppData\Local\Packages\PythonSoftwareFoundation.Python.3.10_qbz5n2kfra8p0\LocalCache\local-packages\Python310\site-packages"
for d in [os.path.join(site_pkgs, "nvidia", "cudnn", "bin"), os.path.join(site_pkgs, "nvidia", "cublas", "bin")]:
    if os.path.exists(d):
        os.add_dll_directory(d)

app = Flask(__name__)
CORS(app)

# Global State - Now a list to hold multiple Kohli "looks"
target_encodings_list = []
progress_status = {"current": 0, "total": 0, "filename": "Waiting...", "is_running": False}
last_results = {}

def signal_handler(sig, frame):
    processor.stop_requested = True
    sys.exit(0)

signal.signal(signal.SIGINT, signal_handler)

@app.route('/api/upload_reference', methods=['POST'])
def upload_ref():
    global target_encodings_list
    if 'image' not in request.files:
        return jsonify({'error': 'No image provided'}), 400
        
    file = request.files['image']
    
    try:
        # Standardize for the GPU
        img = Image.open(file).convert('RGB')
        image = np.array(img, dtype=np.uint8)
        
        # We upsample once to catch the face even in the reference
        face_locations = face_recognition.face_locations(image, number_of_times_to_upsample=1, model="hog")
        
        if not face_locations:
            return jsonify({'error': 'No face detected. Use a clearer reference.'}), 400
            
        # num_jitters=50 creates a super-accurate "average" encoding of Kohli
        encs = face_recognition.face_encodings(image, face_locations, num_jitters=50)
        target_encodings_list.append(encs[0].tolist())
        
        return jsonify({'success': True, 'count': len(target_encodings_list)})

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/scan', methods=['POST'])
def start_scan():
    global target_encodings_list
    data = request.json
    folder = data.get('folder_path')
    
    if not folder or not os.path.isdir(folder):
        return jsonify({'error': 'Invalid path'}), 400
    if not target_encodings_list:
        return jsonify({'error': 'Upload a reference face first'}), 400
    
    # Pass the WHOLE LIST of encodings to the processor
    thread = threading.Thread(target=run_scan_in_background, args=(folder, target_encodings_list))
    thread.daemon = True 
    thread.start()
    return jsonify({"status": "started"})

def run_scan_in_background(folder_path, target_encs):
    global last_results, progress_status
    progress_status["is_running"] = True
    # We pass the list here
    last_results = processor.scan_folder(folder_path, target_encs, progress_status)
    progress_status["is_running"] = False

# ... (rest of your routes: progress, results, stop, cleanup, clear_references)

@app.route('/api/progress', methods=['GET'])
def get_progress(): return jsonify(progress_status)

@app.route('/api/results', methods=['GET'])
def get_results(): return jsonify(last_results)

@app.route('/api/stop', methods=['POST'])
def stop_scan():
    processor.stop_requested = True
    progress_status["is_running"] = False
    return jsonify({"status": "stopping"})

@app.route('/api/clear_references', methods=['POST'])
def clear_refs():
    global target_encodings_list
    target_encodings_list = []
    return jsonify({'success': True})

if __name__ == '__main__':
    app.run(debug=False, port=5000, threaded=True)