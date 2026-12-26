import "./base.css";
import "./agent.css";
import {
  $,
  t,
  en,
  notify,
  shell,
  dialog,
  download,
  num,
  esc,
  metric,
} from "./shared";
import {
  tickets,
  tools,
  intents,
  config,
  defaults,
  begin,
  advance,
  approve,
  evaluate,
} from "./runtime";
import model from "./policy.json";
const names = {
  return: t("İade talebi", "Return request"),
  shipping: t("Kargo takibi", "Track shipment"),
  invoice: t("Fatura talebi", "Invoice request"),
  repair: t("Onarım talebi", "Repair request"),
  lookup: t("Sipariş bul", "Order lookup"),
  track: t("Kargo sorgula", "Track parcel"),
  policy: t("Kuralı kontrol et", "Check policy"),
  draft: t("Taslak oluştur", "Draft request"),
  reply: t("Yanıt hazırla", "Compose reply"),
  escalate: t("İnsana devret", "Escalate case"),
  new: t("Talep alındı", "Request received"),
  found: t("Kayıt bulundu", "Order found"),
  missing: t("Kayıt yok", "No record"),
  eligible: t("Uygun", "Eligible"),
  blocked: t("Kapsam dışında", "Outside policy"),
  retrieved: t("Bilgi geldi", "Data retrieved"),
  drafted: t("Taslak hazır", "Draft created"),
  approval: t("Onay bekliyor", "Approval needed"),
  done: t("Tamamlandı", "Completed"),
  human: t("İnsana devredildi", "Escalated"),
  declined: t("Onay verilmedi", "Approval denied"),
  limit: t("Adım sınırı", "Step limit"),
  running: t("Çalışıyor", "Running"),
  disabled: t("İzin yok", "Not permitted"),
  mismatch: t("Geçersiz geçiş", "Invalid transition"),
  uncertain: t("Düşük puan", "Low score"),
  invalid: t("Geçersiz çıktı", "Invalid output"),
};
const db = "izlek:agents:v1";
let agents = [];
try {
  agents = JSON.parse(localStorage.getItem(db) || "[]")
    .slice(0, 16)
    .map(config);
} catch {
  agents = [];
}
const pick = (v, title) =>
  '<option value="' + esc(v) + '">' + esc(title) + "</option>";
const fields = tools
  .map(
    (k, i) =>
      `<label class="tool"><input type="checkbox" value="${k}" checked>${names[k]} <span>${k === "draft" ? t("Onay", "Approval") : "0" + (i + 1)}</span></label>`,
  )
  .join("");
