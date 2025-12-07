/**
 * Popup Script - Handles all UI interactions
 */

// Initialize manager
let manager = null;
let currentBookmarks = [];

// Initialize on page load
document.addEventListener('DOMContentLoaded', async () => {
    manager = new ChromeBookmarkManager();
    await initializeUI();
});

// Initialize UI components
async function initializeUI() {
    await loadFolders();
    await loadBookmarks();
    setupEventListeners();
}

// Setup all event listeners
function setupEventListeners() {
    // Folder selection
    document.getElementById('refreshFoldersBtn').addEventListener('click', refreshFolders);
    document.getElementById('folderPath').addEventListener('input', loadBookmarks);
    
    // Export buttons
    document.getElementById('exportBtn').addEventListener('click', exportBookmarks);
    document.getElementById('previewBtn').addEventListener('click', previewBookmarks);
    
    // Update buttons
    document.getElementById('updateSelectedBtn').addEventListener('click', updateSelectedBookmark);
    document.getElementById('updateByNameBtn').addEventListener('click', updateBookmarkByName);
    
    // Results buttons
    document.getElementById('clearResultsBtn').addEventListener('click', clearResults);
    document.getElementById('saveResultsBtn').addEventListener('click', saveResults);
    
    // Bookmark selection auto-fill
    document.getElementById('bookmarkSelect').addEventListener('change', function() {
        const selectedId = this.value;
        if (selectedId) {
            const bookmark = currentBookmarks.find(b => b.id === selectedId);
            if (bookmark) {
                document.getElementById('newUrl').value = bookmark.url;
            }
        }
    });
    
    // Folder selection auto-fill
    document.getElementById('folderSelect').addEventListener('change', function() {
        if (this.value) {
            document.getElementById('folderPath').value = this.value;
            loadBookmarks();
        }
    });
}

// Load available folders
async function loadFolders() {
    try {
        const folders = await manager.getAllFolders();
        const select = document.getElementById('folderSelect');
        
        select.innerHTML = '<option value="">Select a folder...</option>';
        folders.forEach(folder => {
            const option = document.createElement('option');
            option.value = folder.path;
            option.textContent = `${folder.path} (${folder.children} items)`;
            select.appendChild(option);
        });
        
    } catch (error) {
        showError(`Failed to load folders: ${error.message}`);
    }
}

// Refresh folders list
async function refreshFolders() {
    showLoading('Refreshing folders...');
    await loadFolders();
    showSuccess('Folders refreshed successfully!');
}

// Load bookmarks for selected folder
async function loadBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    if (!folderPath) return;
    
    const select = document.getElementById('bookmarkSelect');
    select.innerHTML = '<option value="">Loading bookmarks...</option>';
    
    try {
        currentBookmarks = await manager.getBookmarksByFolder(folderPath);
        
        select.innerHTML = '<option value="">Select a bookmark...</option>';
        currentBookmarks.forEach(bookmark => {
            const option = document.createElement('option');
            option.value = bookmark.id;
            option.textContent = `${bookmark.title} - ${bookmark.url}`;
            select.appendChild(option);
        });
        
    } catch (error) {
        select.innerHTML = '<option value="">Error loading bookmarks</option>';
        showError(`Failed to load bookmarks: ${error.message}`);
    }
}

// Export bookmarks to JSON
async function exportBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    if (!folderPath) {
        showError('Please select or enter a folder path');
        return;
    }
    
    try {
        showLoading(`Exporting bookmarks from "${folderPath}"...`);
        const bookmarks = await manager.exportFolderToJSON(folderPath);
        
        // Display results
        displayBookmarks(bookmarks);
        showSuccess(`Exported ${bookmarks.length} bookmarks successfully!`);
        
        // Save to file
        const filename = `bookmarks_${folderPath.replace(/[\/\\]/g, '_')}_${Date.now()}.json`;
        manager.saveToFile(bookmarks, filename);
        
    } catch (error) {
        showError(`Export failed: ${error.message}`);
    }
}

// Preview bookmarks
async function previewBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    if (!folderPath) {
        showError('Please select or enter a folder path');
        return;
    }
    
    try {
        showLoading(`Loading bookmarks from "${folderPath}"...`);
        const bookmarks = await manager.getBookmarksByFolder(folderPath);
        
        // Display results
        displayBookmarks(bookmarks.map(b => ({
            id: b.id,
            name: b.title,
            url: b.url,
            path: b.path
        })));
        
        showSuccess(`Found ${bookmarks.length} bookmarks`);
        
    } catch (error) {
        showError(`Failed to load bookmarks: ${error.message}`);
    }
}

