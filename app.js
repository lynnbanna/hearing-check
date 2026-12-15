{
// =========================================================
// Storage — localStorage, with an in-memory fallback when a browser blocks it
// =========================================================
const store = (() => {
  try {
    localStorage.setItem("__hc_test", "1");
    localStorage.removeItem("__hc_test");
    return localStorage;
  } catch {
    const mem = {};
    document.getElementById("storage-banner").classList.remove("hidden");
    return {
      getItem: (k) => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; },
    };
  }
})();

const USERS_KEY = "hc_users";
const SESSION_KEY = "hc_session";

const getUsers = () => { try { return JSON.parse(store.getItem(USERS_KEY) || "{}"); } catch { return {}; } };
const saveUsers = (u) => store.setItem(USERS_KEY, JSON.stringify(u));
const currentEmail = () => store.getItem(SESSION_KEY);
const currentUser = () => getUsers()[currentEmail()];

function updateUser(changes) {
  const users = getUsers();
  users[currentEmail()] = { ...users[currentEmail()], ...changes };
  saveUsers(users);
}

// SHA-256: uses the browser's crypto when available, otherwise a pure-JS version
// (crypto.subtle is missing on plain-http pages, e.g. a phone on the local network)
function sha256js(text) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const bytes = new TextEncoder().encode(text);
  const len = bytes.length;
  const total = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 4, (len * 8) >>> 0);
  dv.setUint32(total - 8, Math.floor((len * 8) / 2 ** 32));
  const W = new Uint32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, "0")).join("");
}

async function hash(text) {
  try {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch { /* fall through */ }
  return sha256js(text);
}

// =========================================================
// Helpers
// =========================================================
const $ = (id) => document.getElementById(id);
const icon = (name, cls = "icon") => `<svg class="${cls}"><use href="#i-${name}"/></svg>`;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (isIOS) document.documentElement.classList.add("is-ios");

function setFieldError(input, msg) {
  const field = input.closest(".field");
  field.classList.toggle("invalid", !!msg);
  field.querySelector(".field-error").textContent = msg || "";
  input.setAttribute("aria-invalid", msg ? "true" : "false");
  return !msg;
}

function clearErrorsOnInput(form) {
  form.addEventListener("input", (e) => {
    const field = e.target.closest(".field");
    if (field && field.classList.contains("invalid")) setFieldError(e.target, "");
  });
}

function showAlert(el, msg) {
  if (!msg) return el.classList.add("hidden");
  el.innerHTML = `${icon("alert")}<span></span>`;
  el.querySelector("span").textContent = msg;
  el.classList.remove("hidden");
}

function setLoading(btn, on) {
  btn.classList.toggle("loading", on);
  btn.disabled = on;
}

function toast(msg, type = "success") {
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = `${icon(type === "error" ? "alert" : "check")}<span></span>`;
  t.querySelector("span").textContent = msg;
  $("toasts").appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 200); }, 2600);
}

const initials = (name) =>
  name.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase();

const localISODate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseLocalDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const formatDate = (ts) => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const formatTime = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function ageFrom(dob) {
  const b = parseLocalDate(dob), n = new Date();
  let age = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) age--;
  return age;
}

// Decorative waveform on the sign-in panel
(() => {
  const svg = $("wave");
  const n = 56, w = 400 / n;
  svg.innerHTML = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const env = Math.sin(Math.PI * t) ** 0.8;
    const h = 8 + 104 * env * (0.35 + 0.65 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)));
    return `<rect x="${(i * w + w * 0.25).toFixed(1)}" y="${(60 - h / 2).toFixed(1)}" width="${(w * 0.5).toFixed(1)}" height="${h.toFixed(1)}" rx="${(w * 0.25).toFixed(1)}" opacity="${(0.35 + 0.65 * env).toFixed(2)}"/>`;
  }).join("");
})();

// =========================================================
// Views & routing
// =========================================================
const AUTH_VIEWS = ["login", "signup"];
const TABS = ["test", "history", "profile"];

function show(view) {
  const isAuth = AUTH_VIEWS.includes(view);
  $("auth-shell").classList.toggle("hidden", !isAuth);
  $("app-shell").classList.toggle("hidden", isAuth);
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  $("view-" + view).classList.remove("hidden");
  document.querySelectorAll("#tabs a").forEach((a) => {
    if (a.dataset.tab === view) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("tabs").classList.toggle("hidden", isAuth || view === "setup" && !currentUser()?.profile);
  if (!isAuth) renderHeader();
  if (view === "test") renderTest();
  if (view === "history") renderHistory();
  if (view === "profile") renderProfile();
  window.scrollTo(0, 0);
}

function route() {
  const user = currentUser();
  if (!user) return show("login");
  if (!user.profile) return openSetup(false);
  const tab = location.hash.slice(1);
  const target = TABS.includes(tab) ? tab : "test";
  if (target !== "test" && currentRun) { cancelTest(); resetTestUI(); }
  show(target);
}

window.addEventListener("hashchange", route);
document.querySelectorAll("#tabs a, .avatar-link").forEach((a) =>
  a.addEventListener("click", () => {
    // same-hash clicks don't fire hashchange (e.g. leaving the edit form via the Profile tab)
    if (location.hash === a.getAttribute("href")) setTimeout(route);
  })
);

document.querySelectorAll("[data-go]").forEach((a) =>
  a.addEventListener("click", (e) => {
    e.preventDefault();
    showAlert($("login-error"), "");
    showAlert($("signup-error"), "");
    show(a.dataset.go);
  })
);

// =========================================================
// Password visibility toggle + strength meter
// =========================================================
document.querySelectorAll(".pw-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = btn.parentElement.querySelector("input");
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    btn.setAttribute("aria-pressed", String(reveal));
    btn.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
    btn.querySelector("use").setAttribute("href", reveal ? "#i-eye-off" : "#i-eye");
  });
});

