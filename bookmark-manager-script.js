/**
 * Bookmark Manager Script
 * Handles all UI interactions and DOM manipulation
 */

// Global variables
let manager = null;
let currentBookmarks = [];
let selectedFolder = null;
let folderElements = new Map();
let selectedBookmarks = new Set();
let editedUrls = new Map();
let editMode = false;
let isLoadingBookmarks = false;
let lastSelectedFolderId = null;
let lastExpandedFolderIds = new Set();


// DOM element references
let domElements = {};

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Clipboard reads require a user gesture (e.g., a button click).
// This helper keeps the failure mode consistent and readable.
async function readClipboardTextSafe() {
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
    throw new Error('Clipboard API not available in this context');
  }
  const text = await navigator.clipboard.readText();
  return String(text ?? '');
}

/**
 * Title format assumed: "<part0> | <part1 ...>"
 * - split on "|", take 2nd element (index 1)
 * - split that on spaces, take the LAST token
 * - build query from: "<part0> <lastTokenOfPart1>"
 * - urlencoded and embedded into:
 *   https://1lib.sk/s/${url}/?languages=english
 */

// Sometime around the end of march 2026 1lib.sk stopped working
// So switched to z-lib.sk
// On 2026-04-21 1300 PDT z-lib.sk stopped working switching to z-lib.fm
// On 2026 04-24 1500 PDT z-lib.fm stopped working and now z-lib.sk is working
function buildHrefFromTitle(title) {
  const raw = String(title ?? '');
  const parts = raw.split('|').map(s => s.trim()).filter(Boolean);

  if (parts.length < 2) return null;

  const part0 = parts[0];
  const part1 = parts[1];

  const words = part1.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const lastWord = words[words.length - 1];

  const query = encodeURIComponent(`${part0} ${lastWord}`);
  const lang = encodeURIComponent(`languages[0]=english`);
  return `https://z-lib.sk/s/${query}/?${lang}`;
}

/**
 * Initialize the extension when the page loads
 */
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Bookmark Manager loaded, initializing...');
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

/**
 * Initialize all DOM element references with null checks
 */
function initializeDOMElements() {
    const elementIds = [
        'closeBtn',
        'folderTree',
        'refreshFoldersBtn',
        'folderPath',
        'selectedFolderPath',
        'bookmarkCount',
        'bookmarkSelect',
        'selectedBookmarkInfo',
        'selectedBookmarkName',
        'selectedBookmarkUrl',
        'newUrl',
        'updateSelectedBtn',
        'bookmarkName',
        'updateByNameBtn',
        'editModeToggle',
        'editModeControls',
        'editModeOff',
        'selectAllBookmarks',
        'selectedBookmarksCount',
        'changedCount',
        'errorCount',
        'bookmarkList',
        'clearAllEditsBtn',
        'validateAllUrlsBtn',
        'findPattern',
        'replacePattern',
        'applyPatternBtn',
        'saveAllSection',
        'saveSummary',
        'totalChangesCount',
        'saveChangesCount',
        'saveAllChangesBtn',
        'results',
        'clearResultsBtn',
        'saveResultsBtn',
        'exportBtn',
        'previewBtn'
    ];

    // Initialize all DOM references
    elementIds.forEach(id => {
        domElements[id] = document.getElementById(id);
    });
}

/**
 * Initialize UI components
 */
async function initializeUI() {
    await loadFolderTree();
    setupEventListeners();
}

/**
 * Set up all event listeners with null checks
 */
