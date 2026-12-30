// Relays requests from the BayTech account page to the extension. Runs only on BayTech's own pages.
window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const data = event.data;
  if (data?.source !== "baytech-page" || !["ping", "fill", "submit"].includes(data.type)) return;
  const answer = (reply) => window.postMessage({ source: "baytech-extension", requestId: data.requestId, reply }, location.origin);
  // After an extension update this copy is cut off until the page reloads; staying silent reads as "not installed".
  if (!chrome.runtime?.id) return;
  chrome.runtime.sendMessage({ type: data.type, payload: data.payload }).then(answer, () => answer(null));
});
