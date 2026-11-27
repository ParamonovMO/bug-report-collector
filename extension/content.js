chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_ERRORS") {
    const errors = (window.__bugCollectorErrors || []).slice(-50);
    sendResponse(errors);
  }
});
