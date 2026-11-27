// popup.js — сбор и отправка баг-репортов.
// Кнопка «Собрать» собирает данные, «Копировать» — в буфер,
// «На сервер» — POST на localhost:8765 со скриншотом.

const $ = (id) => document.getElementById(id);

// Данные последнего собранного отчёта — нужны для отправки скриншота.
let lastData = null;

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function collect() {
  const tab = await getActiveTab();

  const errors = await chrome.tabs.sendMessage(tab.id, { type: "GET_ERRORS" });

  let netErrors = [];
  try {
    netErrors = await chrome.runtime.sendMessage({ type: "GET_NET_ERRORS" });
  } catch (e) {
    netErrors = [];
  }

  const [selRes, infoRes] = await Promise.all([
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => String(window.getSelection()),
    }),
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({
        userAgent: navigator.userAgent,
        viewport: window.innerWidth + "x" + window.innerHeight,
        language: navigator.language,
      }),
    }),
  ]);

  const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId);

  const data = {
    url: tab.url,
    title: tab.title,
    time: new Date().toLocaleString("ru-RU"),
    userAgent: infoRes[0].result.userAgent,
    viewport: infoRes[0].result.viewport,
    language: infoRes[0].result.language,
    selection: selRes[0].result,
    errors: errors || [],
    netErrors: netErrors || [],
    screenshot: screenshot,
  };

  const report = formatMarkdown(data);

  document.getElementById("report").value = report;
  document.getElementById("copy").disabled = false;
  document.getElementById("send").disabled = false;
  document.getElementById("status").textContent = "Собрано";

  lastData = data;
}

function formatMarkdown(data) {
  const LQ = String.fromCharCode(96); // безопасные обратные кавычки для шаблона
  const lines = [
    "## Баг-репорт",
    "",
    "**URL:** " + data.url,
    "**Заголовок:** " + data.title,
    "**Время:** " + data.time,
    "",
    "### Окружение",
    "- User-Agent: " + data.userAgent,
    "- Viewport: " + data.viewport,
    "- Язык: " + data.language,
    "",
    "### Выделенный текст",
    data.selection || "_(ничего не выделено)_",
    "",
    "### Ошибки консоли и исключения (" + data.errors.length + ")",
  ];

  if (data.errors.length) {
    for (const e of data.errors) {
      lines.push("- [" + e.type + "] " + e.time + " " + e.text);
    }
  } else {
    lines.push("_(не зафиксировано)_");
  }

  lines.push("");
  lines.push("### Сетевые ошибки (" + data.netErrors.length + ")");
  if (data.netErrors.length) {
    for (const e of data.netErrors) {
      lines.push("- " + e.error + ": " + e.url);
    }
  } else {
    lines.push("_(не зафиксировано)_");
  }

  lines.push("");
  lines.push("### Ожидаемый результат");
  lines.push("_(впишите)_");
  lines.push("");
  lines.push("### Фактический результат");
  lines.push("_(впишите)_");
  lines.push("");

  return lines.join("\n");
}

document.getElementById("collect").addEventListener("click", () =>
  collect().catch((e) => {
    document.getElementById("status").textContent = "Ошибка: " + e.message;
  }));

document.getElementById("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(document.getElementById("report").value);
  document.getElementById("status").textContent = "Скопировано в буфер";
});

document.getElementById("send").addEventListener("click", async () => {
  try {
    const resp = await fetch("http://localhost:8765/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        report: document.getElementById("report").value,
        screenshot: lastData ? lastData.screenshot : null,
      }),
    });
    if (!resp.ok) throw new Error(await resp.text());
    const result = await resp.json();
    document.getElementById("status").textContent = "Сохранено: " + result.folder;
  } catch (e) {
    document.getElementById("status").textContent =
      "Сервер недоступен (запустите server/app.py)";
  }
});
