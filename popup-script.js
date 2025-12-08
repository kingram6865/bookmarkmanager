/**
 * Popup Script - Handles all UI interactions
 */

// Initialize manager
let manager = null;
let currentBookmarks = [];
let selectedFolder = null;
let folderElements = new Map();
let selectedBookmarks = new Set();
let editedUrls = new Map();
let editMode = false;

// DOM element references
let domElements = {};

// Initialize on page load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Popup loaded, initializing...');
    try {
        // Initialize DOM references
        initializeDOMElements();
        manager = new ChromeBookmarkManager();
        await initializeUI();
        console.log('UI initialized successfully');
    } catch (error) {
        console.error('Failed to initialize UI:', error);
        showError(`Failed to initialize: ${error.message}`);
    }
});

// Initialize DOM element references
function initializeDOMElements() {
    domElements = {
        // Folder section
        folderTree: document.getElementById('folderTree'),
        refreshFoldersBtn: document.getElementById('refreshFoldersBtn'),
        folderPath: document.getElementById('folderPath'),
        selectedFolderPath: document.getElementById('selectedFolderPath'),
        bookmarkCount: document.getElementById('bookmarkCount'),
        
        // Single update section
        bookmarkSelect: document.getElementById('bookmarkSelect'),
        selectedBookmarkInfo: document.getElementById('selectedBookmarkInfo'),
        selectedBookmarkName: document.getElementById('selectedBookmarkName'),
        selectedBookmarkUrl: document.getElementById('selectedBookmarkUrl'),
        newUrl: document.getElementById('newUrl'),
        updateSelectedBtn: document.getElementById('updateSelectedBtn'),
        bookmarkName: document.getElementById('bookmarkName'),
        updateByNameBtn: document.getElementById('updateByNameBtn'),
        
        // Batch edit section
        editModeToggle: document.getElementById('editModeToggle'),
        editModeControls: document.getElementById('editModeControls'),
        editModeOff: document.getElementById('editModeOff'),
        selectAllBookmarks: document.getElementById('selectAllBookmarks'),
        selectedBookmarksCount: document.getElementById('selectedBookmarksCount'),
        changedCount: document.getElementById('changedCount'),
        errorCount: document.getElementById('errorCount'),
        bookmarkList: document.getElementById('bookmarkList'),
        clearAllEditsBtn: document.getElementById('clearAllEditsBtn'),
        validateAllUrlsBtn: document.getElementById('validateAllUrlsBtn'),
        findPattern: document.getElementById('findPattern'),
        replacePattern: document.getElementById('replacePattern'),
        applyPatternBtn: document.getElementById('applyPatternBtn'),
        saveAllSection: document.getElementById('saveAllSection'),
        saveSummary: document.getElementById('saveSummary'),
        totalChangesCount: document.getElementById('totalChangesCount'),
        saveChangesCount: document.getElementById('saveChangesCount'),
        saveAllChangesBtn: document.getElementById('saveAllChangesBtn'),
        
        // Results section
        results: document.getElementById('results'),
        clearResultsBtn: document.getElementById('clearResultsBtn'),
        saveResultsBtn: document.getElementById('saveResultsBtn'),
        
        // Export buttons
        exportBtn: document.getElementById('exportBtn'),
        previewBtn: document.getElementById('previewBtn')
    };
    
    // Check for missing elements
    Object.keys(domElements).forEach(key => {
        if (!domElements[key]) {
            console.warn(`DOM element not found: ${key}`);
        }
    });
}

// Safe DOM element getter
function getElement(id) {
    return domElements[id] || document.getElementById(id);
}

// Initialize UI components
async function initializeUI() {
    await loadFolderTree();
    setupEventListeners();
}

