const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const tasksByDay = {
  Monday: [
    { id: "task-monday-1", title: "Review weekly priorities", description: "Align the week with the most important outcomes.", priority: "high", day: "Monday", createdAt: "2026-08-24T09:00:00.000Z", status: "completed" },
    { id: "task-monday-2", title: "Plan the project timeline", day: "Monday", createdAt: "2026-08-24T11:30:00.000Z", status: "pending" },
    { id: "task-monday-3", title: "Send team update", day: "Monday", createdAt: "2026-08-24T16:00:00.000Z", status: "pending" }
  ],
  Tuesday: [
    { id: "task-tuesday-1", title: "Deep work: core feature", day: "Tuesday", createdAt: "2026-08-25T10:00:00.000Z", status: "completed" },
    { id: "task-tuesday-2", title: "Client check-in", day: "Tuesday", createdAt: "2026-08-25T14:00:00.000Z", status: "pending" }
  ],
  Wednesday: [
    { id: "task-wednesday-1", title: "Review open pull requests", day: "Wednesday", createdAt: "2026-08-26T09:30:00.000Z", status: "pending" },
    { id: "task-wednesday-2", title: "Midweek progress review", day: "Wednesday", createdAt: "2026-08-26T15:00:00.000Z", status: "pending" }
  ],
  Thursday: [
    { id: "task-thursday-1", title: "Prepare presentation notes", day: "Thursday", createdAt: "2026-08-27T11:00:00.000Z", status: "completed" },
    { id: "task-thursday-2", title: "Refine project documentation", day: "Thursday", createdAt: "2026-08-27T15:30:00.000Z", status: "pending" },
    { id: "task-thursday-3", title: "Team retrospective", day: "Thursday", createdAt: "2026-08-27T17:00:00.000Z", status: "pending" }
  ],
  Friday: [
    { id: "task-friday-1", title: "Ship weekly deliverables", day: "Friday", createdAt: "2026-08-28T10:00:00.000Z", status: "pending" },
    { id: "task-friday-2", title: "Clear inbox and follow-ups", day: "Friday", createdAt: "2026-08-28T14:30:00.000Z", status: "completed" }
  ],
  Saturday: [
    { id: "task-saturday-1", title: "Plan next week's focus", day: "Saturday", createdAt: "2026-08-29T10:00:00.000Z", status: "pending" }
  ],
  Sunday: []
};

const state = { selectedDay: days[0], goal: null, currentWeekId: TaskStorage.getWeekId(), progressHistory: [], selectedHistoryWeekId: null, dailyReviews: {}, reduceMotion: false };
let pendingCompletionTaskId = null;
let pendingFailureTaskId = null;
let pendingEmergencyEditTaskId = null;
let editingTaskId = null;
let isEmergencyEdit = false;

function loadState() {
  const savedState = TaskStorage.loadWeeklyState(tasksByDay, state.selectedDay);
  if (days.includes(savedState.selectedDay)) state.selectedDay = savedState.selectedDay;
  days.forEach((day) => {
    tasksByDay[day] = savedState.tasksByDay[day];
  });
  state.currentWeekId = savedState.currentWeekId;
  state.progressHistory = savedState.progressHistory;
  state.goal = TaskStorage.loadGoal();
  try {
    state.dailyReviews = JSON.parse(localStorage.getItem("weekly-daily-reviews")) || {};
    state.reduceMotion = localStorage.getItem("weekly-reduce-motion") === "true";
  } catch (error) {
    state.dailyReviews = {};
  }
}

function saveState() {
  TaskStorage.saveTasks(tasksByDay, state.selectedDay, state.currentWeekId, state.progressHistory);
  TaskStorage.saveGoal(state.goal);
  try { localStorage.setItem("weekly-daily-reviews", JSON.stringify(state.dailyReviews)); } catch (error) { }
}

function getTaskRecord(task) {
  return TaskStorage.normalizeTask({
    ...task,
    day: task.day || state.selectedDay,
    weekId: task.weekId || TaskStorage.getWeekId()
  });
}

