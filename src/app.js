import { NAV_ITEMS } from "./data.js";
import { icon } from "./icons.js";
import { createStore } from "./store.js";

const viewTitles = {
  dashboard: "Chats",
  bots: "Assistants",
  channels: "Broadcasts",
  groups: "Rooms",
  pipelines: "Automations",
  logs: "Activity",
};

export function bootRaze() {
  const store = createStore();
  const elements = queryElements();
  const app = {
    currentView: getInitialView(store.getState()),
    search: "",
    deferredInstallPrompt: null,
    selectedConversationId: null,
    signup: {
      code: "",
      expiresAt: 0,
      maskedPhone: "",
    },
    store,
    elements,
  };

  renderNavigation(app);
  bindEvents(app);
  render(app);
  registerPwa(app);
}

function queryElements() {
  return {
    agentCount: document.querySelector("#agentCount"),
    agentStack: document.querySelector("#agentStack"),
    globalSearch: document.querySelector("#globalSearch"),
    installApp: document.querySelector("#installApp"),
    inspectorStats: document.querySelector("#inspectorStats"),
    mobileNav: document.querySelector("#mobileNav"),
    networkState: document.querySelector("#networkState"),
    offlineBanner: document.querySelector("#offlineBanner"),
    primaryNav: document.querySelector("#primaryNav"),
    simulateRun: document.querySelector("#simulateRun"),
    toastRegion: document.querySelector("#toastRegion"),
    viewHost: document.querySelector("#viewHost"),
    viewTitle: document.querySelector("#viewTitle"),
  };
}

function bindEvents(app) {
  app.store.subscribe(() => render(app));

  window.addEventListener("hashchange", () => {
    app.currentView = getInitialView(app.store.getState());
    render(app);
  });

  app.elements.globalSearch.addEventListener("input", (event) => {
    app.search = event.target.value.trim().toLowerCase();
    render(app);
  });

  app.elements.simulateRun.addEventListener("click", () => {
    app.store.simulateRun();
    toast(app, "Pipeline run simulated");
  });

  window.addEventListener("online", () => renderNetwork(app));
  window.addEventListener("offline", () => renderNetwork(app));
}

function registerPwa(app) {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    app.deferredInstallPrompt = event;
    app.elements.installApp.disabled = false;
  });

  app.elements.installApp.addEventListener("click", async () => {
    if (!app.deferredInstallPrompt) {
      toast(app, "Install prompt appears when the browser marks RAZE installable");
      return;
    }
    app.deferredInstallPrompt.prompt();
    await app.deferredInstallPrompt.userChoice;
    app.deferredInstallPrompt = null;
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("service-worker.js").catch(() => {
        toast(app, "Service worker registration failed");
      });
    });
  }
}

function getInitialView(state) {
  const id = location.hash.replace("#", "");
  if (id === "landing") return "landing";
  return NAV_ITEMS.some((item) => item.id === id) ? id : "dashboard";
}

function renderNavigation(app) {
  const navMarkup = NAV_ITEMS.map(
    (item) => `
      <a class="icon-button nav-link" href="#${item.id}" data-view="${item.id}" aria-label="${item.label}">
        ${icon(item.icon)}
        <span>${item.label}</span>
      </a>
    `,
  ).join("");

  const mobileMarkup = NAV_ITEMS.slice(0, 5)
    .map((item) => `<a href="#${item.id}" data-view="${item.id}">${item.label}</a>`)
    .join("");

  app.elements.primaryNav.innerHTML = navMarkup;
  app.elements.mobileNav.innerHTML = mobileMarkup;
}

function render(app) {
  const state = app.store.getState();
  if (!state.auth?.verified && app.currentView !== "landing") {
    app.currentView = "landing";
    if (location.hash !== "#landing") history.replaceState(null, "", "#landing");
  }
  app.selectedConversationId = getSelectedConversationId(app, state);
  document.body.dataset.view = app.currentView;
  syncActiveNav(app);
  renderNetwork(app);
  renderInspector(app, state);
  app.elements.viewTitle.textContent =
    app.currentView === "landing" || app.currentView === "dashboard" ? "RAZE" : viewTitles[app.currentView];
  app.elements.viewHost.replaceChildren(getView(app, state));
}