// Setup all event listeners
function setupEventListeners() {
    console.log('Setting up event listeners...');
    
    // Folder selection
    if (domElements.refreshFoldersBtn) {
        domElements.refreshFoldersBtn.addEventListener('click', refreshFolders);
    }
    
    if (domElements.folderPath) {
        domElements.folderPath.addEventListener('input', loadBookmarks);
    }
    
    // Export buttons
    if (domElements.exportBtn) {
        domElements.exportBtn.addEventListener('click', exportBookmarks);
    }
    
    if (domElements.previewBtn) {
        domElements.previewBtn.addEventListener('click', previewBookmarks);
    }
    
    // Single update buttons
    if (domElements.updateSelectedBtn) {
        domElements.updateSelectedBtn.addEventListener('click', updateSelectedBookmark);
    }
    
    if (domElements.updateByNameBtn) {
        domElements.updateByNameBtn.addEventListener('click', updateBookmarkByName);
    }
    
    // Edit mode toggle
    if (domElements.editModeToggle) {
        domElements.editModeToggle.addEventListener('change', toggleEditMode);
    }
    
    // Batch edit buttons
    if (domElements.selectAllBookmarks) {
        domElements.selectAllBookmarks.addEventListener('change', toggleSelectAllBookmarks);
    }
    
    if (domElements.clearAllEditsBtn) {
        domElements.clearAllEditsBtn.addEventListener('click', clearAllEdits);
    }
    
    if (domElements.validateAllUrlsBtn) {
        domElements.validateAllUrlsBtn.addEventListener('click', validateAllUrls);
    }
    
    if (domElements.applyPatternBtn) {
        domElements.applyPatternBtn.addEventListener('click', applyPatternToSelected);
    }
    
    if (domElements.saveAllChangesBtn) {
        domElements.saveAllChangesBtn.addEventListener('click', saveAllChanges);
    }
    
    // Results buttons
    if (domElements.clearResultsBtn) {
        domElements.clearResultsBtn.addEventListener('click', clearResults);
    }
    
    if (domElements.saveResultsBtn) {
        domElements.saveResultsBtn.addEventListener('click', saveResults);
    }
    
    // Bookmark selection auto-fill
    if (domElements.bookmarkSelect) {
        domElements.bookmarkSelect.addEventListener('change', function() {
            const selectedId = this.value;
            if (selectedId) {
                const bookmark = currentBookmarks.find(b => b.id === selectedId);
                if (bookmark) {
                    showSelectedBookmarkInfo(bookmark);
                    if (domElements.newUrl) {
                        domElements.newUrl.value = bookmark.url;
                    }
                }
            } else {
                hideSelectedBookmarkInfo();
            }
        });
    }
    
    console.log('Event listeners set up');
}

// Toggle edit mode
function toggleEditMode() {
    editMode = this.checked;
    
    if (domElements.editModeControls) {
        domElements.editModeControls.style.display = editMode ? 'block' : 'none';
    }
    
    if (domElements.editModeOff) {
        domElements.editModeOff.style.display = editMode ? 'none' : 'block';
    }
    
    // Load bookmarks in edit mode
    if (editMode && currentBookmarks.length > 0) {
        renderBookmarkList();
    } else {
        // Clear edits when turning off edit mode
        clearAllEdits();
    }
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
    if (!domElements.folderTree) return;
    
    folderElements.clear();
    
    if (!folders || folders.length === 0) {
        domElements.folderTree.innerHTML = '<div class="empty-folder">No folders found</div>';
        return;
    }
    
    domElements.folderTree.innerHTML = '';
    
    const rootFolders = folders.filter(folder => !folder.parentId || folder.parentId === '0');
    
    rootFolders.sort((a, b) => {
        if (a.title === 'Bookmarks Bar') return -1;
        if (b.title === 'Bookmarks Bar') return 1;
        return a.title.localeCompare(b.title);
    });
    
    rootFolders.forEach(rootFolder => {
        const folderElement = createFolderElement(rootFolder, folders);
        domElements.folderTree.appendChild(folderElement);
    });
    
    const bookmarksBar = rootFolders.find(f => f.title === 'Bookmarks Bar');
    if (bookmarksBar) {
        setTimeout(() => {
            expandFolder(bookmarksBar.id);
            selectFolder(bookmarksBar);
        }, 100);
    } else if (rootFolders.length > 0) {
        setTimeout(() => {
            selectFolder(rootFolders[0]);
        }, 100);
    }
}

