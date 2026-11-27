// tabId -> [{url, error, time}]
const networkErrors = new Map();

chrome.webRequest.onErrorOccurred.addListener((details) => {
  const list = networkErrors.get(details.tabId) || [];
  list.push({
    url: details.url,
    error: details.error,
    time: new Date().toISOString(),
  });
  networkErrors.set(details.tabId, list.slice(-50));
}, { urls: ["<all_urls>"] });

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_NET_ERRORS" && sender.tab) {
    sendResponse(networkErrors.get(sender.tab.id) || []);
  }
  if (msg.type === "CLEAR_NET_ERRORS" && sender.tab) {
    networkErrors.delete(sender.tab.id);
    sendResponse(true);
  }
});
