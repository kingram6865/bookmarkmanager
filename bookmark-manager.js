/**
 * Chrome Bookmark Manager
 * Handles all bookmark operations including reading, updating, and managing bookmarks
 */
class ChromeBookmarkManager {
  constructor() {
    this.bookmarks = [];
    this.allFolders = [];
    this.folderTree = [];
    console.log('Bookmark Manager initialized');
  }

  /**
   * Load all bookmarks from Chrome storage
   * @returns {Promise<Array>} Array of all bookmarks
   */
  async loadBookmarks() {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.getTree((bookmarkTreeNodes) => {
        if (chrome.runtime.lastError) {
          reject(new Error(`Failed to load bookmarks: ${chrome.runtime.lastError.message}`));
          return;
        }
        this.bookmarks = this.flattenBookmarks(bookmarkTreeNodes);
        console.log(`Loaded ${this.bookmarks.length} bookmarks`);
        resolve(this.bookmarks);
      });
    });
  }

  /**
   * Convert nested bookmark tree structure into a flat array
   * @param {Array} bookmarkTreeNodes - Nested bookmark tree from Chrome API
   * @param {string} path - Current folder path for recursion
   * @returns {Array} Flat array of bookmarks
   */
  flattenBookmarks(bookmarkTreeNodes, path = '') {
    let flatList = [];
    
    bookmarkTreeNodes.forEach((node) => {
      // Skip the root node which has no title
      if (!node.title && !node.url) {
        // This is the root node, process its children
        if (node.children) {
          flatList = flatList.concat(this.flattenBookmarks(node.children, ''));
        }
        return;
      }
      
      const currentPath = path ? `${path}/${node.title}` : node.title;
      
      if (node.url) {
        // It's a bookmark (not a folder)
        flatList.push({
          id: node.id,
          title: node.title,
          url: node.url,
          path: currentPath,
          dateAdded: node.dateAdded,
          dateGroupModified: node.dateGroupModified
        });
      }
      
      // Recursively process children (subfolders and bookmarks)
      if (node.children) {
        flatList = flatList.concat(this.flattenBookmarks(node.children, currentPath));
      }
    });
    
    return flatList;
  }

  /**
   * Get all bookmark folders in hierarchical structure
   * @returns {Promise<Array>} Array of folder objects with hierarchy
   */
  async getAllFolders() {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.getTree((bookmarkTreeNodes) => {
        if (chrome.runtime.lastError) {
          reject(new Error(`Failed to get bookmark tree: ${chrome.runtime.lastError.message}`));
          return;
        }
        
        this.allFolders = [];
        const findFolders = (nodes, parentId = null, parentPath = '', level = 0) => {
          nodes.forEach((node) => {
            // Skip the root node which has no title
            if (!node.title && !node.url) {
              if (node.children) {
                findFolders(node.children, node.id, '', 0);
              }
              return;
            }
            
            // Check if it's a folder (no URL)
            if (!node.url) {
              const currentPath = parentPath ? `${parentPath}/${node.title}` : node.title;
              
              // Count ONLY bookmark children (not subfolders)
              let bookmarkCount = 0;
              if (node.children) {
                // Count direct bookmark children
                node.children.forEach(child => {
                  if (child.url) { // It's a bookmark
                    bookmarkCount++;
                  }
                });
              }
              
              // Check if folder has subfolders
              const hasSubfolders = node.children 
                ? node.children.some(child => !child.url) 
                : false;
              
              const folder = {
                id: node.id,
                title: node.title,
                path: currentPath,
                children: bookmarkCount, // Store the COUNT, not the array
                level: level,
                parentId: parentId,
                hasChildren: hasSubfolders,
                isExpanded: false,
                childrenIds: node.children 
                  ? node.children.filter(child => !child.url).map(child => child.id)
                  : []
              };
              
              this.allFolders.push(folder);
              
              // Recurse into children (folders only)
              if (node.children) {
                findFolders(node.children, node.id, currentPath, level + 1);
              }
            }
          });
        };
        
        findFolders(bookmarkTreeNodes);
        console.log(`Found ${this.allFolders.length} folders`);
        
        // Build tree structure from flat list
        this.buildFolderTree();
        
        resolve(this.allFolders);
      });
    });
  }

  /**
   * Build hierarchical tree structure from flat folder list
   */
  buildFolderTree() {
    const folderMap = new Map();
    this.folderTree = [];
    
    // Create map of all folders
    this.allFolders.forEach(folder => {
      folderMap.set(folder.id, { ...folder, children: [] });
    });
    
    // Build tree by linking children to parents
    this.allFolders.forEach(folder => {
      const folderNode = folderMap.get(folder.id);
      if (folder.parentId && folderMap.has(folder.parentId)) {
        folderMap.get(folder.parentId).children.push(folderNode);
      } else {
        // Top-level folders (no parent)
        this.folderTree.push(folderNode);
      }
    });
  }

  /**
   * Get folders in hierarchical tree structure
   * @returns {Promise<Array>} Tree structure of folders
   */
  async getFolderTree() {
    await this.getAllFolders();
    return this.folderTree;
  }

  /**
   * Get children folders for a specific folder
   * @param {string} folderId - Parent folder ID
   * @returns {Array} Array of child folders
   */
  getChildFolders(folderId) {
    return this.allFolders.filter(folder => folder.parentId === folderId);
  }

  /**
   * Find bookmarks in a specific subfolder and its children
   * @param {string} folderPath - Path to the folder (e.g., "Bookmarks Bar/Work")
   * @returns {Promise<Array>} Array of bookmarks in the folder
   */
  async getBookmarksByFolder(folderPath) {
    if (!folderPath) {
      throw new Error('No folder path provided');
    }
    
    await this.loadBookmarks(); // Refresh bookmarks
    
    console.log(`Looking for bookmarks in folder: "${folderPath}"`);
    
    // Filter bookmarks that belong to the specified folder or its subfolders
    const folderBookmarks = this.bookmarks.filter(bookmark => {
      // Check if bookmark path starts with folder path
      return bookmark.path.startsWith(folderPath + '/') || 
             bookmark.path === folderPath;
    });
    
    console.log(`Found ${folderBookmarks.length} bookmarks in folder: ${folderPath}`);
    return folderBookmarks;
  }

  /**
   * Export bookmarks from a specific folder to JSON
   * @param {string} folderPath - Path to the folder
   * @returns {Promise<Array>} JSON array of bookmarks
   */
  async exportFolderToJSON(folderPath) {
    const bookmarks = await this.getBookmarksByFolder(folderPath);
    
    // Create simplified JSON object with just name and URL
    const simplifiedBookmarks = bookmarks.map(bm => ({
      id: bm.id,
      name: bm.title,
      url: bm.url,
      path: bm.path
    }));
    
    return simplifiedBookmarks;
  }

  /**
   * Update a bookmark's URL
   * @param {string} bookmarkId - Chrome bookmark ID
   * @param {string} newUrl - New URL to set
   * @returns {Promise<Object>} Updated bookmark
   */
  async updateBookmarkUrl(bookmarkId, newUrl) {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.update(bookmarkId, { url: newUrl }, (updatedBookmark) => {
        if (chrome.runtime.lastError) {
          reject(new Error(`Failed to update bookmark: ${chrome.runtime.lastError.message}`));
          return;
        }
        
        console.log(`Bookmark updated: ${updatedBookmark.title} -> ${newUrl}`);
        
        // Update local cache
        const index = this.bookmarks.findIndex(bm => bm.id === bookmarkId);
        if (index !== -1) {
          this.bookmarks[index].url = newUrl;
        }
        
        resolve(updatedBookmark);
      });
    });
  }

  /**
   * Batch update multiple bookmarks
   * @param {Array} updates - Array of {id, newUrl} objects
   * @returns {Promise<Array>} Array of update results
   */
  async batchUpdateBookmarks(updates) {
    const results = [];
    
    for (const update of updates) {
      try {
        const updated = await this.updateBookmarkUrl(update.id, update.newUrl);
        results.push({
          success: true,
          bookmark: updated,
          id: update.id
        });
      } catch (error) {
        results.push({
          success: false,
          error: error.message,
          id: update.id
        });
      }
    }
    
    return results;
  }

  /**
   * Update bookmark URL by name (title)
   * @param {string} bookmarkName - Name/title of the bookmark
   * @param {string} newUrl - New URL
   * @param {string} [folderPath] - Optional folder path to narrow search
   * @returns {Promise<Object>} Updated bookmark
   */
  async updateBookmarkUrlByName(bookmarkName, newUrl, folderPath = null) {
    await this.loadBookmarks();
    
    const matchingBookmarks = this.bookmarks.filter(bm => {
      const nameMatch = bm.title === bookmarkName;
      const pathMatch = !folderPath || bm.path.includes(folderPath);
      return nameMatch && pathMatch;
    });
    
    if (matchingBookmarks.length === 0) {
      throw new Error(`No bookmark found with name: "${bookmarkName}"${folderPath ? ` in folder: "${folderPath}"` : ''}`);
    }
    
    if (matchingBookmarks.length > 1) {
      console.warn(`Multiple bookmarks found with name "${bookmarkName}". Updating the first one.`);
    }
    
    return this.updateBookmarkUrl(matchingBookmarks[0].id, newUrl);
  }

  /**
   * Generate URL replacements based on pattern
   * @param {Array} bookmarks - Bookmarks to update
   * @param {string} findPattern - Pattern to find in URLs
   * @param {string} replacePattern - Pattern to replace with
   * @returns {Array} Array of {id, originalUrl, newUrl} objects
   */
  generateUrlReplacements(bookmarks, findPattern, replacePattern) {
    if (!findPattern) {
      throw new Error('Find pattern is required');
    }
    
    const replacements = [];
    
    bookmarks.forEach(bookmark => {
      const newUrl = bookmark.url.replace(new RegExp(findPattern, 'gi'), replacePattern);
      
      // Only include if URL actually changes
      if (newUrl !== bookmark.url) {
        replacements.push({
          id: bookmark.id,
          title: bookmark.title,
          originalUrl: bookmark.url,
          newUrl: newUrl
        });
      }
    });
    
    return replacements;
  }

  /**
   * Find bookmark by ID
   * @param {string} bookmarkId 
   * @returns {Object} Bookmark object or undefined
   */
  findBookmarkById(bookmarkId) {
    return this.bookmarks.find(bm => bm.id === bookmarkId);
  }

  /**
   * Find bookmarks by URL pattern
   * @param {string} urlPattern - URL or part of URL to search
   * @returns {Array} Matching bookmarks
   */
  findBookmarksByUrl(urlPattern) {
    return this.bookmarks.filter(bm => 
      bm.url && bm.url.includes(urlPattern)
    );
  }

  /**
   * Save bookmarks to a JSON file
   * @param {Array} bookmarks - Bookmarks to save
   * @param {string} filename - Output filename
   */
  saveToFile(bookmarks, filename = 'bookmarks.json') {
    const jsonString = JSON.stringify(bookmarks, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`Bookmarks saved to ${filename}`);
  }

  /**
   * Print bookmarks in a readable format to console
   * @param {Array} bookmarks - Bookmarks to print
   */
  printBookmarks(bookmarks) {
    console.log('='.repeat(80));
    console.log('BOOKMARKS:');
    console.log('='.repeat(80));
    
    bookmarks.forEach((bm, index) => {
      console.log(`${index + 1}. ${bm.name}`);
      console.log(`   URL: ${bm.url}`);
      console.log(`   Path: ${bm.path}`);
      console.log(`   ID: ${bm.id}`);
      console.log('-'.repeat(80));
    });
  }
}