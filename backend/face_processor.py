import os
import face_recognition
import numpy as np
import json
import cv2
from PIL import Image
from collections import defaultdict
from send2trash import send2trash
import base64
from io import BytesIO

# --- 1. THE GPU UNLOCKER (RTX 5070 Ti) ---
site_pkgs = os.environ.get("PYTHON_SITE_PACKAGES", "PATH_TO_YOUR_PACKAGES")
nvidia_bin_dirs = [
    os.path.join(site_pkgs, "nvidia", "cudnn", "bin"),
    os.path.join(site_pkgs, "nvidia", "cublas", "bin"),
]
for d in nvidia_bin_dirs:
    if os.path.exists(d):
        try:
            os.add_dll_directory(d)
        except Exception:
            pass

IMG_EXT = {'.jpg', '.jpeg', '.png', '.webp', '.jfif', '.bmp'}
VID_EXT = {'.mp4', '.mov', '.avi', '.mkv', '.m4v'}

class FaceProcessor:
    def __init__(self):
        self.photo_data = {}
        self.face_clusters = defaultdict(list)
        self.stop_requested = False
        # 0.55 is the "Discovery" threshold. 
        # Lower (0.4) = Super strict, Higher (0.6) = Very loose.
        self.TOLERANCE = 0.55 

    def scan_folder(self, folder_path, target_encodings_list=None, status_tracker=None):
        self.photo_data = {}
        self.face_clusters = defaultdict(list)
        self.stop_requested = False
        
        # Convert reference list to numpy arrays once
        ref_encodings = [np.array(e) for e in target_encodings_list] if target_encodings_list else []

        index_path = os.path.join(folder_path, ".face_index.json")
        cached_index = {}
        if os.path.exists(index_path):
            try:
                with open(index_path, 'r') as f:
                    cached_index = json.load(f)
            except: pass

        all_files = []
        for root, _, files in os.walk(folder_path):
            for f in files:
                all_files.append(os.path.abspath(os.path.join(root, f)))
        
        total = len(all_files)
        new_cache_entries = {}

        for index, file_path in enumerate(all_files, 1):
            if self.stop_requested: break
            
            filename = os.path.basename(file_path)
            ext = os.path.splitext(filename)[1].lower()
            
            if status_tracker:
                status_tracker.update({"current": index, "total": total, "filename": filename})

            try:
                current_encs = []
                p_id = "Others" 
                thumb = ""

                if ext in IMG_EXT:
                    # A. CACHE CHECK
                    if file_path in cached_index:
                        current_encs = [np.array(e) for e in cached_index[file_path]]
                    else:
                        # B. GPU DETECTION
                        # We use PIL to ensure image is 8-bit RGB before sending to GPU
                        with Image.open(file_path) as pilot:
                            rgb_img = np.array(pilot.convert('RGB'))
                        
                        h, w = rgb_img.shape[:2]
                        if w > 3000: # Slightly higher limit for group shot detail
                            rgb_img = cv2.resize(rgb_img, (0,0), fx=0.5, fy=0.5)

                        # Upsample=2 is critical for small faces in group pics
                        face_locations = face_recognition.face_locations(
                            rgb_img, 
                            number_of_times_to_upsample=2, 
                            model="cnn"
                        )
                        
                        current_encs = face_recognition.face_encodings(
                            rgb_img, 
                            face_locations, 
                            num_jitters=1 # Faster scan; increase to 5 for better group accuracy
                        )
                        
                        new_cache_entries[file_path] = [e.tolist() for e in current_encs]

                    # C. MULTI-TARGET MATCHING
                    # We no longer use "Mean". We check if the face matches ANY of your uploads.
                    if ref_encodings and current_encs:
                        found_match = False
                        for unknown_face in current_encs:
                            # compare_faces returns a list of Booleans [True, False, True]
                            matches = face_recognition.compare_faces(ref_encodings, unknown_face, tolerance=self.TOLERANCE)
                            if True in matches:
                                found_match = True
                                break
                        
                        if found_match:
                            p_id = "TARGET"
                    
                    thumb = self._create_thumbnail(file_path)

                elif ext in VID_EXT:
                    p_id = "Others"
                else: 
                    continue

                self.face_clusters[p_id].append(file_path)
                self.photo_data[file_path] = {
                    'thumbnail': thumb,
                    'filename': filename,
                    'people_ids': [p_id]
                }

            except Exception as e:
                print(f"Error on {filename}: {e}")

        if new_cache_entries:
            cached_index.update(new_cache_entries)
            try:
                with open(index_path, 'w') as f: 
                    json.dump(cached_index, f)
            except: pass

        return self._get_scan_results()

    def _create_thumbnail(self, photo_path):
        try:
            with Image.open(photo_path) as img:
                img.thumbnail((150, 150), Image.Resampling.LANCZOS)
                if img.mode != 'RGB': 
                    img = img.convert('RGB')
                buf = BytesIO()
                img.save(buf, format='JPEG', quality=65)
                return base64.b64encode(buf.getvalue()).decode('utf-8')
        except: 
            return ""

    def _get_scan_results(self):
        results = {'photos': [], 'people': []}
        for path, data in self.photo_data.items():
            results['photos'].append({
                'path': path, 
                'filename': data['filename'], 
                'thumbnail': data['thumbnail'], 
                'people_ids': data['people_ids']
            })
        for p_id in ["TARGET", "Others"]:
            if paths := self.face_clusters.get(p_id):
                results['people'].append({
                    'person_id': p_id, 
                    'photo_count': len(paths), 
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
                except: 
                    pass
        return {'success': True, 'count': count}

processor = FaceProcessor()