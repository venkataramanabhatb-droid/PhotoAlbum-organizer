# AI Photo Organizer

An intelligent photo cleanup tool powered by Face Recognition and GPU acceleration. 
Scan folders (including subfolders), group photos by detected faces, and safely move unwanted photos to the Recycle Bin.

## Features
- **Recursive Scanning:** Finds photos deep in subfolders.
- **Face Grouping:** Automatically clusters photos by unique individuals.
- **Keep/Recycle Logic:** Select people to keep; everyone else goes to the trash.
- **GPU Accelerated:** Optimized for NVIDIA RTX cards (tested on RTX 5070 Ti) using CUDA.
- **Safety First:** Uses `send2trash` instead of permanent deletion.

## Setup

### Prerequisites
1. **CMake:** [Download here](https://cmake.org/download/) (Required to build `dlib`).
2. **Visual Studio:** Install "Desktop development with C++" workload.
3. **GPU Support (Optional):** Ensure NVIDIA CUDA Toolkit and cuDNN are installed.

### Installation
1. Clone the repo: `git clone https://github.com/venkataramanabhatb-droid/photo-organizer.git`
2. Install requirements: 
   ```bash
   pip install -r requirements.txt

   Windows Users Note: If fails, you may need to install a pre-compiled .whl file for your Python version.pip install face-recognitiondlib

   Configure GPU (Windows): If using a Microsoft Store Python install, set your environment variable to point to your folder to unlock CUDA DLLs.PYTHON_SITE_PACKAGESsite-packages

Run Backend: '''bash
python backend/app.py

Launch UI: Open in any modern browser.frontend/index.html