const apiKeyInput = document.querySelector("#apiKey");
const baseUrlInput = document.querySelector("#baseUrl");
const saveConfigBtn = document.querySelector("#saveConfig");
const configHint = document.querySelector("#configHint");
const uploadInput = document.querySelector("#knowledgeUpload");
const knowledgeList = document.querySelector("#knowledgeList");
const tableNotes = document.querySelector("#tableNotes");
const saveNotesBtn = document.querySelector("#saveNotes");
const notesHint = document.querySelector("#notesHint");
const questionInput = document.querySelector("#question");
const askBtn = document.querySelector("#askBtn");
const askHint = document.querySelector("#askHint");
const chatWindow = document.querySelector("#chatWindow");
const metricsList = document.querySelector("#metricsList");

const storageKeys = {
  config: "grid-ai-config",
};

const defaultConfig = {
  model: "deepseek",
  apiKey: "",
  baseUrl: "https://api.deepseek.com",
};

const fallbackMetrics = [
  "并网设备的PQ能力",
  "低压穿越",
  "有功调频",
  "无功调压",
  "故障清除",
  "频率变化率",
  "故障保护",
  "电压电流谐波畸变",
  "闪变",
  "黑启动",
];

const loadConfig = () => {
  const saved = localStorage.getItem(storageKeys.config);
  if (!saved) {
    applyConfig(defaultConfig);
    return;
  }

  try {
    const parsed = JSON.parse(saved);
    applyConfig({ ...defaultConfig, ...parsed });
  } catch (error) {
    applyConfig(defaultConfig);
  }
};

const applyConfig = (config) => {
  apiKeyInput.value = config.apiKey || "";
  baseUrlInput.value = config.baseUrl || defaultConfig.baseUrl;
  document.querySelectorAll("input[name='model']").forEach((input) => {
    input.checked = input.value === (config.model || "deepseek");
  });
};

const saveConfig = () => {
  const model = document.querySelector("input[name='model']:checked").value;
  const config = {
    model,
    apiKey: apiKeyInput.value.trim(),
    baseUrl: baseUrlInput.value.trim(),
  };

  localStorage.setItem(storageKeys.config, JSON.stringify(config));
  configHint.textContent = "配置已保存";
  configHint.classList.add("active");
};

const apiRequest = async (url, options = {}) => {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const message = payload.error || "请求失败";
    throw new Error(message);
  }

  return response.json();
};

const formatSize = (size) => {
  if (!size && size !== 0) return "-";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const renderKnowledge = (items, notes) => {
  knowledgeList.innerHTML = "";
  if (!items.length && !notes) {
    knowledgeList.innerHTML = "<p class='muted'>暂无资料，请上传或输入要点。</p>";
    return;
  }

  if (notes) {
    const noteItem = document.createElement("div");
    noteItem.className = "knowledge-item";
    noteItem.textContent = "已保存表格/要点";
    knowledgeList.appendChild(noteItem);
  }

  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "knowledge-item";
    row.innerHTML = `<span>${item.name}</span><span>${item.size}</span>`;
    knowledgeList.appendChild(row);
  });
};

const saveNotes = async () => {
  const notes = tableNotes.value.trim();
  if (!notes) {
    notesHint.textContent = "请输入要点后再保存";
    return;
  }
  try {
    const payload = await apiRequest("/api/knowledge/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
    notesHint.textContent = "要点已保存";
    renderKnowledge(currentKnowledgeItems, payload.notes || notes);
  } catch (error) {
    notesHint.textContent = error.message;
  }
};

let currentKnowledgeItems = [];

const addMessage = (role, content) => {
  const message = document.createElement("div");
  message.className = `message ${role}`;
  message.textContent = content;
  chatWindow.appendChild(message);
  chatWindow.scrollTop = chatWindow.scrollHeight;
};

const renderMetrics = (metrics) => {
  metricsList.innerHTML = "";
  metrics.forEach((metric) => {
    const item = document.createElement("label");
    item.className = "metric-item";
    item.innerHTML = `<input type="checkbox" checked disabled />${metric}`;
    metricsList.appendChild(item);
  });
};

saveConfigBtn.addEventListener("click", saveConfig);

uploadInput.addEventListener("change", (event) => {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;

  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));

  apiRequest("/api/knowledge/upload", {
    method: "POST",
    body: formData,
  })
    .then((payload) => {
      const items = (payload.items || []).map((item) => ({
        name: item.name,
        size: formatSize(Number(item.size)),
      }));
      currentKnowledgeItems = items;
      renderKnowledge(currentKnowledgeItems, tableNotes.value.trim());
    })
    .catch((error) => {
      knowledgeList.innerHTML = `<p class='muted'>上传失败：${error.message}</p>`;
    });
});

saveNotesBtn.addEventListener("click", saveNotes);

askBtn.addEventListener("click", () => {
  const question = questionInput.value.trim();
  if (!question) {
    askHint.textContent = "请输入问题后再开始";
    return;
  }
  askHint.textContent = "正在生成回答...";
  addMessage("user", question);
  apiRequest("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  })
    .then((payload) => {
      addMessage("assistant", payload.answer || "暂无回答");
      askHint.textContent = "等待下一次提问";
      questionInput.value = "";
    })
    .catch((error) => {
      addMessage("assistant", `请求失败：${error.message}`);
      askHint.textContent = "请稍后重试";
    });
});

const loadMetrics = async () => {
  try {
    const payload = await apiRequest("/api/metrics");
    renderMetrics(payload.metrics || []);
  } catch (error) {
    renderMetrics(fallbackMetrics);
  }
};

const loadKnowledge = async () => {
  try {
    const payload = await apiRequest("/api/knowledge/list");
    currentKnowledgeItems = (payload.items || []).map((item) => ({
      name: item.name,
      size: formatSize(Number(item.size)),
    }));
    tableNotes.value = payload.notes || "";
    renderKnowledge(currentKnowledgeItems, payload.notes || "");
  } catch (error) {
    renderKnowledge([], "");
  }
};

loadConfig();
loadMetrics();
loadKnowledge();
