// Frontend demo credentials only. Replace this configuration with real backend authentication in production.
const DEMO_AUTH = {
  userId: "shaikh009",
  password: "123456789"
};

const sessionKey = "student-discipline-authenticated";
const loginForm = document.querySelector("#login-form");
const userIdInput = document.querySelector("#user-id");
const passwordInput = document.querySelector("#password");
const rememberInput = document.querySelector("#remember-me");
const errorMessage = document.querySelector("#login-error");
const loginButton = document.querySelector("#login-button");

function isAuthenticated() {
  return sessionStorage.getItem(sessionKey) === "true";
}

function redirectToDashboard() {
  window.location.replace("index.html");
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function setLoading(isLoading) {
  loginButton.disabled = isLoading;
  loginButton.textContent = isLoading ? "Signing in..." : "Log in";
}

if (isAuthenticated()) redirectToDashboard();

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showError("");
  const userId = userIdInput.value.trim();
  const password = passwordInput.value;
  if (!userId || !password) {
    showError("User ID and Password are required");
    return;
  }
  setLoading(true);
  window.setTimeout(() => {
    if (userId === DEMO_AUTH.userId && password === DEMO_AUTH.password) {
      sessionStorage.setItem(sessionKey, "true");
      if (rememberInput.checked) localStorage.setItem("student-discipline-remembered", "true");
      redirectToDashboard();
      return;
    }
    setLoading(false);
    showError("Invalid User ID or Password");
  }, 450);
});

document.querySelector("#toggle-password").addEventListener("click", () => {
  const isPassword = passwordInput.type === "password";
  passwordInput.type = isPassword ? "text" : "password";
  const button = document.querySelector("#toggle-password");
  button.textContent = isPassword ? "Hide" : "Show";
  button.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
  button.setAttribute("aria-pressed", String(isPassword));
});