const pct = (x) => (100 * x).toFixed(1) + "%";
shell(
  "İzlek",
  "izlek-agent",
  t("Ajan stüdyosu", "Agent studio"),
  `
<div class="hero"><div><div class="eyebrow">${t("DENEY 02   /   ARAÇ SEÇİMİ", "EXPERIMENT 02   /   TOOL SELECTION")}</div><h1>${t("Kendi ajanını kur", "Build your agent")}</h1><p>${t("Bir müşteri talebi seç. Ajanın hangi araçları kullanabileceğine karar ver ve her adımı denetle.", "Choose a support task. Set tool permissions, then inspect each decision.")}</p></div><div class="actions"><button id="how">${t("Model raporu", "Model report")}</button><button id="tests">${t("20 senaryoyu test et", "Test 20 cases")} ↗</button></div></div>
<div class="layout">
<section class="card stack"><div class="between"><h2>${num(1)}${t("Ajan ayarları", "Agent settings")}</h2><button id="reset">${t("Sıfırla", "Reset")}</button></div>
<label>${t("Ajan adı", "Agent name")}<input id="name" maxlength="36" value="Nova"></label>
<label>${t("Görev", "Task")}<select id="goal">${intents.map((g) => pick(g, names[g])).join("")}</select></label>
<div><div class="between"><h3>${t("Araç izinleri", "Tool permissions")}</h3><b id="count"></b></div><div id="tools">${fields}</div></div>
<div class="columns"><label>${t("Adım sınırı", "Max steps")}<select id="steps">${Array.from({ length: 7 }, (_, i) => pick(i + 1, i + 1)).join("")}</select></label>
<label>${t("Puan eşiği", "Score gate")} <b id="score">55%</b><input type="range" min="0" max="100" step="1" id="threshold" value="55"></label></div>
<div class="between"><button id="save" class="full">${t("Ajanı kaydet", "Save agent")}</button><button id="open" class="full">${t("Ajanlarım", "My agents")}</button></div>
<small>${t("Ayarlar bu tarayıcıda kalır. Yalnızca örnek siparişler kullanılır.", "Settings stay in this browser. All orders are fictional.")}</small>
</section>
<div class="stack">
<section class="card dark stack"><div class="between"><h2>${num(2)}${t("Deneme ortamı", "Test environment")}</h2><span class="pill">SmolLM2 · ${t("Kayıtlı puanlar", "Cached scores")}</span></div>
<div class="ticket"><div class="icon">◇</div><label>${t("Örnek sipariş", "Sample order")}<select id="order">${tickets.map((x) => pick(x.id, x.id + " · " + x.item[+en])).join("")}</select></label>
<button class="primary" id="run">▶ ${t("Çalıştır", "Run agent")}</button></div><p id="brief"></p>
</section>
<section class="card stack" id="runview"><div class="between"><h2>${num(3)}${t("Karar akışı", "Decision trace")}</h2><span class="pill" id="status"></span></div>
<div id="trace"></div><div id="output" role="status"></div>
<div class="between"><small id="info"></small><button id="export">↓ JSON</button></div></section>
<section class="card stack"><div class="between"><h2>${t("Model değerlendirmesi", "Model evaluation")}</h2><a href="https://github.com/navycoder70/izlek-agent/blob/main/train.py">train.py ↗</a></div>
<div class="metrics">${metric(t("Uyarlama öncesi", "Before adaptation"), model.before + " / " + model.test) + metric(t("Uyarlama sonrası", "After adaptation"), model.after + " / " + model.test) + metric(t("Eğitilen ağırlık", "Trainable weights"), model.trainable)}</div>
<small>${t("İki yeni İngilizce soru kalıbıyla ölçülen araç seçimi. Canlı demo 28 yapılandırılmış durumun önceden hesaplanmış puanlarını kullanır.", "Tool selection on two unseen English prompt templates. The demo uses precomputed scores for 28 structured states.")}</small></section>
</div></div>`,
);
let run,
  timer = 0;