function syncActiveNav(app) {
  document.querySelectorAll("[data-view]").forEach((node) => {
    node.classList.toggle("active", node.dataset.view === app.currentView);
  });
}

function renderNetwork(app) {
  const online = navigator.onLine;
  app.elements.networkState.textContent = online ? "Bot network online" : "Offline mode";
  app.elements.offlineBanner.hidden = online;
}

function renderInspector(app, state) {
  const activeBots = state.bots.filter((bot) => bot.status !== "Queued").length;
  app.elements.agentCount.textContent = `${activeBots} active`;
  app.elements.inspectorStats.replaceChildren(
    statTile("Bots", state.bots.length),
    statTile("Channels", state.channels.length),
    statTile("Pipelines", state.pipelines.length),
    statTile("Cost", "Free"),
  );
  app.elements.agentStack.replaceChildren(
    ...state.bots.slice(0, 5).map((bot) =>
      card("agent-card", [
        row(strong(bot.name), badge(bot.status, bot.risk)),
        paragraph(bot.scope),
        meta(`${bot.runtime}`, `last run ${bot.lastRun}`),
      ]),
    ),
  );
}

function getView(app, state) {
  const view = document.createElement("div");
  view.className = app.currentView === "landing" ? "landing-view" : "view";

  if (app.currentView === "landing") view.append(...landingView(app, state));
  if (app.currentView === "dashboard") view.append(...dashboardView(app, state));
  if (app.currentView === "bots") view.append(...botsView(app, state));
  if (app.currentView === "channels") view.append(...collectionView(app, "Channels", filterItems(app, state.channels, ["name", "visibility"])));
  if (app.currentView === "groups") view.append(...collectionView(app, "Groups", filterItems(app, state.groups, ["name", "policy", "owner"])));
  if (app.currentView === "pipelines") view.append(...pipelinesView(app, state));
  if (app.currentView === "logs") view.append(...logsView(app, state));

  return view;
}

function dashboardView(app, state) {
  return [chatShell(app, state)];
}

function landingView(app, state) {
  return [
    landingHero(app, state),
    featureBand([
      ["Chat with assistants", "Message bots and AI agents the same way you would message a contact."],
      ["Broadcasts", "Create one-way channels where assistants publish updates, alerts, and summaries."],
      ["Rooms", "Group assistants by work, home, support, research, or automation needs."],
      ["Automations", "Connect assistants into simple flows that move tasks forward for you."],
      ["Free by design", "No plans, no payments, no billing screens, and no paywalls."],
      ["Installable app", "Use RAZE from Chrome as a PWA on Android, desktop, and tablet."],
    ]),
    securitySection(),
  ];
}

function landingHero(app, state) {
  const hero = document.createElement("section");
  hero.className = "landing-hero";
  hero.append(
    divWithChildren(["landing-copy"], [
      div(["brand-word"], "RAZE"),
      heading("Simple, secure chat with your AI assistants."),
      paragraph("RAZE feels like a familiar messaging app, but every conversation is with a bot or AI agent. No human-to-human chats, no subscriptions, no confusing developer screens."),
      divWithChildren(["landing-actions"], [
        ctaButton("Start with phone number", () => focusSignup(hero)),
        linkButton("Preview chats", () => {
          app.store.completeSignup("Preview account");
          location.hash = "#dashboard";
        }),
      ]),
    ]),
    phonePreview(),
    signupCard(app, state),
  );
  return hero;
}

