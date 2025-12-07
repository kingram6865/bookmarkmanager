/**
 * Popup Script - Handles all UI interactions
 */

// Initialize manager
let manager = null;
let currentBookmarks = [];
let selectedFolder = null;
let folderElements = new Map(); // Store folder DOM elements

// Initialize on page load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Popup loaded, initializing...');
    try {
        manager = new ChromeBookmarkManager();
        await initializeUI();
        console.log('UI initialized successfully');
    } catch (error) {
        console.error('Failed to initialize UI:', error);
        showError(`Failed to initialize: ${error.message}`);
    }
});

// Initialize UI components
async function initializeUI() {
    await loadFolderTree();
    setupEventListeners();
}

// Setup all event listeners
function setupEventListeners() {
    console.log('Setting up event listeners...');
    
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
    
    console.log('Event listeners set up');
}

// Load folder tree
async function loadFolderTree() {
    console.log('Loading folder tree...');
    try {
        const folders = await manager.getAllFolders();
        renderFolderTree(folders);
        console.log('Folder tree loaded successfully');
    } catch (error) {
        console.error('Error loading folder tree:', error);
        showError(`Failed to load folders: ${error.message}`);
        loadFallbackFolders();
    }
}

// Render folder tree
function renderFolderTree(folders) {
    const treeContainer = document.getElementById('folderTree');
    folderElements.clear();
    
    if (!folders || folders.length === 0) {
        treeContainer.innerHTML = '<div class="empty-folder">No folders found</div>';
        return;
    }
    
    // Clear container
    treeContainer.innerHTML = '';
    
    // Find root folders (no parent or parent is root)
    const rootFolders = folders.filter(folder => !folder.parentId || folder.parentId === '0');
    
    // Sort root folders
    rootFolders.sort((a, b) => {
        // Put "Bookmarks Bar" first
        if (a.title === 'Bookmarks Bar') return -1;
        if (b.title === 'Bookmarks Bar') return 1;
        return a.title.localeCompare(b.title);
    });
    
    // Render each root folder and its children
    rootFolders.forEach(rootFolder => {
        const folderElement = createFolderElement(rootFolder, folders);
        treeContainer.appendChild(folderElement);
    });
    
    // Auto-expand and select "Bookmarks Bar" if it exists
    const bookmarksBar = rootFolders.find(f => f.title === 'Bookmarks Bar');
    if (bookmarksBar) {
        setTimeout(() => {
            expandFolder(bookmarksBar.id);
            selectFolder(bookmarksBar);
        }, 100);
    } else if (rootFolders.length > 0) {
        // Otherwise select first folder
        setTimeout(() => {
            selectFolder(rootFolders[0]);
        }, 100);
    }
}

// Create folder element with children
function createFolderElement(folder, allFolders, parentElement = null) {
    // Get child folders
    const childFolders = allFolders.filter(f => f.parentId === folder.id);
    
    // Create main folder div
    const folderDiv = document.createElement('div');
    folderDiv.className = 'folder-node';
    folderDiv.dataset.id = folder.id;
    folderDiv.dataset.path = folder.path;
    folderDiv.dataset.level = folder.level || 0;
    
    // Create folder content
    const folderContent = createFolderContent(folder, childFolders.length > 0);
    folderDiv.appendChild(folderContent);
    
    // Create children container (initially hidden if not expanded)
    const childrenContainer = document.createElement('div');
    childrenContainer.className = 'folder-children';
    childrenContainer.style.display = folder.isExpanded ? 'block' : 'none';
    childrenContainer.style.marginLeft = '20px';
    childrenContainer.style.borderLeft = '1px dashed #ddd';
    childrenContainer.style.paddingLeft = '10px';
    
    // Add child folders
    childFolders.sort((a, b) => a.title.localeCompare(b.title)).forEach(childFolder => {
        const childElement = createFolderElement(childFolder, allFolders, childrenContainer);
        childrenContainer.appendChild(childElement);
    });
    
    folderDiv.appendChild(childrenContainer);
    
    // Store reference
    folderElements.set(folder.id, {
        element: folderDiv,
        content: folderContent,
        children: childrenContainer,
        isExpanded: folder.isExpanded || false
    });
    
    return folderDiv;
}