// Create folder element
function createFolderElement(folder, allFolders, parentElement = null) {
    const childFolders = allFolders.filter(f => f.parentId === folder.id);
    
    const folderDiv = document.createElement('div');
    folderDiv.className = 'folder-node';
    folderDiv.dataset.id = folder.id;
    folderDiv.dataset.path = folder.path;
    folderDiv.dataset.level = folder.level || 0;
    
    const folderContent = createFolderContent(folder, childFolders.length > 0);
    folderDiv.appendChild(folderContent);
    
    const childrenContainer = document.createElement('div');
    childrenContainer.className = 'folder-children';
    childrenContainer.style.display = folder.isExpanded ? 'block' : 'none';
    childrenContainer.style.marginLeft = '20px';
    childrenContainer.style.borderLeft = '1px dashed #ddd';
    childrenContainer.style.paddingLeft = '10px';
    
    childFolders.sort((a, b) => a.title.localeCompare(b.title)).forEach(childFolder => {
        const childElement = createFolderElement(childFolder, allFolders, childrenContainer);
        childrenContainer.appendChild(childElement);
    });
    
    folderDiv.appendChild(childrenContainer);
    
    folderElements.set(folder.id, {
        element: folderDiv,
        content: folderContent,
        children: childrenContainer,
        isExpanded: folder.isExpanded || false
    });
    
    return folderDiv;
}

// Create folder content
function createFolderContent(folder, hasChildren) {
    const folderContent = document.createElement('div');
    folderContent.className = 'folder-content';
    folderContent.style.cursor = 'pointer';
    folderContent.style.padding = '5px 0';
    folderContent.style.display = 'flex';
    folderContent.style.alignItems = 'center';
    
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
    
    const iconSpan = document.createElement('span');
    iconSpan.className = 'folder-icon';
    iconSpan.innerHTML = hasChildren ? '📁' : '📂';
    iconSpan.style.marginRight = '8px';
    iconSpan.style.fontSize = '14px';
    
    const nameSpan = document.createElement('span');
    nameSpan.className = 'folder-name';
    nameSpan.textContent = folder.title;
    nameSpan.style.flex = '1';
    nameSpan.style.fontSize = '14px';
    nameSpan.style.color = '#333';
    
    const countSpan = document.createElement('span');
    countSpan.className = 'folder-count';
    countSpan.textContent = folder.children || '0';
    countSpan.style.fontSize = '11px';
    countSpan.style.color = '#666';
    countSpan.style.background = '#f0f0f0';
    countSpan.style.padding = '2px 6px';
    countSpan.style.borderRadius = '10px';
    countSpan.style.marginLeft = '5px';
    
    folderContent.appendChild(toggleSpan);
    folderContent.appendChild(iconSpan);
    folderContent.appendChild(nameSpan);
    folderContent.appendChild(countSpan);
    
    folderContent.addEventListener('click', () => {
        selectFolder(folder);
    });
    
    return folderContent;
}

// Toggle folder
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

// Expand folder
function expandFolder(folderId) {
    const folderData = folderElements.get(folderId);
    if (!folderData || folderData.isExpanded) return;
    toggleFolder(folderId);
}

// Select a folder
function selectFolder(folder) {
    document.querySelectorAll('.folder-content').forEach(content => {
        content.style.background = 'transparent';
        content.style.borderRadius = '0';
    });
    
    const folderData = folderElements.get(folder.id);
    if (folderData) {
        folderData.content.style.background = '#e6f2ff';
        folderData.content.style.borderRadius = '4px';
    }
    
    selectedFolder = folder;
    
    if (domElements.selectedFolderPath) {
        domElements.selectedFolderPath.textContent = folder.path;
    }
    
    if (domElements.folderPath) {
        domElements.folderPath.value = folder.path;
    }
    
    loadBookmarks();
}