function passwordScore(pw) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length >= 12) s++;
  return Math.max(1, Math.min(4, s));
}
const STRENGTH_LABELS = ["", "Weak", "Fair", "Good", "Strong"];

const signupForm = $("form-signup");
function updateSignupHints() {
  const pw = signupForm.password.value;
  const meter = $("pw-strength");
  const score = passwordScore(pw);
  meter.dataset.score = score;
  meter.querySelector(".strength-label").textContent = STRENGTH_LABELS[score];

  const hint = $("match-hint");
  const confirm = signupForm.confirm.value;
  if (!confirm) { hint.textContent = ""; hint.className = "field-hint match-hint"; return; }
  const ok = confirm === pw;
  hint.className = `field-hint match-hint ${ok ? "ok" : "bad"}`;
  hint.innerHTML = `${icon(ok ? "check" : "x")}<span>${ok ? "Passwords match" : "Passwords don't match yet"}</span>`;
}
signupForm.password.addEventListener("input", updateSignupHints);
signupForm.confirm.addEventListener("input", updateSignupHints);

// =========================================================
// Sign up
// =========================================================
clearErrorsOnInput(signupForm);
signupForm.terms.addEventListener("change", () => ($("terms-error").textContent = ""));

signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const email = f.email.value.trim().toLowerCase();
  showAlert($("signup-error"), "");

  let ok = true;
  ok &= setFieldError(f.email, !email ? "Enter your email address." : !EMAIL_RE.test(email) ? "Enter a valid email address." : "");
  ok &= setFieldError(f.password, !f.password.value ? "Create a password." : f.password.value.length < 8 ? "Use at least 8 characters." : "");
  ok &= setFieldError(f.confirm, !f.confirm.value ? "Confirm your password." : f.confirm.value !== f.password.value ? "Passwords do not match." : "");
  $("terms-error").textContent = f.terms.checked ? "" : "Please confirm to continue.";
  ok &= f.terms.checked;
  if (!ok) return f.querySelector(".invalid input, [name=terms]:not(:checked)")?.focus();

  const users = getUsers();
  if (users[email]) return showAlert($("signup-error"), "An account with this email already exists. Try logging in instead.");

  const btn = f.querySelector("[type=submit]");
  setLoading(btn, true);
  users[email] = { email, password: await hash(f.password.value), profile: null, results: [], createdAt: Date.now() };
  saveUsers(users);
  store.setItem(SESSION_KEY, email);
  setLoading(btn, false);
  f.reset();
  updateSignupHints();
  toast("Account created");
  route();
});

// =========================================================
// Log in
// =========================================================
const loginForm = $("form-login");
clearErrorsOnInput(loginForm);

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const email = f.email.value.trim().toLowerCase();
  showAlert($("login-error"), "");

  let ok = true;
  ok &= setFieldError(f.email, !email ? "Enter your email address." : !EMAIL_RE.test(email) ? "Enter a valid email address." : "");
  ok &= setFieldError(f.password, !f.password.value ? "Enter your password." : "");
  if (!ok) return f.querySelector(".invalid input")?.focus();

  const btn = f.querySelector("[type=submit]");
  setLoading(btn, true);
  const user = getUsers()[email];
  const valid = user && user.password === (await hash(f.password.value));
  setLoading(btn, false);
  if (!valid) {
    showAlert($("login-error"), "That email and password combination doesn't match our records.");
    f.password.value = "";
    return;
  }
  store.setItem(SESSION_KEY, email);
  f.reset();
  if (!TABS.includes(location.hash.slice(1))) history.replaceState(null, "", "#test");
  route();
});

// =========================================================
// Header
// =========================================================
function renderHeader() {
  const user = currentUser();
  $("avatar").textContent = initials(user?.profile?.fullName || user?.email || "?");
}

