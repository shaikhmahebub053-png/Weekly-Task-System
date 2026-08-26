(function () {
  const storageKey = "weekly-tasks-state";
  const goalStorageKey = "weekly-tasks-goal";
  const applicationStorageKeys = [storageKey, goalStorageKey, "weekly-daily-reviews", "weekly-reduce-motion", "student-discipline-remembered"];
  const validStatuses = new Set(["pending", "completed", "failed"]);
  const validDays = new Set(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);

  function getWeekId(date = new Date()) {
    const monday = new Date(date);
    const dayOffset = (monday.getDay() + 6) % 7;
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - dayOffset);
    return monday.toISOString().slice(0, 10);
  }

  function flattenTasks(tasksByDay) {
    return Object.values(tasksByDay).flat().map(normalizeTask);
  }

  function groupTasks(tasks) {
    return tasks.reduce((grouped, task) => {
      if (grouped[task.day]) grouped[task.day].push(task);
      return grouped;
    }, {
      Monday: [], Tuesday: [], Wednesday: [], Thursday: [], Friday: [], Saturday: [], Sunday: []
    });
  }

  function normalizeTask(task) {
    const status = validStatuses.has(task.status)
      ? task.status
      : task.completed
        ? "completed"
        : "pending";
    const createdAt = typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString();
    return {
      id: typeof task.id === "string" && task.id ? task.id : `migrated-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: typeof task.title === "string" ? task.title : "Untitled task",
      description: typeof task.description === "string" ? task.description : "",
      day: typeof task.day === "string" && validDays.has(task.day) ? task.day : "Monday",
      weekId: typeof task.weekId === "string" && task.weekId ? task.weekId : getWeekId(new Date(createdAt)),
      status,
      createdAt,
      completedAt: typeof task.completedAt === "string" ? task.completedAt : status === "completed" ? createdAt : null,
      failedAt: typeof task.failedAt === "string" ? task.failedAt : status === "failed" ? createdAt : null,
      updatedAt: typeof task.updatedAt === "string" ? task.updatedAt : createdAt,
      priority: ["high", "medium", "low"].includes(task.priority) ? task.priority : "medium",
      editCount: Number.isInteger(task.editCount) && task.editCount >= 0 ? task.editCount : 0,
      emergencyEdited: task.emergencyEdited === true
    };
  }

  function saveTasks(tasksByDay, selectedDay, weekId = getWeekId(), progressHistory = []) {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        version: 3,
        selectedDay,
        weekId,
        tasks: flattenTasks(tasksByDay),
        progressHistory
      }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function loadTasks(fallbackTasksByDay, fallbackSelectedDay) {
    try {
      const savedState = JSON.parse(localStorage.getItem(storageKey));
      if (!savedState) return { tasksByDay: fallbackTasksByDay, selectedDay: fallbackSelectedDay, weekId: getWeekId(), progressHistory: [] };
      const savedTasks = Array.isArray(savedState.tasks)
        ? savedState.tasks
        : savedState.tasksByDay
          ? Object.values(savedState.tasksByDay).flat()
          : [];
      const normalizedTasks = savedTasks.map(normalizeTask);
      const storedWeekId = typeof savedState.weekId === "string"
        ? savedState.weekId
        : normalizedTasks[0]?.weekId || getWeekId();
      return {
        tasksByDay: groupTasks(normalizedTasks),
        selectedDay: typeof savedState.selectedDay === "string" ? savedState.selectedDay : fallbackSelectedDay,
        weekId: storedWeekId,
        progressHistory: normalizeHistory(savedState.progressHistory)
      };
    } catch (error) {
      return { tasksByDay: fallbackTasksByDay, selectedDay: fallbackSelectedDay, weekId: getWeekId(), progressHistory: [] };
    }
  }

  function normalizeHistory(history) {
    if (!Array.isArray(history)) return [];
    return history.filter((entry) => entry && typeof entry.weekId === "string").map((entry) => ({
      weekId: entry.weekId,
      label: typeof entry.label === "string" ? entry.label : entry.weekId,
      total: Number(entry.total) || 0,
      completed: Number(entry.completed) || 0,
      failed: Number(entry.failed) || 0,
      pending: Number(entry.pending) || 0,
      completionPercentage: Number(entry.completionPercentage) || 0,
      finalizedAt: typeof entry.finalizedAt === "string" ? entry.finalizedAt : null,
      goal: entry.goal && typeof entry.goal.title === "string" ? {
        title: entry.goal.title,
        description: typeof entry.goal.description === "string" ? entry.goal.description : "",
        percentageTarget: Number.isFinite(Number(entry.goal.percentageTarget)) ? Number(entry.goal.percentageTarget) : null
      } : null,
      goalAchievementStatus: typeof entry.goalAchievementStatus === "string" ? entry.goalAchievementStatus : "Not available"
    }));
  }

  function getWeekLabel(weekId) {
    const monday = new Date(`${weekId}T00:00:00`);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const format = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
    return `${format.format(monday)} - ${format.format(sunday)}`;
  }

  function getWeekStatistics(tasksByDay, weekId, goal = null) {
    const tasks = flattenTasks(tasksByDay).filter((task) => task.weekId === weekId);
    const completed = tasks.filter((task) => task.status === "completed").length;
    const failed = tasks.filter((task) => task.status === "failed").length;
    const pending = tasks.filter((task) => task.status === "pending").length;
    const finalized = completed + failed;
    const goalSnapshot = normalizeGoal(goal);
    return {
      weekId,
      label: getWeekLabel(weekId),
      total: tasks.length,
      completed,
      failed,
      pending,
      completionPercentage: finalized ? Math.round((completed / finalized) * 100) : 0,
      finalizedAt: new Date().toISOString(),
      goal: goalSnapshot ? { title: goalSnapshot.title, description: goalSnapshot.description, percentageTarget: goalSnapshot.percentageTarget } : null,
      goalAchievementStatus: goalSnapshot
        ? goalSnapshot.percentageTarget === null
          ? finalized ? "Progress recorded" : "No finalized tasks"
          : finalized && Math.round((completed / finalized) * 100) >= goalSnapshot.percentageTarget ? "Achieved" : "Not achieved"
        : "No goal recorded"
    };
  }

  function createEmptyTaskGroups() {
    return { Monday: [], Tuesday: [], Wednesday: [], Thursday: [], Friday: [], Saturday: [], Sunday: [] };
  }

  function loadWeeklyState(fallbackTasksByDay, fallbackSelectedDay) {
    const currentWeekId = getWeekId();
    const loaded = loadTasks(fallbackTasksByDay, fallbackSelectedDay);
    const history = normalizeHistory(loaded.progressHistory);
    if (loaded.weekId === currentWeekId) {
      return { ...loaded, currentWeekId, progressHistory: history, didRollOver: false };
    }
    const previousEntry = getWeekStatistics(loaded.tasksByDay, loaded.weekId, loadGoal());
    const historyWithoutDuplicate = history.filter((entry) => entry.weekId !== previousEntry.weekId);
    const nextHistory = loaded.weekId === currentWeekId ? historyWithoutDuplicate : [...historyWithoutDuplicate, previousEntry];
    const nextState = {
      tasksByDay: createEmptyTaskGroups(),
      selectedDay: fallbackSelectedDay,
      currentWeekId,
      progressHistory: nextHistory,
      didRollOver: true
    };
    saveTasks(nextState.tasksByDay, nextState.selectedDay, currentWeekId, nextHistory);
    return nextState;
  }

  function updateTask(tasksByDay, taskId, updates, selectedDay, weekId, progressHistory) {
    const task = Object.values(tasksByDay).flat().find((item) => item.id === taskId);
    if (!task) return null;
    Object.assign(task, updates);
    if (updates.status === "completed") {
      task.completedAt = task.completedAt || new Date().toISOString();
      task.failedAt = null;
    } else if (updates.status === "failed") {
      task.failedAt = task.failedAt || new Date().toISOString();
      task.completedAt = null;
    } else if (updates.status === "pending") {
      task.completedAt = null;
      task.failedAt = null;
    }
    saveTasks(tasksByDay, selectedDay, weekId, progressHistory);
    return task;
  }

  function deleteTask(tasksByDay, taskId, selectedDay, weekId, progressHistory) {
    const day = Object.keys(tasksByDay).find((key) => tasksByDay[key].some((task) => task.id === taskId));
    if (!day) return false;
    tasksByDay[day] = tasksByDay[day].filter((task) => task.id !== taskId);
    saveTasks(tasksByDay, selectedDay, weekId, progressHistory);
    return true;
  }

  function clearWeek(tasksByDay, weekId, selectedDay, progressHistory) {
    Object.keys(tasksByDay).forEach((day) => {
      tasksByDay[day] = tasksByDay[day].filter((task) => task.weekId !== weekId);
    });
    saveTasks(tasksByDay, selectedDay, weekId, progressHistory);
  }

  function normalizeGoal(goal) {
    if (!goal || typeof goal !== "object") return null;
    const title = typeof goal.title === "string" ? goal.title.trim() : "";
    const description = typeof goal.description === "string" ? goal.description.trim() : "";
    if (!title || !description) return null;
    const percentageTarget = goal.percentageTarget === null || goal.percentageTarget === ""
      ? null
      : Number(goal.percentageTarget);
    return {
      title,
      description,
      percentageTarget: Number.isFinite(percentageTarget) && percentageTarget >= 0 && percentageTarget <= 100 ? percentageTarget : null,
      createdAt: typeof goal.createdAt === "string" ? goal.createdAt : new Date().toISOString(),
      updatedAt: typeof goal.updatedAt === "string" ? goal.updatedAt : new Date().toISOString()
    };
  }

  function saveGoal(goal) {
    const normalizedGoal = normalizeGoal(goal);
    try {
      if (normalizedGoal) localStorage.setItem(goalStorageKey, JSON.stringify(normalizedGoal));
      else localStorage.removeItem(goalStorageKey);
      return true;
    } catch (error) {
      return false;
    }
  }

  function loadGoal() {
    try {
      return normalizeGoal(JSON.parse(localStorage.getItem(goalStorageKey)));
    } catch (error) {
      return null;
    }
  }

  function clearGoal() {
    return saveGoal(null);
  }

  function clearAllData() {
    applicationStorageKeys.forEach((key) => localStorage.removeItem(key));
  }

  window.TaskStorage = { saveTasks, loadTasks, loadWeeklyState, updateTask, deleteTask, clearWeek, getWeekId, normalizeTask, saveGoal, loadGoal, clearGoal, clearAllData, normalizeGoal, getWeekStatistics };
})();