// Load bookmarks for selected folder
async function loadBookmarks() {
    const folderPath = domElements.folderPath ? domElements.folderPath.value : '';
    console.log(`Loading bookmarks for folder: "${folderPath}"`);
    
    if (!folderPath) {
        console.log('No folder path provided');
        hideBookmarkList();
        return;
    }
    
    if (domElements.bookmarkSelect) {
        domElements.bookmarkSelect.innerHTML = '<option value="">Loading bookmarks...</option>';
    }
    
    try {
        currentBookmarks = await manager.getBookmarksByFolder(folderPath);
        console.log(`Found ${currentBookmarks.length} bookmarks`);
        
        // Update bookmark count display
        if (domElements.bookmarkCount) {
            domElements.bookmarkCount.textContent = `(${currentBookmarks.length} bookmarks)`;
        }
        
        updateBookmarkDropdown();
        
        if (currentBookmarks.length > 0) {
            showBookmarkList();
            if (editMode && domElements.bookmarkList) {
                renderBookmarkList();
            }
        } else {
            hideBookmarkList();
            showInfo(`No bookmarks found in "${folderPath}"`);
        }
        
    } catch (error) {
        console.error('Error loading bookmarks:', error);
        if (domElements.bookmarkSelect) {
            domElements.bookmarkSelect.innerHTML = '<option value="">Error loading bookmarks</option>';
        }
        hideBookmarkList();
        showError(`Failed to load bookmarks: ${error.message}`);
    }
}

// Update single bookmark dropdown
function updateBookmarkDropdown() {
    if (!domElements.bookmarkSelect) return;
    
    domElements.bookmarkSelect.innerHTML = '<option value="">Select a bookmark...</option>';
    
    if (currentBookmarks.length === 0) {
        domElements.bookmarkSelect.innerHTML += '<option value="">No bookmarks found in this folder</option>';
        return;
    }
    
    currentBookmarks.sort((a, b) => a.title.localeCompare(b.title));
    
    const displayBookmarks = currentBookmarks.slice(0, 100);
    
    displayBookmarks.forEach(bookmark => {
        const option = document.createElement('option');
        option.value = bookmark.id;
        option.textContent = bookmark.title;
        option.title = `${bookmark.title}\n${bookmark.url}`;
        domElements.bookmarkSelect.appendChild(option);
    });
}

// Show bookmark list
function showBookmarkList() {
    // The bookmark list container is shown by default in edit mode
    // This function is kept for compatibility
}

// Hide bookmark list
function hideBookmarkList() {
    // The bookmark list container is hidden when edit mode is off
    // This function is kept for compatibility
}

// Render bookmark list with editable URLs
function renderBookmarkList() {
    if (!domElements.bookmarkList) return;
    
    domElements.bookmarkList.innerHTML = '';
    selectedBookmarks.clear();
    editedUrls.clear();
    
    // Reset counts
    updateSelectedCount();
    updateEditStats();
    
    // Uncheck "Select All"
    if (domElements.selectAllBookmarks) {
        domElements.selectAllBookmarks.checked = false;
    }
    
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
                if (domElements.selectAllBookmarks) {
                    domElements.selectAllBookmarks.checked = false;
                }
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
        
        // Edit section
        const editDiv = document.createElement('div');
        editDiv.className = 'bookmark-edit-section';
        
        const editInput = document.createElement('input');
        editInput.type = 'text';
        editInput.className = 'bookmark-edit-input';
        editInput.value = bookmark.url;
        editInput.placeholder = 'Enter new URL';
        editInput.dataset.id = bookmark.id;
        
        editInput.addEventListener('input', function() {
            const bookmarkId = this.dataset.id;
            const newUrl = this.value.trim();
            const originalUrl = currentBookmarks.find(b => b.id === bookmarkId)?.url || '';
            
            // Validate URL
            const isValid = isValidUrl(newUrl) || newUrl === '';
            
            // Update styling
            this.classList.remove('changed', 'error');
            
            if (newUrl !== originalUrl) {
                this.classList.add('changed');
                if (!isValid && newUrl !== '') {
                    this.classList.add('error');
                }
            }
            
            // Store edit
            editedUrls.set(bookmarkId, {
                originalUrl: originalUrl,
                editedUrl: newUrl,
                isValid: isValid,
                hasChanged: newUrl !== originalUrl && newUrl !== ''
            });
            
            // Update status
            const editStatusDiv = this.nextElementSibling;
            if (editStatusDiv) {
                updateEditStatus(bookmarkId, editStatusDiv, newUrl, originalUrl, isValid);
            }
            updateEditStats();
            updateSaveButton();
        });
        
        editInput.addEventListener('blur', function() {
            validateUrlInput(this);
        });
        
        const editStatusDiv = document.createElement('div');
        editStatusDiv.className = 'edit-status';
        updateEditStatus(bookmark.id, editStatusDiv, bookmark.url, bookmark.url, true);
        
        editDiv.appendChild(editInput);
        editDiv.appendChild(editStatusDiv);
        
        // Assemble
        const checkboxContainer = document.createElement('div');
        checkboxContainer.className = 'bookmark-list-checkbox';
        checkboxContainer.appendChild(checkbox);
        
        listItem.appendChild(checkboxContainer);
        listItem.appendChild(infoDiv);
        listItem.appendChild(editDiv);
        
        domElements.bookmarkList.appendChild(listItem);
    });
    
    // Initialize editedUrls map
    currentBookmarks.forEach(bookmark => {
        editedUrls.set(bookmark.id, {
            originalUrl: bookmark.url,
            editedUrl: bookmark.url,
            isValid: true,
            hasChanged: false
        });
    });
    
    updateSaveButton();
}