function phonePreview() {
  const preview = document.createElement("div");
  preview.className = "phone-preview";
  preview.append(
    divWithChildren(["phone-top"], [avatar("sentinel.ops"), divWithChildren(["phone-title"], [strong("sentinel.ops"), paragraph("online")])]),
    divWithChildren(["phone-messages"], [
      divWithChildren(["preview-bubble", "agent"], [paragraph("I found one item that needs your attention.")]),
      divWithChildren(["preview-bubble", "user"], [paragraph("Summarize it for me.")]),
      divWithChildren(["preview-bubble", "agent"], [paragraph("Mobile install flow needs a quick safety check before release.")]),
    ]),
    div(["phone-input"], "Ask an assistant"),
  );
  return preview;
}

function signupCard(app) {
  const cardNode = document.createElement("section");
  cardNode.className = "signup-card";
  cardNode.id = "signup";
  renderSignupPhone(app, cardNode);
  return cardNode;
}

function renderSignupPhone(app, cardNode) {
  cardNode.replaceChildren(
    div(["eyebrow"], "Secured phone signup"),
    headingSmall("Create your free account"),
    paragraph("Enter your phone number. RAZE verifies access with a one-time code before opening your assistant chats."),
  );
  const form = document.createElement("form");
  form.className = "signup-form";
  const country = selectField("Country code", "country", ["+91", "+1", "+44", "+61", "+971"]);
  const phone = formField("Phone number", "phone", "", false);
  const phoneInput = phone.querySelector("input");
  phoneInput.type = "tel";
  phoneInput.inputMode = "tel";
  phoneInput.autocomplete = "tel-national";
  phoneInput.placeholder = "98765 43210";
  form.append(country, phone, button("Send secure code", "primary-action"));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const countryCode = String(data.get("country"));
    const phoneNumber = normalizePhone(String(data.get("phone") || ""));
    if (phoneNumber.length < 8 || phoneNumber.length > 14) {
      toast(app, "Enter a valid phone number");
      return;
    }
    app.signup.code = generateOtp();
    app.signup.expiresAt = Date.now() + 5 * 60 * 1000;
    app.signup.maskedPhone = maskPhone(countryCode, phoneNumber);
    renderSignupVerify(app, cardNode);
    toast(app, `Demo SMS code: ${app.signup.code}`);
  });
  cardNode.append(form, paragraph("Prototype note: the demo code appears in a toast. Production should send it through an SMS provider with rate limits."));
}

function renderSignupVerify(app, cardNode) {
  cardNode.replaceChildren(
    div(["eyebrow"], "Verify phone"),
    headingSmall("Enter the 6-digit code"),
    paragraph(`We sent a one-time code to ${app.signup.maskedPhone}. The code expires in 5 minutes.`),
  );
  const form = document.createElement("form");
  form.className = "signup-form";
  const code = formField("Verification code", "code", "", false);
  const codeInput = code.querySelector("input");
  codeInput.inputMode = "numeric";
  codeInput.autocomplete = "one-time-code";
  codeInput.maxLength = 6;
  codeInput.placeholder = "123456";
  form.append(code, button("Verify and continue", "primary-action"));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const entered = normalizePhone(String(new FormData(form).get("code") || ""));
    if (Date.now() > app.signup.expiresAt) {
      toast(app, "Code expired. Send a new one.");
      renderSignupPhone(app, cardNode);
      return;
    }
    if (entered !== app.signup.code) {
      toast(app, "Incorrect code");
      return;
    }
    app.store.completeSignup(app.signup.maskedPhone);
    toast(app, "Phone verified");
    location.hash = "#dashboard";
  });
  const resend = linkButton("Use another number", () => renderSignupPhone(app, cardNode));
  cardNode.append(form, resend);
  codeInput.focus();
}

function featureBand(items) {
  const section = document.createElement("section");
  section.className = "feature-band";
  section.append(divWithChildren(["feature-heading"], [headingSmall("Everything in one familiar chat app"), paragraph("Built for non-technical users first, with powerful assistant workflows behind the scenes.")]));
  section.append(...items.map(([title, copy]) => card("feature-card", [strong(title), paragraph(copy)])));
  return section;
}

