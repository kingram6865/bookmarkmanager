/**
 * Popup Script - Handles all UI interactions
 */

// Initialize manager
let manager = null;
let currentBookmarks = [];
let selectedFolder = null;
let folderElements = new Map();
let selectedBookmarks = new Set(); // Track selected bookmarks for batch operations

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
    
    // Single update buttons
    document.getElementById('updateSelectedBtn').addEventListener('click', updateSelectedBookmark);
    document.getElementById('updateByNameBtn').addEventListener('click', updateBookmarkByName);
    
    // Batch update buttons
    document.getElementById('previewChangesBtn').addEventListener('click', previewUrlChanges);
    document.getElementById('applyChangesBtn').addEventListener('click', applyUrlChanges);
    document.getElementById('bulkUpdateBtn').addEventListener('click', bulkUpdateUrls);
    
    // Results buttons
    document.getElementById('clearResultsBtn').addEventListener('click', clearResults);
    document.getElementById('saveResultsBtn').addEventListener('click', saveResults);
    
    // Bookmark selection auto-fill
    document.getElementById('bookmarkSelect').addEventListener('change', function() {
        const selectedId = this.value;
        if (selectedId) {
            const bookmark = currentBookmarks.find(b => b.id === selectedId);
            if (bookmark) {
                showSelectedBookmarkInfo(bookmark);
                document.getElementById('newUrl').value = bookmark.url;
            }
        } else {
            hideSelectedBookmarkInfo();
        }
    });
    
    // Select all checkbox
    document.getElementById('selectAllBookmarks').addEventListener('change', function() {
        const checkboxes = document.querySelectorAll('.bookmark-checkbox');
        checkboxes.forEach(checkbox => {
            checkbox.checked = this.checked;
            const bookmarkId = checkbox.dataset.id;
            if (this.checked) {
                selectedBookmarks.add(bookmarkId);
            } else {
                selectedBookmarks.delete(bookmarkId);
            }
        });
        updateSelectedCount();
    });
    
    console.log('Event listeners set up');
}

// Show selected bookmark info
function showSelectedBookmarkInfo(bookmark) {
    document.getElementById('selectedBookmarkInfo').style.display = 'block';
    document.getElementById('selectedBookmarkName').textContent = bookmark.title;
    document.getElementById('selectedBookmarkUrl').textContent = bookmark.url;
}