function ensureTaskIds() {
  const seenIds = new Set();
  days.forEach((day) => {
    tasksByDay[day] = tasksByDay[day].map((task) => {
      const normalizedTask = getTaskRecord(task);
      if (seenIds.has(normalizedTask.id)) normalizedTask.id = createTaskId(seenIds);
      seenIds.add(normalizedTask.id);
      return normalizedTask;
    });
  });
}

function saveInitialState() {
  if (TaskStorage.saveTasks(tasksByDay, state.selectedDay, state.currentWeekId, state.progressHistory)) {
    return;
  }
}

function renderDayTabs() {
  const tabs = document.querySelector("#day-tabs");
  tabs.innerHTML = days.map((day) => `
    <button class="day-tab" type="button" role="tab" aria-selected="${day === state.selectedDay}" aria-controls="task-list" data-day="${day}">
      <span class="day-tab__full">${day}</span><span class="day-tab__short">${day.slice(0, 3)}</span><span class="day-tab__count">Tasks: ${tasksByDay[day].length}/10</span>
    </button>
  `).join("");
}

function render() {
  const selectedTasks = tasksByDay[state.selectedDay] || [];
  const completedCount = selectedTasks.filter((task) => task.status === "completed").length;
  const pendingCount = selectedTasks.filter((task) => task.status === "pending").length;

  renderDayTabs();
  document.querySelector("#week-label").textContent = getWeekLabel();
  document.querySelector("#selected-day-label").textContent = state.selectedDay;
  document.querySelector("#overview-day").textContent = state.selectedDay;
  document.querySelector("#tasks-title").textContent = `${state.selectedDay}'s tasks`;
  document.querySelector("#total-count").textContent = selectedTasks.length;
  document.querySelector("#completed-count").textContent = completedCount;
  document.querySelector("#pending-count").textContent = pendingCount;
  const addTaskButton = document.querySelector("#open-task-modal");
  const dayIsFull = selectedTasks.length >= 10;
  addTaskButton.disabled = dayIsFull;
  addTaskButton.textContent = dayIsFull ? "Daily task limit reached: 10/10" : "+ Write a Task";
  const reviewKey = `${state.currentWeekId}-${state.selectedDay}`;
  const reviewed = Boolean(state.dailyReviews[reviewKey]);
  document.querySelector("#finish-day-review").disabled = reviewed || selectedTasks.length === 0;
  document.querySelector("#review-status").textContent = reviewed ? "Review saved for today." : selectedTasks.length ? "Keep your day honest." : "Add at least 1 task to review it.";
  renderGoal();
  renderProgress();
  document.querySelector("#task-list").innerHTML = selectedTasks.length
    ? selectedTasks.map((task) => `
      <div class="task task--${task.status}" data-task-id="${task.id}">
        <div class="task__copy"><span class="task__title">${escapeHtml(task.title)}</span>${task.description ? `<span class="task__description">${escapeHtml(task.description)}</span>` : ""}<span class="task__created">Created ${formatTaskDate(task.createdAt)}</span></div>
        <div class="task__meta">
          <span class="task__priority priority--${task.priority}">${task.priority}</span>
          ${task.status === "completed" ? '<span class="completion-indicator" aria-label="Completed">&#10003;</span>' : ""}
          <span class="task__status">${task.status}</span>
          ${task.emergencyEdited ? '<span class="emergency-badge">Emergency-edited</span>' : ""}
          <div class="task-controls" aria-label="Update ${escapeHtml(task.title)} status">
            <button class="status-button status-button--complete" type="button" data-status="completed" aria-label="Mark ${escapeHtml(task.title)} completed" title="Mark completed" ${task.status !== "pending" ? "disabled" : ""}>&#10003;</button>
            <button class="status-button status-button--failed" type="button" data-status="failed" aria-label="Mark ${escapeHtml(task.title)} failed" title="Mark failed" ${task.status !== "pending" ? "disabled" : ""}>&#10005;</button>
          </div>
        </div>
        <div class="edit-controls">
          <button class="edit-button" type="button" data-edit-task="${task.id}" ${task.editCount >= 1 ? "disabled" : ""}>Edit</button>
          ${task.editCount >= 1 ? `<span class="edit-limit">This task has already been edited once.</span><button class="emergency-edit-button" type="button" data-emergency-edit-task="${task.id}">Emergency Edit</button>` : ""}
        </div>
      </div>
    `).join("")
    : `<div class="empty-state">No tasks planned for ${state.selectedDay.toLowerCase()}.<span class="empty-state__warning">Minimum 1 task required</span></div>`;

  document.querySelectorAll(".day-tab").forEach((tab) => {
    tab.setAttribute("aria-selected", tab.dataset.day === state.selectedDay);
  });
}