// Create folder content (name, icon, toggle)
function createFolderContent(folder, hasChildren) {
    const folderContent = document.createElement('div');
    folderContent.className = 'folder-content';
    folderContent.style.cursor = 'pointer';
    folderContent.style.padding = '5px 0';
    folderContent.style.display = 'flex';
    folderContent.style.alignItems = 'center';
    
    // Toggle button
    const toggleSpan = document.createElement('span');
    toggleSpan.className = 'folder-toggle';
    toggleSpan.style.width = '20px';
    toggleSpan.style.height = '20px';
    toggleSpan.style.display = 'flex';
    toggleSpan.style.alignItems = 'center';
    toggleSpan.style.justifyContent = 'center';
    toggleSpan.style.marginRight = '5px';
    toggleSpan.style.fontSize = '12px';
    toggleSpan.style.cursor = 'pointer';
    
    if (hasChildren) {
        toggleSpan.innerHTML = folder.isExpanded ? '▼' : '▶';
        toggleSpan.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFolder(folder.id);
        });
    } else {
        toggleSpan.innerHTML = '•';
        toggleSpan.style.color = '#ccc';
    }
    
    // Folder icon
    const iconSpan = document.createElement('span');
    iconSpan.className = 'folder-icon';
    iconSpan.innerHTML = hasChildren ? '📁' : '📂';
    iconSpan.style.marginRight = '8px';
    iconSpan.style.fontSize = '14px';
    
    // Folder name
    const nameSpan = document.createElement('span');
    nameSpan.className = 'folder-name';
    nameSpan.textContent = folder.title;
    nameSpan.style.flex = '1';
    nameSpan.style.fontSize = '14px';
    nameSpan.style.color = '#333';
    
    // Bookmark count
    const countSpan = document.createElement('span');
    countSpan.className = 'folder-count';
    countSpan.textContent = folder.children || '0';
    countSpan.style.fontSize = '11px';
    countSpan.style.color = '#666';
    countSpan.style.background = '#f0f0f0';
    countSpan.style.padding = '2px 6px';
    countSpan.style.borderRadius = '10px';
    countSpan.style.marginLeft = '5px';
    
    // Assemble
    folderContent.appendChild(toggleSpan);
    folderContent.appendChild(iconSpan);
    folderContent.appendChild(nameSpan);
    folderContent.appendChild(countSpan);
    
    // Click handler for selection
    folderContent.addEventListener('click', () => {
        selectFolder(folder);
    });
    
    return folderContent;
}

// Toggle folder expansion
function toggleFolder(folderId) {
    const folderData = folderElements.get(folderId);
    if (!folderData) return;
    
    const isExpanding = !folderData.isExpanded;
    folderData.isExpanded = isExpanding;
    
    // Update toggle icon
    const toggleIcon = folderData.content.querySelector('.folder-toggle');
    if (toggleIcon) {
        toggleIcon.innerHTML = isExpanding ? '▼' : '▶';
    }
    
    // Show/hide children
    folderData.children.style.display = isExpanding ? 'block' : 'none';
    
    // Update folder icon if needed
    const folderIcon = folderData.content.querySelector('.folder-icon');
    if (folderIcon) {
        folderIcon.innerHTML = isExpanding ? '📂' : '📁';
    }
}

// Expand folder (without toggling)
function expandFolder(folderId) {
    const folderData = folderElements.get(folderId);
    if (!folderData || folderData.isExpanded) return;
    
    toggleFolder(folderId);
}

// Select a folder
function selectFolder(folder) {
    // Remove previous selection
    document.querySelectorAll('.folder-content').forEach(content => {
        content.style.background = 'transparent';
        content.style.borderRadius = '0';
    });
    
    // Highlight selected folder
    const folderData = folderElements.get(folder.id);
    if (folderData) {
        folderData.content.style.background = '#e6f2ff';
        folderData.content.style.borderRadius = '4px';
    }
    
    selectedFolder = folder;
    
    // Update display
    document.getElementById('selectedFolderPath').textContent = folder.path;
    document.getElementById('folderPath').value = folder.path;
    
    // Load bookmarks for this folder
    loadBookmarks();
}

// Refresh folders list
async function refreshFolders() {
    console.log('Refreshing folders...');
    showLoading('Refreshing folders...');
    try {
        await loadFolderTree();
        showSuccess('Folders refreshed successfully!');
    } catch (error) {
        console.error('Error refreshing folders:', error);
        showError('Failed to refresh folders');
    }
}

