from flask import Flask, request, jsonify
from flask_cors import CORS
from face_processor import processor
import os

app = Flask(__name__)
CORS(app)

@app.route('/api/scan', methods=['POST'])
def scan_folder():
    """Scan a folder for photos and detect faces."""
    data = request.json
    folder_path = data.get('folder_path')
    
    if not folder_path or not os.path.isdir(folder_path):
        return jsonify({'error': 'Invalid folder path'}), 400
    
    try:
        results = processor.scan_folder(folder_path)
        return jsonify(results)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/cleanup', methods=['POST'])
def cleanup_photos():
    data = request.json
    keep_paths = data.get('keep_paths', []) # Logic flipped for safety
    
    try:
        results = processor.move_to_recycle(keep_paths)
        return jsonify(results)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