// =========================================================
// Personal info (setup + edit)
// =========================================================
const COUNTRIES = [
  ["AF","Afghanistan","+93"],["AL","Albania","+355"],["DZ","Algeria","+213"],["AR","Argentina","+54"],["AM","Armenia","+374"],
  ["AU","Australia","+61"],["AT","Austria","+43"],["AZ","Azerbaijan","+994"],["BH","Bahrain","+973"],["BD","Bangladesh","+880"],
  ["BE","Belgium","+32"],["BR","Brazil","+55"],["BG","Bulgaria","+359"],["CA","Canada","+1"],["CL","Chile","+56"],
  ["CN","China","+86"],["CO","Colombia","+57"],["HR","Croatia","+385"],["CY","Cyprus","+357"],["CZ","Czechia","+420"],
  ["DK","Denmark","+45"],["EG","Egypt","+20"],["EE","Estonia","+372"],["ET","Ethiopia","+251"],["FI","Finland","+358"],
  ["FR","France","+33"],["GE","Georgia","+995"],["DE","Germany","+49"],["GH","Ghana","+233"],["GR","Greece","+30"],
  ["HK","Hong Kong","+852"],["HU","Hungary","+36"],["IS","Iceland","+354"],["IN","India","+91"],["ID","Indonesia","+62"],
  ["IR","Iran","+98"],["IQ","Iraq","+964"],["IE","Ireland","+353"],["IL","Israel","+972"],["IT","Italy","+39"],
  ["JP","Japan","+81"],["JO","Jordan","+962"],["KZ","Kazakhstan","+7"],["KE","Kenya","+254"],["KW","Kuwait","+965"],
  ["LV","Latvia","+371"],["LB","Lebanon","+961"],["LY","Libya","+218"],["LT","Lithuania","+370"],["LU","Luxembourg","+352"],
  ["MY","Malaysia","+60"],["MT","Malta","+356"],["MX","Mexico","+52"],["MA","Morocco","+212"],["NL","Netherlands","+31"],
  ["NZ","New Zealand","+64"],["NG","Nigeria","+234"],["NO","Norway","+47"],["OM","Oman","+968"],["PK","Pakistan","+92"],
  ["PS","Palestine","+970"],["PE","Peru","+51"],["PH","Philippines","+63"],["PL","Poland","+48"],["PT","Portugal","+351"],
  ["QA","Qatar","+974"],["RO","Romania","+40"],["RU","Russia","+7"],["SA","Saudi Arabia","+966"],["RS","Serbia","+381"],
  ["SG","Singapore","+65"],["SK","Slovakia","+421"],["SI","Slovenia","+386"],["ZA","South Africa","+27"],["KR","South Korea","+82"],
  ["ES","Spain","+34"],["LK","Sri Lanka","+94"],["SD","Sudan","+249"],["SE","Sweden","+46"],["CH","Switzerland","+41"],
  ["SY","Syria","+963"],["TW","Taiwan","+886"],["TH","Thailand","+66"],["TN","Tunisia","+216"],["TR","Türkiye","+90"],
  ["UA","Ukraine","+380"],["AE","United Arab Emirates","+971"],["GB","United Kingdom","+44"],["US","United States","+1"],
  ["UY","Uruguay","+598"],["UZ","Uzbekistan","+998"],["VE","Venezuela","+58"],["VN","Vietnam","+84"],["YE","Yemen","+967"],
];
const countryByIso = Object.fromEntries(COUNTRIES.map(([iso, name, dial]) => [iso, { iso, name, dial }]));

const ccSelect = $("p-cc");
ccSelect.innerHTML = COUNTRIES.map(([iso, name, dial]) => `<option value="${iso}">${name} (${dial})</option>`).join("");

function guessCountry() {
  for (const lang of navigator.languages || [navigator.language]) {
    const region = (lang.split("-")[1] || "").toUpperCase();
    if (countryByIso[region]) return region;
  }
  return "US";
}
function renderCC() {
  const c = countryByIso[ccSelect.value] || countryByIso.US;
  $("cc-display").innerHTML = `<span class="iso">${c.iso}</span><span>${c.dial}</span>`;
}
ccSelect.addEventListener("change", renderCC);

$("p-phone").addEventListener("input", (e) => {
  const cleaned = e.target.value.replace(/[^\d\s\-()]/g, "");
  if (cleaned !== e.target.value) e.target.value = cleaned;
});

const profileForm = $("form-profile");
clearErrorsOnInput(profileForm);
profileForm.addEventListener("change", (e) => {
  if (e.target.name === "gender") {
    const field = e.target.closest(".field");
    field.classList.remove("invalid");
    field.querySelector(".field-error").textContent = "";
  }
});

let editingProfile = false;
function openSetup(editing) {
  editingProfile = editing;
  const p = (editing && currentUser().profile) || {};
  const f = profileForm;
  f.reset();
  f.querySelectorAll(".field").forEach((x) => x.classList.remove("invalid"));
  f.querySelectorAll(".field-error").forEach((x) => (x.textContent = ""));
  f.fullName.value = p.fullName || "";
  f.dob.value = p.dob || "";
  f.querySelectorAll("[name=gender]").forEach((r) => (r.checked = r.value === p.gender));
  ccSelect.value = p.phoneCountry && countryByIso[p.phoneCountry] ? p.phoneCountry : guessCountry();
  f.phone.value = p.phone || "";
  f.dob.max = localISODate();
  renderCC();

  $("stepper").classList.toggle("hidden", editing);
  $("btn-cancel-profile").classList.toggle("hidden", !editing);
  $("profile-title").textContent = editing ? "Edit personal information" : "Tell us about yourself";
  $("profile-sub").textContent = editing
    ? "Keep your details up to date."
    : "This helps put your results in context. You can change it later.";
  $("profile-submit-label").textContent = editing ? "Save changes" : "Save and continue";
  show("setup");
}