// Update selected bookmark
async function updateSelectedBookmark() {
    const bookmarkId = document.getElementById('bookmarkSelect').value;
    const newUrl = document.getElementById('newUrl').value;
    
    if (!bookmarkId) {
        showError('Please select a bookmark');
        return;
    }
    
    if (!newUrl) {
        showError('Please enter a new URL');
        return;
    }
    
    try {
        showLoading(`Updating bookmark...`);
        const updated = await manager.updateBookmarkUrl(bookmarkId, newUrl);
        showSuccess(`Bookmark updated successfully!`);
        
        // Update display
        const resultDiv = document.createElement('div');
        resultDiv.className = 'success';
        resultDiv.innerHTML = `
            <strong>✓ Updated: ${updated.title}</strong><br>
            <small>New URL: ${newUrl}</small>
        `;
        document.getElementById('results').prepend(resultDiv);
        
        // Refresh bookmarks list
        await loadBookmarks();
        
    } catch (error) {
        showError(`Update failed: ${error.message}`);
    }
}

// Update bookmark by name
async function updateBookmarkByName() {
    const bookmarkName = document.getElementById('bookmarkName').value;
    const newUrl = document.getElementById('newUrl').value;
    const folderPath = document.getElementById('folderPath').value || null;
    
    if (!bookmarkName || !newUrl) {
        showError('Please enter both bookmark name and new URL');
        return;
    }
    
    try {
        showLoading(`Searching for "${bookmarkName}"...`);
        const updated = await manager.updateBookmarkUrlByName(bookmarkName, newUrl, folderPath);
        showSuccess(`Bookmark updated successfully!`);
        
        // Update display
        const resultDiv = document.createElement('div');
        resultDiv.className = 'success';
        resultDiv.innerHTML = `
            <strong>✓ Updated: ${updated.title}</strong><br>
            <small>New URL: ${newUrl}</small>
        `;
        document.getElementById('results').prepend(resultDiv);
        
        // Refresh bookmarks list
        await loadBookmarks();
        
    } catch (error) {
        showError(`Update failed: ${error.message}`);
    }
}

// Display bookmarks in results section
function displayBookmarks(bookmarks) {
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = '';
    
    if (bookmarks.length === 0) {
        resultsDiv.innerHTML = '<div class="loading">No bookmarks found in this folder</div>';
        return;
    }
    
    bookmarks.forEach(bookmark => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'bookmark-item';
        itemDiv.innerHTML = `
            <strong>${bookmark.name}</strong>
            <a href="${bookmark.url}" target="_blank">${bookmark.url}</a>
            <small>Path: ${bookmark.path}</small>
            <small>ID: ${bookmark.id}</small>
        `;
        resultsDiv.appendChild(itemDiv);
    });
}

// Clear results
function clearResults() {
    document.getElementById('results').innerHTML = 
        '<div class="loading">Results cleared...</div>';
}

// Save results to file
function saveResults() {
    if (currentBookmarks.length === 0) {
        showError('No bookmarks to save');
        return;
    }
    
    const folderPath = document.getElementById('folderPath').value || 'bookmarks';
    const filename = `bookmarks_${folderPath.replace(/[\/\\]/g, '_')}_${Date.now()}.json`;
    
    const bookmarksToSave = currentBookmarks.map(b => ({
        id: b.id,
        name: b.title,
        url: b.url,
        path: b.path
    }));
    
    manager.saveToFile(bookmarksToSave, filename);
    showSuccess(`Saved to ${filename}`);
}

// Helper functions for displaying messages
function showLoading(message) {
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = `<div class="loading">${message}</div>`;
}

function showSuccess(message) {
    const resultsDiv = document.getElementById('results');
    const successDiv = document.createElement('div');
    successDiv.className = 'success';
    successDiv.textContent = message;
    resultsDiv.prepend(successDiv);
}

function showError(message) {
    const resultsDiv = document.getElementById('results');
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error';
    errorDiv.textContent = message;
    resultsDiv.prepend(errorDiv);
}