// Update edit status display
function updateEditStatus(bookmarkId, statusDiv, currentUrl, originalUrl, isValid) {
    if (!statusDiv) return;
    
    if (currentUrl === originalUrl) {
        statusDiv.innerHTML = '<span class="edit-status-unchanged">Unchanged</span>';
    } else if (currentUrl === '') {
        statusDiv.innerHTML = '<span class="edit-status-error">URL cannot be empty</span>';
    } else if (!isValid) {
        statusDiv.innerHTML = '<span class="edit-status-error">Invalid URL</span>';
    } else {
        statusDiv.innerHTML = '<span class="edit-status-changed">✓ Edited</span>';
    }
}

// Validate URL input
function validateUrlInput(input) {
    const bookmarkId = input.dataset.id;
    const newUrl = input.value.trim();
    const originalUrl = currentBookmarks.find(b => b.id === bookmarkId)?.url || '';
    
    const isValid = isValidUrl(newUrl);
    
    input.classList.remove('error');
    if (newUrl !== '' && newUrl !== originalUrl && !isValid) {
        input.classList.add('error');
        showError(`Invalid URL for "${currentBookmarks.find(b => b.id === bookmarkId)?.title}": ${newUrl}`);
    }
    
    return isValid;
}

// Toggle select all bookmarks
function toggleSelectAllBookmarks() {
    if (!domElements.bookmarkList) return;
    
    const checkboxes = domElements.bookmarkList.querySelectorAll('.bookmark-checkbox');
    checkboxes.forEach(checkbox => {
        checkbox.checked = this.checked;
        const bookmarkId = checkbox.dataset.id;
        if (this.checked) {
            selectedBookmarks.add(bookmarkId);
            const listItem = checkbox.closest('.bookmark-list-item');
            if (listItem) {
                listItem.classList.add('selected');
            }
        } else {
            selectedBookmarks.delete(bookmarkId);
            const listItem = checkbox.closest('.bookmark-list-item');
            if (listItem) {
                listItem.classList.remove('selected');
            }
        }
    });
    updateSelectedCount();
}

// Update selected count
function updateSelectedCount() {
    if (domElements.selectedBookmarksCount) {
        domElements.selectedBookmarksCount.textContent = selectedBookmarks.size;
    }
}

// Update edit statistics
function updateEditStats() {
    let changedCount = 0;
    let errorCount = 0;
    
    editedUrls.forEach(edit => {
        if (edit.hasChanged) {
            changedCount++;
            if (!edit.isValid) {
                errorCount++;
            }
        }
    });
    
    if (domElements.changedCount) {
        domElements.changedCount.textContent = `Changed: ${changedCount}`;
    }
    
    if (domElements.errorCount) {
        domElements.errorCount.textContent = `Errors: ${errorCount}`;
    }
    
    // Show/hide save section
    if (domElements.saveAllSection) {
        if (changedCount > 0) {
            domElements.saveAllSection.style.display = 'block';
            if (domElements.totalChangesCount) {
                domElements.totalChangesCount.textContent = changedCount;
            }
            if (domElements.saveChangesCount) {
                domElements.saveChangesCount.textContent = changedCount;
            }
        } else {
            domElements.saveAllSection.style.display = 'none';
        }
    }
}