$("btn-edit-profile").addEventListener("click", () => openSetup(true));
$("btn-cancel-profile").addEventListener("click", () => show("profile"));

profileForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const name = f.fullName.value.trim().replace(/\s+/g, " ");
  const dob = f.dob.value;
  const gender = f.querySelector("[name=gender]:checked")?.value || "";
  const digits = f.phone.value.replace(/\D/g, "");

  let dobErr = "";
  if (!dob) dobErr = "Enter your date of birth.";
  else if (dob > localISODate()) dobErr = "Date of birth can't be in the future.";
  else if (ageFrom(dob) > 120) dobErr = "Please check the year.";

  let ok = true;
  ok &= setFieldError(f.fullName, !name ? "Enter your full name." : name.length < 2 ? "Name looks too short." : "");
  ok &= setFieldError(f.dob, dobErr);
  const gField = f.querySelector(".segmented").closest(".field");
  gField.classList.toggle("invalid", !gender);
  gField.querySelector(".field-error").textContent = gender ? "" : "Select an option.";
  ok &= !!gender;
  ok &= setFieldError(f.phone, !digits ? "Enter your phone number." : digits.length < 6 || digits.length > 14 ? "Enter a valid phone number." : "");
  if (!ok) return f.querySelector(".invalid input")?.focus();

  const c = countryByIso[ccSelect.value];
  updateUser({
    profile: {
      fullName: name,
      dob,
      gender,
      phoneCountry: c.iso,
      phoneDial: c.dial,
      phone: f.phone.value.trim(),
      phoneE164: c.dial + digits.replace(/^0+/, ""),
    },
  });
  if (editingProfile) {
    toast("Personal info updated");
    show("profile");
  } else {
    toast("Profile saved. You're all set!");
    history.replaceState(null, "", "#test");
    route();
  }
});

// =========================================================
// Test tab
// =========================================================
const FREQUENCIES = [500, 1000, 2000, 4000];
const EARS = {
  right: { letter: "R", word: "Right", channel: 1, step: 3 }, // stereo channel 1 = right
  left: { letter: "L", word: "Left", channel: 0, step: 4 },   // stereo channel 0 = left
};
const STEP_ORDER = ["prepare", "check", "right", "left", "result"];

function greetingWord() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function renderTest() {
  const user = currentUser();
  $("user-name").textContent = user.profile.fullName.split(" ")[0];
  $("greet-time").textContent = greetingWord();
  renderLatest();
}

function scoreText(r) {
  return r.ears
    ? `Right ${r.ears.right.heardCount}/4, Left ${r.ears.left.heardCount}/4`
    : `${Number(r.heardCount)}/4 heard`;
}

function renderLatest() {
  const results = currentUser()?.results || [];
  const last = results[results.length - 1];
  const el = $("latest");
  const hide = !last || !$("step-prepare").offsetParent;
  el.classList.toggle("hidden", hide);
  if (hide) return;
  el.innerHTML = `
    <span class="h-icon ${last.passed ? "pass" : "fail"}">${icon(last.passed ? "check" : "x")}</span>
    <span class="grow"><strong>Last test: ${last.passed ? "Pass" : "Fail"} · ${esc(scoreText(last))}</strong><span>${esc(formatDate(last.date))} · See all results</span></span>
    ${icon("chevron-right")}`;
}

let testStep = "prepare";
let runningEar = null;
let rightResult = null; // right-ear result, kept until the left ear is done
let finalEars = null;   // both ears, shown on the final results screen
const earChecked = { right: false, left: false };

// name: prepare | check | right | left | running | result
function setStep(name, { scroll = true } = {}) {
  const panelFor = { prepare: "step-prepare", check: "step-check", right: "step-ear", left: "step-ear", running: "test-running", "right-result": "step-ear-result", "left-result": "step-ear-result", result: "test-result" };
  document.querySelectorAll(".tstep").forEach((el) => el.classList.add("hidden"));
  $(panelFor[name]).classList.remove("hidden");
  testStep = name;
  if (name === "right" || name === "left") fillEarIntro(name);
  if (name === "check") updateCheckUI();

  const earDone = name.endsWith("-result") && name !== "result";
  const cur = STEP_ORDER.indexOf(name === "running" ? runningEar : earDone ? name.replace("-result", "") : name);
  document.querySelectorAll("#test-stepper li").forEach((li, i) => {
    const done = i < cur || ((name === "result" || earDone) && i === cur);
    li.classList.toggle("done", done);
    li.classList.toggle("current", i === cur && !done);
    li.querySelector(".step-dot").innerHTML = done ? icon("check") : String(i + 1);
  });
  renderLatest();
  if (scroll) $("test-stepper").scrollIntoView({ block: "start", behavior: "smooth" });
}

function fillEarIntro(ear) {
  const e = EARS[ear];
  $("step-ear").dataset.ear = ear;
  $("ear-hero-letter").textContent = e.letter;
  $("ear-hero-word").textContent = `${e.word} ear`;
  $("ear-badge").textContent = `Step ${e.step} of 5 · ${e.word} ear`;
  $("ear-title").textContent = ear === "right" ? "Right ear test" : "Now your left ear";
  $("ear-lead").innerHTML = ear === "right"
    ? `You'll hear beeps in your <strong>right ear only</strong>. Your left ear stays silent.`
    : `Right ear done. Now you'll hear beeps in your <strong>left ear only</strong>. Your right ear stays silent.`;
  $("btn-start-ear-label").textContent = `Start ${ear} ear test`;
  $("btn-ear-back").classList.toggle("hidden", ear === "left");
}

