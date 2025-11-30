import { createClient } from "https://esm.sh/@supabase/supabase-js";

const SUPABASE_URL = "https://mxtoeumnaciwrojekqar.supabase.com";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im14dG9ldW1uYWNpd3JvamVrcWFyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA3MzQxMzAsImV4cCI6MjA3NjMxMDEzMH0.l9GrxbS7rAPNBjWYJ0tUdDgly_hLogY9FYr6c59lBzQ";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elements
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const loginMessage = document.getElementById("loginMessage");

const adminPanel = document.getElementById("admin-panel");
const workerPanel = document.getElementById("worker-panel");

const surveyTitle = document.getElementById("surveyTitle");
const surveyDesc = document.getElementById("surveyDesc");
const createSurveyBtn = document.getElementById("createSurveyBtn");

const selectSurvey = document.getElementById("selectSurvey");
const qLanguage = document.getElementById("qLanguage");
const qPrompt = document.getElementById("qPrompt");
const qType = document.getElementById("qType");
const qRequired = document.getElementById("qRequired");
const addQuestionBtn = document.getElementById("addQuestionBtn");

const optLabel = document.getElementById("optLabel");
const optValue = document.getElementById("optValue");
const optFail = document.getElementById("optFail");
const addOptionBtn = document.getElementById("addOptionBtn");
const adminStatus = document.getElementById("adminStatus");

const reportsTable = document.getElementById("reportsTable");
const detailPanel = document.getElementById("detailPanel");

const workerSurveySelect = document.getElementById("workerSurveySelect");
const workerName = document.getElementById("workerName");
const workerEmail = document.getElementById("workerEmail");
const startSurveyBtn = document.getElementById("startSurveyBtn");

const timerEl = document.getElementById("timer");
const questionsPanel = document.getElementById("questionsPanel");
const qList = document.getElementById("qList");
const submitSurveyBtn = document.getElementById("submitSurveyBtn");
const submitStatus = document.getElementById("submitStatus");

let session = null;
let profileRole = null;
let currentQuestionIds = [];
let selectedQuestionIdForOptions = null;
let countdownInterval = null;

// Auth
loginBtn.addEventListener("click", async () => {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    loginMessage.textContent = error.message;
    return;
  }
  loginMessage.textContent = "Logged in.";
  await loadRoleAndInit();
});

logoutBtn.addEventListener("click", async () => {
  await supabase.auth.signOut();
  loginMessage.textContent = "Logged out.";
  adminPanel.classList.add("d-none");
  workerPanel.classList.add("d-none");
});

// Load role from JWT
async function loadRoleAndInit() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  // Supabase: set user metadata like { role: 'admin' } at signup/admin creation time.
  // We'll read it from user.app_metadata.role or user.user_metadata.role
  profileRole = user.app_metadata?.role || user.user_metadata?.role || "worker";

  if (profileRole === "admin") {
    adminPanel.classList.remove("d-none");
    workerPanel.classList.add("d-none");
    await refreshAdminSurveys();
    await refreshReports();
  } else {
    workerPanel.classList.remove("d-none");
    adminPanel.classList.add("d-none");
    await refreshWorkerSurveys();
  }
}

/* --------------------
   Admin: Create Survey
---------------------*/
createSurveyBtn.addEventListener("click", async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase
    .from("surveys")
    .insert({
      title: surveyTitle.value.trim(),
      description: surveyDesc.value.trim(),
      created_by: user.id
    });
  if (error) { adminStatus.textContent = error.message; return; }
  adminStatus.textContent = "Survey created.";
  surveyTitle.value = "";
  surveyDesc.value = "";
  await refreshAdminSurveys();
});

async function refreshAdminSurveys() {
  const { data, error } = await supabase.from("surveys").select("*").order("created_at", { ascending: false });
  if (error) { adminStatus.textContent = error.message; return; }
  selectSurvey.innerHTML = "";
  data.forEach(s => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.title;
    selectSurvey.appendChild(opt);
  });
}

/* --------------------
   Admin: Add Question
---------------------*/
addQuestionBtn.addEventListener("click", async () => {
  const survey_id = selectSurvey.value;
  if (!survey_id) { adminStatus.textContent = "Select a survey."; return; }

  const { data: q, error } = await supabase
    .from("questions")
    .insert({
      survey_id,
      language: qLanguage.value,
      prompt: qPrompt.value.trim(),
      type: qType.value,
      required: qRequired.checked,
      order_index: Date.now() // crude ordering
    })
    .select()
    .single();

  if (error) { adminStatus.textContent = error.message; return; }
  adminStatus.textContent = "Question added.";
  selectedQuestionIdForOptions = q.id;
  qPrompt.value = "";
});