// Update save button state
function updateSaveButton() {
    if (!domElements.saveAllChangesBtn) return;
    
    let canSave = false;
    let validChanges = 0;
    
    editedUrls.forEach(edit => {
        if (edit.hasChanged && edit.isValid && edit.editedUrl !== '') {
            validChanges++;
            canSave = true;
        }
    });
    
    domElements.saveAllChangesBtn.disabled = !canSave;
    if (canSave) {
        domElements.saveAllChangesBtn.innerHTML = `✅ Save All Changes (${validChanges})`;
    } else {
        domElements.saveAllChangesBtn.innerHTML = '✅ Save All Changes (0)';
    }
}

// Clear all edits
function clearAllEdits() {
    editedUrls.clear();
    
    // Reset all input fields
    if (domElements.bookmarkList) {
        domElements.bookmarkList.querySelectorAll('.bookmark-edit-input').forEach(input => {
            const bookmarkId = input.dataset.id;
            const originalUrl = currentBookmarks.find(b => b.id === bookmarkId)?.url || '';
            input.value = originalUrl;
            input.classList.remove('changed', 'error');
            
            // Update status
            const statusDiv = input.nextElementSibling;
            if (statusDiv) {
                updateEditStatus(bookmarkId, statusDiv, originalUrl, originalUrl, true);
            }
        });
    }
    
    updateEditStats();
    updateSaveButton();
}

// Validate all URLs
function validateAllUrls() {
    if (!domElements.bookmarkList) return;
    
    let validCount = 0;
    let invalidCount = 0;
    
    domElements.bookmarkList.querySelectorAll('.bookmark-edit-input').forEach(input => {
        const isValid = validateUrlInput(input);
        if (isValid) {
            validCount++;
        } else {
            invalidCount++;
        }
    });
    
    if (invalidCount === 0) {
        showSuccess(`All ${validCount} URLs are valid!`);
    } else {
        showError(`${invalidCount} URLs are invalid. Please fix them before saving.`);
    }
}

// Apply pattern to selected bookmarks
async function applyPatternToSelected() {
    const findPattern = domElements.findPattern ? domElements.findPattern.value : '';
    const replacePattern = domElements.replacePattern ? domElements.replacePattern.value : '';
    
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
            return;
        }
        
        // Apply replacements to input fields
        replacements.forEach(replacement => {
            const input = document.querySelector(`.bookmark-edit-input[data-id="${replacement.id}"]`);
            if (input) {
                input.value = replacement.newUrl;
                
                // Trigger input event to update state
                const event = new Event('input', { bubbles: true });
                input.dispatchEvent(event);
            }
        });
        
        showSuccess(`Applied pattern to ${replacements.length} selected bookmarks`);
        
    } catch (error) {
        showError(`Failed to apply pattern: ${error.message}`);
    }
}

