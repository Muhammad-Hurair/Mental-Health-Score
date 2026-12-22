const API_URL = "https://mental-health-score-rl2v.onrender.com/predict";

// Gauge maximum. This model's predictions fall on roughly a 0-10 scale.
const MAX_SCORE = 10;

const NUMERIC_FIELDS = [
  "Age", "Avg_Daily_Usage_Hours", "Daily_Unlocks", "Study_Hours",
  "Physical_Activity_Hours", "Sleep_Hours_Per_Night",
];

const $ = (id) => document.getElementById(id);
const form = $("form");
const result = $("result");

/** Returns a message for an invalid field, or "" if it is valid. */
function fieldProblem(field) {
  const name = field.parentElement.firstChild.textContent.trim();
  const v = field.validity;
  if (v.badInput) return `${name}: enter a number.`;
  if (v.valueMissing) return `${name} is required.`;
  if (v.rangeUnderflow) return `${name} must be at least ${field.min}.`;
  if (v.rangeOverflow) return `${name} must be at most ${field.max}.`;
  if (v.stepMismatch) return `${name} must be a whole number.`;
  return "";
}

/** Marks invalid fields and returns true when the whole form is valid. */
function validate() {
  let first = null;
  for (const field of form.querySelectorAll("input, select")) {
    const problem = fieldProblem(field);
    field.setAttribute("aria-invalid", Boolean(problem));
    if (problem && !first) first = { field, problem };
  }
  if (!first) return true;
  showError(first.problem);
  first.field.focus();
  return false;
}

/** Builds the request body with numbers converted using Number(). */
function buildPayload() {
  const data = Object.fromEntries(new FormData(form));
  NUMERIC_FIELDS.forEach((key) => (data[key] = Number(data[key])));
  return data;
}

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}

/** Turns a FastAPI error response into readable text. */
async function apiError(response) {
  const body = await response.json().catch(() => null);
  if (Array.isArray(body?.detail)) {
    return body.detail.map((d) => `${d.loc.at(-1)}: ${d.msg}`).join("; ");
  }
  return body?.detail || `The server returned error ${response.status}. Check the FastAPI terminal for details.`;
}

/** Puts the result card back to its empty or loading state. */
function resetResult(message, loading = false) {
  result.className = loading ? "loading" : "";
  $("arc").style.cssText = "";
  $("score").textContent = "–";
  $("status").textContent = message;
  $("again").hidden = true;
}

function showScore(score) {
  result.className = "done";
  $("score").textContent = score; // shown exactly as received
  const percent = Math.min(Math.max((score / MAX_SCORE) * 100, 0), 100);
  $("arc").style.opacity = 1;
  $("arc").style.strokeDashoffset = 100 - percent;
  $("status").textContent = "Prediction complete.";
  $("again").hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  if (!validate()) return;

  const button = $("submit");
  button.disabled = true;
  button.textContent = "Predicting…";
  resetResult("Waiting for the model…", true);
  result.scrollIntoView({ behavior: "smooth", block: "nearest" });

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload()),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error(await apiError(response));

    const { predicted_mental_health_score: score } = await response.json();
    if (typeof score !== "number") throw new Error("The response did not contain a score.");
    showScore(score);
  } catch (error) {
    resetResult("No prediction yet.");
    if (error.name === "TimeoutError") showError("The server took too long to respond. Try again.");
    else if (error instanceof TypeError) showError("Cannot reach the API. Make sure FastAPI is running at http://127.0.0.1:8000.");
    else showError(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Predict Mental Health Score";
  }
});

// Clear a field's error styling once the person edits it
form.addEventListener("input", (e) => e.target.removeAttribute("aria-invalid"));

$("again").addEventListener("click", () => {
  form.reset();
  showError("");
  resetResult("Fill in the form to see a prediction.");
  form.querySelector("input").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
});
