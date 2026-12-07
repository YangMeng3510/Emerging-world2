const screens = document.querySelectorAll("[data-screen]");
const grid = document.querySelector("[data-grid]");
const progress = document.querySelector("[data-progress]");
const attemptLabel = document.querySelector("[data-attempt-label]");
const conversation = document.querySelector("[data-conversation]");
const messageForm = document.querySelector("[data-message-form]");
const messageInput = document.querySelector("#message-input");
const sendButton = document.querySelector(".send-button");
const chatHistory = [];
let attempt = 1;

const scenes = [
  "url(/1.jpg)",
  "url(/2.jpg)",
];

function showScreen(name) {
  screens.forEach((screen) => {
    const active = screen.dataset.screen === name;
    screen.hidden = !active;
    screen.classList.toggle("is-active", active);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderGrid() {
  grid.innerHTML = "";
  const scene = scenes[attempt - 1];
  for (let index = 0; index < 16; index += 1) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.setAttribute("aria-label", `Select image square ${index + 1}`);
    tile.style.setProperty("--scene", scene);
    tile.style.setProperty("--x", `${(index % 4) * 33.333}%`);
    tile.style.setProperty("--y", `${Math.floor(index / 4) * 33.333}%`);
    tile.addEventListener("click", () => tile.classList.toggle("is-selected"));
    grid.appendChild(tile);
  }
  attemptLabel.textContent = `${String(attempt).padStart(2, "0")} / 02`;
  progress.style.width = attempt === 1 ? "50%" : "100%";
}

document.querySelector('[data-action="start"]').addEventListener("click", () => {
  attempt = 1;
  renderGrid();
  showScreen("captcha");
});

document.querySelector('[data-action="refresh"]').addEventListener("click", renderGrid);

document.querySelector('[data-action="verify"]').addEventListener("click", () => {
  showScreen("failed");
});

document.querySelector('[data-action="continue"]').addEventListener("click", () => {
  if (attempt === 1) {
    attempt = 2;
    renderGrid();
    showScreen("captcha");
    return;
  }
  showScreen("dialogue");
});

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  const userMessage = document.createElement("p");
  userMessage.className = "message-user";
  userMessage.textContent = text;
  conversation.appendChild(userMessage);
  chatHistory.push({ role: "user", parts: [{ text }] });
  messageInput.value = "";
  messageInput.disabled = true;
  sendButton.disabled = true;

  const pendingReply = document.createElement("p");
  pendingReply.className = "message-reply message-pending";
  pendingReply.textContent = "Thinking...";
  conversation.appendChild(pendingReply);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: chatHistory }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Gemini request failed");

    pendingReply.remove();
    const reply = document.createElement("p");
    reply.className = "message-reply";
    reply.textContent = result.reply;
    conversation.appendChild(reply);
    chatHistory.push({ role: "model", parts: [{ text: result.reply }] });
  } catch (error) {
    pendingReply.textContent = `Unable to connect to AI: ${error.message}`;
    pendingReply.classList.add("message-error");
    chatHistory.pop();
  } finally {
    messageInput.disabled = false;
    sendButton.disabled = false;
    messageInput.focus();
  }
});