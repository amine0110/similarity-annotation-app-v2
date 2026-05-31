const state = {
  tasks: [],
  currentIndex: 0,
  currentTask: null,
  displayMode: localStorage.getItem("displayMode") || "title",
  annotator: localStorage.getItem("annotator") || "",
  dirty: false,
};

const els = {
  setupOverlay: document.getElementById("setup-overlay"),
  setupError: document.getElementById("setup-error"),
  startBtn: document.getElementById("start-btn"),
  folderInput: document.getElementById("folder-input"),
  folderApplyBtn: document.getElementById("folder-apply-btn"),
  annotatorInput: document.getElementById("annotator-input"),
  settingsBtn: document.getElementById("settings-btn"),
  modeBadge: document.getElementById("mode-badge"),
  progressLabel: document.getElementById("progress-label"),
  taskIdLabel: document.getElementById("task-id-label"),
  taskSelect: document.getElementById("task-select"),
  taskList: document.getElementById("task-list"),
  emptyState: document.getElementById("empty-state"),
  annotationView: document.getElementById("annotation-view"),
  metadataDisplay: document.getElementById("metadata-display"),
  referenceId: document.getElementById("reference-id"),
  referenceContent: document.getElementById("reference-content"),
  candidatesList: document.getElementById("candidates-list"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  saveBtn: document.getElementById("save-btn"),
  saveStatus: document.getElementById("save-status"),
};

function getSelectedMode() {
  const checked = document.querySelector('input[name="display-mode"]:checked');
  return checked ? checked.value : "title";
}

function setModeRadios(mode) {
  document.querySelectorAll('input[name="display-mode"]').forEach((input) => {
    input.checked = input.value === mode;
  });
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function fieldValue(obj, mode) {
  const value = obj[mode];
  return value == null || value === "" ? "(empty)" : String(value);
}

function renderMetadata(metadata) {
  els.metadataDisplay.textContent = JSON.stringify(metadata || {}, null, 2);
}

function renderTask() {
  const task = state.currentTask;
  if (!task) return;

  const filename = state.tasks[state.currentIndex]?.filename;
  const mode = state.displayMode;

  els.modeBadge.textContent = `comparing: ${mode}`;
  els.taskIdLabel.textContent = task.id ? `task id: ${task.id}` : "";
  els.progressLabel.textContent = `${state.currentIndex + 1} / ${state.tasks.length}`;

  renderMetadata(task.metadata);
  els.referenceId.textContent = task.reference?.id || "—";
  els.referenceContent.textContent = fieldValue(task.reference || {}, mode);

  els.candidatesList.innerHTML = "";
  (task.candidates || []).forEach((candidate) => {
    const card = document.createElement("div");
    card.className = "candidate-card";

    const savedScore = task.annotation?.scores?.[candidate.id];
    const initial = savedScore != null ? savedScore : 0.5;

    card.innerHTML = `
      <header>
        <strong>Candidate</strong>
        <code class="id-tag">${candidate.id || "—"}</code>
      </header>
      <div class="candidate-content"></div>
      <div class="slider-row">
        <label for="score-${candidate.id}">Similarity</label>
        <input type="range" id="score-${candidate.id}" min="0" max="1" step="0.1" value="${initial}" data-candidate-id="${candidate.id}" />
        <output for="score-${candidate.id}">${Number(initial).toFixed(1)}</output>
      </div>
    `;

    card.querySelector(".candidate-content").textContent = fieldValue(candidate, mode);

    const slider = card.querySelector('input[type="range"]');
    const output = card.querySelector("output");
    slider.addEventListener("input", () => {
      output.textContent = Number(slider.value).toFixed(1);
      markDirty();
    });

    els.candidatesList.appendChild(card);
  });

  const isAnnotated = Boolean(task.annotation);
  state.dirty = false;
  els.saveStatus.textContent = isAnnotated ? "Saved" : "";
  els.saveStatus.className = "save-status muted" + (isAnnotated ? " saved" : "");

  els.prevBtn.disabled = state.currentIndex <= 0;
  els.nextBtn.disabled = state.currentIndex >= state.tasks.length - 1;

  highlightActiveTask(filename);
  els.taskSelect.value = filename || "";
}

function markDirty() {
  state.dirty = true;
  els.saveStatus.textContent = "Unsaved changes";
  els.saveStatus.className = "save-status unsaved";
}

function collectScores() {
  const scores = {};
  els.candidatesList.querySelectorAll('input[type="range"]').forEach((slider) => {
    scores[slider.dataset.candidateId] = Number(slider.value);
  });
  return scores;
}

async function saveCurrent() {
  const filename = state.tasks[state.currentIndex]?.filename;
  if (!filename) return;

  const payload = {
    display_mode: state.displayMode,
    scores: collectScores(),
    annotator: state.annotator,
  };

  els.saveBtn.disabled = true;
  try {
    const result = await api(`/api/tasks/${encodeURIComponent(filename)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    state.currentTask.annotation = result.annotation;
    state.tasks[state.currentIndex].annotated = true;
    state.tasks[state.currentIndex].display_mode = result.annotation.display_mode;
    state.dirty = false;
    els.saveStatus.textContent = "Saved";
    els.saveStatus.className = "save-status saved";
    renderTaskList();
    renderTaskSelect();
  } catch (err) {
    els.saveStatus.textContent = err.message;
    els.saveStatus.className = "save-status unsaved";
  } finally {
    els.saveBtn.disabled = false;
  }
}

async function loadTaskAt(index) {
  if (index < 0 || index >= state.tasks.length) return;
  if (state.dirty && !confirm("You have unsaved changes. Discard them?")) return;

  state.currentIndex = index;
  const filename = state.tasks[index].filename;
  state.currentTask = await api(`/api/tasks/${encodeURIComponent(filename)}`);
  renderTask();
}

function highlightActiveTask(filename) {
  els.taskList.querySelectorAll("button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filename === filename);
  });
}

function renderTaskList() {
  els.taskList.innerHTML = "";
  state.tasks.forEach((task, index) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.filename = task.filename;
    btn.innerHTML = `
      <span>${task.filename}</span>
      <span class="status ${task.annotated ? "done" : "pending"}">${task.annotated ? "done" : "pending"}</span>
    `;
    btn.addEventListener("click", () => loadTaskAt(index));
    li.appendChild(btn);
    els.taskList.appendChild(li);
  });
}

function renderTaskSelect() {
  els.taskSelect.innerHTML = "";
  state.tasks.forEach((task, index) => {
    const opt = document.createElement("option");
    opt.value = task.filename;
    opt.textContent = `${task.annotated ? "✓ " : "○ "}${task.filename}`;
    els.taskSelect.appendChild(opt);
  });
}

async function refreshTasks(startIndex = 0) {
  const data = await api("/api/tasks");
  state.tasks = data.tasks || [];

  if (state.tasks.length === 0) {
    els.emptyState.classList.remove("hidden");
    els.annotationView.classList.add("hidden");
    els.progressLabel.textContent = "0 / 0";
    return;
  }

  els.emptyState.classList.add("hidden");
  els.annotationView.classList.remove("hidden");
  renderTaskList();
  renderTaskSelect();
  await loadTaskAt(Math.min(startIndex, state.tasks.length - 1));
}

async function initSetup() {
  const config = await api("/api/config");
  els.folderInput.value = config.data_dir || "";
  setModeRadios(state.displayMode);
  els.annotatorInput.value = state.annotator;

  const seenSetup = sessionStorage.getItem("setupComplete");
  if (!seenSetup) {
    els.setupOverlay.classList.remove("hidden");
  } else {
    await refreshTasks(0);
  }
}

async function applyFolder() {
  els.setupError.classList.add("hidden");
  try {
    await api("/api/config", {
      method: "POST",
      body: JSON.stringify({ data_dir: els.folderInput.value.trim() }),
    });
  } catch (err) {
    els.setupError.textContent = err.message;
    els.setupError.classList.remove("hidden");
    throw err;
  }
}

async function startSession() {
  els.setupError.classList.add("hidden");
  try {
    await applyFolder();
    state.displayMode = getSelectedMode();
    state.annotator = els.annotatorInput.value.trim();
    localStorage.setItem("displayMode", state.displayMode);
    localStorage.setItem("annotator", state.annotator);
    sessionStorage.setItem("setupComplete", "1");
    els.setupOverlay.classList.add("hidden");
    await refreshTasks(0);
  } catch {
    /* error shown in applyFolder */
  }
}

function openSettings() {
  setModeRadios(state.displayMode);
  els.annotatorInput.value = state.annotator;
  els.setupOverlay.classList.remove("hidden");
}

els.startBtn.addEventListener("click", startSession);
els.folderApplyBtn.addEventListener("click", () => applyFolder().catch(() => {}));
els.settingsBtn.addEventListener("click", openSettings);
els.saveBtn.addEventListener("click", saveCurrent);
els.prevBtn.addEventListener("click", () => loadTaskAt(state.currentIndex - 1));
els.nextBtn.addEventListener("click", async () => {
  if (state.dirty) {
    await saveCurrent();
  }
  await loadTaskAt(state.currentIndex + 1);
});
els.taskSelect.addEventListener("change", () => {
  const index = state.tasks.findIndex((t) => t.filename === els.taskSelect.value);
  if (index >= 0) loadTaskAt(index);
});

window.addEventListener("beforeunload", (e) => {
  if (state.dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});

initSetup().catch((err) => {
  els.setupError.textContent = err.message;
  els.setupError.classList.remove("hidden");
  els.setupOverlay.classList.remove("hidden");
});
