import { seedState } from "./data.js";

const STORAGE_KEY = "raze.production.state.v3";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createStore() {
  let state = loadState();
  const listeners = new Set();

  function emit() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    listeners.forEach((listener) => listener(state));
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    addBot(bot) {
      const conversation = {
        id: `conv-${crypto.randomUUID()}`,
        botId: bot.id,
        title: bot.name,
        kind: "Bot",
        unread: 0,
        pinned: false,
        messages: [
          makeMessage(bot.name, "agent", `I am online through ${bot.runtime}. Send a task whenever you are ready.`),
        ],
      };
      state = {
        ...state,
        bots: [bot, ...state.bots],
        conversations: [conversation, ...state.conversations],
        logs: [
          makeLog("mesh.system", `${bot.name} deployed through ${bot.runtime}. Human-to-human chat remains disabled.`, "info"),
          ...state.logs,
        ],
      };
      emit();
    },
    sendMessage(conversationId, text) {
      const conversation = state.conversations.find((item) => item.id === conversationId);
      if (!conversation) return;

      const bot = state.bots.find((item) => item.id === conversation.botId);
      const reply = buildReply(conversation, bot, text);
      state = {
        ...state,
        conversations: state.conversations.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                unread: 0,
                messages: [...item.messages, makeMessage("you", "user", text), makeMessage(item.title, "agent", reply)],
              }
            : item,
        ),
        logs: [makeLog(conversation.title, `Direct bot chat handled: ${text.slice(0, 72)}`, "info"), ...state.logs],
      };
      emit();
    },
    selectConversation(conversationId) {
      state = {
        ...state,
        conversations: state.conversations.map((item) => (item.id === conversationId ? { ...item, unread: 0 } : item)),
      };
      emit();
    },
    completeSignup(maskedPhone) {
      state = {
        ...state,
        auth: {
          verified: true,
          maskedPhone,
          verifiedAt: new Date().toISOString(),
        },
        logs: [makeLog("account", `Phone signup completed for ${maskedPhone}`, "info"), ...state.logs],
      };
      emit();
    },
    signOut() {
      state = {
        ...state,
        auth: {
          verified: false,
          maskedPhone: "",
          verifiedAt: "",
        },
      };
      emit();
    },
    simulateRun() {
      const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const pipeline = state.pipelines[0];
      state = {
        ...state,
        pipelines: state.pipelines.map((item, index) =>
          index === 0 ? { ...item, runs: item.runs + 1, successRate: Math.min(99, item.successRate + 1) } : item,
        ),
        logs: [
          makeLog("pipeline.runner", `${pipeline.name} completed at ${time}. ${pipeline.steps.join(" -> ")}.`, "info"),
          ...state.logs,
        ],
      };
      emit();
    },
    reset() {
      state = clone(seedState);
      emit();
    },
  };
}

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (stored?.bots && stored?.channels && stored?.groups && stored?.pipelines && stored?.logs) {
      return {
        ...clone(seedState),
        auth: {
          verified: false,
          maskedPhone: "",
          verifiedAt: "",
        },
        ...stored,
        conversations: stored.conversations || clone(seedState.conversations),
      };
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  return {
    ...clone(seedState),
    auth: {
      verified: false,
      maskedPhone: "",
      verifiedAt: "",
    },
  };
}

function makeLog(actor, event, level) {
  return {
    id: `log-${crypto.randomUUID()}`,
    actor,
    event,
    level,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

function makeMessage(author, role, text) {
  return {
    id: `msg-${crypto.randomUUID()}`,
    author,
    role,
    text,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

function buildReply(conversation, bot, text) {
  const normalized = text.toLowerCase();
  if (normalized.includes("status")) {
    return `${bot?.status || "Ready"}: ${bot?.scope || "task channel"} is available. Runtime: ${bot?.runtime || "Agent API"}.`;
  }
  if (normalized.includes("pipeline") || normalized.includes("run")) {
    return "I can hand this to the active pipeline, attach context, and report back into this thread.";
  }
  if (normalized.includes("summary") || normalized.includes("summarize")) {
    return "Summary: no human chats, bot channels are active, and the most recent operational item is ready for agent follow-up.";
  }
  return `${conversation.title} received it. I will treat this as a bot task, keep the thread scoped to agents, and produce the next actionable update here.`;
}