function resetTestUI() {
  rightResult = null;
  finalEars = null;
  runningEar = null;
  stopKeepAlive();
  setStep("prepare", { scroll: false });
}

// =========================================================
// History tab
// =========================================================
function renderHistory() {
  const results = currentUser().results || [];
  const passes = results.filter((r) => r.passed).length;
  const last = results[results.length - 1];

  $("stats").innerHTML = `
    <div class="stat"><div class="stat-label">Tests taken</div><div class="stat-value">${results.length}</div></div>
    <div class="stat"><div class="stat-label">Pass rate</div><div class="stat-value">${results.length ? Math.round((passes / results.length) * 100) : "—"}${results.length ? "<small>%</small>" : ""}</div></div>
    <div class="stat"><div class="stat-label">Last result</div><div class="stat-value ${last ? (last.passed ? "pass" : "fail") : ""}">${last ? (last.passed ? "Pass" : "Fail") : "—"}</div></div>`;

  // per-ear stats only exist for tests taken since ears were tested separately
  const earTests = results.filter((r) => r.ears);
  $("freq-panel").classList.toggle("hidden", !earTests.length);
  const pctFor = (ear, f) => {
    const runs = earTests.map((r) => r.ears[ear].results.find((x) => x.freq === f)).filter(Boolean);
    return runs.length ? Math.round((runs.filter((x) => x.heard).length / runs.length) * 100) : 0;
  };
  $("freq-bars").innerHTML = FREQUENCIES.map((f) => `
    <div class="bar-row pair">
      <span class="lbl">${f.toLocaleString()}<small>Hz</small></span>
      <div class="bar-pair">
        ${["right", "left"].map((ear) => {
          const pct = pctFor(ear, f);
          return `<div class="bar-line">
            <span class="side">${EARS[ear].letter}</span>
            <div class="bar-track" role="img" aria-label="${EARS[ear].word} ear, ${f} Hz heard in ${pct}% of tests"><div class="bar-fill ${pct < 50 ? "low" : ""}" style="width:${pct}%"></div></div>
            <span class="pct">${pct}%</span>
          </div>`;
        }).join("")}
      </div>
    </div>`).join("");

  $("btn-clear").classList.toggle("hidden", !results.length);
  resetClear();

  const list = $("history");
  if (!results.length) {
    list.innerHTML = `<li class="empty">${icon("clock")}<strong>No tests yet</strong><span>Take your first test and your results will appear here.</span><a class="btn btn-primary btn-sm" href="#test" style="margin-top:8px">Go to test</a></li>`;
    return;
  }
  const dots = (arr) => (arr || []).map((x) => `<i class="${x.heard ? "ok" : ""}"></i>`).join("");
  const dotTitle = (arr) => (arr || []).map((x) => `${x.freq} Hz: ${x.heard ? "heard" : "not heard"}`).join(", ");
  list.innerHTML = results.slice().reverse().map((r) => {
    const detail = r.ears
      ? `<div class="h-ears">${["right", "left"].map((ear) => `
          <div class="h-ear" title="${EARS[ear].word} ear: ${dotTitle(r.ears[ear].results)}">
            <span class="side">${EARS[ear].letter}</span>
            <span class="h-dots">${dots(r.ears[ear].results)}</span>
            <span class="h-score ${r.ears[ear].passed ? "" : "fail"}">${Number(r.ears[ear].heardCount)}/4</span>
          </div>`).join("")}</div>`
      : `<div class="h-ears"><div class="h-ear" title="${dotTitle(r.results)}"><span class="side">Both</span><span class="h-dots">${dots(r.results)}</span><span class="h-score">${Number(r.heardCount)}/4</span></div></div>`;
    return `
    <li>
      <span class="h-icon ${r.passed ? "pass" : "fail"}">${icon(r.passed ? "check" : "x")}</span>
      <div class="h-main"><strong>${r.passed ? "Pass" : "Fail"}</strong><span>${esc(formatDate(r.date))} · ${esc(formatTime(r.date))}</span></div>
      ${detail}
    </li>`;
  }).join("");
}

let clearTimer = null;
function resetClear() {
  clearTimeout(clearTimer);
  $("btn-clear").classList.remove("confirm");
  $("btn-clear").querySelector("span").textContent = "Clear history";
}
$("btn-clear").addEventListener("click", () => {
  const btn = $("btn-clear");
  if (!btn.classList.contains("confirm")) {
    btn.classList.add("confirm");
    btn.querySelector("span").textContent = "Tap again to delete all";
    clearTimer = setTimeout(resetClear, 4000);
    return;
  }
  updateUser({ results: [] });
  renderHistory();
  toast("History cleared");
});