// Save all changes
async function saveAllChanges() {
    // Collect all valid changes
    const updates = [];
    editedUrls.forEach((edit, bookmarkId) => {
        if (edit.hasChanged && edit.isValid && edit.editedUrl !== '') {
            updates.push({
                id: bookmarkId,
                newUrl: edit.editedUrl
            });
        }
    });
    
    if (updates.length === 0) {
        showError('No valid changes to save');
        return;
    }
    
    if (!confirm(`Save ${updates.length} URL changes?`)) {
        return;
    }
    
    try {
        showLoading(`Saving ${updates.length} changes...`);
        
        // Apply updates
        const results = await manager.batchUpdateBookmarks(updates);
        
        // Show results
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;
        
        showSuccess(`Saved ${successful} changes successfully${failed > 0 ? `, ${failed} failed` : ''}`);
        
        // Show details
        if (domElements.results) {
            const summary = document.createElement('div');
            summary.className = 'success';
            summary.innerHTML = `
                <strong>Batch Save Results:</strong><br>
                ✅ Successful: ${successful}<br>
                ❌ Failed: ${failed}
            `;
            domElements.results.prepend(summary);
            
            // Show individual results
            if (failed > 0) {
                const failedList = document.createElement('div');
                failedList.className = 'error';
                failedList.style.marginTop = '10px';
                failedList.innerHTML = '<strong>Failed Updates:</strong><br>';
                
                results.filter(r => !r.success).forEach(result => {
                    const bookmark = currentBookmarks.find(b => b.id === result.id);
                    if (bookmark) {
                        failedList.innerHTML += `• ${bookmark.title}: ${result.error}<br>`;
                    }
                });
                
                domElements.results.prepend(failedList);
            }
        }
        
        // Clear patterns and edits
        if (domElements.findPattern) domElements.findPattern.value = '';
        if (domElements.replacePattern) domElements.replacePattern.value = '';
        clearAllEdits();
        
        // Refresh bookmarks
        await loadBookmarks();
        
    } catch (error) {
        showError(`Failed to save changes: ${error.message}`);
    }
}

// Update selected bookmark (single)
async function updateSelectedBookmark() {
    const bookmarkId = domElements.bookmarkSelect ? domElements.bookmarkSelect.value : '';
    const newUrl = domElements.newUrl ? domElements.newUrl.value : '';
    
    console.log(`Updating bookmark ID: ${bookmarkId} to URL: ${newUrl}`);
    
    if (!bookmarkId) {
        showError('Please select a bookmark');
        return;
    }
    
    if (!newUrl) {
        showError('Please enter a new URL');
        return;
    }
    
    if (!isValidUrl(newUrl)) {
        showError('Please enter a valid URL (e.g., https://example.com)');
        return;
    }
    
    try {
        showLoading(`Updating bookmark...`);
        const updated = await manager.updateBookmarkUrl(bookmarkId, newUrl);
        
        console.log(`Bookmark updated: ${updated.title}`);
        showSuccess(`Bookmark updated successfully!`);
        
        if (domElements.results) {
            const resultDiv = document.createElement('div');
            resultDiv.className = 'success';
            resultDiv.innerHTML = `
                <strong>✓ Updated: ${updated.title}</strong><br>
                <small>Old URL: ${domElements.selectedBookmarkUrl ? domElements.selectedBookmarkUrl.textContent : ''}</small><br>
                <small>New URL: ${newUrl}</small>
            `;
            domElements.results.prepend(resultDiv);
        }
        
        await loadBookmarks();
        if (domElements.newUrl) {
            domElements.newUrl.value = '';
        }
        
    } catch (error) {
        console.error('Update error:', error);
        showError(`Update failed: ${error.message}`);
    }
}

// Update bookmark by name
async function updateBookmarkByName() {
    const bookmarkName = domElements.bookmarkName ? domElements.bookmarkName.value : '';
    const newUrl = domElements.newUrl ? domElements.newUrl.value : '';
    const folderPath = domElements.folderPath ? domElements.folderPath.value : null;
    
    console.log(`Updating bookmark by name: "${bookmarkName}" to URL: ${newUrl} in folder: ${folderPath}`);
    
    if (!bookmarkName || !newUrl) {
        showError('Please enter both bookmark name and new URL');
        return;
    }
    
    if (!isValidUrl(newUrl)) {
        showError('Please enter a valid URL (e.g., https://example.com)');
        return;
    }
    
    try {
        showLoading(`Searching for "${bookmarkName}"...`);
        const updated = await manager.updateBookmarkUrlByName(bookmarkName, newUrl, folderPath);
        
        console.log(`Bookmark updated: ${updated.title}`);
        showSuccess(`Bookmark updated successfully!`);
        
        if (domElements.results) {
            const resultDiv = document.createElement('div');
            resultDiv.className = 'success';
            resultDiv.innerHTML = `
                <strong>✓ Updated: ${updated.title}</strong><br>
                <small>New URL: ${newUrl}</small>
            `;
            domElements.results.prepend(resultDiv);
        }
        
        await loadBookmarks();
        if (domElements.bookmarkName) domElements.bookmarkName.value = '';
        if (domElements.newUrl) domElements.newUrl.value = '';
        
    } catch (error) {
        console.error('Update by name error:', error);
        showError(`Update failed: ${error.message}`);
    }
}

