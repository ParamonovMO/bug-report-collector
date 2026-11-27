// Перехватываем console.error и исключения.
window.__bugCollectorErrors = window.__bugCollectorErrors || [];

const origError = console.error.bind(console);
console.error = (...args) => {
  window.__bugCollectorErrors.push({
    type: "console",
    text: args.map(String).join(" ").slice(0, 500),
    time: new Date().toISOString(),
  });
  origError(...args);
};

window.addEventListener("error", (e) => {
  window.__bugCollectorErrors.push({
    type: "exception",
    text: `${e.message} @ ${e.filename}:${e.lineno}`,
    time: new Date().toISOString(),
  });
});

window.addEventListener("unhandledrejection", (e) => {
  window.__bugCollectorErrors.push({
    type: "promise",
    text: String(e.reason).slice(0, 500),
    time: new Date().toISOString(),
  });
});
