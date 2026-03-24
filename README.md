# AI Photo Organizer

An intelligent photo cleanup tool powered by Face Recognition. 
Scan folders (including subfolders), group photos by detected faces, and safely move unwanted photos to the Recycle Bin.

## Features
- **Recursive Scanning:** Finds photos deep in subfolders.
- **Face Grouping:** Automatically clusters photos by unique individuals.
- **Keep/Recycle Logic:** Select people to keep; everyone else goes to the trash.
- **Manual Overrides:** Save individual photos from the recycle bin.
- **Safety First:** Uses `send2trash` instead of permanent deletion.

## Setup
1. Install [CMake](https://cmake.org/download/) (Required for dlib).
2. Install requirements: `pip install -r requirements.txt`
3. Run Backend: `python backend/app.py`
4. Open `frontend/index.html` in your browser.

Note : "On Windows, if pip install face-recognition fails, you may need to install the dlib .whl file manually."