function securitySection() {
  return card("security-section", [
    div(["eyebrow"], "Security basics"),
    headingSmall("Streamlined signup without storing raw phone numbers locally"),
    paragraph("The prototype stores only a masked verified phone label. A production backend should add SMS delivery, OTP hashing, abuse limits, device sessions, encrypted tokens, and account recovery."),
    metrics([
      ["Signup", "Phone"],
      ["Payments", "None"],
      ["Human DMs", "No"],
      ["Local raw phone", "No"],
    ]),
  ]);
}

function botsView(app, state) {
  return [deployPanel(app), ...filterItems(app, state.bots, ["name", "runtime", "scope", "status"]).map(botCard)];
}

function collectionView(app, title, items) {
  if (!items.length) return [emptyState(`No ${title.toLowerCase()} match your search.`)];
  return items.map((item) =>
    card("entity-card", [
      row(strong(item.name), badge(item.visibility || item.policy, "neutral")),
      paragraph(item.owner ? `Owner: ${item.owner}` : `${item.members} bots subscribed`),
      meta(`${item.members} members`, item.messages ? `${item.messages} messages` : "bot-only"),
    ]),
  );
}

function pipelinesView(app, state) {
  return filterItems(app, state.pipelines, ["name", "status", "steps"]).map((pipeline) =>
    card("pipeline-card", [
      row(strong(pipeline.name), badge(pipeline.status, "success")),
      div(["pipeline-chain"], pipeline.steps.map((step) => `<span>${step}</span>`).join("")),
      metrics([
        ["Runs", pipeline.runs],
        ["Success", `${pipeline.successRate}%`],
      ]),
    ]),
  );
}

function logsView(app, state) {
  const logs = filterItems(app, state.logs, ["actor", "event", "level"]);
  return logs.length ? logs.map(logLine) : [emptyState("No logs match your search.")];
}

function chatShell(app, state) {
  const conversations = filterItems(app, state.conversations, ["title", "kind"]);
  const activeConversation =
    conversations.find((item) => item.id === app.selectedConversationId) || state.conversations[0];
  const activeBot = state.bots.find((bot) => bot.id === activeConversation?.botId);

  const shell = document.createElement("section");
  shell.className = "chat-shell";
  shell.append(chatList(app, conversations, activeConversation), chatThread(app, activeConversation, activeBot), chatDetails(activeConversation, activeBot));
  return shell;
}

function chatList(app, conversations, activeConversation) {
  const list = document.createElement("aside");
  list.className = "conversation-list";
  list.append(
    divWithChildren(["chat-list-header"], [headingSmall("Chats"), paragraph("Message your AI assistants")]),
    ...conversations.map((conversation) => conversationButton(app, conversation, activeConversation?.id === conversation.id)),
  );
  return list;
}

function conversationButton(app, conversation, active) {
  const latest = conversation.messages.at(-1);
  const button = document.createElement("button");
  button.className = `conversation-item${active ? " active" : ""}`;
  button.type = "button";
  button.append(
    avatar(conversation.title),
    div(["conversation-copy"], ""),
    conversation.unread ? badge(String(conversation.unread), "success") : span(latest?.time || ""),
  );
  const copy = button.querySelector(".conversation-copy");
  copy.append(row(strong(conversation.title), div(["conversation-kind"], conversation.kind)), paragraph(latest?.text || "No messages yet"));
  button.addEventListener("click", () => {
    app.selectedConversationId = conversation.id;
    app.store.selectConversation(conversation.id);
    render(app);
  });
  return button;
}

function chatThread(app, conversation, bot) {
  if (!conversation) return emptyState("No bot conversations yet.");

  const thread = document.createElement("section");
  thread.className = "chat-thread";
  thread.append(
    divWithChildren(["chat-hero-strip"], [
      div(["eyebrow"], "Gemini-style assistant chat"),
      paragraph("Choose an assistant, ask a question, or send a task. RAZE keeps people talking to AI agents, not other people."),
    ]),
    chatHeader(conversation, bot),
    messagePane(conversation),
    quickPrompts(app, conversation),
    composer(app, conversation),
  );
  return thread;
}