// Export bookmarks
async function exportBookmarks() {
    const folderPath = domElements.folderPath ? domElements.folderPath.value : '';
    console.log(`Exporting bookmarks from: "${folderPath}"`);
    
    if (!folderPath) {
        showError('Please select or enter a folder path');
        return;
    }
    
    try {
        showLoading(`Exporting bookmarks from "${folderPath}"...`);
        const bookmarks = await manager.exportFolderToJSON(folderPath);
        
        console.log(`Exported ${bookmarks.length} bookmarks`);
        
        displayBookmarks(bookmarks);
        showSuccess(`Exported ${bookmarks.length} bookmarks successfully!`);
        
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
    const folderPath = domElements.folderPath ? domElements.folderPath.value : '';
    console.log(`Previewing bookmarks from: "${folderPath}"`);
    
    if (!folderPath) {
        showError('Please select or enter a folder path');
        return;
    }
    
    try {
        showLoading(`Loading bookmarks from "${folderPath}"...`);
        const bookmarks = await manager.getBookmarksByFolder(folderPath);
        
        console.log(`Found ${bookmarks.length} bookmarks for preview`);
        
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

// Display bookmarks
function displayBookmarks(bookmarks) {
    if (!domElements.results) return;
    
    domElements.results.innerHTML = '';
    
    if (bookmarks.length === 0) {
        domElements.results.innerHTML = '<div class="loading">No bookmarks found in this folder</div>';
        return;
    }
    
    const header = document.createElement('div');
    header.className = 'success';
    header.style.marginBottom = '10px';
    header.innerHTML = `<strong>Found ${bookmarks.length} bookmarks:</strong>`;
    domElements.results.appendChild(header);
    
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
        domElements.results.appendChild(itemDiv);
    });
}

// Show selected bookmark info
function showSelectedBookmarkInfo(bookmark) {
    if (domElements.selectedBookmarkInfo) {
        domElements.selectedBookmarkInfo.style.display = 'block';
    }
    if (domElements.selectedBookmarkName) {
        domElements.selectedBookmarkName.textContent = bookmark.title;
    }
    if (domElements.selectedBookmarkUrl) {
        domElements.selectedBookmarkUrl.textContent = bookmark.url;
    }
}

// Hide selected bookmark info
function hideSelectedBookmarkInfo() {
    if (domElements.selectedBookmarkInfo) {
        domElements.selectedBookmarkInfo.style.display = 'none';
    }
}

// Clear results
function clearResults() {
    console.log('Clearing results...');
    if (domElements.results) {
        domElements.results.innerHTML = '<div class="loading">Results cleared...</div>';
    }
}

// Save results to file
function saveResults() {
    if (currentBookmarks.length === 0) {
        showError('No bookmarks to save');
        return;
    }
    
    const folderPath = domElements.folderPath ? domElements.folderPath.value : 'bookmarks';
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

// Helper functions
function showLoading(message) {
    if (domElements.results) {
        domElements.results.innerHTML = `<div class="loading">${message}</div>`;
    }
}

function showSuccess(message) {
    if (domElements.results) {
        const successDiv = document.createElement('div');
        successDiv.className = 'success';
        successDiv.textContent = message;
        domElements.results.prepend(successDiv);
    }
}

function showError(message) {
    if (domElements.results) {
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error';
        errorDiv.textContent = message;
        domElements.results.prepend(errorDiv);
    }
}

function showInfo(message) {
    if (domElements.results) {
        const infoDiv = document.createElement('div');
        infoDiv.className = 'success';
        infoDiv.style.background = '#e6f3ff';
        infoDiv.style.color = '#0066cc';
        infoDiv.textContent = message;
        domElements.results.prepend(infoDiv);
    }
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

// Fallback folder loading
function loadFallbackFolders() {
    console.log('Loading fallback folders...');
    if (!domElements.folderTree) return;
    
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

console.log('Popup script loaded successfully');