function renderProgress() {
  const allTasks = days.flatMap((day) => tasksByDay[day]);
  const completed = allTasks.filter((task) => task.status === "completed").length;
  const failed = allTasks.filter((task) => task.status === "failed").length;
  const pending = allTasks.filter((task) => task.status === "pending").length;
  const finalized = completed + failed;
  const percentage = finalized ? Math.round((completed / finalized) * 100) : 0;
  const progressBar = document.querySelector(".progress-bar");

  document.querySelector("#progress-percentage").textContent = `${percentage}%`;
  document.querySelector("#progress-bar-fill").style.width = `${percentage}%`;
  progressBar.setAttribute("aria-valuenow", percentage);
  document.querySelector("#progress-stats").innerHTML = [
    ["Total tasks", allTasks.length, ""],
    ["Completed", completed, "progress-stat--completed"],
    ["Failed", failed, "progress-stat--failed"],
    ["Pending", pending, "progress-stat--pending"]
  ].map(([label, value, className]) => `<div class="progress-stat ${className}"><span class="progress-stat__label">${label}</span><strong>${value}</strong></div>`).join("");

  document.querySelector("#daily-performance-list").innerHTML = days.map((day) => {
    const dayTasks = tasksByDay[day];
    const dayCompleted = dayTasks.filter((task) => task.status === "completed").length;
    const dayFailed = dayTasks.filter((task) => task.status === "failed").length;
    const dayPending = dayTasks.filter((task) => task.status === "pending").length;
    const dayFinalized = dayCompleted + dayFailed;
    const dayPercentage = dayFinalized ? Math.round((dayCompleted / dayFinalized) * 100) : 0;
    return `<div class="daily-row"><span class="daily-day">${day}</span><div class="daily-track" aria-label="${day} performance: ${dayPercentage}%"><span style="width: ${dayPercentage}%"></span></div><span class="daily-metrics">${dayPercentage}% &middot; ${dayCompleted} done, ${dayFailed} failed, ${dayPending} pending</span></div>`;
  }).join("");
  const history = [...state.progressHistory].reverse();
  if (history.length && !history.some((entry) => entry.weekId === state.selectedHistoryWeekId)) state.selectedHistoryWeekId = history[0].weekId;
  document.querySelector("#past-weeks-list").innerHTML = history.length
      ? history.map((entry, index) => `<button class="past-week ${entry.weekId === state.selectedHistoryWeekId ? "past-week--selected" : ""}" type="button" data-history-week="${entry.weekId}"><span class="past-week__name">Week ${history.length - index}</span><strong class="past-week__percentage">${entry.completionPercentage}% completed</strong><span class="past-week__details">${entry.label} &middot; ${entry.completed} completed, ${entry.failed} failed</span></button>`).join("")
    : '<p class="past-weeks-empty">Completed weeks will appear here after the first week ends.</p>';
    const selectedHistory = history.find((entry) => entry.weekId === state.selectedHistoryWeekId);
    document.querySelector("#history-detail").innerHTML = selectedHistory
      ? `<div class="history-detail__week"><span>Selected week</span><strong>${selectedHistory.label}</strong></div><div class="history-detail__metric"><span>Total</span><strong>${selectedHistory.total}</strong></div><div class="history-detail__metric"><span>Completed</span><strong>${selectedHistory.completed}</strong></div><div class="history-detail__metric"><span>Failed</span><strong>${selectedHistory.failed}</strong></div><div class="history-detail__metric"><span>Completion</span><strong>${selectedHistory.completionPercentage}%</strong></div><div class="history-detail__goal">Goal: <strong>${escapeHtml(selectedHistory.goal?.title || "No goal recorded")}</strong> &middot; ${escapeHtml(selectedHistory.goalAchievementStatus || "Not available")}</div>`
      : "";
    document.querySelector("#history-chart").innerHTML = history.map((entry, index) => `<button class="history-bar ${entry.weekId === state.selectedHistoryWeekId ? "history-bar--selected" : ""}" type="button" data-history-week="${entry.weekId}" aria-label="Week ${history.length - index}: ${entry.completionPercentage}% completed"><span class="history-bar__value">${entry.completionPercentage}%</span><span class="history-bar__fill" style="height: ${Math.max(entry.completionPercentage, 3)}%"></span><span class="history-bar__label">W${history.length - index}</span></button>`).join("");
}

