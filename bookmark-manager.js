/**
 * Chrome Bookmark Manager
 * Reads bookmarks from Chrome storage, exports to JSON, and allows URL updates
 */

class ChromeBookmarkManager {
  constructor() {
    this.bookmarks = [];
    this.folders = [];
    console.log('Bookmark Manager initialized');
  }

  /**
   * Load bookmarks from Chrome storage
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
   * Flatten the bookmark tree into a simple array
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
        // It's a bookmark
        flatList.push({
          id: node.id,
          title: node.title,
          url: node.url,
          path: currentPath,
          dateAdded: node.dateAdded,
          dateGroupModified: node.dateGroupModified
        });
      }
      
      if (node.children) {
        // Recursively process children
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
        
        this.folders = [];
        const findFolders = (nodes, parentPath = '', level = 0, parentId = null) => {
          nodes.forEach((node) => {
            // Skip the root node which has no title
            if (!node.title && !node.url) {
              if (node.children) {
                findFolders(node.children, '', 0, node.id);
              }
              return;
            }
            
            // Check if it's a folder (no URL or has children)
            const isFolder = !node.url;
            if (isFolder && node.title) {
              const currentPath = parentPath ? `${parentPath}/${node.title}` : node.title;
              
              // Count bookmark items in this folder (excluding subfolders)
              const bookmarkCount = this.countBookmarksInNode(node);
              
              const folder = {
                id: node.id,
                title: node.title,
                path: currentPath,
                children: bookmarkCount,
                level: level,
                parentId: parentId,
                hasChildren: node.children && node.children.some(child => !child.url),
                isExpanded: level < 2 // Auto-expand first two levels
              };
              
              this.folders.push(folder);
              
              // Recurse into children (folders only)
              if (node.children) {
                findFolders(node.children, currentPath, level + 1, node.id);
              }
            }
          });
        };
        
        findFolders(bookmarkTreeNodes);
        console.log(`Found ${this.folders.length} folders`);
        resolve(this.folders);
      });
    });
  }

  /**
   * Get folders in hierarchical tree structure
   * @returns {Promise<Array>} Tree structure of folders
   */
  async getFolderTree() {
    const folders = await this.getAllFolders();
    
    // Build tree structure
    const folderMap = {};
    const tree = [];
    
    // First pass: create map and find root folders
    folders.forEach(folder => {
      folderMap[folder.id] = {
        ...folder,
        children: []
      };
    });
    
    // Second pass: build tree
    folders.forEach(folder => {
      const folderNode = folderMap[folder.id];
      if (folder.parentId && folderMap[folder.parentId]) {
        folderMap[folder.parentId].children.push(folderNode);
      } else {
        tree.push(folderNode);
      }
    });
    
    return tree;
  }

  /**
   * Count bookmarks in a node (recursive)
   */
  countBookmarksInNode(node) {
    let count = 0;
    
    if (node.url) {
      // This is a bookmark
      return 1;
    }
    
    if (node.children) {
      node.children.forEach(child => {
        if (child.url) {
          // Count bookmarks, not folders
          count++;
        }
      });
    }
    
    return count;
  }

  /**
   * Find bookmarks in a specific subfolder and its children
   * @param {string} folderPath - Path to the folder (e.g., "Bookmarks Bar/Work")
   */
  async getBookmarksByFolder(folderPath) {
    if (!folderPath) {
      throw new Error('No folder path provided');
    }
    
    await this.loadBookmarks(); // Refresh bookmarks
    
    console.log(`Looking for bookmarks in folder: "${folderPath}"`);
    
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
   * Find bookmark by ID
   * @param {string} bookmarkId 
   * @returns {Object} Bookmark object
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
   * Print bookmarks in a readable format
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