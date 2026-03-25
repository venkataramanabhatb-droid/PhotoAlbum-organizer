import os
import face_recognition
import numpy as np
from PIL import Image
from collections import defaultdict
from send2trash import send2trash
import base64
from io import BytesIO

IMG_EXT = {'.jpg', '.jpeg', '.png', '.webp', '.jfif'}
VID_EXT = {'.mp4', '.mov', '.avi', '.mkv'}

class FaceProcessor:
    def __init__(self):
        self.photo_data = {}
        self.face_clusters = defaultdict(list)
        self.TOLERANCE = 0.48
        self.stop_requested = False # <--- THE STOP FLAG

    def scan_folder(self, folder_path, target_encoding=None, status_tracker=None):
        self.photo_data = {}
        self.face_clusters = defaultdict(list)
        self.stop_requested = False # Reset flag at start
        
        all_files = []
        for root, _, files in os.walk(folder_path):
            for f in files:
                all_files.append(os.path.abspath(os.path.join(root, f)))
        
        total = len(all_files)
        target_enc = np.array(target_encoding) if target_encoding else None

        for index, file_path in enumerate(all_files, 1):
            # CHECK IF WE SHOULD STOP
            if self.stop_requested:
                print("🛑 Scan manually stopped.")
                break 

            filename = os.path.basename(file_path)
            ext = os.path.splitext(filename)[1].lower()
            
            if status_tracker:
                status_tracker.update({"current": index, "total": total, "filename": filename})

            try:
                p_id = "Others"
                thumb = ""
                if ext in IMG_EXT:
                    image = face_recognition.load_image_file(file_path)
                    face_encodings = face_recognition.face_encodings(image)
                    if target_enc is not None and face_encodings:
                        matches = face_recognition.compare_faces(face_encodings, target_enc, self.TOLERANCE)
                        if True in matches: p_id = "TARGET"
                    thumb = self._create_thumbnail(file_path)
                elif ext in VID_EXT:
                    p_id = "Others"
                else:
                    continue

                self.face_clusters[p_id].append(file_path)
                self.photo_data[file_path] = {
                    'thumbnail': thumb, 'filename': filename, 'people_ids': [p_id]
                }
            except Exception as e:
                print(f"Error: {e}")

        return self._get_scan_results()

    def _create_thumbnail(self, photo_path):
        try:
            with Image.open(photo_path) as img:
                img.thumbnail((150, 150), Image.Resampling.LANCZOS)
                if img.mode in ('RGBA', 'P'): img = img.convert('RGB')
                buf = BytesIO()
                img.save(buf, format='JPEG', quality=65)
                return base64.b64encode(buf.getvalue()).decode('utf-8')
        except: return ""

    def _get_scan_results(self):
        results = {'photos': [], 'people': []}
        for path, data in self.photo_data.items():
            results['photos'].append({
                'path': path, 'filename': data['filename'],
                'thumbnail': data['thumbnail'], 'people_ids': data['people_ids']
            })
        for p_id in ["TARGET", "Others"]:
            paths = self.face_clusters.get(p_id, [])
            if paths:
                results['people'].append({
                    'person_id': p_id, 'photo_count': len(paths),
                    'sample_photo': self.photo_data[paths[0]]['thumbnail']
                })
        return results

    def move_to_recycle(self, keep_paths):
        keep_set = {os.path.normpath(p) for p in keep_paths}
        count = 0
        for path in self.photo_data.keys():
            if os.path.normpath(path) not in keep_set:
                try:
                    send2trash(path)
                    count += 1
                except: pass
        return {'success': True, 'count': count}

processor = FaceProcessor()