/* --------------------
   Admin: Add Option
---------------------*/
addOptionBtn.addEventListener("click", async () => {
  if (!selectedQuestionIdForOptions) { adminStatus.textContent = "Add a question first."; return; }

  const { error } = await supabase
    .from("question_options")
    .insert({
      question_id: selectedQuestionIdForOptions,
      label: optLabel.value.trim(),
      value: optValue.value.trim(),
      is_fail_trigger: optFail.checked,
      order_index: Date.now()
    });

  if (error) { adminStatus.textContent = error.message; return; }
  adminStatus.textContent = "Option added.";
  optLabel.value = ""; optValue.value = ""; optFail.checked = false;
});

/* --------------------
   Admin: Reports
---------------------*/
async function refreshReports() {
  const { data, error } = await supabase
    .from("survey_sessions")
    .select("id, worker_name, worker_email, company, result, submitted_at, survey_id, status")
    .order("submitted_at", { ascending: false });
  if (error) { adminStatus.textContent = error.message; return; }

  reportsTable.innerHTML = "";
  data.forEach(row => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.worker_name || ""}</td>
      <td>${row.company || ""}</td>
      <td>${row.survey_id}</td>
      <td>${row.result || "-"}</td>
      <td>${row.submitted_at ? new Date(row.submitted_at).toLocaleString() : "-"}</td>
      <td><button class="btn btn-sm btn-outline-primary" data-id="${row.id}">View</button></td>
    `;
    reportsTable.appendChild(tr);
  });

  reportsTable.querySelectorAll("button[data-id]").forEach(btn => {
    btn.addEventListener("click", () => showSessionDetail(btn.dataset.id));
  });
}

async function showSessionDetail(sessionId) {
  // Load responses and questions
  const { data: responses, error } = await supabase
    .from("survey_responses")
    .select("id, question_id, answer, comment, created_at")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true });
  if (error) { detailPanel.textContent = error.message; return; }

  // Fetch questions + options for display
  const qIds = [...new Set(responses.map(r => r.question_id))];
  const { data: questions } = await supabase
    .from("questions")
    .select("*")
    .in("id", qIds);
  const { data: options } = await supabase
    .from("question_options")
    .select("*")
    .in("question_id", qIds);

  const qMap = new Map(questions.map(q => [q.id, q]));
  const optMap = new Map();
  options.forEach(o => {
    if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
    optMap.get(o.question_id).push(o);
  });

  let html = `<h6>Submission Detail</h6><ol class="list-group list-group-numbered">`;
  responses.forEach(r => {
    const q = qMap.get(r.question_id);
    const opts = optMap.get(r.question_id) || [];
    const selected = (r.answer?.selected) || [];
    html += `<li class="list-group-item">
      <div class="fw-bold">${q?.prompt || r.question_id}</div>
      <div class="small text-muted">Type: ${q?.type}</div>
      <div class="mt-1">Answer: ${Array.isArray(selected) ? selected.join(", ") : "-"}</div>
      ${opts.length ? `<div class="mt-1"><u>Options</u>: ${opts.map(o => `${o.label}${o.is_fail_trigger ? " (Fail)" : ""}`).join(", ")}</div>` : ""}
      ${r.comment ? `<div class="mt-1"><u>Comment</u>: ${r.comment}</div>` : ""}
    </li>`;
  });
  html += `</ol>`;
  detailPanel.innerHTML = html;
}

/* --------------------
   Worker: Start Survey
---------------------*/
async function refreshWorkerSurveys() {
  const { data, error } = await supabase.from("surveys").select("*").eq("is_active", true);
  if (error) { console.error(error); return; }
  workerSurveySelect.innerHTML = "";
  data.forEach(s => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.title;
    workerSurveySelect.appendChild(opt);
  });
}

startSurveyBtn.addEventListener("click", async () => {
  const survey_id = workerSurveySelect.value;
  const name = workerName.value.trim();
  const email = workerEmail.value.trim();
  if (!survey_id || !name || !email) { alert("Fill name/email and select survey."); return; }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) { alert("Login required."); return; }

  const start = new Date();
  const expires = new Date(start.getTime() + 10 * 60 * 1000);

  const { data: sessionRow, error } = await supabase
    .from("survey_sessions")
    .insert({
      survey_id,
      worker_name: name,
      worker_email: email,
      expires_at: expires.toISOString(),
      created_by: user.id
    })
    .select()
    .single();

  if (error) { alert(error.message); return; }
  session = sessionRow;

  await loadQuestions(survey_id);
  startCountdown(expires);
  questionsPanel.classList.remove("d-none");
});

async function loadQuestions(survey_id) {
  const { data: questions, error } = await supabase
    .from("questions")
    .select("*")
    .eq("survey_id", survey_id)
    .order("order_index", { ascending: true });
  if (error) { alert(error.message); return; }

  const qIds = questions.map(q => q.id);
  currentQuestionIds = qIds;
  const { data: options } = await supabase
    .from("question_options")
    .select("*")
    .in("question_id", qIds)
    .order("order_index", { ascending: true });

  const optMap = new Map();
  options.forEach(o => {
    if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
    optMap.get(o.question_id).push(o);
  });

  qList.innerHTML = "";
  questions.forEach(q => {
    const wrapper = document.createElement("div");
    wrapper.className = "mb-3 p-2 border rounded";
    wrapper.innerHTML = `
      <div class="fw-bold">${q.prompt}</div>
      <div class="small text-muted">(${q.type}) ${q.required ? "Required" : "Optional"} ${q.language !== 'EN' ? `| ${q.language}` : ""}</div>
      <div class="mt-2" data-qid="${q.id}"></div>
      <textarea class="form-control mt-2" placeholder="Add your comments here" data-comment="${q.id}"></textarea>
    `;
    const inputArea = wrapper.querySelector(`[data-qid="${q.id}"]`);
    const opts = optMap.get(q.id) || [];

    if (q.type === "multiple") {
      opts.forEach(o => {
        const id = `q_${q.id}_opt_${o.id}`;
        const label = document.createElement("label");
        label.className = "form-check";
        label.innerHTML = `
          <input class="form-check-input" type="checkbox" data-type="multiple" data-q="${q.id}" data-v="${o.value}" id="${id}">
          <span class="form-check-label">${o.label}</span>
        `;
        inputArea.appendChild(label);
      });
    } else if (q.type === "single") {
      opts.forEach(o => {
        const name = `q_single_${q.id}`;
        const id = `q_${q.id}_opt_${o.id}`;
        const label = document.createElement("label");
        label.className = "form-check";
        label.innerHTML = `
          <input class="form-check-input" name="${name}" type="radio" data-type="single" data-q="${q.id}" data-v="${o.value}" id="${id}">
          <span class="form-check-label">${o.label}</span>
        `;
        inputArea.appendChild(label);
      });
    } else {
      // data/info only: free text or display info; we keep comment as the input
      const info = document.createElement("div");
      info.className = "alert alert-secondary mt-2";
      info.textContent = "Information only (no correct response).";
      inputArea.appendChild(info);
    }

    qList.appendChild(wrapper);
  });
}

/* --------------------
   Countdown and Auto-end
---------------------*/
function startCountdown(expiresAt) {
  clearInterval(countdownInterval);
  function tick() {
    const now = new Date();
    const end = new Date(expiresAt);
    const diff = end - now;
    if (diff <= 0) {
      timerEl.textContent = "Time over — auto submitting...";
      clearInterval(countdownInterval);
      autoEndSession();
      return;
    }
    const m = Math.floor(diff / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    timerEl.textContent = `Time left: ${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  }
  tick();
  countdownInterval = setInterval(tick, 500);
}