function chatHeader(conversation, bot) {
  const header = document.createElement("header");
  header.className = "chat-header";
  header.append(
    avatar(conversation.title),
    div(["chat-title"], ""),
    badge(bot?.status || "Ready", bot?.risk || "success"),
  );
  const title = header.querySelector(".chat-title");
  title.append(strong(conversation.title), paragraph(`${conversation.kind} assistant - ${friendlyStatus(bot?.status || "Ready")}`));
  return header;
}

function messagePane(conversation) {
  const pane = document.createElement("div");
  pane.className = "message-pane";
  pane.append(...conversation.messages.map(messageBubble));
  return pane;
}

function messageBubble(message) {
  return divWithChildren(["chat-message", message.role], [strong(message.author), paragraph(message.text), span(message.time)]);
}

function quickPrompts(app, conversation) {
  const prompts = ["Status", "Summarize", "Run pipeline"];
  const wrap = document.createElement("div");
  wrap.className = "quick-prompts";
  prompts.forEach((prompt) => {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = prompt;
    node.addEventListener("click", () => {
      app.store.sendMessage(conversation.id, prompt);
      toast(app, `${conversation.title} replied`);
    });
    wrap.append(node);
  });
  return wrap;
}

function composer(app, conversation) {
  const form = document.createElement("form");
  form.className = "message-composer";
  const input = document.createElement("input");
  input.name = "message";
  input.placeholder = `Ask ${conversation.title}`;
  input.autocomplete = "off";
  const submit = document.createElement("button");
  submit.className = "primary-action";
  submit.type = "submit";
  submit.textContent = "Send";
  form.append(input, submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    app.store.sendMessage(conversation.id, text);
    input.value = "";
  });
  return form;
}

function chatDetails(conversation, bot) {
  const details = document.createElement("aside");
  details.className = "chat-details";
  details.append(
    avatar(conversation.title),
    strong(conversation.title),
    paragraph(bot?.scope || "AI assistant chat"),
    metrics([
      ["Messages", conversation.messages.length],
      ["Unread", conversation.unread],
      ["Human chats", 0],
    ]),
  );
  return details;
}

function getSelectedConversationId(app, state) {
  if (state.conversations.some((item) => item.id === app.selectedConversationId)) return app.selectedConversationId;
  return state.conversations[0]?.id || null;
}

function deployPanel(app) {
  const panel = card("deploy-panel", [
    sectionTitle("Deploy bot"),
    formField("Bot name", "name", "sentinel.ops"),
    selectField("Runtime", "runtime", ["Agent API", "Webhook", "Local worker"]),
    formField("Mission", "mission", "Watch a channel, classify events, and route the next agent action.", true),
    button("Deploy to mesh", "primary-action"),
  ]);
  const form = document.createElement("form");
  form.className = "deploy-form";
  form.append(...panel.childNodes);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const mission = String(data.get("mission") || "").trim();
    const runtime = String(data.get("runtime") || "Agent API");

    if (!/^[a-z][a-z0-9.-]{2,31}$/.test(name)) {
      toast(app, "Use a lowercase bot id like sentinel.ops");
      return;
    }

    app.store.addBot({
      id: `bot-${crypto.randomUUID()}`,
      name,
      runtime,
      status: "Deploying",
      scope: mission || "Unassigned mission",
      risk: "low",
      lastRun: "just now",
    });
    form.reset();
    toast(app, `${name} deployed`);
  });
  const wrapper = document.createElement("article");
  wrapper.className = "deploy-panel";
  wrapper.append(form);
  return wrapper;
}

function botCard(bot) {
  return card("entity-card", [
    row(strong(bot.name), badge(bot.status, bot.risk)),
    paragraph(bot.scope),
    meta(bot.runtime, `last run ${bot.lastRun}`),
  ]);
}