function settings() {
  return config({
    name: $("#name").value,
    goal: $("#goal").value,
    allowed: Array.from(
      document.querySelectorAll(".tool input:checked"),
      (x) => x.value,
    ),
    steps: +$("#steps").value,
    threshold: $("#threshold").value / 100,
  });
}
function brief() {
  const x = tickets.find((x) => x.id === $("#order").value);
  $("#brief").textContent = x.missing
    ? t(
        "Bu kod örnek veri kümesinde yok.",
        "This ID does not exist in the sample data.",
      )
    : !x.delivered
      ? t("Kargo yolda. Teslimat gerçekleşmedi.", "Parcel is in transit.")
      : t(
          "Teslim edilmesinin üzerinden " +
            x.days +
            " gün geçti. İade sınırı 14 gün.",
          "Delivered " + x.days + " days ago. Return window is 14 days.",
        ) +
        " " +
        (x.repair
          ? t("Onarım kapsamı var.", "Repair covered.")
          : t("Onarım kapsamı yok.", "No repair coverage."));
  $("#count").textContent =
    document.querySelectorAll(".tool input:checked").length + " / 7";
  $("#score").textContent = $("#threshold").value + "%";
}
function restore(c) {
  $("#name").value = c.name;
  $("#goal").value = c.goal;
  $("#threshold").value = Math.round(c.threshold * 100);
  $("#steps").value = c.steps;
  document
    .querySelectorAll(".tool input")
    .forEach((el) => (el.checked = c.allowed.includes(el.value)));
  brief();
}
function result() {
  const x = run.ticket,
    g = run.settings.goal;
  if (run.status === "done") {
    if (g === "shipping")
      return x.delivered
        ? t("Paket teslim edildi.", "Parcel delivered.")
        : t(
            "Paket taşıyıcıda, dağıtım bekleniyor.",
            "Carrier received the parcel. Delivery is pending.",
          );
    if (g === "invoice")
      return t("Fatura referansı", "Invoice reference") + " · INV-" + x.id;
    return (
      names[g] +
      " · " +
      run.draft.reference +
      t(
        " taslağı hazır. Gerçek işlem yapılmadı.",
        " draft prepared. No external action taken.",
      )
    );
  }
  return (
    {
      running: t("Sıradaki araç seçiliyor…", "Choosing the next tool…"),
      approval: t(
        "Bu sipariş için yerel bir taslak oluşturmama izin veriyor musun?",
        "Allow a local draft for this order?",
      ),
      declined: t("Taslak oluşturulmadı.", "No draft created."),
      human: t(
        "Bu kayıt için bir ekip üyesinin incelemesi gerekiyor.",
        "A team member must review the request.",
      ),
      disabled: t(
        "Gereken aracın izni kapalı. İzinleri kontrol edip yeniden çalıştır.",
        "A required tool is disabled. Check the permissions and rerun.",
      ),
      limit: t(
        "Ajan adım bütçesini tüketti.",
        "The agent reached its step budget.",
      ),
      uncertain: t(
        "Seçilen araç eşik altında kaldı. Karar durduruldu.",
        "The chosen tool fell below the threshold. Execution paused.",
      ),
    }[run.status] || names[run.status]
  );
}
function render() {
  $("#status").textContent = names[run.status];
  $("#info").textContent =
    run.settings.name +
    " · " +
    names[run.settings.goal] +
    " · " +
    run.trace.length +
    "/" +
    run.settings.steps;
  $("#trace").innerHTML = run.trace
    .map((e, i) => {
      const probs = model.policy[run.settings.goal + "/" + e.state];
      return `<details class="event"><summary><b>${i + 1}</b><div><strong>${names[e.tool]}</strong><small>${names[e.state]} → ${names[e.result]}</small></div><code>${e.tool}</code><em>${pct(e.score)}</em></summary>
 <div class="probs"><small>${t("Yedi seçenek arasındaki dağılım. Doğruluk garantisi vermez.", "Distribution over seven labels. Scores are not calibrated probabilities of correctness.")}</small>
 ${tools.map((tool, j) => "<div><span>" + names[tool] + '</span><meter min="0" max="1" value="' + probs[j] + '"></meter>' + pct(probs[j]) + "</div>").join("")}</div></details>`;
    })
    .join("");
  $("#output").className = run.status;
  $("#output").innerHTML =
    "<p>" +
    esc(result()) +
    "</p>" +
    (run.status === "approval"
      ? '<div class="actions"><button id="yes" class="primary">' +
        t("Taslağı onayla", "Approve draft") +
        '</button><button id="no">' +
        t("Reddet", "Reject") +
        "</button></div>"
      : "");
  for (const [id, ok] of [
    ["#yes", true],
    ["#no", false],
  ])
    if ($(id))
      $(id).onclick = () => {
        approve(run, ok);
        render();
        if (ok) timer = setTimeout(tick, 300);
      };
  $("#export").disabled = run.status === "running";
}
function tick() {
  advance(run, model);
  render();
  if (run.status === "running") timer = setTimeout(tick, 390);
}
function execute() {
  try {
    const c = settings();
    clearTimeout(timer);
    run = begin(c, $("#order").value);
    tick();
  } catch {
    notify(t("Ajan adı gerekli.", "Enter an agent name."));
  }
}
function changed() {
  clearTimeout(timer);
  brief();
  $("#status").textContent = t("Ayarlar değişti", "Settings changed");
  $("#trace").innerHTML = "";
  $("#output").className = "";
  $("#output").textContent = t(
    "Yeni ayarları denemek için Çalıştır’a bas.",
    "Run the agent with the new settings.",
  );
  $("#info").textContent = "";
  $("#export").disabled = true;
}
document
  .querySelectorAll("main input,main select")
  .forEach((x) => (x.oninput = changed));