// =========================================================
// Profile tab
// =========================================================
function renderProfile() {
  const user = currentUser();
  const p = user.profile;
  $("avatar-lg").textContent = initials(p.fullName);
  $("pf-name").textContent = p.fullName;
  $("pf-email").textContent = user.email;

  const dobText = p.dob ? `${parseLocalDate(p.dob).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} (age ${ageFrom(p.dob)})` : "—";
  const phoneText = p.phone ? `${p.phoneDial || ""} ${p.phone}`.trim() : "—";
  const rows = (pairs) => pairs.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  $("pf-details").innerHTML = rows([
    ["Full name", p.fullName],
    ["Date of birth", dobText],
    ["Gender", p.gender || "—"],
    ["Phone", phoneText],
  ]);
  $("pf-account").innerHTML = rows([
    ["Email", user.email],
    ["Member since", user.createdAt ? formatDate(user.createdAt) : "—"],
  ]);
}

$("btn-logout").addEventListener("click", () => {
  cancelTest();
  store.removeItem(SESSION_KEY);
  resetTestUI();
  history.replaceState(null, "", location.pathname + location.search);
  show("login");
  toast("You've been logged out");
});

// =========================================================
// Hearing test
// =========================================================
const LEVEL_DB = 20;
// Browsers cannot output a calibrated dB HL level. We map "20 dB" to a quiet
// digital level: gain = 10^((LEVEL_DB - REFERENCE_DB) / 20). Adjust
// REFERENCE_DB if you calibrate against a known headphone/volume setup.
const REFERENCE_DB = 70;
const GAIN = Math.pow(10, (LEVEL_DB - REFERENCE_DB) / 20); // about 0.003
const CHECK_GAIN = 0.08; // headphone check: clearly audible

const BEEPS_PER_TONE = 3;    // short beeps per frequency
const BEEP_MS = 300;
const BEEP_GAP_MS = 200;
const RESPONSE_WINDOW_MS = 2500; // time after beeps where a press still counts

let audioCtx = null;
let keepAlive = null;    // near-silent loop that keeps Bluetooth headphones awake
let listening = false;   // true while a tone (or its response window) is active
let heardThisTone = false;
let currentRun = null;   // { cancelled: bool } for the active test

class Cancelled extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait(ms, run) {
  await sleep(ms);
  if (run.cancelled) throw new Cancelled();
}

// Older iPhones (before iOS 16.4) mute Web Audio when the silent switch is on,
// unless an <audio> element is playing. A looping silent WAV fixes that.
let mediaUnlock = null;
function silentWavURL() {
  const n = 4000, buf = new Uint8Array(44 + n);
  const dv = new DataView(buf.buffer);
  const str = (o, s) => [...s].forEach((c, i) => (buf[o + i] = c.charCodeAt(0)));
  str(0, "RIFF"); dv.setUint32(4, 36 + n, true); str(8, "WAVEfmt ");
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
  str(36, "data"); dv.setUint32(40, n, true); buf.fill(128, 44);
  let bin = "";
  buf.forEach((b) => (bin += String.fromCharCode(b)));
  return "data:audio/wav;base64," + btoa(bin);
}
function unlockMediaChannel() {
  if (!isIOS || navigator.audioSession || mediaUnlock) return;
  mediaUnlock = document.createElement("audio");
  mediaUnlock.setAttribute("x-webkit-airplay", "deny");
  mediaUnlock.loop = true;
  mediaUnlock.src = silentWavURL();
  mediaUnlock.play().catch(() => {});
}

function stopKeepAlive() {
  if (!keepAlive) return;
  try { keepAlive.stop(); keepAlive.disconnect(); } catch {}
  keepAlive = null;
}
// Bluetooth headphones go to sleep during silence and clip the start of the
// next sound, so short beeps can vanish completely. A constant noise far
// below hearing level (about -80 dBFS) keeps the connection awake.
function startKeepAlive() {
  if (keepAlive || !audioCtx) return;
  const len = audioCtx.sampleRate;
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 1e-4;
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(audioCtx.destination);
  src.start();
  keepAlive = src;
}

// fresh: build a new audio context so it uses the current output device
// (for example headphones that were plugged in after the page loaded).
async function ensureAudio({ fresh = false } = {}) {
  // iOS 16.4+: play through the media channel so the silent switch doesn't mute the beeps
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  unlockMediaChannel();
  if (fresh && audioCtx && !currentRun) {
    stopKeepAlive();
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error("Web Audio not supported");
    audioCtx = new AC();
  }
  if (audioCtx.state !== "running") {
    await Promise.race([audioCtx.resume(), sleep(2000)]);
    if (audioCtx.state !== "running") throw new Error("Audio did not start");
  }
  startKeepAlive();
}

// Headphones connected or disconnected: start over with the new device next time.
navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  if (currentRun || !audioCtx) return;
  stopKeepAlive();
  audioCtx.close().catch(() => {});
  audioCtx = null;
});

function audioError() {
  toast("Sound couldn't start. Check your volume and headphones, then try again.", "error");
}

