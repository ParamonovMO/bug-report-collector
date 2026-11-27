const $ = (id) => document.getElementById(id);

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function getSelection(tabId) {
  return chrome.scripting.executeScript({
    target: { tabId },
    func: () => String(window.getSelection()),
  });
}

function formatMarkdown(data) {
  return [
    `## Баг-репорт`,
    ``,
    `**URL:** ${data.url}`,
    `**Заголовок:** ${data.title}`,
    `**Время:** ${data.time}`,
    ``,
    `### Окружение`,
    `- User-Agent: ${data.userAgent}`,
    `- Viewport: ${data.viewport}`,
    `- Язык: ${data.language}`,
    ``,
    `### Выделенный текст`,
    data.selection || `_(ничего не выделено)_`,
    ``,
    `### Ошибки консоли и исключения (${data.errors.length})`,
    data.errors.length
      ? data.errors.map((e) => `- [${e.type}] ${e.time} ${e.text}`).join("\n")
      : `_(не зафиксировано)_`,
    ``,
    `### Сетевые ошибки (${data.netErrors.length})`,
    data.netErrors.length
      ? data.netErrors.map((e) => `- ${e.error}: ${e.url}`).join("\n")
      : `_(не зафиксировано)_`,
    ``,
    `### Ожидаемый результат`,
    `_(впишите)_`,
    ``,
    `### Фактический результат`,
    `_(впишите)_`,
    ``,
  ].join("\n");
}

async function collect() {
  const tab = await getActiveTab();
  const errors = await chrome.tabs.sendMessage(tab.id, { type: "GET_ERRORS" });
  const netErrors = await chrome.runtime.sendMessage({
    type: "GET_NET_ERRORS",
  });
  const [selection] = await getSelection(tab.id);
  const [pageInfo] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      userAgent: navigator.userAgent,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      language: navigator.language,
    }),
  });
  const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId);

  const data = {
    url: tab.url,
    title: tab.title,
    time: new Date().toLocaleString("ru-RU"),
    userAgent: pageInfo.result.userAgent,
    viewport: pageInfo.result.viewport,
    language: pageInfo.result.language,
    selection: selection.result,
    errors: errors || [],
    netErrors: netErrors || [],
    screenshot,
  };

  $("report").value = formatMarkdown(data);
  $("copy").disabled = false;
  $("send").disabled = false;
  $("status").textContent = "Собрано ✔";
  await chrome.runtime.sendMessage({ type: "CLEAR_NET_ERRORS" });
}

$("collect").addEventListener("click", () =>
  collect().catch((e) => ($("status").textContent = `Ошибка: ${e.message}`)));

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("report").value);
  $("status").textContent = "Скопировано в буфер ✔";
});

$("send").addEventListener("click", async () => {
  try {
    const resp = await fetch("http://localhost:8765/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        report: $("report").value,
        screenshot: (await getActiveTab()) && null, // скрин уйдёт при пересборке
      }),
    });
    if (!resp.ok) throw new Error(await resp.text());
    const result = await resp.json();
    $("status").textContent = `Сохранено: ${result.folder}`;
  } catch (e) {
    $("status").textContent =
      `Сервер недоступен (запустите server/app.py)`;
  }
});