$("#run").onclick = execute;
$("#reset").onclick = () => {
  restore(defaults());
  $("#order").value = tickets[0].id;
  brief();
  execute();
};
$("#export").onclick = () => download(run, "izlek-run");
$("#save").onclick = () => {
  try {
    const c = settings();
    agents = [c, ...agents.filter((x) => x.name !== c.name)].slice(0, 16);
    localStorage.setItem(db, JSON.stringify(agents));
    notify(t("Ajan kaydedildi.", "Agent saved."));
  } catch {
    notify(
      t(
        "Ajan adını ve depolama iznini kontrol et.",
        "Check the agent name and browser storage.",
      ),
    );
  }
};
$("#open").onclick = () => {
  dialog(
    t("Ajanlarım", "My agents"),
    "<p>" +
      t(
        "Aynı adla kaydetmek ayarları günceller. Son 16 ajan saklanır.",
        "Saving under the same name updates the configuration. The last 16 agents are kept.",
      ) +
      "</p>" +
      agents
        .map(
          (x, i) =>
            '<button class="saved" data-i="' +
            i +
            '">' +
            esc(x.name) +
            " · " +
            names[x.goal] +
            "</button>",
        )
        .join(""),
  );
  document.querySelectorAll(".saved").forEach(
    (b) =>
      (b.onclick = () => {
        restore(agents[Number(b.dataset.i)]);
        $("dialog").close();
        execute();
      }),
  );
};
$("#tests").onclick = () => {
  try {
    const rows = evaluate(settings(), model);
    dialog(
      t("20 senaryo", "20 test cases"),
      "<p>" +
        t(
          "Aynı izinler ve eşikle dört görev, beş sipariş. Onay bekleyen adımlar otomatik çalıştırılmaz.",
          "Four tasks and five orders under the current permissions and threshold. Approval steps never auto-execute.",
        ) +
        "</p>" +
        rows
          .map(
            (x) =>
              '<div class="case"><b>' +
              x.id +
              "</b><span>" +
              names[x.goal] +
              "</span><b>" +
              names[x.status] +
              "</b></div>",
          )
          .join("") +
        '<button id="suite">↓ JSON</button>',
    );
    $("#suite").onclick = () => download(rows, "izlek-suite");
  } catch {
    notify(t("Ajan adı gerekli.", "Enter an agent name."));
  }
};
$("#how").onclick = () => {
  dialog(
    t("Model raporu", "Model report"),
    `<h3>SmolLM2-135M · LoRA</h3>
 <p>${t("Temel dil modeli sabit tutuldu. Yalnız yedi çıktı satırına 6. dereceden düşük boyutlu bir güncelleme eğitildi. Girdi serbest metin değil, görev ve durum çiftidir.", "The base language model stays frozen. A rank-6 update targets seven output rows. Inputs are structured task and state pairs.")}</p>
 <p>${t("224 eğitim, 56 doğrulama, 56 test örneği. Testte kalıplar yeni, görev ve durumlar tanıdık. Sayfada model çalıştırmak yerine ayrı bir kalıpla üretilen puanlar okunur.", "224 training, 56 validation and 56 test examples. Test templates are new, task/state combinations are shared. The page reads exported scores from a separate deployment template.")}</p>
 <h3>${t("Yanlış seçimler", "Incorrect predictions")}</h3>
 ${model.errors.map((x) => "<p>" + esc(x.prompt) + "<br>" + names[x.predicted] + " → " + t("Beklenen", "Expected") + " · " + names[x.expected] + "</p>").join("")}
 <h3>${t("Uygulama kontrolleri", "Runtime controls")}</h3>
 <p>${t("Uygulama aracın bu durumda geçerli olup olmadığını, izinleri, adım sınırını ve puan eşiğini denetler. Oluşturulan taslak deneme ortamında kalır.", "The application checks transitions, permissions, the step budget and score threshold. Drafts remain in the sandbox.")}</p>`,
  );
};
restore(defaults());
execute();