// Plays one beep into one ear only, using a stereo channel merger.
function playBeep(freq, ear, startAt, durMs = BEEP_MS, gainValue = GAIN) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const merger = audioCtx.createChannelMerger(2);
  osc.type = "sine";
  osc.frequency.value = freq;
  const end = startAt + durMs / 1000;
  // short ramps avoid audible clicks
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(gainValue, startAt + 0.02);
  gain.gain.setValueAtTime(gainValue, end - 0.02);
  gain.gain.linearRampToValueAtTime(0, end);
  osc.connect(gain);
  gain.connect(merger, 0, EARS[ear].channel); // other channel gets nothing = silent
  merger.connect(audioCtx.destination);
  osc.onended = () => { try { merger.disconnect(); } catch {} };
  osc.start(startAt);
  osc.stop(end);
}

async function playTone(freq, ear, run) {
  const t0 = audioCtx.currentTime + 0.05;
  for (let i = 0; i < BEEPS_PER_TONE; i++) {
    playBeep(freq, ear, t0 + (i * (BEEP_MS + BEEP_GAP_MS)) / 1000);
  }
  await wait(BEEPS_PER_TONE * (BEEP_MS + BEEP_GAP_MS), run);
}

// ---------- Step navigation ----------
$("btn-to-check").addEventListener("click", () => setStep("check"));
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => setStep(b.dataset.goto)));
$("btn-check-done").addEventListener("click", () => setStep("right"));
$("btn-ear-back").addEventListener("click", () => setStep("check"));
$("btn-start-ear").addEventListener("click", () => runEar($("step-ear").dataset.ear));
$("btn-retry").addEventListener("click", () => {
  rightResult = null;
  finalEars = null;
  setStep("check");
});

// ---------- Headphone check ----------
function updateCheckUI() {
  ["right", "left"].forEach((ear) => {
    const btn = $(`btn-check-${ear}`);
    btn.classList.toggle("done", earChecked[ear]);
    if (!btn.classList.contains("playing")) {
      btn.querySelector(".ear-state").textContent = earChecked[ear] ? "Played. Tap to play again" : "Tap to play";
    }
  });
  const ready = earChecked.right && earChecked.left;
  $("btn-check-done").disabled = !ready;
  $("check-hint").textContent = ready ? "Did each tone play in the correct ear only? If not, open the help above." : "Play both ears to continue.";
}

document.querySelectorAll(".ear-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    if (btn.classList.contains("playing")) return;
    const ear = btn.dataset.ear;
    try { await ensureAudio({ fresh: true }); } catch { return audioError(); }
    document.querySelectorAll(".ear-btn").forEach((b) => b.classList.remove("playing"));
    btn.classList.add("playing");
    btn.querySelector(".ear-state").textContent = "Playing…";
    // short lead-in gives Bluetooth headphones time to wake up
    const t0 = audioCtx.currentTime + 0.6;
    playBeep(1000, ear, t0, 700, CHECK_GAIN);
    playBeep(1000, ear, t0 + 0.9, 700, CHECK_GAIN);
    await sleep(2300);
    btn.classList.remove("playing");
    earChecked[ear] = true;
    updateCheckUI();
  });
});

// ---------- Running ----------
function registerPress() {
  const btn = $("btn-heard");
  btn.classList.remove("flash");
  void btn.offsetWidth; // restart animation
  btn.classList.add("flash");
  setTimeout(() => btn.classList.remove("flash"), 450);
  if (listening) heardThisTone = true; // presses outside a tone are ignored
}
$("btn-heard").addEventListener("click", registerPress);
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || $("test-running").classList.contains("hidden")) return;
  e.preventDefault();
  if (!e.repeat) registerPress();
});

function renderFreqSteps(activeIndex) {
  $("freq-steps").innerHTML = FREQUENCIES.map((f, i) => `
    <li class="${i === activeIndex ? "active" : i < activeIndex ? "complete" : ""}">
      <strong>${f >= 1000 ? f / 1000 + "k" : f}</strong>Hz
    </li>`).join("");
}

function cancelTest() {
  if (currentRun) currentRun.cancelled = true;
  currentRun = null;
  listening = false;
}
$("btn-cancel-test").addEventListener("click", () => {
  cancelTest();
  resetTestUI();
  toast("Test cancelled", "error");
});

async function runEar(ear) {
  try { await ensureAudio({ fresh: ear === "right" }); } catch { return audioError(); }
  cancelTest();
  const run = (currentRun = { cancelled: false });
  runningEar = ear;

  $("run-ear-tag").textContent = EARS[ear].letter;
  $("run-ear-label").textContent = `Testing your ${ear} ear`;
  $("test-running").dataset.ear = ear;
  renderFreqSteps(-1);
  setStep("running");
  $("btn-heard").focus({ preventScroll: true });

  const results = [];
  try {
    for (let i = 0; i < FREQUENCIES.length; i++) {
      const freq = FREQUENCIES[i];
      renderFreqSteps(i);
      $("test-status").textContent = `${EARS[ear].word} ear · tone ${i + 1} of ${FREQUENCIES.length}. Listen carefully…`;

      // random pause so the user cannot predict when a beep will come
      await wait(1500 + Math.random() * 2500, run);

      heardThisTone = false;
      listening = true;
      await playTone(freq, ear, run);
      await wait(RESPONSE_WINDOW_MS, run);
      listening = false;

      results.push({ freq, heard: heardThisTone });
    }
  } catch (err) {
    if (err instanceof Cancelled) return;
    throw err;
  }
  renderFreqSteps(FREQUENCIES.length);
  currentRun = null;

  const heardCount = results.filter((r) => r.heard).length;
  const earResult = { heardCount, passed: heardCount >= 2, results }; // 2+ of 4 = pass

  if (ear === "right") {
    rightResult = earResult;
    showEarResult("right", earResult);
    return;
  }

  const ears = { right: rightResult, left: earResult };
  rightResult = null;
  stopKeepAlive();
  const passed = ears.right.passed && ears.left.passed;
  const user = currentUser();
  updateUser({
    results: [...(user.results || []), {
      date: Date.now(),
      passed,
      heardCount: ears.right.heardCount + ears.left.heardCount,
      ears,
    }],
  });
  finalEars = { passed, ears };
  showEarResult("left", earResult);
}