function setupEventListeners() {
    console.log('Setting up event listeners...');

    // Close button
    if (domElements.closeBtn) {
        domElements.closeBtn.addEventListener('click', () => {
            window.close();
        });
    }

    // Folder selection
    if (domElements.refreshFoldersBtn) {
        domElements.refreshFoldersBtn.addEventListener('click', refreshFolders);
    }

    if (domElements.folderPath) {
        domElements.folderPath.addEventListener('input', () => {
            // Only load bookmarks if we're not currently loading
            if (!isLoadingBookmarks) {
                loadBookmarks();
            }
        });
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

    document.addEventListener('click', async (e) => {
      const link = e.target.closest('.zlib-search-link');
      if (link) {
        e.preventDefault();
        const url = link.dataset.href || link.getAttribute('href');

        if (url) {
          chrome.tabs.create({
            url: url,
            active: false  // Opens in background—focus stays on current tab
          });
        }
      }
    });

    console.log('Event listeners set up');
}

/**
 * Load and display the folder tree
 */
async function loadFolderTree() {
    try {
        const folderTree = await manager.getFolderTree();
        renderFolderTree(folderTree);
        showMessage('Folder tree loaded successfully');
    } catch (error) {
        console.error('Failed to load folder tree:', error);
        showError(`Failed to load folders: ${error.message}`);
    }
}

/**
 * Render the folder tree in the UI
 */
function renderFolderTree(folders, container = null) {
    const targetContainer = container || domElements.folderTree;
    if (!targetContainer) return;

    targetContainer.innerHTML = '';

    if (!folders || folders.length === 0) {
        targetContainer.innerHTML = '<div class="loading">No folders found</div>';
        return;
    }

    folders.forEach(folder => {
        const folderElement = createFolderElement(folder);
        targetContainer.appendChild(folderElement);

        folderElements.set(folder.id, {
            element: folderElement,
            folder: folder
        });
    });
}

/**
 * Create a folder element for the tree view
 */
function createFolderElement(folder) {
    const div = document.createElement('div');
    div.className = 'folder-item';

    div.setAttribute('data-level', folder.level);

    div.dataset.folderId = folder.id;
    div.dataset.folderPath = folder.path;

    const isSelected = selectedFolder === folder.id;
    div.style.backgroundColor = isSelected ? '#e3f2fd' : 'transparent';

    // Ensure children is a number (not an array)
    const bookmarkCount = typeof folder.children === 'number' ? folder.children :
                         (Array.isArray(folder.children) ? folder.children.length : 0);

    div.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between;">
            <div>
                <span style="margin-right: 8px;">${folder.hasChildren ? '📁' : '📂'}</span>
                <strong>${folder.title}</strong>
                <span style="margin-left: 8px; color: #666; font-size: 12px;">
                    (${bookmarkCount} bookmarks)
                </span>
            </div>
            ${folder.hasChildren ?
                `<button class="toggle-btn" style="background: none; border: none; cursor: pointer; font-size: 12px;">
                    ${folder.isExpanded ? '▼' : '▶'}
                </button>` : ''
            }
        </div>
    `;

    div.addEventListener('click', async (e) => {
        if (e.target.classList.contains('toggle-btn')) {
            e.stopPropagation();
            toggleFolder(folder.id);
        } else {
            selectFolder(folder.id);
        }
    });

    return div;
}

/**
 * Toggle folder expansion
 */
async function toggleFolder(folderId) {
    const folderData = folderElements.get(folderId);
    if (!folderData || !folderData.folder.hasChildren) return;

    folderData.folder.isExpanded = !folderData.folder.isExpanded;

    const toggleBtn = folderData.element.querySelector('.toggle-btn');
    if (toggleBtn) {
        toggleBtn.textContent = folderData.folder.isExpanded ? '▼' : '▶';
    }

    if (folderData.folder.isExpanded) {
        const childFolders = manager.getChildFolders(folderId);
        if (childFolders.length > 0) {
            const childrenContainer = document.createElement('div');
            childrenContainer.className = 'folder-children';
            folderData.element.appendChild(childrenContainer);

            childFolders.forEach(childFolder => {
                const childElement = createFolderElement(childFolder);
                childrenContainer.appendChild(childElement);

                folderElements.set(childFolder.id, {
                    element: childElement,
                    folder: childFolder,
                    parent: folderData
                });
            });
        }
        lastExpandedFolderIds.add(folderId);
    } else {
        const childrenContainer = folderData.element.querySelector('.folder-children');
        if (childrenContainer) {
            childrenContainer.remove();
        }

        lastExpandedFolderIds.delete(folderId);
    }
}

/**
 * Select a folder and load its bookmarks
 */
async function selectFolder(folderId) {
    try {
        // Prevent multiple simultaneous loads
        if (isLoadingBookmarks) return;

        // Update UI to highlight selected folder
        folderElements.forEach((data, id) => {
            if (data.element) {
                data.element.style.backgroundColor = id === folderId ? '#e3f2fd' : 'transparent';
            }
        });

        lastSelectedFolderId = folderId;
        selectedFolder = folderId;
        const folderData = folderElements.get(folderId);

        if (folderData && domElements.selectedFolderPath) {
            domElements.selectedFolderPath.textContent = folderData.folder.path;
            await loadBookmarks();
        }

        showMessage(`Selected folder: ${folderData.folder.title}`);
    } catch (error) {
        console.error('Failed to select folder:', error);
        showError(`Failed to select folder: ${error.message}`);
    }
}

/**
 * Load bookmarks for the currently selected folder
 */
async function loadBookmarks() {
    try {
        // Prevent multiple simultaneous loads
        if (isLoadingBookmarks) return;

        isLoadingBookmarks = true;

        let folderPath = '';

        if (selectedFolder) {
            const folderData = folderElements.get(selectedFolder);
            if (folderData) {
                folderPath = folderData.folder.path;
            }
        } else if (domElements.folderPath && domElements.folderPath.value.trim()) {
            folderPath = domElements.folderPath.value.trim();
        } else {
            showMessage('Please select or enter a folder path');
            isLoadingBookmarks = false;
            return;
        }

        if (!folderPath) {
            isLoadingBookmarks = false;
            return;
        }

        showMessage(`Loading bookmarks from: ${folderPath}...`);

        currentBookmarks = await manager.getBookmarksByFolder(folderPath);

        // Update UI with bookmark count
        if (domElements.bookmarkCount) {
            domElements.bookmarkCount.textContent = `${currentBookmarks.length} bookmarks`;
        }

        // Update UI components
        updateBookmarkSelect(currentBookmarks);

        // Only update bookmark list if edit mode is enabled
        if (editMode) {
            updateBookmarkList(currentBookmarks);
        }

        showMessage(`Loaded ${currentBookmarks.length} bookmarks from "${folderPath}"`);
    } catch (error) {
        console.error('Failed to load bookmarks:', error);
        showError(`Failed to load bookmarks: ${error.message}`);
    } finally {
        isLoadingBookmarks = false;
    }
}

/**
 * Update the bookmark select dropdown
 */
function updateBookmarkSelect(bookmarks) {
    if (!domElements.bookmarkSelect) return;

    domElements.bookmarkSelect.innerHTML = '<option value="">Select a bookmark...</option>';

    bookmarks.forEach(bookmark => {
        const option = document.createElement('option');
        option.value = bookmark.id;
        option.textContent = bookmark.title;
        option.title = bookmark.url;
        domElements.bookmarkSelect.appendChild(option);
    });
}

/**
 * Update the bookmark list for batch editing - ONLY when edit mode is enabled
 */
function updateBookmarkList(bookmarks) {
    // Only update if edit mode is enabled and we have the bookmark list element
    if (!editMode || !domElements.bookmarkList) return;

    domElements.bookmarkList.innerHTML = '';

    if (!bookmarks || bookmarks.length === 0) {
        domElements.bookmarkList.innerHTML = '<div class="loading">No bookmarks found in this folder</div>';
        return;
    }

    bookmarks.forEach(bookmark => {
        const bookmarkItem = document.createElement('div');
        bookmarkItem.className = 'bookmark-item';
        bookmarkItem.dataset.bookmarkId = bookmark.id;

        const isEdited = editedUrls.has(bookmark.id);
        const editedUrl = isEdited ? editedUrls.get(bookmark.id) : null;
        const safeTitle = escapeHtml(bookmark.title);
        const libHref = buildHrefFromTitle(bookmark.title);
        let titleHtml;
        if (libHref) {
        titleHtml = `
            <a
            class="zlib-search-link"
            href="${escapeHtml(libHref)}"
            style="font-size:14px;font-weight:700;color:inherit;text-decoration:underline;cursor:pointer;"
            title="${escapeHtml(libHref)}"
            data-href="${escapeHtml(libHref)}"
            >${safeTitle}</a>
        `;
        } else {
        titleHtml = `<strong style="font-size:14px;">${safeTitle}</strong>`;
        }


        bookmarkItem.innerHTML = `
            <div style="display: flex; align-items: flex-start; gap: 10px;">
                <div style="flex-shrink: 0;">
                    <input type="checkbox" class="bookmark-checkbox" id="bm_${bookmark.id}">
                </div>
                <div style="flex-grow: 1;">
                    <div style="display: flex; align-items: center; margin-bottom: 5px;">
                        <strong style="font-size: 14px;">${titleHtml}</strong>
                        ${isEdited ?
                            '<span style="margin-left: 8px; background: #4caf50; color: white; padding: 2px 6px; border-radius: 3px; font-size: 11px;">EDITED</span>' : ''
                        }
                    </div>
                    <div style="display: flex; gap: 10px; align-items: center;">
                        <div style="flex: 1;">
                            <div style="font-size: 12px; color: #666; margin-bottom: 4px;">Current URL:</div>
                                <a class="current-url-link"
                                    href="${escapeHtml(bookmark.url)}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="${escapeHtml(bookmark.url)}"
                                    style="display:block; width: 100%; padding: 6px; background: #f0f0f0; border: 1px solid #ddd; border-radius: 3px; font-size: 12px; color: #0b5ed7; text-decoration: underline; word-break: break-all;"
                                >${escapeHtml(bookmark.url)}</a>


                        </div>
                        <div style="flex: 1;">
                            <div style="font-size: 12px; color: #666; margin-bottom: 4px;">New URL:</div>
                            <div class="new-url-wrapper" style="display:flex; gap: 8px; align-items: center;">
                              <input type="text" class="new-url-input"
                                     value="${isEdited ? editedUrl : bookmark.url}"
                                     placeholder="Enter new URL..."
                                     style="width: 100%; padding: 6px; border: 1px solid ${isEdited ? '#4caf50' : '#ccc'}; border-radius: 3px; font-size: 12px;">
                              <button type="button" class="paste-url-btn"
                                      title="Paste from clipboard"
                                      style="flex: 0 0 auto; padding: 6px 10px; border: 1px solid #ccc; border-radius: 3px; background: #fff; cursor: pointer; font-size: 12px;">
                                📋 Paste
                              </button>
                            </div>

                        </div>
                    </div>
                    ${isEdited ?
                        `<div style="margin-top: 5px; font-size: 11px; color: #4caf50;">
                            <strong>Will change to:</strong> ${editedUrl}
                        </div>` : ''
                    }
                </div>
            </div>
        `;

        const checkbox = bookmarkItem.querySelector('.bookmark-checkbox');
        const newUrlInput = bookmarkItem.querySelector('.new-url-input');
        const pasteBtn = bookmarkItem.querySelector('.paste-url-btn');

        checkbox.addEventListener('change', function() {
            if (this.checked) {
                selectedBookmarks.add(bookmark.id);
            } else {
                selectedBookmarks.delete(bookmark.id);
            }
            updateSelectionCount();
        });

        newUrlInput.addEventListener('input', function() {
            const newUrl = this.value.trim();
            if (newUrl && newUrl !== bookmark.url) {
                editedUrls.set(bookmark.id, newUrl);
                bookmarkItem.style.borderColor = '#4caf50';
                bookmarkItem.style.backgroundColor = '#f0fff4';
            } else {
                editedUrls.delete(bookmark.id);
                bookmarkItem.style.borderColor = '#e0e0e0';
                bookmarkItem.style.backgroundColor = '#f9f9f9';
            }
            updateChangedCount();
        });

        if (pasteBtn) {
            pasteBtn.addEventListener('click', async () => {
                try {
                    const text = (await readClipboardTextSafe()).trim();
                    if (!text) {
                        showError('Clipboard is empty');
                        return;
                    }
                    newUrlInput.value = text;
                    // Reuse existing logic by dispatching input.
                    newUrlInput.dispatchEvent(new Event('input', { bubbles: true }));
                    showMessage('Pasted URL from clipboard', 'success');
                } catch (err) {
                    console.warn('Paste from clipboard failed:', err);
                    showError(`Paste failed: ${err?.message || err}`);
                }
            });
        }

        if (selectedBookmarks.has(bookmark.id)) {
            checkbox.checked = true;
        }

        domElements.bookmarkList.appendChild(bookmarkItem);
    });

    updateSelectionCount();
    updateChangedCount();
}

/**
 * Update the selected bookmarks count display
 */
function updateSelectionCount() {
    if (!domElements.selectedBookmarksCount) return;

    domElements.selectedBookmarksCount.textContent = selectedBookmarks.size;

    if (domElements.selectAllBookmarks) {
        const allBookmarks = currentBookmarks.map(b => b.id);
        const allSelected = allBookmarks.every(id => selectedBookmarks.has(id));
        domElements.selectAllBookmarks.checked = allSelected;
    }
}

/**
 * Update the changed URLs count display
 */
function updateChangedCount() {
    if (!domElements.changedCount || !domElements.totalChangesCount || !domElements.saveChangesCount) return;

    const changedCount = editedUrls.size;
    domElements.changedCount.textContent = `Changed: ${changedCount}`;
    domElements.totalChangesCount.textContent = changedCount;
    domElements.saveChangesCount.textContent = changedCount;

    if (domElements.saveAllSection) {
        domElements.saveAllSection.style.display = changedCount > 0 ? 'block' : 'none';
    }

    if (domElements.saveAllChangesBtn) {
        domElements.saveAllChangesBtn.disabled = changedCount === 0;
    }
}

/**
 * Show selected bookmark information
 */
function showSelectedBookmarkInfo(bookmark) {
    if (!domElements.selectedBookmarkInfo ||
        !domElements.selectedBookmarkName ||
        !domElements.selectedBookmarkUrl) return;

    domElements.selectedBookmarkName.textContent = bookmark.title;
    domElements.selectedBookmarkUrl.textContent = bookmark.url;
    domElements.selectedBookmarkInfo.style.display = 'block';
}

/**
 * Hide selected bookmark information
 */
function hideSelectedBookmarkInfo() {
    if (domElements.selectedBookmarkInfo) {
        domElements.selectedBookmarkInfo.style.display = 'none';
    }
}

/**
 * Refresh the folder tree
 */
async function refreshFolders() {
    try {
        showMessage('Refreshing folder tree...');

        const savedFolderId = lastSelectedFolderId;
        const savedExpandedIds = new Set(lastExpandedFolderIds);
        await loadFolderTree();

        for (const folderId of savedExpandedIds) {
            if (folderElements.has(folderId)) {
                await toggleFolder(folderId);
            }
        }

        if (savedFolderId && folderElements.has(savedFolderId)) {
            await selectFolder(savedFolderId);
        }

        showMessage('Folder tree refreshed');
    } catch (error) {
        console.error('Failed to refresh folders:', error);
        showError(`Failed to refresh folders: ${error.message}`);
    }
}

/**
 * Export bookmarks to JSON file
 */
async function exportBookmarks() {
    try {
        if (!selectedFolder && (!domElements.folderPath || !domElements.folderPath.value.trim())) {
            showError('Please select or enter a folder path first');
            return;
        }

        let folderPath = '';
        if (selectedFolder) {
            const folderData = folderElements.get(selectedFolder);
            if (folderData) {
                folderPath = folderData.folder.path;
            }
        } else {
            folderPath = domElements.folderPath.value.trim();
        }

        showMessage(`Exporting bookmarks from: ${folderPath}...`);

        const bookmarks = await manager.exportFolderToJSON(folderPath);

        const folderName = folderPath.split('/').pop() || 'bookmarks';
        const filename = `${folderName.replace(/[^a-z0-9]/gi, '_')}_export_${Date.now()}.json`;

        manager.saveToFile(bookmarks, filename);

        showMessage(`Exported ${bookmarks.length} bookmarks to ${filename}`, 'success');
    } catch (error) {
        console.error('Failed to export bookmarks:', error);
        showError(`Failed to export: ${error.message}`);
    }
}

/**
 * Preview bookmarks without exporting
 */
async function previewBookmarks() {
    try {
        if (!selectedFolder && (!domElements.folderPath || !domElements.folderPath.value.trim())) {
            showError('Please select or enter a folder path first');
            return;
        }

        let folderPath = '';
        if (selectedFolder) {
            const folderData = folderElements.get(selectedFolder);
            if (folderData) {
                folderPath = folderData.folder.path;
            }
        } else {
            folderPath = domElements.folderPath.value.trim();
        }

        showMessage(`Previewing bookmarks from: ${folderPath}...`);

        const bookmarks = await manager.exportFolderToJSON(folderPath);

        if (domElements.results) {
            domElements.results.innerHTML = '';
        }

        const previewDiv = document.createElement('div');
        previewDiv.innerHTML = `
            <h3 style="color: #333; margin-bottom: 15px;">📋 Preview: ${folderPath}</h3>
            <div style="background: #f8f9fa; padding: 15px; border-radius: 6px; max-height: 300px; overflow-y: auto;">
                ${bookmarks.map((bm, index) => `
                    <div style="margin-bottom: 10px; padding: 10px; background: white; border-radius: 4px; border-left: 4px solid #007bff;">
                        <strong>${index + 1}. ${bm.name}</strong>
                        <div style="font-size: 12px; color: #666; margin-top: 4px;">${bm.url}</div>
                        <div style="font-size: 11px; color: #999; margin-top: 2px;">Path: ${bm.path}</div>
                    </div>
                `).join('')}
            </div>
        `;

        if (domElements.results) {
            domElements.results.appendChild(previewDiv);
        }

        showMessage(`Previewing ${bookmarks.length} bookmarks`, 'success');
    } catch (error) {
        console.error('Failed to preview bookmarks:', error);
        showError(`Failed to preview: ${error.message}`);
    }
}

/**
 * Update a single selected bookmark
 */
async function updateSelectedBookmark() {
    try {
        const bookmarkId = domElements.bookmarkSelect ? domElements.bookmarkSelect.value : null;
        const newUrl = domElements.newUrl ? domElements.newUrl.value.trim() : '';

        if (!bookmarkId) {
            showError('Please select a bookmark first');
            return;
        }

        if (!newUrl) {
            showError('Please enter a new URL');
            return;
        }

        const bookmark = manager.findBookmarkById(bookmarkId);
        if (!bookmark) {
            showError('Bookmark not found');
            return;
        }

        if (newUrl === bookmark.url) {
            showError('New URL is the same as current URL');
            return;
        }

        showMessage(`Updating "${bookmark.title}"...`);

        const updated = await manager.updateBookmarkUrl(bookmarkId, newUrl);

        if (domElements.selectedBookmarkUrl) {
            domElements.selectedBookmarkUrl.textContent = newUrl;
        }

        showMessage(`Updated "${bookmark.title}" to: ${newUrl}`, 'success');

        // Reload bookmarks to show updated URL
        await loadBookmarks();
    } catch (error) {
        console.error('Failed to update bookmark:', error);
        showError(`Failed to update: ${error.message}`);
    }
}

/**
 * Update a bookmark by name
 */
async function updateBookmarkByName() {
    try {
        const bookmarkName = domElements.bookmarkName ? domElements.bookmarkName.value.trim() : '';
        const newUrl = domElements.newUrl ? domElements.newUrl.value.trim() : '';

        if (!bookmarkName) {
            showError('Please enter a bookmark name');
            return;
        }

        if (!newUrl) {
            showError('Please enter a new URL');
            return;
        }

        let folderPath = '';
        if (selectedFolder) {
            const folderData = folderElements.get(selectedFolder);
            if (folderData) {
                folderPath = folderData.folder.path;
            }
        }

        showMessage(`Searching for "${bookmarkName}"...`);

        const updated = await manager.updateBookmarkUrlByName(bookmarkName, newUrl, folderPath);

        showMessage(`Updated "${bookmarkName}" to: ${newUrl}`, 'success');

        // Reload bookmarks
        await loadBookmarks();
    } catch (error) {
        console.error('Failed to update bookmark:', error);
        showError(`Failed to update: ${error.message}`);
    }
}

/**
 * Toggle batch edit mode
 */
function toggleEditMode() {
    editMode = domElements.editModeToggle ? domElements.editModeToggle.checked : false;

    if (domElements.editModeControls && domElements.editModeOff) {
        if (editMode) {
            domElements.editModeControls.style.display = 'block';
            domElements.editModeOff.style.display = 'none';
            showMessage('Edit mode enabled. You can now edit multiple URLs.');

            // Load bookmark list when edit mode is turned ON
            if (currentBookmarks.length > 0) {
                updateBookmarkList(currentBookmarks);
            } else if (selectedFolder) {
                // If we have a selected folder but no bookmarks loaded, load them
                loadBookmarks();
            }
        } else {
            domElements.editModeControls.style.display = 'none';
            domElements.editModeOff.style.display = 'block';
            showMessage('Edit mode disabled.');
        }
    }
}

/**
 * Select/deselect all bookmarks
 */
function toggleSelectAllBookmarks() {
    if (!domElements.selectAllBookmarks) return;

    const isChecked = domElements.selectAllBookmarks.checked;

    if (isChecked) {
        currentBookmarks.forEach(bookmark => {
            selectedBookmarks.add(bookmark.id);
        });
    } else {
        selectedBookmarks.clear();
    }

    document.querySelectorAll('.bookmark-checkbox').forEach(checkbox => {
        checkbox.checked = isChecked;
    });

    updateSelectionCount();
}

/**
 * Clear all edits and selections
 */
function clearAllEdits() {
    editedUrls.clear();
    selectedBookmarks.clear();

    document.querySelectorAll('.bookmark-checkbox').forEach(checkbox => {
        checkbox.checked = false;
    });

    document.querySelectorAll('.new-url-input').forEach(input => {
        const bookmarkId = input.closest('.bookmark-item').dataset.bookmarkId;
        const bookmark = currentBookmarks.find(b => b.id === bookmarkId);
        if (bookmark) {
            input.value = bookmark.url;
            input.style.borderColor = '#ccc';

            const item = input.closest('.bookmark-item');
            item.style.borderColor = '#e0e0e0';
            item.style.backgroundColor = '#f9f9f9';
        }
    });

    updateSelectionCount();
    updateChangedCount();
    showMessage('Cleared all edits');
}

/**
 * Validate all edited URLs
 */
function validateAllUrls() {
    let validCount = 0;
    let invalidCount = 0;

    editedUrls.forEach((url, bookmarkId) => {
        try {
            new URL(url);
            validCount++;

            const item = document.querySelector(`.bookmark-item[data-bookmark-id="${bookmarkId}"]`);
            if (item) {
                const input = item.querySelector('.new-url-input');
                if (input) {
                    input.style.borderColor = '#4caf50';
                }
            }
        } catch (error) {
            invalidCount++;

            const item = document.querySelector(`.bookmark-item[data-bookmark-id="${bookmarkId}"]`);
            if (item) {
                const input = item.querySelector('.new-url-input');
                if (input) {
                    input.style.borderColor = '#f44336';
                }
                item.style.borderColor = '#f44336';
            }
        }
    });

    if (domElements.errorCount) {
        domElements.errorCount.textContent = `Errors: ${invalidCount}`;
    }

    showMessage(`URL validation: ${validCount} valid, ${invalidCount} invalid`,
                invalidCount > 0 ? 'error' : 'success');
}

/**
 * Apply find/replace pattern to selected bookmarks
 */
function applyPatternToSelected() {
    try {
        const findPattern = domElements.findPattern ? domElements.findPattern.value.trim() : '';
        const replacePattern = domElements.replacePattern ? domElements.replacePattern.value.trim() : '';

        if (!findPattern) {
            showError('Please enter a find pattern');
            return;
        }

        if (selectedBookmarks.size === 0) {
            showError('Please select bookmarks to apply pattern to');
            return;
        }

        const selectedBookmarksArray = currentBookmarks.filter(b => selectedBookmarks.has(b.id));

        const replacements = manager.generateUrlReplacements(selectedBookmarksArray, findPattern, replacePattern);

        replacements.forEach(replacement => {
            editedUrls.set(replacement.id, replacement.newUrl);
        });

        updateBookmarkList(currentBookmarks);

        showMessage(`Applied pattern to ${replacements.length} bookmarks`, 'success');

        if (domElements.findPattern) domElements.findPattern.value = '';
        if (domElements.replacePattern) domElements.replacePattern.value = '';
    } catch (error) {
        console.error('Failed to apply pattern:', error);
        showError(`Failed to apply pattern: ${error.message}`);
    }
}

/**
 * Save all edited bookmarks
 */
async function saveAllChanges() {
    try {
        if (editedUrls.size === 0) {
            showError('No changes to save');
            return;
        }

        if (!confirm(`Are you sure you want to update ${editedUrls.size} bookmark(s)?`)) {
            return;
        }

        showMessage(`Saving ${editedUrls.size} changes...`);

        const updates = Array.from(editedUrls.entries()).map(([id, newUrl]) => ({
            id,
            newUrl
        }));

        const results = await manager.batchUpdateBookmarks(updates);

        const successful = results.filter(r => r.success);
        const failed = results.filter(r => !r.success);

        editedUrls.clear();
        selectedBookmarks.clear();

        updateBookmarkList(currentBookmarks);
        updateSelectionCount();
        updateChangedCount();

        const resultsDiv = document.createElement('div');
        resultsDiv.innerHTML = `
            <h3 style="color: #333; margin-bottom: 15px;">💾 Save Results</h3>
            <div style="background: #f8f9fa; padding: 15px; border-radius: 6px;">
                <div style="color: #28a745; margin-bottom: 10px;">
                    ✅ Successfully updated: ${successful.length} bookmark(s)
                </div>
                ${failed.length > 0 ? `
                    <div style="color: #dc3545; margin-bottom: 10px;">
                    ❌ Failed: ${failed.length} bookmark(s)
                    </div>
                    <div style="max-height: 200px; overflow-y: auto; font-size: 12px;">
                        ${failed.map(f => `<div style="color: #dc3545; margin-bottom: 5px;">• ${f.error}</div>`).join('')}
                    </div>
                ` : ''}
            </div>
        `;

        if (domElements.results) {
            domElements.results.innerHTML = '';
            domElements.results.appendChild(resultsDiv);
        }

        showMessage(`Saved ${successful.length} bookmark(s)${failed.length > 0 ? `, ${failed.length} failed` : ''}`,
                    failed.length > 0 ? 'warning' : 'success');
    } catch (error) {
        console.error('Failed to save changes:', error);
        showError(`Failed to save: ${error.message}`);
    }
}

/**
 * Clear the results section
 */
function clearResults() {
    if (domElements.results) {
        domElements.results.innerHTML = '<div class="loading">Results will appear here...</div>';
    }
}

/**
 * Save results to a text file
 */
function saveResults() {
    if (!domElements.results) return;

    const content = domElements.results.textContent || domElements.results.innerText;
    if (!content.trim()) {
        showError('No results to save');
        return;
    }

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookmark_manager_results_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showMessage('Results saved to file', 'success');
}

/**
 * Show a message in the results area
 */
function showMessage(message, type = 'info') {
    console.log(`[${type.toUpperCase()}] ${message}`);

    if (!domElements.results) return;

    const messageDiv = document.createElement('div');
    messageDiv.className = 'message';
    messageDiv.style.padding = '10px 15px';
    messageDiv.style.marginBottom = '10px';
    messageDiv.style.borderRadius = '4px';
    messageDiv.style.fontSize = '14px';

    switch(type) {
        case 'success':
            messageDiv.style.backgroundColor = '#d4edda';
            messageDiv.style.color = '#155724';
            messageDiv.style.border = '1px solid #c3e6cb';
            break;
        case 'error':
            messageDiv.style.backgroundColor = '#f8d7da';
            messageDiv.style.color = '#721c24';
            messageDiv.style.border = '1px solid #f5c6cb';
            break;
        case 'warning':
            messageDiv.style.backgroundColor = '#fff3cd';
            messageDiv.style.color = '#856404';
            messageDiv.style.border = '1px solid #ffeaa7';
            break;
        default:
            messageDiv.style.backgroundColor = '#d1ecf1';
            messageDiv.style.color = '#0c5460';
            messageDiv.style.border = '1px solid #bee5eb';
    }

    const now = new Date();
    const timestamp = now.toLocaleTimeString();
    messageDiv.innerHTML = `<strong>[${timestamp}]</strong> ${message}`;

    domElements.results.insertBefore(messageDiv, domElements.results.firstChild);

    domElements.results.scrollTop = 0;
}

/**
 * Show an error message
 */
function showError(message) {
    showMessage(message, 'error');
}

console.log('Bookmark Manager script loaded successfully');
