/**
 * Chrome Bookmark Manager
 * Reads bookmarks from Chrome storage, exports to JSON, and allows URL updates
 */

class ChromeBookmarkManager {
  constructor() {
    this.bookmarks = [];
    this.folderPath = '';
    console.log('Bookmark Manager initialized');
  }

  /**
   * Load bookmarks from Chrome storage
   */
  async loadBookmarks() {
    return new Promise((resolve) => {
      chrome.bookmarks.getTree((bookmarkTreeNodes) => {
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
   * Get all bookmark folders
   * @returns {Promise<Array>} Array of folder objects
   */
  async getAllFolders() {
    return new Promise((resolve) => {
      chrome.bookmarks.getTree((bookmarkTreeNodes) => {
        const folders = [];
        
        const findFolders = (nodes, path = '') => {
          nodes.forEach((node) => {
            if (!node.url && node.title) { // It's a folder
              const currentPath = path ? `${path}/${node.title}` : node.title;
              folders.push({
                id: node.id,
                title: node.title,
                path: currentPath,
                children: node.children?.length || 0
              });
              
              if (node.children) {
                findFolders(node.children, currentPath);
              }
            }
          });
        };
        
        findFolders(bookmarkTreeNodes);
        resolve(folders);
      });
    });
  }

  /**
   * Find bookmarks in a specific subfolder and its children
   * @param {string} folderPath - Path to the folder (e.g., "Bookmarks Bar/Work")
   */
  async getBookmarksByFolder(folderPath) {
    await this.loadBookmarks(); // Refresh bookmarks
    
    const folderBookmarks = this.bookmarks.filter(bookmark => {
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
      throw new Error(`No bookmark found with name: ${bookmarkName}`);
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