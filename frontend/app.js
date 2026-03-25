const API_BASE = 'http://127.0.0.1:5000/api';
let photoData = [], faceClusters = [], selectedPeople = new Set(), manualExclusions = new Set();
let currentFilter = 'to-delete';

// --- MULTI-TARGET UPLOAD ---
document.getElementById('target-upload').addEventListener('change', async (e) => {
    const files = e.target.files;
    if (files.length === 0) return;

    const previewContainer = document.getElementById('target-preview-container');
    const previewList = document.getElementById('preview-list');
    const countText = document.getElementById('target-count');
    
    previewContainer.style.display = 'block';
    // Clear previous refs on backend for a fresh average
    await fetch(`${API_BASE}/clear_references`, { method: 'POST' });

    for (let file of files) {
        // Create local preview
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        img.className = 'preview-img';
        previewList.appendChild(img);

        // Upload to backend
        const formData = new FormData();
        formData.append('image', file);
        try {
            const res = await fetch(`${API_BASE}/upload_reference`, { method: 'POST', body: formData });
            const data = await res.json();
            countText.innerText = `${data.count} face(s) loaded into Target Set`;
        } catch (err) {
            console.error("Upload failed", err);
        }
    }
});

async function clearAllTargets() {
    await fetch(`${API_BASE}/clear_references`, { method: 'POST' });
    document.getElementById('preview-list').innerHTML = '';
    document.getElementById('target-preview-container').style.display = 'none';
    document.getElementById('target-upload').value = '';
}

// --- SCAN & PROGRESS ---
async function scanFolder() {
    const path = document.getElementById('folder-path').value;
    if(!path) return alert("Please enter the folder path!");

    const progContainer = document.getElementById('progress-container');
    const scanBtn = document.getElementById('scan-btn');
    const stopBtn = document.getElementById('stop-btn');
    
    progContainer.style.display = 'block';
    scanBtn.disabled = true;
    stopBtn.classList.remove('hidden');
    document.getElementById('results-section').classList.add('hidden');

    // 1. Start Scan (Backend handles target_encodings_list internally now)
    await fetch(`${API_BASE}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder_path: path })
    });

    // 2. Poll Progress
    const pollInterval = setInterval(async () => {
        try {
            const res = await fetch(`${API_BASE}/progress`);
            const status = await res.json();
            
            if (status.total > 0) {
                const percent = Math.round((status.current / status.total) * 100);
                document.getElementById('progress-fill').style.width = percent + '%';
                document.getElementById('progress-percent').innerText = percent + '%';
                document.getElementById('progress-text').innerText = `[${status.current}/${status.total}] ${status.filename}`;

                if (!status.is_running && status.current >= 0) {
                    clearInterval(pollInterval);
                    finishScan();
                }
            }
        } catch (e) { 
            clearInterval(pollInterval);
            console.error("Polling stopped", e); 
        }
    }, 500);
}

async function stopScan() {
    await fetch(`${API_BASE}/stop`, { method: 'POST' });
    document.getElementById('progress-text').innerText = "Stopping AI...";
}

async function finishScan() {
    const res = await fetch(`${API_BASE}/results`);
    const data = await res.json();
    
    photoData = data.photos || [];
    faceClusters = data.people || [];
    
    // Auto-select the 'TARGET' group by default
    selectedPeople.clear();
    faceClusters.forEach(p => { 
        if(p.person_id === 'TARGET') selectedPeople.add('TARGET'); 
    });
    
    renderAll();
    document.getElementById('results-section').classList.remove('hidden');
    document.getElementById('scan-btn').disabled = false;
    document.getElementById('stop-btn').classList.add('hidden');
}

// --- RENDERING ---
function renderAll() {
    // People Grid
    document.getElementById('people-grid').innerHTML = faceClusters.map(p => `
        <div class="person-card ${selectedPeople.has(p.person_id) ? 'selected' : ''}" onclick="togglePerson('${p.person_id}')">
            <img src="data:image/jpeg;base64,${p.sample_photo}">
            <p>${p.person_id === 'TARGET' ? '⭐ TARGET' : 'Others'}<br>${p.photo_count} items</p>
        </div>
    `).join('');

    // Photo Grid
    const filtered = photoData.filter(p => getStatus(p) === currentFilter);
    document.getElementById('photo-grid').innerHTML = filtered.map(p => {
        // Clean path for JS onclick string safety
        const safePath = p.path.replace(/\\/g, '\\\\');
        return `
        <div class="photo-card" onclick="toggleExclude('${safePath}')">
            ${p.thumbnail ? `<img src="data:image/jpeg;base64,${p.thumbnail}">` : `<div style="height:150px; background:#020c1b; display:flex; align-items:center; justify-content:center;">🎬 Video</div>`}
            <div class="badge">${getStatus(p)}</div>
            <div style="font-size:0.6rem; color:#8892b0; overflow:hidden; white-space:nowrap;">${p.filename}</div>
        </div>
    `}).join('');
    
    updateCounts();
}

function getStatus(p) {
    if (manualExclusions.has(p.path)) return 'excluded';
    // If photo belongs to a selected person cluster, mark as 'keeping'
    const isTarget = p.people_ids.some(id => selectedPeople.has(id));
    return isTarget ? 'keeping' : 'to-delete';
}

function togglePerson(id) {
    selectedPeople.has(id) ? selectedPeople.delete(id) : selectedPeople.add(id);
    renderAll();
}

function toggleExclude(path) {
    manualExclusions.has(path) ? manualExclusions.delete(path) : manualExclusions.add(path);
    renderAll();
}

function updateCounts() {
    const counts = { 'to-delete': 0, 'keeping': 0, 'excluded': 0 };
    photoData.forEach(p => counts[getStatus(p)]++);
    document.getElementById('count-to-delete').textContent = counts['to-delete'];
    document.getElementById('count-keeping').textContent = counts['keeping'];
    document.getElementById('count-excluded').textContent = counts['excluded'];
}

// Event Listeners
document.getElementById('scan-btn').onclick = scanFolder;

document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderAll();
    };
});

document.getElementById('cleanup-btn').onclick = async () => {
    const toRecycle = photoData.filter(p => getStatus(p) === 'to-delete');
    if (toRecycle.length === 0) return alert("Nothing to delete!");
    
    if(!confirm(`Move ${toRecycle.length} photos to Recycle Bin?`)) return;

    // We tell backend which paths to KEEP. Everything else gets trashed.
    const keep = photoData.filter(p => getStatus(p) !== 'to-delete').map(p => p.path);
    
    const res = await fetch(`${API_BASE}/cleanup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keep_paths: keep })
    });
    
    const result = await res.json();
    alert(`Successfully moved ${result.count} files to Recycle Bin.`);
    location.reload();
};

window.addEventListener('beforeunload', () => {
    fetch(`${API_BASE}/stop`, { method: 'POST', keepalive: true });
});