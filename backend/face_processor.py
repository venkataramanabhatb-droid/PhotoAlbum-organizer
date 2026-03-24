import os
import face_recognition
import numpy as np
from PIL import Image
from collections import defaultdict
from send2trash import send2trash
import base64
from io import BytesIO

SUPPORTED_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'}

class FaceProcessor:
    def __init__(self):
        self.photo_data = {}  # path -> {thumbnail, filename, people_ids}
        self.face_clusters = defaultdict(list)  # person_id -> [photo_paths]
        self.known_face_encodings = [] 
        self.known_face_metadata = []  
        self.folder_path = None
        
    def scan_folder(self, folder_path):
        self.folder_path = folder_path
        self.photo_data = {}
        self.face_clusters = defaultdict(list)
        self.known_face_encodings = []
        self.known_face_metadata = []
        
        # Recursive scan for all photos in subfolders
        photos = []
        for root, dirs, files in os.walk(folder_path):
            for f in files:
                if os.path.splitext(f)[1].lower() in SUPPORTED_EXTENSIONS:
                    photos.append(os.path.join(root, f))
        
        total_count = len(photos)
        print(f"\n🚀 Starting scan of {total_count} photos in: {folder_path}")
        
        person_count = 0
        tolerance = 0.6

        for index, photo_path in enumerate(photos, 1):
            filename = os.path.basename(photo_path)
            print(f"[{index}/{total_count}] Processing: {filename}...", end="\r")
            
            try:
                image = face_recognition.load_image_file(photo_path)
                face_encodings = face_recognition.face_encodings(image)
                
                photo_people_ids = []
                for face_encoding in face_encodings:
                    matches = face_recognition.compare_faces(self.known_face_encodings, face_encoding, tolerance)
                    
                    if True in matches:
                        first_match_index = matches.index(True)
                        p_id = self.known_face_metadata[first_match_index]['person_id']
                    else:
                        p_id = person_count
                        person_count += 1
                    
                    self.known_face_encodings.append(face_encoding)
                    self.known_face_metadata.append({'person_id': p_id, 'path': photo_path})
                    
                    if p_id not in photo_people_ids:
                        photo_people_ids.append(p_id)
                    
                    # Store path in cluster (only if not already there for this person)
                    if photo_path not in self.face_clusters[p_id]:
                        self.face_clusters[p_id].append(photo_path)

                self.photo_data[photo_path] = {
                    'thumbnail': self._create_thumbnail(photo_path),
                    'filename': filename,
                    'people_ids': list(set(photo_people_ids)) # Ensure unique IDs
                }
                    
            except Exception as e:
                print(f"\n❌ Error processing {filename}: {e}")

        print(f"\n✅ Scan complete! Found {len(self.face_clusters)} unique people.")
        return self._get_scan_results()

    def _create_thumbnail(self, photo_path):
        try:
            with Image.open(photo_path) as img:
                img.thumbnail((150, 150), Image.Resampling.LANCZOS)
                if img.mode in ('RGBA', 'P'): 
                    img = img.convert('RGB')
                buffer = BytesIO()
                img.save(buffer, format='JPEG', quality=85)
                return base64.b64encode(buffer.getvalue()).decode('utf-8')
        except:
            return ""

    def _get_scan_results(self):
        results = {'total_photos': len(self.photo_data), 'photos': [], 'people': []}
        
        # Process unique photos
        for path, data in self.photo_data.items():
            results['photos'].append({
                'path': path,
                'filename': data['filename'],
                'thumbnail': data['thumbnail'],
                'people_ids': data['people_ids']
            })
        
        # Process people clusters
        for p_id, paths in self.face_clusters.items():
            unique_paths = list(set(paths))
            sample_photo_path = unique_paths[0]
            results['people'].append({
                'person_id': p_id,
                'photo_count': len(unique_paths),
                'sample_photo': self.photo_data[sample_photo_path]['thumbnail']
            })
        return results

    def move_to_recycle(self, keep_paths):
        moved = []
        errors = []
        keep_set = set(keep_paths)
        
        for path in self.photo_data.keys():
            if path in keep_set:
                continue
            try:
                send2trash(path)
                moved.append(path)
            except Exception as e:
                errors.append({'path': path, 'error': str(e)})
        return {'moved': moved, 'errors': errors}

# Global processor instance - MUST be far left (no indentation)
processor = FaceProcessor()