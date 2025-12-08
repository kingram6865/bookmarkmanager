/**
 * Background script for Bookmark Manager
 * Opens the manager in a new tab when the extension icon is clicked
 */

// Create or focus the manager tab
chrome.action.onClicked.addListener(async () => {
  try {
    // Check if manager tab is already open
    const tabs = await chrome.tabs.query({});
    const managerTab = tabs.find(tab => 
      tab.url && tab.url.includes('bookmark-manager.html')
    );
    
    if (managerTab) {
      // Focus existing tab
      await chrome.tabs.update(managerTab.id, { active: true });
      await chrome.windows.update(managerTab.windowId, { focused: true });
    } else {
      // Create new tab
      await chrome.tabs.create({
        url: 'bookmark-manager.html',
        active: true
      });
    }
  } catch (error) {
    console.error('Failed to open bookmark manager:', error);
  }
});