async function autoEndSession() {
  // Save current answers, then finalize
  await saveAllResponses();
  await finalizeSession();
}

/* --------------------
   Submit manually
---------------------*/
submitSurveyBtn.addEventListener("click", async () => {
  await saveAllResponses();
  await finalizeSession();
});

async function saveAllResponses() {
  // For each question collect selected values and comment
  const payloads = [];
  currentQuestionIds.forEach(qid => {
    const commentEl = qList.querySelector(`[data-comment="${qid}"]`);
    const comment = commentEl?.value || "";

    // Collect multiple checkboxes
    const multiInputs = qList.querySelectorAll(`input[data-q="${qid}"][data-type="multiple"]`);
    const selectedMulti = Array.from(multiInputs)
      .filter(i => i.checked)
      .map(i => i.dataset.v);

    // Collect single radio
    const singleInputs = qList.querySelectorAll(`input[data-q="${qid}"][data-type="single"]`);
    const selectedSingle = Array.from(singleInputs)
      .filter(i => i.checked)
      .map(i => i.dataset.v);

    let selected = [];
    if (selectedMulti.length) selected = selectedMulti;
    else if (selectedSingle.length) selected = [selectedSingle[0]];

    payloads.push({ question_id: qid, answer: { selected }, comment });
  });

  // Upsert responses for session
  for (const p of payloads) {
    // Check if response exists
    const { data: existing } = await supabase
      .from("survey_responses")
      .select("id")
      .eq("session_id", session.id)
      .eq("question_id", p.question_id)
      .single();

    if (existing) {
      await supabase
        .from("survey_responses")
        .update({ answer: p.answer, comment: p.comment })
        .eq("id", existing.id);
    } else {
      await supabase
        .from("survey_responses")
        .insert({ session_id: session.id, question_id: p.question_id, answer: p.answer, comment: p.comment });
    }
  }

  submitStatus.textContent = "Responses saved.";
}

async function finalizeSession() {
  // Call the SQL function via RPC
  const { error } = await supabase.rpc("finalize_session", { p_session_id: session.id });
  if (error) { submitStatus.textContent = error.message; return; }

  // Reload session for result
  const { data: updated } = await supabase
    .from("survey_sessions")
    .select("*")
    .eq("id", session.id)
    .single();

  const result = updated?.result || "-";
  submitStatus.textContent = `Survey completed. Result: ${result}`;
  questionsPanel.classList.add("d-none");
  clearInterval(countdownInterval);
}