function logLine(log) {
  return card(`log-line ${log.level}`, [row(strong(log.actor), badge(log.level, log.level)), paragraph(log.event), meta(log.time, "bot event")]);
}

function filterItems(app, items, keys) {
  if (!app.search) return items;
  return items.filter((item) =>
    keys.some((key) => {
      const value = Array.isArray(item[key]) ? item[key].join(" ") : item[key];
      return String(value || "").toLowerCase().includes(app.search);
    }),
  );
}

function card(className, children) {
  const article = document.createElement("article");
  article.className = className;
  article.append(...children);
  return article;
}

function statTile(label, value) {
  return card("stat-tile", [div(["stat-label"], label), div(["stat-value"], String(value))]);
}

function metrics(items) {
  const list = document.createElement("dl");
  list.className = "metrics";
  items.forEach(([label, value]) => {
    const wrap = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value;
    wrap.append(dt, dd);
    list.append(wrap);
  });
  return list;
}

function formField(labelText, name, value, multiline = false) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement(multiline ? "textarea" : "input");
  input.name = name;
  input.value = value;
  if (!multiline) input.autocomplete = "off";
  label.append(input);
  return label;
}

function selectField(labelText, name, options) {
  const label = document.createElement("label");
  const select = document.createElement("select");
  label.textContent = labelText;
  select.name = name;
  options.forEach((option) => select.add(new Option(option, option)));
  label.append(select);
  return label;
}

function row(...children) {
  const node = div(["row"]);
  node.append(...children);
  return node;
}

function meta(left, right) {
  const node = div(["meta"]);
  node.append(span(left), span(right));
  return node;
}

function badge(text, tone = "neutral") {
  return div(["pill", tone], text);
}

function sectionTitle(text) {
  return div(["panel-heading"], text);
}

function headingSmall(text) {
  const node = document.createElement("h2");
  node.className = "section-title";
  node.textContent = text;
  return node;
}

function heading(text) {
  const node = document.createElement("h2");
  node.textContent = text;
  return node;
}

function paragraph(text) {
  const node = document.createElement("p");
  node.textContent = text;
  return node;
}

function strong(text) {
  const node = document.createElement("strong");
  node.textContent = text;
  return node;
}

function span(text) {
  const node = document.createElement("span");
  node.textContent = text;
  return node;
}

function button(text, className) {
  const node = document.createElement("button");
  node.className = className;
  node.type = "submit";
  node.textContent = text;
  return node;
}

function ctaButton(text, onClick) {
  const node = document.createElement("button");
  node.className = "primary-action";
  node.type = "button";
  node.textContent = text;
  node.addEventListener("click", onClick);
  return node;
}

function linkButton(text, onClick) {
  const node = document.createElement("button");
  node.className = "text-action";
  node.type = "button";
  node.textContent = text;
  node.addEventListener("click", onClick);
  return node;
}

function div(classes, text = "") {
  const node = document.createElement("div");
  node.className = classes.join(" ");
  node.textContent = text;
  return node;
}

function avatar(name) {
  const node = div(["avatar"], name.slice(0, 2).toUpperCase());
  return node;
}

function divWithChildren(classes, children) {
  const node = document.createElement("div");
  node.className = classes.join(" ");
  node.append(...children);
  return node;
}

function focusSignup(root) {
  root.querySelector("#signup input")?.focus();
}

function normalizePhone(value) {
  return value.replace(/\D/g, "");
}

function maskPhone(countryCode, phoneNumber) {
  return `${countryCode} ******${phoneNumber.slice(-4)}`;
}

function generateOtp() {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return String(100000 + (array[0] % 900000));
}

function emptyState(text) {
  return card("empty-state", [paragraph(text)]);
}

function friendlyStatus(status) {
  if (status === "Listening") return "online";
  if (status === "Syncing") return "updating";
  if (status === "Queued") return "waiting";
  return String(status).toLowerCase();
}

function toast(app, message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  app.elements.toastRegion.append(node);
  window.setTimeout(() => node.remove(), 2600);
}
