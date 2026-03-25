const API_BASE = 'http://127.0.0.1:5000/api';
let photoData = [], faceClusters = [], selectedPeople = new Set(), manualExclusions = new Set();
let currentFilter = 'to-delete', targetEncoding = null;

// --- TARGET UPLOAD ---
document.getElementById('target-upload').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('target-img').src = URL.createObjectURL(file);
    document.getElementById('target-preview-box').style.display = 'flex';

    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(`${API_BASE}/upload_reference`, { method: 'POST', body: formData });
    const data = await res.json();
    if (data.encoding) targetEncoding = data.encoding;
});

function clearTarget() {
    targetEncoding = null;
    document.getElementById('target-preview-box').style.display = 'none';
}

// --- SCAN & PROGRESS ---
async function scanFolder() {
    const path = document.getElementById('folder-path').value;
    if(!path) return alert("Enter a path!");

    // Show Progress UI
    const progContainer = document.getElementById('progress-container');
    progContainer.style.display = 'block';
    document.getElementById('results-section').classList.add('hidden');

    // 1. Start Scan
    await fetch(`${API_BASE}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder_path: path, target_encoding: targetEncoding })
    });

    // 2. Poll Progress
    const pollInterval = setInterval(async () => {
        try {
            const res = await fetch(`${API_BASE}/progress`);
            const status = await res.json();
            
            if (status.total > 0) {
                const percent = Math.round((status.current / status.total) * 100);
                
                // Update UI Elements
                document.getElementById('progress-fill').style.width = percent + '%';
                document.getElementById('progress-percent').innerText = percent + '%';
                document.getElementById('progress-text').innerText = `[${status.current}/${status.total}] ${status.filename}`;

                // Check for completion
                if (status.current >= status.total && status.total > 0 && !status.is_running) {
                    clearInterval(pollInterval);
                    finishScan();
                }
            }
        } catch (e) { console.error("Poll error", e); }
    }, 400);
}

async function finishScan() {
    const res = await fetch(`${API_BASE}/results`);
    const data = await res.json();
    photoData = data.photos;
    faceClusters = data.people;
    
    // Auto-select target if it exists
    selectedPeople.clear();
    faceClusters.forEach(p => { if(p.person_id === 'TARGET') selectedPeople.add(p.person_id); });
    
    renderAll();
    document.getElementById('results-section').classList.remove('hidden');
    document.getElementById('progress-text').innerText = "Done!";
}

// --- RENDERING ---
function renderAll() {
    // People Grid
    document.getElementById('people-grid').innerHTML = faceClusters.map(p => `
        <div class="person-card ${selectedPeople.has(p.person_id) ? 'selected' : ''}" onclick="togglePerson('${p.person_id}')">
            <img src="data:image/jpeg;base64,${p.sample_photo}">
            <p>${p.person_id === 'TARGET' ? '⭐ TARGET' : 'Person '+p.person_id}<br>${p.photo_count} pics</p>
        </div>
    `).join('');

    // Photo Grid
    const filtered = photoData.filter(p => getStatus(p) === currentFilter);
    document.getElementById('photo-grid').innerHTML = filtered.map(p => `
        <div class="photo-card" onclick="toggleExclude('${p.path.replace(/\\/g, '/')}')">
            <img src="data:image/jpeg;base64,${p.thumbnail}">
            <div class="badge">${getStatus(p)}</div>
        </div>
    `).join('');
    updateCounts();
}

function getStatus(p) {
    if (manualExclusions.has(p.path)) return 'excluded';
    return p.people_ids.some(id => selectedPeople.has(id)) ? 'keeping' : 'to-delete';
}

function togglePerson(id) {
    const pid = isNaN(id) ? id : parseInt(id);
    selectedPeople.has(pid) ? selectedPeople.delete(pid) : selectedPeople.add(pid);
    renderAll();
}

function toggleExclude(path) {
    const p = path.replace(/\//g, '\\');
    manualExclusions.has(p) ? manualExclusions.delete(p) : manualExclusions.add(p);
    renderAll();
}

function updateCounts() {
    const counts = { 'to-delete': 0, 'keeping': 0, 'excluded': 0 };
    photoData.forEach(p => counts[getStatus(p)]++);
    document.getElementById('count-to-delete').textContent = counts['to-delete'];
    document.getElementById('count-keeping').textContent = counts['keeping'];
    document.getElementById('count-excluded').textContent = counts['excluded'];
}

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
    const toRecycle = photoData.filter(p => getStatus(p) === 'to-delete').map(p => p.path);
    if(!confirm(`Delete ${toRecycle.length} photos?`)) return;
    const keep = photoData.filter(p => getStatus(p) !== 'to-delete').map(p => p.path);
    await fetch(`${API_BASE}/cleanup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keep_paths: keep })
    });
    alert("Cleaned!");
    location.reload();
};


window.addEventListener('beforeunload', () => {
    fetch('http://127.0.0.1:5000/api/stop', { method: 'POST', keepalive: true });
});