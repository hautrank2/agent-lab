/*!
 * Agent Lab chat widget — nhúng một agent vào website bất kỳ.
 *
 *   <script src="https://<agent-lab-api>/api/public/widget.js" data-key="pk_…" defer></script>
 *
 * Tuỳ chọn trên thẻ script:
 *   data-key       khoá công khai (bắt buộc), tạo ở tab Embed của agent trong console
 *   data-position  "right" (mặc định) | "left"
 *   data-theme     "auto" (mặc định, theo hệ điều hành) | "light" | "dark"
 *                  | "class" (theo class `dark` trên <html>, vd trang dùng next-themes)
 *   data-api       địa chỉ gốc của API; mặc định lấy theo src của script
 *
 * JS thuần, không thư viện. Giao diện nằm trong Shadow DOM nên không đụng CSS của trang.
 * visitor_id và conversation_id lưu trong localStorage để khách mở lại trang vẫn thấy lịch sử.
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script || window.__agentLabWidget) return;
  window.__agentLabWidget = true;

  var key = script.getAttribute("data-key") || "";
  if (!key) {
    console.warn("[agent-lab] widget: missing data-key");
    return;
  }
  var api = (script.getAttribute("data-api") || new URL(script.src).origin).replace(/\/+$/, "");
  var position = script.getAttribute("data-position") === "left" ? "left" : "right";
  var theme = script.getAttribute("data-theme") || "auto";
  var base = api + "/api/public/embeds/" + encodeURIComponent(key);

  // Màu agent (tên màu Tailwind lưu trong DB) → sắc độ 600, đủ tương phản với chữ trắng.
  var COLORS = {
    sky: "#0284c7", violet: "#7c3aed", emerald: "#059669", amber: "#d97706",
    rose: "#e11d48", slate: "#475569", blue: "#2563eb", cyan: "#0891b2",
    teal: "#0d9488", lime: "#65a30d", orange: "#ea580c", pink: "#db2777",
    indigo: "#4f46e5", fuchsia: "#c026d3"
  };

  // ======================= Lưu trữ =======================

  var storePrefix = "agentlab:" + key + ":";
  function load(name) {
    try { return localStorage.getItem(storePrefix + name); } catch (e) { return null; }
  }
  function save(name, value) {
    try {
      if (value) localStorage.setItem(storePrefix + name, value);
      else localStorage.removeItem(storePrefix + name);
    } catch (e) { /* localStorage bị chặn: chỉ mất lịch sử khi tải lại trang */ }
  }
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "");
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }
  var visitorId = load("visitor");
  if (!visitorId || !/^[A-Za-z0-9_-]{8,64}$/.test(visitorId)) {
    visitorId = newId();
    save("visitor", visitorId);
  }
  var conversationId = load("conversation");

  // ======================= Markdown cơ bản =======================

  function escapeHtml(text) {
    return text.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function inline(text) {
    // Tách `code` ra trước để không định dạng bên trong.
    return escapeHtml(text).split(/(`[^`]+`)/g).map(function (part) {
      if (/^`[^`]+`$/.test(part)) return "<code>" + part.slice(1, -1) + "</code>";
      return part
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    }).join("");
  }
  function markdown(source) {
    var html = [];
    var blocks = source.replace(/\r\n/g, "\n").split(/```/);
    blocks.forEach(function (block, i) {
      if (i % 2 === 1) {
        html.push("<pre><code>" + escapeHtml(block.replace(/^[^\n]*\n/, "")) + "</code></pre>");
        return;
      }
      var list = null;
      var para = [];
      function flushPara() {
        if (para.length) html.push("<p>" + para.map(inline).join("<br>") + "</p>");
        para = [];
      }
      function flushList() {
        if (list) html.push("<" + list.tag + ">" + list.items.join("") + "</" + list.tag + ">");
        list = null;
      }
      block.split("\n").forEach(function (line) {
        var bullet = line.match(/^\s*[-*+]\s+(.*)$/);
        var numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
        var heading = line.match(/^#{1,6}\s+(.*)$/);
        if (bullet || numbered) {
          flushPara();
          var tag = bullet ? "ul" : "ol";
          if (!list || list.tag !== tag) { flushList(); list = { tag: tag, items: [] }; }
          list.items.push("<li>" + inline((bullet || numbered)[1]) + "</li>");
        } else if (heading) {
          flushPara(); flushList();
          html.push("<p><strong>" + inline(heading[1]) + "</strong></p>");
        } else if (!line.trim()) {
          flushPara(); flushList();
        } else {
          flushList();
          para.push(line);
        }
      });
      flushPara(); flushList();
    });
    return html.join("");
  }

  // ======================= Giao diện =======================

  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box}",
    ".root{--accent:#0284c7;--bg:#fff;--fg:#0f172a;--muted:#64748b;--line:#e2e8f0;--bubble:#f1f5f9;--shadow:0 12px 40px rgba(15,23,42,.18);",
    "position:fixed;bottom:20px;z-index:2147483000;font:14px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:var(--fg)}",
    ".root.dark{--bg:#0f172a;--fg:#e2e8f0;--muted:#94a3b8;--line:#1e293b;--bubble:#1e293b;--shadow:0 12px 40px rgba(0,0,0,.5)}",
    ".root.right{right:20px}.root.left{left:20px}",
    ".launcher{width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;background:var(--accent);color:#fff;box-shadow:var(--shadow);display:grid;place-items:center;transition:transform .15s}",
    ".launcher:hover{transform:scale(1.05)}",
    ".launcher:focus-visible,.icon-btn:focus-visible,.chip:focus-visible,.send:focus-visible{outline:2px solid var(--accent);outline-offset:2px}",
    ".launcher svg{width:26px;height:26px}",
    ".panel{position:absolute;bottom:72px;width:380px;max-width:calc(100vw - 40px);height:560px;max-height:calc(100vh - 120px);background:var(--bg);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);display:flex;flex-direction:column;overflow:hidden}",
    ".right .panel{right:0}.left .panel{left:0}",
    ".panel[hidden]{display:none}",
    ".head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--accent);color:#fff}",
    ".avatar{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.22);display:grid;place-items:center;font-weight:600;flex:none}",
    ".title{flex:1;min-width:0}.title b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".title span{display:block;font-size:12px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".icon-btn{background:transparent;border:0;color:inherit;cursor:pointer;width:32px;height:32px;border-radius:8px;display:grid;place-items:center;flex:none}",
    ".icon-btn:hover{background:rgba(255,255,255,.18)}.icon-btn svg{width:18px;height:18px}",
    ".log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}",
    ".msg{max-width:85%;padding:8px 12px;border-radius:14px;word-wrap:break-word;overflow-wrap:anywhere}",
    ".msg.user{align-self:flex-end;background:var(--accent);color:#fff;border-bottom-right-radius:4px;white-space:pre-wrap}",
    ".msg.assistant{align-self:flex-start;background:var(--bubble);border-bottom-left-radius:4px}",
    ".msg.error{align-self:center;background:transparent;color:#dc2626;font-size:13px;text-align:center}",
    ".msg p{margin:0 0 6px}.msg p:last-child{margin-bottom:0}",
    ".msg ul,.msg ol{margin:4px 0 6px;padding-left:20px}",
    ".msg a{color:inherit;text-decoration:underline}",
    ".msg code{font-family:ui-monospace,Consolas,monospace;font-size:12.5px;background:rgba(127,127,127,.15);padding:1px 4px;border-radius:4px}",
    ".msg pre{margin:6px 0;padding:8px;background:rgba(127,127,127,.15);border-radius:8px;overflow-x:auto}.msg pre code{background:none;padding:0}",
    ".typing{display:inline-flex;gap:4px;padding:4px 0}.typing i{width:6px;height:6px;border-radius:50%;background:var(--muted);animation:blink 1.2s infinite}",
    ".typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}",
    "@keyframes blink{0%,80%,100%{opacity:.3}40%{opacity:1}}",
    "@media (prefers-reduced-motion:reduce){.typing i{animation:none}.launcher{transition:none}}",
    ".chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}",
    ".chip{border:1px solid var(--line);background:var(--bg);color:var(--fg);border-radius:999px;padding:5px 10px;font:inherit;font-size:13px;cursor:pointer;text-align:left}",
    ".chip:hover{border-color:var(--accent)}",
    ".form{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line)}",
    ".input{flex:1;resize:none;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font:inherit;color:var(--fg);background:var(--bg);max-height:120px;outline:none}",
    ".input:focus{border-color:var(--accent)}",
    ".send{border:0;border-radius:10px;background:var(--accent);color:#fff;width:40px;cursor:pointer;display:grid;place-items:center}",
    ".send:disabled{opacity:.5;cursor:default}.send svg{width:18px;height:18px}",
    ".foot{font-size:11px;color:var(--muted);text-align:center;padding:0 0 8px}",
    "@media (max-width:480px){.root.right,.root.left{right:12px;left:auto;bottom:12px}",
    ".panel{position:fixed;inset:0;width:auto;max-width:none;height:auto;max-height:none;border-radius:0;border:0}",
    // Khung chat phủ cả màn hình: nút tròn sẽ đè ô nhập, header đã có nút đóng.
    ".root.open .launcher{display:none}}"
  ].join("");

  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var ICON_NEW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>';

  function el(tag, className, html) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (html) node.innerHTML = html;
    return node;
  }

  function mount(config) {
    var host = el("div");
    host.setAttribute("data-agent-lab-widget", "");
    var shadow = host.attachShadow({ mode: "open" });
    var style = el("style");
    style.textContent = CSS;
    var root = el("div", "root " + position);
    root.style.setProperty("--accent", COLORS[config.color] || COLORS.sky);
    var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    function applyTheme() {
      var dark = theme === "class"
        ? document.documentElement.classList.contains("dark")
        : theme === "dark" || (theme === "auto" && media && media.matches);
      root.classList.toggle("dark", !!dark);
    }
    applyTheme();
    if (theme === "class") {
      new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    } else if (media && media.addEventListener) {
      media.addEventListener("change", applyTheme);
    }

    var launcher = el("button", "launcher", ICON_CHAT);
    launcher.type = "button";
    launcher.setAttribute("aria-label", "Open chat with " + config.title);
    launcher.setAttribute("aria-expanded", "false");

    var panel = el("div", "panel");
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", config.title);

    var head = el("div", "head");
    var avatar = el("div", "avatar");
    avatar.textContent = (config.title.trim()[0] || "?").toUpperCase();
    var titleBox = el("div", "title");
    var titleText = el("b");
    titleText.textContent = config.title;
    titleBox.appendChild(titleText);
    if (config.description) {
      var sub = el("span");
      sub.textContent = config.description;
      titleBox.appendChild(sub);
    }
    var resetBtn = el("button", "icon-btn", ICON_NEW);
    resetBtn.type = "button";
    resetBtn.title = "New conversation";
    resetBtn.setAttribute("aria-label", "Start a new conversation");
    var closeBtn = el("button", "icon-btn", ICON_CLOSE);
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close chat");
    head.append(avatar, titleBox, resetBtn, closeBtn);

    var log = el("div", "log");
    log.setAttribute("aria-live", "polite");
    var chips = el("div", "chips");
    var form = el("form", "form");
    var input = el("textarea", "input");
    input.rows = 1;
    input.maxLength = 1000;
    input.placeholder = "Type your question…";
    input.setAttribute("aria-label", "Your question");
    var sendBtn = el("button", "send", ICON_SEND);
    sendBtn.type = "submit";
    sendBtn.setAttribute("aria-label", "Send");
    form.append(input, sendBtn);
    var foot = el("div", "foot");
    foot.textContent = "AI answers can be wrong — check important details.";

    panel.append(head, log, chips, form, foot);
    root.append(panel, launcher);
    shadow.append(style, root);
    document.body.appendChild(host);

    var busy = false;
    var loaded = false;

    function scrollDown() { log.scrollTop = log.scrollHeight; }
    function addMessage(role, content) {
      var node = el("div", "msg " + role);
      if (role === "assistant") node.innerHTML = markdown(content);
      else node.textContent = content;
      log.appendChild(node);
      scrollDown();
      return node;
    }
    function renderChips(show) {
      chips.innerHTML = "";
      if (!show) return;
      (config.suggestions || []).forEach(function (text) {
        var chip = el("button", "chip");
        chip.type = "button";
        chip.textContent = text;
        chip.addEventListener("click", function () { send(text); });
        chips.appendChild(chip);
      });
    }
    function resetLog() {
      log.innerHTML = "";
      if (config.greeting) addMessage("assistant", config.greeting);
      renderChips(true);
    }
    function setBusy(value) {
      busy = value;
      sendBtn.disabled = value;
      resetBtn.disabled = value;
    }

    function loadHistory() {
      loaded = true;
      resetLog();
      if (!conversationId) return;
      fetch(base + "/conversations/" + encodeURIComponent(conversationId) + "?visitor_id=" + encodeURIComponent(visitorId))
        .then(function (res) {
          if (res.status === 404) { conversationId = null; save("conversation", null); return null; }
          return res.ok ? res.json() : null;
        })
        .then(function (data) {
          if (!data || !data.messages.length) return;
          renderChips(false);
          data.messages.forEach(function (m) {
            if (m.content) addMessage(m.role, m.content);
          });
        })
        .catch(function () { /* mất mạng: vẫn chat tiếp được */ });
    }

    function open() {
      panel.hidden = false;
      root.classList.add("open");
      launcher.setAttribute("aria-expanded", "true");
      launcher.innerHTML = ICON_CLOSE;
      launcher.setAttribute("aria-label", "Close chat");
      if (!loaded) loadHistory();
      input.focus();
    }
    function close() {
      panel.hidden = true;
      root.classList.remove("open");
      launcher.setAttribute("aria-expanded", "false");
      launcher.innerHTML = ICON_CHAT;
      launcher.setAttribute("aria-label", "Open chat with " + config.title);
      launcher.focus();
    }

    function send(text) {
      var content = (text || "").trim();
      if (!content || busy) return;
      setBusy(true);
      renderChips(false);
      addMessage("user", content);
      input.value = "";
      input.style.height = "";
      var bubble = addMessage("assistant", "");
      bubble.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
      var answer = "";
      var failed = null;

      fetch(base + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ visitor_id: visitorId, conversation_id: conversationId, content: content })
      })
        .then(function (res) {
          if (!res.ok || !res.body) {
            return res.json().catch(function () { return {}; }).then(function (data) {
              // Hội thoại cũ bị xoá ở console: lần gửi sau bắt đầu hội thoại mới.
              if (res.status === 404 && conversationId) { conversationId = null; save("conversation", null); }
              throw new Error(typeof data.detail === "string" ? data.detail : "Something went wrong. Please try again.");
            });
          }
          var reader = res.body.getReader();
          var decoder = new TextDecoder();
          var buffer = "";
          function handle(event, data) {
            if (event === "conversation") {
              conversationId = data.conversation_id;
              save("conversation", conversationId);
            } else if (event === "delta") {
              answer += data.text;
              bubble.innerHTML = markdown(answer);
              scrollDown();
            } else if (event === "error") {
              failed = data.detail;
            }
          }
          function pump() {
            return reader.read().then(function (step) {
              if (step.done) return;
              buffer += decoder.decode(step.value, { stream: true });
              var parts = buffer.split("\n\n");
              buffer = parts.pop();
              parts.forEach(function (raw) {
                var event = "message";
                var data = "";
                raw.split("\n").forEach(function (line) {
                  if (line.indexOf("event:") === 0) event = line.slice(6).trim();
                  else if (line.indexOf("data:") === 0) data += line.slice(5).trim();
                });
                if (data) {
                  try { handle(event, JSON.parse(data)); } catch (e) { /* bỏ event hỏng */ }
                }
              });
              return pump();
            });
          }
          return pump();
        })
        .catch(function (err) {
          failed = (err && err.message) || "Network error. Please try again.";
        })
        .then(function () {
          if (!answer) bubble.remove();
          if (failed) addMessage("error", failed);
          setBusy(false);
        });
    }

    launcher.addEventListener("click", function () { panel.hidden ? open() : close(); });
    closeBtn.addEventListener("click", close);
    resetBtn.addEventListener("click", function () {
      if (busy) return;
      conversationId = null;
      save("conversation", null);
      resetLog();
      input.focus();
    });
    panel.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      send(input.value);
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send(input.value);
      }
    });
    input.addEventListener("input", function () {
      input.style.height = "";
      input.style.height = Math.min(input.scrollHeight, 120) + "px";
    });
  }

  function start() {
    fetch(base + "/config")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(mount)
      .catch(function (err) {
        // Khoá sai / bị tắt / website chưa được cho phép: không hiện widget.
        console.warn("[agent-lab] widget disabled:", err.message);
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
