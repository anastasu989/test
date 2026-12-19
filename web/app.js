// supabase-js подключён в index.html из web/vendor (глобальный объект window.supabase).
const { createClient } = window.supabase;
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

const TYPE_LABEL = {
  daily_promo: "Ежедневный по продвижению",
  sales_weekly: "Продажи (неделя)",
  dev_1_15: "Развитие маркетинга 1/15",
  other: "Другое",
};
const STATUS_LABEL = { green: "всё в норме", yellow: "есть вопросы", red: "срочно" };

const $ = (id) => document.getElementById(id);
let currentType = "";

// Сводка хранится в HTML-разметке Telegram. Показываем её как текст,
// без вставки HTML, чтобы содержимое отчёта не могло выполниться на странице.
function telegramHtmlToText(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  return doc.body.textContent || "";
}

function formatDate(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

function renderReport(r) {
  const li = document.createElement("li");
  li.className = "card report";

  const head = document.createElement("div");
  head.className = "report-head";

  if (r.status) {
    const dot = document.createElement("span");
    dot.className = `dot ${r.status}`;
    dot.title = STATUS_LABEL[r.status] || r.status;
    head.append(dot);
  }

  const meta = document.createElement("span");
  meta.className = "meta";
  meta.textContent = `${formatDate(r.report_date)} · ${TYPE_LABEL[r.report_type] || r.report_type}` +
    (r.period ? ` · ${r.period}` : "");
  head.append(meta);

  const title = document.createElement("h3");
  title.textContent = r.title;

  li.append(head, title);

  if (r.summary) {
    const details = document.createElement("details");
    const sum = document.createElement("summary");
    sum.textContent = "Сводка";
    const body = document.createElement("div");
    body.className = "summary";
    body.textContent = telegramHtmlToText(r.summary);
    details.append(sum, body);
    li.append(details);
  }

  const foot = document.createElement("div");
  foot.className = "report-foot";
  if (r.drive_url && /^https:\/\//.test(r.drive_url)) {
    const a = document.createElement("a");
    a.href = r.drive_url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = r.file_name ? `Открыть ${r.file_name}` : "Открыть файл";
    foot.append(a);
  } else if (r.file_name) {
    foot.append(document.createTextNode(r.file_name));
  }
  if (r.delivered_to) {
    const s = document.createElement("span");
    s.className = "muted";
    s.textContent = r.delivered_to === "telegram" ? "отправлен в Telegram"
      : r.delivered_to === "email" ? "отправлен на почту (резерв)" : "не отправлен";
    foot.append(s);
  }
  li.append(foot);
  return li;
}

async function loadReports() {
  $("state").textContent = "Загрузка…";
  $("list").replaceChildren();
  let q = sb.from("reports")
    .select("id, report_type, report_date, period, title, status, summary, file_name, drive_url, delivered_to")
    .order("report_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (currentType) q = q.eq("report_type", currentType);
  const { data, error } = await q;
  if (error) {
    $("state").textContent = "Не удалось загрузить отчёты: " + error.message;
    return;
  }
  if (!data.length) {
    $("state").textContent = "Отчётов пока нет. Если вы только что вошли, а отчёты должны быть — " +
      "проверьте, что ваша почта добавлена в список доступа.";
    return;
  }
  $("state").textContent = "";
  $("list").replaceChildren(...data.map(renderReport));
}

function showApp(session) {
  const loggedIn = Boolean(session);
  $("login").hidden = loggedIn;
  $("app").hidden = !loggedIn;
  $("logout").hidden = !loggedIn;
  if (loggedIn) loadReports();
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim();
  $("login-msg").textContent = "Отправляю…";
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  $("login-msg").textContent = error
    ? "Ошибка: " + error.message
    : "Готово. Откройте письмо и перейдите по ссылке.";
});

$("logout").addEventListener("click", () => sb.auth.signOut());

document.querySelectorAll(".filters button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".filters button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    currentType = b.dataset.type;
    loadReports();
  });
});

sb.auth.onAuthStateChange((_event, session) => showApp(session));
const { data: { session } } = await sb.auth.getSession();
showApp(session);