// Fallback folder loading
function loadFallbackFolders() {
    console.log('Loading fallback folders...');
    const treeContainer = document.getElementById('folderTree');
    
    const fallbackFolders = [
        {
            id: '1',
            title: 'Bookmarks Bar',
            path: 'Bookmarks Bar',
            children: '?',
            level: 0,
            parentId: null,
            hasChildren: true,
            isExpanded: false
        },
        {
            id: '2',
            title: 'Work',
            path: 'Bookmarks Bar/Work',
            children: '?',
            level: 1,
            parentId: '1',
            hasChildren: false,
            isExpanded: false
        },
        {
            id: '3',
            title: 'Personal',
            path: 'Bookmarks Bar/Personal',
            children: '?',
            level: 1,
            parentId: '1',
            hasChildren: false,
            isExpanded: false
        },
        {
            id: '4',
            title: 'Other Bookmarks',
            path: 'Other Bookmarks',
            children: '?',
            level: 0,
            parentId: null,
            hasChildren: false,
            isExpanded: false
        }
    ];
    
    renderFolderTree(fallbackFolders);
}

// Load bookmarks for selected folder
async function loadBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    console.log(`Loading bookmarks for folder: "${folderPath}"`);
    
    if (!folderPath) {
        console.log('No folder path provided');
        return;
    }
    
    const select = document.getElementById('bookmarkSelect');
    select.innerHTML = '<option value="">Loading bookmarks...</option>';
    
    try {
        currentBookmarks = await manager.getBookmarksByFolder(folderPath);
        console.log(`Found ${currentBookmarks.length} bookmarks`);
        
        // Clear and populate the bookmark dropdown
        select.innerHTML = '<option value="">Select a bookmark...</option>';
        
        if (currentBookmarks.length === 0) {
            select.innerHTML += '<option value="">No bookmarks found in this folder</option>';
            showInfo(`No bookmarks found in "${folderPath}"`);
            return;
        }
        
        // Sort bookmarks by title
        currentBookmarks.sort((a, b) => a.title.localeCompare(b.title));
        
        // Limit display to first 50 bookmarks for performance
        const displayBookmarks = currentBookmarks.slice(0, 50);
        
        displayBookmarks.forEach(bookmark => {
            const option = document.createElement('option');
            option.value = bookmark.id;
            
            // Truncate long URLs for display
            const displayTitle = bookmark.title.length > 30 
                ? bookmark.title.substring(0, 30) + '...' 
                : bookmark.title;
                
            const displayUrl = bookmark.url.length > 40
                ? bookmark.url.substring(0, 40) + '...'
                : bookmark.url;
            
            option.textContent = `${displayTitle} - ${displayUrl}`;
            option.title = `${bookmark.title}\n${bookmark.url}`; // Full info on hover
            
            select.appendChild(option);
        });
        
        // Show count info
        showInfo(`Loaded ${currentBookmarks.length} bookmarks from "${folderPath}"`);
        
    } catch (error) {
        console.error('Error loading bookmarks:', error);
        select.innerHTML = '<option value="">Error loading bookmarks</option>';
        showError(`Failed to load bookmarks: ${error.message}`);
    }
}

// Export bookmarks to JSON
async function exportBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    console.log(`Exporting bookmarks from: "${folderPath}"`);
    
    if (!folderPath) {
        showError('Please select or enter a folder path');
        return;
    }
    
    try {
        showLoading(`Exporting bookmarks from "${folderPath}"...`);
        const bookmarks = await manager.exportFolderToJSON(folderPath);
        
        console.log(`Exported ${bookmarks.length} bookmarks`);
        
        // Display results
        displayBookmarks(bookmarks);
        showSuccess(`Exported ${bookmarks.length} bookmarks successfully!`);
        
        // Save to file
        const safeFolderName = folderPath.replace(/[\/\\:*?"<>|]/g, '_');
        const filename = `bookmarks_${safeFolderName}_${Date.now()}.json`;
        manager.saveToFile(bookmarks, filename);
        
        console.log(`Saved to file: ${filename}`);
        
    } catch (error) {
        console.error('Export error:', error);
        showError(`Export failed: ${error.message}`);
    }
}

// Preview bookmarks
async function previewBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    console.log(`Previewing bookmarks from: "${folderPath}"`);
    
    if (!folderPath) {
        showError('Please select or enter a folder path');
        return;
    }
    
    try {
        showLoading(`Loading bookmarks from "${folderPath}"...`);
        const bookmarks = await manager.getBookmarksByFolder(folderPath);
        
        console.log(`Found ${bookmarks.length} bookmarks for preview`);
        
        // Display results
        displayBookmarks(bookmarks.map(b => ({
            id: b.id,
            name: b.title,
            url: b.url,
            path: b.path
        })));
        
        showSuccess(`Found ${bookmarks.length} bookmarks`);
        
    } catch (error) {
        console.error('Preview error:', error);
        showError(`Failed to load bookmarks: ${error.message}`);
    }
}