// Result for one ear, shown right after that ear's test.
function showEarResult(ear, r) {
  const e = EARS[ear];
  setStep(`${ear}-result`);
  $("er-badge").textContent = `Step ${e.step} of 5 · ${e.word} ear result`;
  $("er-hero").className = `result-hero ${r.passed ? "pass" : "fail"}`;
  $("er-icon-use").setAttribute("href", r.passed ? "#i-check" : "#i-x");
  $("er-kicker").textContent = `${e.word} ear`;
  $("er-title").textContent = r.passed ? "Pass" : "Fail";
  $("er-detail").textContent = `You heard ${r.heardCount} of 4 tones in your ${ear} ear.`;
  $("er-list").innerHTML = r.results.map((x) => `
    <li>
      <span class="hz">${x.freq.toLocaleString()}<small>Hz</small></span>
      <span class="pill ${x.heard ? "ok" : "no"}">${icon(x.heard ? "check" : "x")}${x.heard ? "Heard" : "Not heard"}</span>
    </li>`).join("");
  $("er-next-text").textContent = ear === "right"
    ? "Next: the same test for your left ear. You'll get instructions first."
    : "Both ears are done. See your combined result for both ears.";
  $("btn-er-next-label").textContent = ear === "right" ? "Continue to left ear" : "See final results";
  $("step-ear-result").dataset.ear = ear;
}

$("btn-er-next").addEventListener("click", () => {
  if ($("step-ear-result").dataset.ear === "right") return setStep("left");
  runningEar = null;
  if (finalEars) showResult(finalEars.passed, finalEars.ears);
});

function showResult(passed, ears) {
  setStep("result");

  $("result-hero").className = `result-hero ${passed ? "pass" : "fail"}`;
  $("result-icon-use").setAttribute("href", passed ? "#i-check" : "#i-x");
  $("result-title").textContent = passed ? "Pass" : "Fail";
  $("result-detail").textContent = passed
    ? `Both ears passed the ${LEVEL_DB} dB screening.`
    : !ears.right.passed && !ears.left.passed
      ? `Neither ear passed the ${LEVEL_DB} dB screening.`
      : `Your ${ears.right.passed ? "left" : "right"} ear did not pass the ${LEVEL_DB} dB screening.`;

  $("ear-results").innerHTML = ["right", "left"].map((ear) => {
    const r = ears[ear];
    return `
    <section class="ear-card ${r.passed ? "pass" : "fail"}">
      <header>
        <span class="ear-tag">${EARS[ear].letter}</span>
        <div><strong>${EARS[ear].word} ear</strong><span>${r.heardCount} of 4 tones heard</span></div>
        <span class="pill ${r.passed ? "ok" : "no"}">${icon(r.passed ? "check" : "x")}${r.passed ? "Pass" : "Fail"}</span>
      </header>
      <ul class="freq-grid">
        ${r.results.map((x) => `
          <li>
            <span class="hz">${x.freq.toLocaleString()}<small>Hz</small></span>
            <span class="pill ${x.heard ? "ok" : "no"}">${icon(x.heard ? "check" : "x")}${x.heard ? "Heard" : "Not heard"}</span>
          </li>`).join("")}
      </ul>
    </section>`;
  }).join("");

  const all = ears.right.heardCount === 4 && ears.left.heardCount === 4;
  const advice = $("result-advice");
  if (passed && all) {
    advice.className = "alert alert-success";
    advice.innerHTML = `${icon("check")}<div><strong>Great result.</strong><p>You heard every tone in both ears. Re-test periodically to keep track of your hearing.</p></div>`;
  } else if (passed) {
    advice.className = "alert alert-warning";
    advice.innerHTML = `${icon("alert")}<div><strong>You passed, but missed some tones.</strong><p>Try again in a quieter room. If you keep missing the same tone in the same ear, consider a professional hearing test.</p></div>`;
  } else {
    advice.className = "alert alert-error";
    advice.innerHTML = `${icon("alert")}<div><strong>We recommend a professional assessment.</strong><p>This screening suggests you may have difficulty hearing soft sounds${ears.right.passed !== ears.left.passed ? " in one ear" : ""}. Before booking, make sure your headphones played correctly in the headphone check and try once more in a quiet room. An audiologist can give you an accurate diagnosis.</p></div>`;
  }
}

resetTestUI();
route();
}
