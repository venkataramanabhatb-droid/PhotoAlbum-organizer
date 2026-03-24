const API_BASE = 'http://127.0.0.1:5000/api';

// --- STATE ---
let photoData = [];      
let faceClusters = [];   
let selectedPeople = new Set();  
let manualExclusions = new Set(); 
let currentFilter = 'to-delete';  

// --- DOM ELEMENTS ---
const folderInput = document.getElementById('folder-path');
const scanBtn = document.getElementById('scan-btn');
const scanStatus = document.getElementById('scan-status');
const resultsSection = document.getElementById('results-section');
const photosSection = document.getElementById('photos-section');
const actionSection = document.getElementById('action-section');
const photoGrid = document.getElementById('photo-grid');
const peopleGrid = document.getElementById('people-grid');
const cleanupBtn = document.getElementById('cleanup-btn');
const resetBtn = document.getElementById('reset-btn');
const cleanupStatus = document.getElementById('cleanup-status');

// --- INITIALIZE ---
document.addEventListener('DOMContentLoaded', () => {
    scanBtn.addEventListener('click', scanFolder);
    cleanupBtn.addEventListener('click', performCleanup);
    resetBtn.addEventListener('click', () => location.reload());
    
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => setFilter(btn.dataset.filter));
    });
    
    folderInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') scanFolder();
    });
});

async function scanFolder() {
    const folderPath = folderInput.value.trim();
    if (!folderPath) {
        showStatus(scanStatus, 'Please enter a folder path', 'error');
        return;
    }
    
    showStatus(scanStatus, '<span class="spinner"></span> Scanning (Check Terminal for Progress)...', 'loading');
    scanBtn.disabled = true;
    
    try {
        const response = await fetch(`${API_BASE}/scan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folder_path: folderPath })
        });
        
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Scan failed');
        
        photoData = data.photos;
        faceClusters = data.people;
        selectedPeople = new Set(); 
        manualExclusions = new Set();
        
        // Default: Keep all detected people
        faceClusters.forEach(p => selectedPeople.add(p.person_id));

        renderPeople();
        renderPhotos();
        updateDeleteCount();
        
        resultsSection.classList.remove('hidden');
        photosSection.classList.remove('hidden');
        actionSection.classList.remove('hidden');
        
        showStatus(scanStatus, `✓ Found ${data.total_photos} unique photos`, 'success');
        
    } catch (error) {
        showStatus(scanStatus, `Error: ${error.message}`, 'error');
    } finally {
        scanBtn.disabled = false;
    }
}

function renderPeople() {
    peopleGrid.innerHTML = faceClusters.map((person) => {
        const isSelected = selectedPeople.has(person.person_id);
        return `
            <div class="person-card ${isSelected ? 'selected' : ''}" onclick="window.togglePerson(${person.person_id})">
                <img src="data:image/jpeg;base64,${person.sample_photo}" alt="Person">
                <div class="selection-indicator" style="font-size: 0.75rem; font-weight: bold; margin: 5px 0; color: ${isSelected ? '#64ffda' : '#8892b0'}">
                    ${isSelected ? '✅ Keeping' : '❌ Recycling'}
                </div>
                <span>${person.photo_count} photos</span>
            </div>
        `;
    }).join('');
}

function togglePerson(personId) {
    if (selectedPeople.has(personId)) {
        selectedPeople.delete(personId);
    } else {
        selectedPeople.add(personId);
    }
    renderPeople();
    renderPhotos();
    updateDeleteCount();
}

function getPhotoStatus(photo) {
    if (manualExclusions.has(photo.path)) return 'excluded';
    const hasKeptPerson = photo.people_ids.some(id => selectedPeople.has(id));
    return hasKeptPerson ? 'keeping' : 'to-delete';
}

function renderPhotos() {
    const filteredPhotos = photoData.filter(photo => getPhotoStatus(photo) === currentFilter);
    
    photoGrid.innerHTML = filteredPhotos.map(photo => {
        const status = getPhotoStatus(photo);
        const badgeText = status === 'to-delete' ? 'Recycle' : status === 'excluded' ? 'SAVED' : 'Keeping';
        
        // CRITICAL: JSON.stringify handles Windows backslashes D:\path\file.jpg
        const safePath = JSON.stringify(photo.path).replace(/"/g, "'");
        
        return `
            <div class="photo-card ${status}" onclick="window.toggleExclude(${safePath})" style="cursor: pointer;">
                <img src="data:image/jpeg;base64,${photo.thumbnail}" style="pointer-events: none;">
                <span class="badge">${badgeText}</span>
                <span class="filename">${photo.filename}</span>
            </div>
        `;
    }).join('');
    
    if (filteredPhotos.length === 0) {
        photoGrid.innerHTML = `<p style="color: #8892b0; padding: 2rem; text-align: center; width: 100%;">No photos in "${currentFilter}" tab</p>`;
    }
}

function toggleExclude(path) {
    if (manualExclusions.has(path)) {
        manualExclusions.delete(path);
    } else {
        manualExclusions.add(path);
    }
    renderPhotos();
    updateDeleteCount();
}

function updateDeleteCount() {
    let counts = { 'to-delete': 0, 'excluded': 0, 'keeping': 0 };

    photoData.forEach(p => {
        counts[getPhotoStatus(p)]++;
    });
    
    document.getElementById('to-delete').textContent = counts['to-delete'];
    document.getElementById('delete-count').textContent = counts['to-delete'];
    document.getElementById('exclude-count').textContent = counts['excluded'];
    
    const withFacesElem = document.getElementById('with-faces');
    if (withFacesElem) withFacesElem.textContent = counts['keeping'];
}

function setFilter(filter) {
    currentFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderPhotos();
}

async function performCleanup() {
    const keepPaths = photoData
        .filter(p => getPhotoStatus(p) !== 'to-delete')
        .map(p => p.path);

    const toDeleteCount = photoData.length - keepPaths.length;
    
    if (toDeleteCount === 0) {
        alert("Nothing to recycle! Deselect a person or an excluded photo first.");
        return;
    }

    if (!confirm(`Confirm Recycle Bin move:\nTotal: ${photoData.length}\nKeeping: ${keepPaths.length}\nRecycling: ${toDeleteCount}`)) return;

    showStatus(cleanupStatus, 'Moving files...', 'loading');
    cleanupBtn.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/cleanup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ keep_paths: keepPaths })
        });
        
        const data = await response.json();
        showStatus(cleanupStatus, `✓ Successfully moved ${data.moved.length} photos.`, 'success');
        
        photoData = photoData.filter(p => keepPaths.includes(p.path));
        manualExclusions.clear();
        renderPhotos();
        updateDeleteCount();
        
    } catch (e) {
        showStatus(cleanupStatus, `Error: ${e.message}`, 'error');
    } finally {
        cleanupBtn.disabled = false;
    }
}

function showStatus(element, message, type) {
    element.innerHTML = message;
    element.className = `status ${type}`;
}

window.toggleExclude = toggleExclude;
window.togglePerson = togglePerson;