// Update selected bookmark
async function updateSelectedBookmark() {
    const bookmarkId = document.getElementById('bookmarkSelect').value;
    const newUrl = document.getElementById('newUrl').value;
    
    console.log(`Updating bookmark ID: ${bookmarkId} to URL: ${newUrl}`);
    
    if (!bookmarkId) {
        showError('Please select a bookmark');
        return;
    }
    
    if (!newUrl) {
        showError('Please enter a new URL');
        return;
    }
    
    // Basic URL validation
    if (!isValidUrl(newUrl)) {
        showError('Please enter a valid URL (e.g., https://example.com)');
        return;
    }
    
    try {
        showLoading(`Updating bookmark...`);
        const updated = await manager.updateBookmarkUrl(bookmarkId, newUrl);
        
        console.log(`Bookmark updated: ${updated.title}`);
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
        
        // Clear the new URL input
        document.getElementById('newUrl').value = '';
        
    } catch (error) {
        console.error('Update error:', error);
        showError(`Update failed: ${error.message}`);
    }
}

// Update bookmark by name
async function updateBookmarkByName() {
    const bookmarkName = document.getElementById('bookmarkName').value;
    const newUrl = document.getElementById('newUrl').value;
    const folderPath = document.getElementById('folderPath').value || null;
    
    console.log(`Updating bookmark by name: "${bookmarkName}" to URL: ${newUrl} in folder: ${folderPath}`);
    
    if (!bookmarkName || !newUrl) {
        showError('Please enter both bookmark name and new URL');
        return;
    }
    
    // Basic URL validation
    if (!isValidUrl(newUrl)) {
        showError('Please enter a valid URL (e.g., https://example.com)');
        return;
    }
    
    try {
        showLoading(`Searching for "${bookmarkName}"...`);
        const updated = await manager.updateBookmarkUrlByName(bookmarkName, newUrl, folderPath);
        
        console.log(`Bookmark updated: ${updated.title}`);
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
        
        // Clear the inputs
        document.getElementById('bookmarkName').value = '';
        document.getElementById('newUrl').value = '';
        
    } catch (error) {
        console.error('Update by name error:', error);
        showError(`Update failed: ${error.message}`);
    }
}

// Display bookmarks in results section
function displayBookmarks(bookmarks) {
    const resultsDiv = document.getElementById('results');
    
    // Clear and add header
    resultsDiv.innerHTML = '';
    
    if (bookmarks.length === 0) {
        resultsDiv.innerHTML = '<div class="loading">No bookmarks found in this folder</div>';
        return;
    }
    
    // Add count header
    const header = document.createElement('div');
    header.className = 'success';
    header.style.marginBottom = '10px';
    header.innerHTML = `<strong>Found ${bookmarks.length} bookmarks:</strong>`;
    resultsDiv.appendChild(header);
    
    // Add each bookmark
    bookmarks.forEach(bookmark => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'bookmark-item';
        itemDiv.innerHTML = `
            <strong>${bookmark.name}</strong>
            <a href="${bookmark.url}" target="_blank" rel="noopener noreferrer">${bookmark.url}</a>
            <div style="font-size: 10px; color: #666; margin-top: 3px;">
                Path: ${bookmark.path}<br>
                ID: ${bookmark.id}
            </div>
        `;
        resultsDiv.appendChild(itemDiv);
    });
}

// Clear results
function clearResults() {
    console.log('Clearing results...');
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
    const safeFolderName = folderPath.replace(/[\/\\:*?"<>|]/g, '_');
    const filename = `bookmarks_${safeFolderName}_${Date.now()}.json`;
    
    const bookmarksToSave = currentBookmarks.map(b => ({
        id: b.id,
        name: b.title,
        url: b.url,
        path: b.path
    }));
    
    manager.saveToFile(bookmarksToSave, filename);
    showSuccess(`Saved to ${filename}`);
    console.log(`Saved ${bookmarksToSave.length} bookmarks to ${filename}`);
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

function showInfo(message) {
    const resultsDiv = document.getElementById('results');
    const infoDiv = document.createElement('div');
    infoDiv.className = 'success';
    infoDiv.style.background = '#e6f3ff';
    infoDiv.style.color = '#0066cc';
    infoDiv.textContent = message;
    resultsDiv.prepend(infoDiv);
}

// URL validation helper
function isValidUrl(string) {
    try {
        const url = new URL(string);
        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch (_) {
        return false;
    }
}

console.log('Popup script loaded successfully');