function renderGoal() {
  const display = document.querySelector("#goal-display");
  const action = document.querySelector("#open-goal-modal");
  if (!state.goal) {
    display.innerHTML = '<p class="goal-empty">Choose something meaningful to work toward this week.</p>';
    action.textContent = "Set Goal";
    return;
  }
  const percentage = state.goal.percentageTarget === null ? "" : `<span class="goal-percentage">${state.goal.percentageTarget}% target</span>`;
  display.innerHTML = `<div class="goal-content"><p class="goal-name">${escapeHtml(state.goal.title)}</p><p class="goal-description">${escapeHtml(state.goal.description)}</p>${percentage}</div>`;
  action.textContent = "Edit Goal";
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[character]));
}

function formatTaskDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.querySelector("#toast-region").append(toast);
  setTimeout(() => toast.remove(), 3000);
}

function createTaskId(existingIds = new Set(days.flatMap((day) => tasksByDay[day].map((task) => task.id)))) {
  let taskId;
  do {
    taskId = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `task-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  } while (existingIds.has(taskId));
  return taskId;
}

function openTaskModal(task = null, emergency = false) {
  const modal = document.querySelector("#task-modal");
  editingTaskId = task ? task.id : null;
  isEmergencyEdit = emergency;
  document.querySelector("#task-day-input").value = state.selectedDay;
  document.querySelector("#task-title-input").value = task ? task.title : "";
  document.querySelector("#task-description-input").value = task ? task.description : "";
  document.querySelector("#task-priority-input").value = task ? task.priority : "medium";
  document.querySelector("#title-error").textContent = "";
  document.querySelector("#modal-title").textContent = task ? "Edit task" : "Add a task";
  document.querySelector("#task-form-submit").textContent = task ? "Save Edit" : "Save Task";
  modal.hidden = false;
  document.querySelector("#task-title-input").focus();
}

function closeTaskModal() {
  document.querySelector("#task-modal").hidden = true;
  document.querySelector("#task-form").reset();
  editingTaskId = null;
  isEmergencyEdit = false;
}

function openEmergencyEditModal(taskId) {
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskId);
  if (!task || task.editCount < 1 || pendingEmergencyEditTaskId) return;
  pendingEmergencyEditTaskId = taskId;
  document.querySelector("#emergency-edit-modal").hidden = false;
  document.querySelector("#confirm-emergency-edit").focus();
}

function closeEmergencyEditModal() {
  pendingEmergencyEditTaskId = null;
  document.querySelector("#emergency-edit-modal").hidden = true;
}

function confirmEmergencyEdit() {
  const taskId = pendingEmergencyEditTaskId;
  if (!taskId) return;
  pendingEmergencyEditTaskId = null;
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskId);
  if (!task || task.editCount < 1) {
    closeEmergencyEditModal();
    return;
  }
  document.querySelector("#emergency-edit-modal").hidden = true;
  openTaskModal(task, true);
}

function openCompletionModal(taskId) {
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskId);
  if (!task || task.status === "completed" || pendingCompletionTaskId) return;
  pendingCompletionTaskId = taskId;
  document.querySelector("#completion-modal").hidden = false;
  document.querySelector("#confirm-completion").focus();
}

function closeCompletionModal() {
  pendingCompletionTaskId = null;
  document.querySelector("#completion-modal").hidden = true;
}

function confirmCompletion() {
  const taskId = pendingCompletionTaskId;
  if (!taskId) return;
  pendingCompletionTaskId = null;
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskId);
  if (!task || task.status === "completed") {
    closeCompletionModal();
    return;
  }
  TaskStorage.updateTask(tasksByDay, taskId, { status: "completed" }, state.selectedDay, state.currentWeekId, state.progressHistory);
  document.querySelector("#completion-modal").hidden = true;
  render();
  showToast("Task completed!");
}

function openFailureModal(taskId) {
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskId);
  if (!task || task.status !== "pending" || pendingFailureTaskId) return;
  pendingFailureTaskId = taskId;
  document.querySelector("#failure-modal").hidden = false;
  document.querySelector("#confirm-failure").focus();
}

function closeFailureModal() {
  pendingFailureTaskId = null;
  document.querySelector("#failure-modal").hidden = true;
}

function confirmFailure() {
  const taskId = pendingFailureTaskId;
  if (!taskId) return;
  pendingFailureTaskId = null;
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskId);
  if (!task || task.status !== "pending") {
    closeFailureModal();
    return;
  }
  TaskStorage.updateTask(tasksByDay, taskId, { status: "failed" }, state.selectedDay, state.currentWeekId, state.progressHistory);
  document.querySelector("#failure-modal").hidden = true;
  render();
  showToast("Task marked as failed");
}

function populateDayInput() {
  document.querySelector("#task-day-input").innerHTML = days.map((day) => `<option value="${day}">${day}</option>`).join("");
}

function openGoalModal() {
  const goal = state.goal;
  document.querySelector("#goal-title-input").value = goal ? goal.title : "";
  document.querySelector("#goal-description-input").value = goal ? goal.description : "";
  document.querySelector("#goal-percentage-input").value = goal && goal.percentageTarget !== null ? goal.percentageTarget : "";
  document.querySelector("#goal-error").textContent = "";
  document.querySelector("#goal-modal").hidden = false;
  document.querySelector("#goal-title-input").focus();
}

function closeGoalModal() {
  document.querySelector("#goal-modal").hidden = true;
  document.querySelector("#goal-form").reset();
}

function getWeekLabel() {
  const now = new Date();
  const monday = new Date(now);
  const dayOffset = (now.getDay() + 6) % 7;
  monday.setDate(now.getDate() - dayOffset);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const format = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
  return `${format.format(monday)} - ${format.format(sunday)}, ${sunday.getFullYear()}`;
}

function openResetModal() {
  const modal = document.querySelector("#reset-modal");
  document.querySelector("#reset-confirmation-input").value = "";
  document.querySelector("#confirm-reset").disabled = true;
  modal.hidden = false;
  document.querySelector("#reset-confirmation-input").focus();
}

function closeResetModal() {
  document.querySelector("#reset-modal").hidden = true;
  document.querySelector("#reset-confirmation-input").value = "";
  document.querySelector("#confirm-reset").disabled = true;
}

function resetAllData() {
  if (document.querySelector("#reset-confirmation-input").value !== "RESET") return;
  TaskStorage.clearAllData();
  days.forEach((day) => { tasksByDay[day] = []; });
  state.selectedDay = days[0];
  state.currentWeekId = TaskStorage.getWeekId();
  state.progressHistory = [];
  state.selectedHistoryWeekId = null;
  state.goal = null;
  state.dailyReviews = {};
  state.reduceMotion = false;
  document.querySelector("#reduce-motion-setting").checked = false;
  document.body.classList.remove("reduce-motion");
  closeResetModal();
  TaskStorage.saveTasks(tasksByDay, state.selectedDay, state.currentWeekId, state.progressHistory);
  render();
  showToast("All data has been reset.");
}

function updateDateMark() {
  const now = new Date();
  document.querySelector("#date-mark-day").textContent = now.getDate();
  document.querySelector("#date-mark-month").textContent = now.toLocaleDateString("en-US", { month: "short" });
}

document.querySelector("#day-tabs").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-day]");
  if (!tab) return;
  state.selectedDay = tab.dataset.day;
  saveState();
  render();
});

function selectHistoryWeek(event) {
  const weekButton = event.target.closest("[data-history-week]");
  if (!weekButton) return;
  state.selectedHistoryWeekId = weekButton.dataset.historyWeek;
  renderProgress();
}

document.querySelector("#past-weeks-list").addEventListener("click", selectHistoryWeek);
document.querySelector("#history-chart").addEventListener("click", selectHistoryWeek);

document.querySelector("#previous-day").addEventListener("click", () => {
  const currentIndex = days.indexOf(state.selectedDay);
  state.selectedDay = days[(currentIndex + days.length - 1) % days.length];
  saveState();
  render();
});

document.querySelector("#next-day").addEventListener("click", () => {
  const currentIndex = days.indexOf(state.selectedDay);
  state.selectedDay = days[(currentIndex + 1) % days.length];
  saveState();
  render();
});

document.querySelector("#task-list").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit-task]");
  if (editButton) {
    const task = tasksByDay[state.selectedDay].find((item) => item.id === editButton.dataset.editTask);
    if (task && task.editCount === 0) openTaskModal(task);
    return;
  }
  const emergencyButton = event.target.closest("[data-emergency-edit-task]");
  if (emergencyButton) {
    openEmergencyEditModal(emergencyButton.dataset.emergencyEditTask);
    return;
  }
  const button = event.target.closest("[data-status]");
  if (!button) return;
  const taskRow = button.closest("[data-task-id]");
  const task = tasksByDay[state.selectedDay].find((item) => item.id === taskRow.dataset.taskId);
  if (!task) return;
  if (button.dataset.status === "completed") {
    openCompletionModal(task.id);
    return;
  }
  if (button.dataset.status === "failed") {
    openFailureModal(task.id);
    return;
  }
  TaskStorage.updateTask(tasksByDay, task.id, { status: button.dataset.status }, state.selectedDay, state.currentWeekId, state.progressHistory);
  render();
});

document.querySelector("#open-task-modal").addEventListener("click", () => openTaskModal());
document.querySelector("#close-task-modal").addEventListener("click", closeTaskModal);
document.querySelector("#cancel-task").addEventListener("click", closeTaskModal);
document.querySelector("#task-modal").addEventListener("click", (event) => {
  if (event.target.id === "task-modal") closeTaskModal();
});
document.querySelector("#open-goal-modal").addEventListener("click", openGoalModal);
document.querySelector("#close-goal-modal").addEventListener("click", closeGoalModal);
document.querySelector("#cancel-goal").addEventListener("click", closeGoalModal);
document.querySelector("#goal-modal").addEventListener("click", (event) => {
  if (event.target.id === "goal-modal") closeGoalModal();
});
document.querySelector("#menu-toggle").addEventListener("click", () => {
  const sidebar = document.querySelector("#sidebar");
  const backdrop = document.querySelector("#mobile-menu-backdrop");
  const open = sidebar.classList.toggle("is-open");
  backdrop.hidden = !open;
  document.querySelector("#menu-toggle").setAttribute("aria-expanded", open);
});
document.querySelector("#logout-button").addEventListener("click", () => {
  sessionStorage.removeItem("student-discipline-authenticated");
  window.location.replace("login.html");
});
document.querySelector("#mobile-menu-backdrop").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.remove("is-open");
  document.querySelector("#mobile-menu-backdrop").hidden = true;
  document.querySelector("#menu-toggle").setAttribute("aria-expanded", "false");
});
document.querySelectorAll(".sidebar-link").forEach((link) => link.addEventListener("click", () => {
  document.querySelector("#sidebar").classList.remove("is-open");
  document.querySelector("#mobile-menu-backdrop").hidden = true;
  document.querySelector("#menu-toggle").setAttribute("aria-expanded", "false");
}));
document.querySelector("#reduce-motion-setting").addEventListener("change", (event) => {
  document.body.classList.toggle("reduce-motion", event.target.checked);
  try { localStorage.setItem("weekly-reduce-motion", event.target.checked); } catch (error) { }
});
document.querySelector("#confirm-completion").addEventListener("click", confirmCompletion);
document.querySelector("#cancel-completion").addEventListener("click", closeCompletionModal);
document.querySelector("#close-completion-modal").addEventListener("click", closeCompletionModal);
document.querySelector("#completion-modal").addEventListener("click", (event) => {
  if (event.target.id === "completion-modal") closeCompletionModal();
});
document.querySelector("#confirm-failure").addEventListener("click", confirmFailure);
document.querySelector("#cancel-failure").addEventListener("click", closeFailureModal);
document.querySelector("#close-failure-modal").addEventListener("click", closeFailureModal);
document.querySelector("#failure-modal").addEventListener("click", (event) => {
  if (event.target.id === "failure-modal") closeFailureModal();
});
document.querySelector("#confirm-emergency-edit").addEventListener("click", confirmEmergencyEdit);
document.querySelector("#cancel-emergency-edit").addEventListener("click", closeEmergencyEditModal);
document.querySelector("#close-emergency-edit").addEventListener("click", closeEmergencyEditModal);
document.querySelector("#emergency-edit-modal").addEventListener("click", (event) => {
  if (event.target.id === "emergency-edit-modal") closeEmergencyEditModal();
});
document.querySelector("#finish-day-review").addEventListener("click", () => {
  const selectedTasks = tasksByDay[state.selectedDay];
  const reviewKey = `${state.currentWeekId}-${state.selectedDay}`;
  if (!selectedTasks.length || state.dailyReviews[reviewKey]) return;
  const completed = selectedTasks.filter((task) => task.status === "completed").length;
  const failed = selectedTasks.filter((task) => task.status === "failed").length;
  const pending = selectedTasks.filter((task) => task.status === "pending").length;
  document.querySelector("#review-summary").innerHTML = [["Today's Tasks", selectedTasks.length], ["Completed", completed], ["Failed", failed], ["Pending", pending]].map(([label, value]) => `<div class="review-stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  document.querySelector("#review-warning").textContent = pending ? `${pending} task${pending === 1 ? " is" : "s are"} still pending.` : "All tasks have a final status.";
  document.querySelector("#review-modal").hidden = false;
  document.querySelector("#confirm-review").focus();
});
function closeReviewModal() { document.querySelector("#review-modal").hidden = true; }
document.querySelector("#cancel-review").addEventListener("click", closeReviewModal);
document.querySelector("#close-review-modal").addEventListener("click", closeReviewModal);
document.querySelector("#review-modal").addEventListener("click", (event) => { if (event.target.id === "review-modal") closeReviewModal(); });
document.querySelector("#open-reset-modal").addEventListener("click", openResetModal);
document.querySelector("#cancel-reset").addEventListener("click", closeResetModal);
document.querySelector("#close-reset-modal").addEventListener("click", closeResetModal);
document.querySelector("#reset-modal").addEventListener("click", (event) => { if (event.target.id === "reset-modal") closeResetModal(); });
document.querySelector("#reset-confirmation-input").addEventListener("input", (event) => {
  document.querySelector("#confirm-reset").disabled = event.target.value !== "RESET";
});
document.querySelector("#confirm-reset").addEventListener("click", resetAllData);
document.querySelector("#confirm-review").addEventListener("click", () => {
  const key = `${state.currentWeekId}-${state.selectedDay}`;
  state.dailyReviews[key] = { finalizedAt: new Date().toISOString(), tasks: tasksByDay[state.selectedDay].length };
  saveState(); closeReviewModal(); render(); showToast("Weekly progress saved");
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("#completion-modal").hidden) closeCompletionModal();
  if (event.key === "Escape" && !document.querySelector("#failure-modal").hidden) closeFailureModal();
  if (event.key === "Escape" && !document.querySelector("#emergency-edit-modal").hidden) closeEmergencyEditModal();
  if (event.key === "Escape" && !document.querySelector("#goal-modal").hidden) closeGoalModal();
  if (event.key === "Escape" && !document.querySelector("#task-modal").hidden) closeTaskModal();
  if (event.key === "Escape" && !document.querySelector("#review-modal").hidden) closeReviewModal();
  if (event.key === "Escape" && !document.querySelector("#reset-modal").hidden) closeResetModal();
});
document.querySelector("#goal-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.querySelector("#goal-title-input").value.trim();
  const description = document.querySelector("#goal-description-input").value.trim();
  const percentageValue = document.querySelector("#goal-percentage-input").value.trim();
  const percentageTarget = percentageValue === "" ? null : Number(percentageValue);
  const error = document.querySelector("#goal-error");
  if (!title || !description) {
    error.textContent = "Add a goal title and description before saving.";
    return;
  }
  if (percentageTarget !== null && (!Number.isFinite(percentageTarget) || percentageTarget < 0 || percentageTarget > 100)) {
    error.textContent = "Percentage target must be between 0 and 100.";
    return;
  }
  const timestamp = new Date().toISOString();
  state.goal = {
    title,
    description,
    percentageTarget,
    createdAt: state.goal ? state.goal.createdAt : timestamp,
    updatedAt: timestamp
  };
  saveState();
  closeGoalModal();
  render();
});
document.querySelector("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const titleInput = document.querySelector("#task-title-input");
  const title = titleInput.value.trim();
  if (!title) {
    document.querySelector("#title-error").textContent = "Enter a task name before saving.";
    titleInput.focus();
    return;
  }
  const day = document.querySelector("#task-day-input").value;
  if (editingTaskId) {
    const task = tasksByDay[state.selectedDay].find((item) => item.id === editingTaskId);
    if (!task || (!isEmergencyEdit && task.editCount >= 1)) {
      closeTaskModal();
      render();
      return;
    }
    if (day !== task.day) {
      tasksByDay[task.day] = tasksByDay[task.day].filter((item) => item.id !== task.id);
      tasksByDay[day].push(task);
      task.day = day;
    }
    task.title = title;
    task.description = document.querySelector("#task-description-input").value.trim();
    task.priority = document.querySelector("#task-priority-input").value;
    task.updatedAt = new Date().toISOString();
    if (isEmergencyEdit) task.emergencyEdited = true;
    else task.editCount += 1;
    state.selectedDay = day;
    saveState();
    closeTaskModal();
    render();
    return;
  }
  if (tasksByDay[day].length >= 10) {
    document.querySelector("#title-error").textContent = "Daily task limit reached: 10/10";
    return;
  }
  tasksByDay[day].push({ id: createTaskId(), title, description: document.querySelector("#task-description-input").value.trim(), priority: document.querySelector("#task-priority-input").value, day, weekId: TaskStorage.getWeekId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), status: "pending", completedAt: null, failedAt: null, editCount: 0, emergencyEdited: false });
  state.selectedDay = day;
  saveState();
  closeTaskModal();
  render();
});

loadState();
document.querySelector("#reduce-motion-setting").checked = state.reduceMotion;
document.body.classList.toggle("reduce-motion", state.reduceMotion);
ensureTaskIds();
saveInitialState();
renderDayTabs();
populateDayInput();
updateDateMark();
render();
requestAnimationFrame(() => document.body.classList.remove("is-loading"));