// Hide selected bookmark info
function hideSelectedBookmarkInfo() {
    document.getElementById('selectedBookmarkInfo').style.display = 'none';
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

// Create folder element with children (keep existing implementation)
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
    
    // Create children container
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

// Create folder content (keep existing implementation)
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

// Toggle folder expansion (keep existing implementation)
function toggleFolder(folderId) {
    const folderData = folderElements.get(folderId);
    if (!folderData) return;
    
    const isExpanding = !folderData.isExpanded;
    folderData.isExpanded = isExpanding;
    
    const toggleIcon = folderData.content.querySelector('.folder-toggle');
    if (toggleIcon) {
        toggleIcon.innerHTML = isExpanding ? '▼' : '▶';
    }
    
    folderData.children.style.display = isExpanding ? 'block' : 'none';
    
    const folderIcon = folderData.content.querySelector('.folder-icon');
    if (folderIcon) {
        folderIcon.innerHTML = isExpanding ? '📂' : '📁';
    }
}

// Expand folder (keep existing implementation)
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

// Load bookmarks for selected folder
async function loadBookmarks() {
    const folderPath = document.getElementById('folderPath').value;
    console.log(`Loading bookmarks for folder: "${folderPath}"`);
    
    if (!folderPath) {
        console.log('No folder path provided');
        hideBookmarkList();
        return;
    }
    
    const select = document.getElementById('bookmarkSelect');
    select.innerHTML = '<option value="">Loading bookmarks...</option>';
    
    try {
        currentBookmarks = await manager.getBookmarksByFolder(folderPath);
        console.log(`Found ${currentBookmarks.length} bookmarks`);
        
        // Update bookmark count display
        document.getElementById('bookmarkCount').textContent = `(${currentBookmarks.length} bookmarks)`;
        
        // Populate single bookmark dropdown
        updateBookmarkDropdown();
        
        // Show/hide bookmark list based on count
        if (currentBookmarks.length > 0) {
            showBookmarkList();
            renderBookmarkList();
        } else {
            hideBookmarkList();
            showInfo(`No bookmarks found in "${folderPath}"`);
        }
        
    } catch (error) {
        console.error('Error loading bookmarks:', error);
        select.innerHTML = '<option value="">Error loading bookmarks</option>';
        hideBookmarkList();
        showError(`Failed to load bookmarks: ${error.message}`);
    }
}

// Update single bookmark dropdown
function updateBookmarkDropdown() {
    const select = document.getElementById('bookmarkSelect');
    select.innerHTML = '<option value="">Select a bookmark...</option>';
    
    if (currentBookmarks.length === 0) {
        select.innerHTML += '<option value="">No bookmarks found in this folder</option>';
        return;
    }
    
    // Sort bookmarks by title
    currentBookmarks.sort((a, b) => a.title.localeCompare(b.title));
    
    // Limit display for dropdown
    const displayBookmarks = currentBookmarks.slice(0, 100);
    
    displayBookmarks.forEach(bookmark => {
        const option = document.createElement('option');
        option.value = bookmark.id;
        option.textContent = bookmark.title;
        option.title = `${bookmark.title}\n${bookmark.url}`;
        select.appendChild(option);
    });
}

// Show bookmark list
function showBookmarkList() {
    document.getElementById('bookmarkListContainer').style.display = 'block';
}

// Hide bookmark list
function hideBookmarkList() {
    document.getElementById('bookmarkListContainer').style.display = 'none';
}

// Render bookmark list with checkboxes
function renderBookmarkList() {
    const bookmarkList = document.getElementById('bookmarkList');
    bookmarkList.innerHTML = '';
    selectedBookmarks.clear();
    
    // Update total count
    document.getElementById('totalBookmarksCount').textContent = currentBookmarks.length;
    updateSelectedCount();
    
    // Uncheck "Select All"
    document.getElementById('selectAllBookmarks').checked = false;
    
    // Sort bookmarks by title
    currentBookmarks.sort((a, b) => a.title.localeCompare(b.title));
    
    // Create list items
    currentBookmarks.forEach(bookmark => {
        const listItem = document.createElement('div');
        listItem.className = 'bookmark-list-item';
        listItem.dataset.id = bookmark.id;
        
        // Checkbox
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'bookmark-checkbox';
        checkbox.dataset.id = bookmark.id;
        checkbox.addEventListener('change', function() {
            if (this.checked) {
                selectedBookmarks.add(bookmark.id);
                listItem.classList.add('selected');
            } else {
                selectedBookmarks.delete(bookmark.id);
                listItem.classList.remove('selected');
                document.getElementById('selectAllBookmarks').checked = false;
            }
            updateSelectedCount();
        });
        
        // Bookmark info
        const infoDiv = document.createElement('div');
        infoDiv.className = 'bookmark-list-info';
        
        const nameDiv = document.createElement('div');
        nameDiv.className = 'bookmark-list-name';
        nameDiv.textContent = bookmark.title;
        
        const urlDiv = document.createElement('div');
        urlDiv.className = 'bookmark-list-url';
        urlDiv.textContent = bookmark.url;
        
        infoDiv.appendChild(nameDiv);
        infoDiv.appendChild(urlDiv);
        
        // Assemble
        const checkboxContainer = document.createElement('div');
        checkboxContainer.className = 'bookmark-list-checkbox';
        checkboxContainer.appendChild(checkbox);
        
        listItem.appendChild(checkboxContainer);
        listItem.appendChild(infoDiv);
        
        bookmarkList.appendChild(listItem);
    });
}

// Update selected bookmark count
function updateSelectedCount() {
    document.getElementById('selectedBookmarksCount').textContent = selectedBookmarks.size;
}

// Preview URL changes based on pattern
async function previewUrlChanges() {
    const findPattern = document.getElementById('findPattern').value;
    const replacePattern = document.getElementById('replacePattern').value || '';
    
    if (!findPattern) {
        showError('Please enter a find pattern');
        return;
    }
    
    if (selectedBookmarks.size === 0) {
        showError('Please select at least one bookmark');
        return;
    }
    
    try {
        // Get selected bookmarks
        const selectedBookmarkData = currentBookmarks.filter(b => selectedBookmarks.has(b.id));
        
        // Generate replacements
        const replacements = manager.generateUrlReplacements(selectedBookmarkData, findPattern, replacePattern);
        
        if (replacements.length === 0) {
            showInfo('No URLs would be changed with this pattern');
            document.getElementById('urlMappingPreview').style.display = 'none';
            return;
        }
        
        // Show preview
        showUrlMappingPreview(replacements);
        
    } catch (error) {
        showError(`Failed to preview changes: ${error.message}`);
    }
}

// Show URL mapping preview
function showUrlMappingPreview(replacements) {
    const previewContainer = document.getElementById('mappingPreviewList');
    previewContainer.innerHTML = '';
    
    // Limit preview to 10 items
    const displayReplacements = replacements.slice(0, 10);
    
    displayReplacements.forEach(replacement => {
        const item = document.createElement('div');
        item.className = 'url-mapping-item';
        
        const header = document.createElement('div');
        header.className = 'url-mapping-header';
        header.innerHTML = `<strong>${replacement.title}</strong>`;
        
        const originalUrl = document.createElement('div');
        originalUrl.className = 'url-mapping-original';
        originalUrl.textContent = `From: ${replacement.originalUrl}`;
        
        const newUrl = document.createElement('div');
        newUrl.className = 'url-mapping-new';
        newUrl.textContent = `To: ${replacement.newUrl}`;
        
        item.appendChild(header);
        item.appendChild(originalUrl);
        item.appendChild(newUrl);
        
        previewContainer.appendChild(item);
    });
    
    // Show message if there are more items
    if (replacements.length > 10) {
        const moreMsg = document.createElement('div');
        moreMsg.style.textAlign = 'center';
        moreMsg.style.padding = '10px';
        moreMsg.style.color = '#666';
        moreMsg.textContent = `... and ${replacements.length - 10} more`;
        previewContainer.appendChild(moreMsg);
    }
    
    document.getElementById('urlMappingPreview').style.display = 'block';
}

// Apply URL changes
async function applyUrlChanges() {
    const findPattern = document.getElementById('findPattern').value;
    const replacePattern = document.getElementById('replacePattern').value || '';
    
    if (!findPattern) {
        showError('Please enter a find pattern');
        return;
    }
    
    if (selectedBookmarks.size === 0) {
        showError('Please select at least one bookmark');
        return;
    }
    
    try {
        showLoading(`Updating ${selectedBookmarks.size} bookmarks...`);
        
        // Get selected bookmarks
        const selectedBookmarkData = currentBookmarks.filter(b => selectedBookmarks.has(b.id));
        
        // Generate replacements
        const replacements = manager.generateUrlReplacements(selectedBookmarkData, findPattern, replacePattern);
        
        if (replacements.length === 0) {
            showInfo('No URLs would be changed with this pattern');
            return;
        }
        
        // Prepare updates
        const updates = replacements.map(r => ({
            id: r.id,
            newUrl: r.newUrl
        }));
        
        // Apply updates
        const results = await manager.batchUpdateBookmarks(updates);
        
        // Show results
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;
        
        showSuccess(`Updated ${successful} bookmarks successfully${failed > 0 ? `, ${failed} failed` : ''}`);
        
        // Show details
        const resultsDiv = document.getElementById('results');
        const summary = document.createElement('div');
        summary.className = 'success';
        summary.innerHTML = `
            <strong>Batch Update Results:</strong><br>
            ✅ Successful: ${successful}<br>
            ❌ Failed: ${failed}
        `;
        resultsDiv.prepend(summary);
        
        // Clear patterns
        document.getElementById('findPattern').value = '';
        document.getElementById('replacePattern').value = '';
        document.getElementById('urlMappingPreview').style.display = 'none';
        
        // Refresh bookmarks
        await loadBookmarks();
        
    } catch (error) {
        showError(`Failed to apply changes: ${error.message}`);
    }
}

// Bulk update URLs (same URL for all selected)
async function bulkUpdateUrls() {
    const newUrl = document.getElementById('bulkNewUrl').value;
    
    if (!newUrl) {
        showError('Please enter a new URL');
        return;
    }
    
    if (!isValidUrl(newUrl)) {
        showError('Please enter a valid URL (e.g., https://example.com)');
        return;
    }
    
    if (selectedBookmarks.size === 0) {
        showError('Please select at least one bookmark');
        return;
    }
    
    if (!confirm(`Set the same URL for ${selectedBookmarks.size} selected bookmarks?`)) {
        return;
    }
    
    try {
        showLoading(`Updating ${selectedBookmarks.size} bookmarks...`);
        
        // Prepare updates
        const updates = Array.from(selectedBookmarks).map(id => ({
            id: id,
            newUrl: newUrl
        }));
        
        // Apply updates
        const results = await manager.batchUpdateBookmarks(updates);
        
        // Show results
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;
        
        showSuccess(`Updated ${successful} bookmarks successfully${failed > 0 ? `, ${failed} failed` : ''}`);
        
        // Show details
        const resultsDiv = document.getElementById('results');
        const summary = document.createElement('div');
        summary.className = 'success';
        summary.innerHTML = `
            <strong>Bulk Update Results:</strong><br>
            ✅ Successful: ${successful}<br>
            ❌ Failed: ${failed}<br>
            New URL: ${newUrl}
        `;
        resultsDiv.prepend(summary);
        
        // Clear input
        document.getElementById('bulkNewUrl').value = '';
        
        // Refresh bookmarks
        await loadBookmarks();
        
    } catch (error) {
        showError(`Failed to update bookmarks: ${error.message}`);
    }
}

// Update selected bookmark (single)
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
            <small>Old URL: ${document.getElementById('selectedBookmarkUrl').textContent}</small><br>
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

// Update bookmark by name (keep existing implementation)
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

// Export bookmarks (keep existing implementation)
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

// Preview bookmarks (keep existing implementation)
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

// Clear results (keep existing implementation)
function clearResults() {
    console.log('Clearing results...');
    document.getElementById('results').innerHTML = 
        '<div class="loading">Results cleared...</div>';
}

// Save results to file (keep existing implementation)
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

// Helper functions (keep existing implementations)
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

// Fallback folder loading (keep existing implementation)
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

// Refresh folders list (keep existing implementation)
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

console.log('Popup script loaded successfully');