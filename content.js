// content.js - Ponte entre a pagina Lovable e o service worker.
const FL_PAGE_HOOK_SOURCE = "freelovable-page-hook";
const FL_CONTENT_SCRIPT_SOURCE = "freelovable-content-script";
const FL_SPECIAL_LABEL = "FuckLovDev";
const FL_SPECIAL_LABELS = new Set([
  "fast visual edit",
  "visual edit",
  "edição visual",
  "edicao visual",
  "fast edit",
  "fix error",
  "fix build error",
  "corrigir erro de build",
  "tentar corrigir problema de seo: meta description",
  "security scan",
  "security fix",
  "security",
  "verificação de segurança",
  "verificacao de seguranca",
  "correção de segurança",
  "correcao de seguranca"
]);

// Injeta o hook para capturar Tokens e Project IDs
(function injectHook(){
  try {
    const s = document.createElement("script");
    s.src = chrome.runtime.getURL("pageHook.js");
    s.onload = () => {
      window.postMessage({
        source: FL_CONTENT_SCRIPT_SOURCE,
        type: "lovableRequestToken"
      }, window.location.origin);
      s.remove();
    };
    (document.documentElement || document.head || document.body).appendChild(s);
  } catch (e) {
    console.warn("[FreeLovable] Falha ao injetar pageHook", e);
  }
})();

// Escuta mensagens do pageHook.js
window.addEventListener("message", (event) => {
  try {
    if (
      event.source !== window ||
      event.origin !== window.location.origin ||
      event.data?.source !== FL_PAGE_HOOK_SOURCE
    ) return;
    if (event.data.type === "lovableTokenFound") {
      const { token, projectId, sourceHost } = event.data;
      const validToken = typeof token === "string" && token.split(".").length === 3;
      const validProjectId =
        typeof projectId === "string" &&
        /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(projectId);
      if (!validToken && !validProjectId) return;

      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
        const values = { lovable_sourceHost: sourceHost || "" };
        if (validToken) values.lovable_token = token;
        if (validProjectId) values.lovable_projectId = projectId;
        flStorageSet(values);
      }
    }
  } catch (e) {}
});

function flNormalizeLabel(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function flInstallBrandStyles() {
  if (document.getElementById("fl-special-message-styles")) return;

  const style = document.createElement("style");
  style.id = "fl-special-message-styles";
  style.textContent = `
    .special-message.fl-special-message-brand {
      display: inline-flex !important;
      align-items: center !important;
      width: fit-content !important;
      padding: 4px 10px !important;
      border: 1px solid rgba(255, 0, 0, 0.3) !important;
      border-radius: 999px !important;
      background: #dc2626 !important;
      background-clip: border-box !important;
      -webkit-background-clip: border-box !important;
      color: #ffffff !important;
      -webkit-text-fill-color: #ffffff !important;
      font-style: normal !important;
      font-weight: 700 !important;
      line-height: 1.25 !important;
      letter-spacing: 0.01em !important;
      text-shadow: none !important;
      opacity: 1 !important;
      visibility: visible !important;
      filter: none !important;
      mix-blend-mode: normal !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

function flReplaceSpecialLabel(root) {
  if (!root) return 0;
  let replacements = 0;
  const candidates = [];

  if (root.nodeType === Node.ELEMENT_NODE) {
    if (root.matches?.(".special-message")) candidates.push(root);
    root.querySelectorAll?.(".special-message").forEach((node) => candidates.push(node));
  } else if (root.nodeType === Node.TEXT_NODE && root.parentElement) {
    candidates.push(root.parentElement);
  }

  for (const element of candidates) {
    const normalized = flNormalizeLabel(element.textContent);
    if (normalized === flNormalizeLabel(FL_SPECIAL_LABEL)) {
      element.dataset.flBranded = "true";
      element.classList.add("fl-special-message-brand");
      continue;
    }
    if (!FL_SPECIAL_LABELS.has(normalized)) continue;
    element.textContent = FL_SPECIAL_LABEL;
    element.dataset.flBranded = "true";
    element.classList.add("fl-special-message-brand");
    replacements += 1;
  }

  return replacements;
}

function flInstallLabelOverride() {
  flInstallBrandStyles();
  let replacementCount = 0;
  let windowStartedAt = Date.now();
  let pausedUntil = 0;

  const replaceSafely = (root) => {
    const now = Date.now();
    if (now < pausedUntil) return;
    if (now - windowStartedAt >= 1000) {
      replacementCount = 0;
      windowStartedAt = now;
    }

    replacementCount += flReplaceSpecialLabel(root);
    if (replacementCount > 30) pausedUntil = now + 3000;
  };

  replaceSafely(document.documentElement);
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "characterData") replaceSafely(mutation.target);
      mutation.addedNodes.forEach(replaceSafely);
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

flInstallLabelOverride();

let flCreateProjectRunning = false;

function flStorageSet(values) {
  try {
    const result = chrome.storage.local.set(values);
    if (result && typeof result.then === 'function') return result;
  } catch (e) {}
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set(values, () => resolve());
    } catch (e) {
      resolve();
    }
  });
}

function flStorageRemove(keys) {
  try {
    const result = chrome.storage.local.remove(keys);
    if (result && typeof result.then === 'function') return result;
  } catch (e) {}
  return new Promise((resolve) => {
    try {
      chrome.storage.local.remove(keys, () => resolve());
    } catch (e) {
      resolve();
    }
  });
}

function flSafeSendRuntimeMessage(message) {
  try {
    const result = chrome.runtime.sendMessage(message);
    if (result && typeof result.then === 'function') {
      result.catch(() => {});
    }
  } catch (e) {}
}

function flIsVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

function flFindChatInput() {
  const selectors = [
    'form#chat-input div[contenteditable="true"][aria-label="Chat input"]',
    '#chatinput div[contenteditable="true"][aria-label="Chat input"]',
    'textarea[placeholder*="Ask Lovable"]',
    'textarea[placeholder*="build a web app"]',
    'div[aria-label="Chat input"]',
    'textarea',
    'div[role="textbox"]',
    '[contenteditable="true"]'
  ];
  for (const selector of selectors) {
    const nodes = Array.from(document.querySelectorAll(selector));
    const input = nodes.find((node) => {
      if (!flIsVisible(node)) return false;
      if (node.tagName === 'TEXTAREA') return true;
      if (node.isContentEditable) return true;
      return (
        (node.getAttribute('role') || '').toLowerCase() === 'textbox' ||
        (node.getAttribute('aria-label') || '').toLowerCase().includes('chat')
      );
    });
    if (input) return input;
  }
  return null;
}

function flFindSendButton(chatInput) {
  const selectors = [
    'button#chatinput-send-message-button',
    'form#chat-input button[type="submit"]',
    'button[type="submit"]',
    'button[aria-label*="Send"]',
    'button[aria-label*="send"]',
    'button[data-testid*="send"]',
    'button svg[data-testid*="arrow"]'
  ];
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    const btn = el?.closest ? el.closest('button') : el;
    if (btn && flIsVisible(btn) && !btn.disabled) return btn;
  }
  if (chatInput) {
    const containers = [
      chatInput.closest('form'),
      chatInput.closest('[role="group"]'),
      chatInput.parentElement,
      chatInput.closest('div')
    ].filter(Boolean);
    for (const container of containers) {
      const buttons = Array.from(container.querySelectorAll('button')).filter((btn) => flIsVisible(btn) && !btn.disabled);
      const preferred = buttons.find((btn) => {
        const aria = (btn.getAttribute('aria-label') || '').trim().toLowerCase();
        const title = (btn.getAttribute('title') || '').trim().toLowerCase();
        const testid = (btn.getAttribute('data-testid') || '').trim().toLowerCase();
        return aria.includes('send') || aria.includes('submit') || title.includes('send') || testid.includes('send');
      });
      if (preferred) return preferred;
      const candidates = buttons.filter((btn) => {
        const text = (btn.textContent || '').trim().toLowerCase();
        const aria = (btn.getAttribute('aria-label') || '').trim().toLowerCase();
        return !(
          text === '+' ||
          text.includes('build') ||
          text.includes('voice') ||
          text.includes('micro') ||
          aria.includes('build') ||
          aria.includes('voice') ||
          aria.includes('micro')
        );
      });
      if (candidates.length) return candidates[candidates.length - 1];
    }
  }
  const buttons = Array.from(document.querySelectorAll('button'));
  return buttons.find((btn) => {
    const text = (btn.textContent || '').trim().toLowerCase();
    const aria = (btn.getAttribute('aria-label') || '').trim().toLowerCase();
    if (!flIsVisible(btn) || btn.disabled) return false;
    if (
      text === '+' ||
      text.includes('build') ||
      text.includes('voice') ||
      text.includes('micro') ||
      aria.includes('build') ||
      aria.includes('voice') ||
      aria.includes('micro')
    ) return false;
    return (
      text === 'send' ||
      text === 'enviar' ||
      aria.includes('send') ||
      aria.includes('enviar')
    );
  }) || null;
}

function flFindCancelButton() {
  const buttons = Array.from(document.querySelectorAll('button'));
  return buttons.find((btn) => {
    const text = (btn.textContent || '').trim().toLowerCase();
    const aria = (btn.getAttribute('aria-label') || '').trim().toLowerCase();
    return flIsVisible(btn) && (
      text.includes('cancel') ||
      text.includes('stop') ||
      text.includes('parar') ||
      aria.includes('cancel') ||
      aria.includes('stop') ||
      aria.includes('parar')
    );
  }) || null;
}

function flFindCreateProjectControl() {
  const selectors = [
    'a[href*="/projects/new"]',
    'a[href*="/new"]',
    'button[data-testid*="new-project"]',
    'button[data-testid*="create-project"]',
    'button[aria-label*="New project"]',
    'button[aria-label*="Create project"]',
    'button[aria-label*="Novo projeto"]',
    'button[aria-label*="Criar projeto"]'
  ];
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el && flIsVisible(el) && !el.disabled) return el;
  }
  const controls = Array.from(document.querySelectorAll('button, a'));
  return controls.find((el) => {
    const text = (el.textContent || '').trim().toLowerCase();
    const aria = (el.getAttribute('aria-label') || '').trim().toLowerCase();
    const href = (el.getAttribute('href') || '').trim().toLowerCase();
    return flIsVisible(el) && (
      text.includes('new project') ||
      text.includes('create project') ||
      text.includes('novo projeto') ||
      text.includes('criar projeto') ||
      text.includes('start building') ||
      aria.includes('new project') ||
      aria.includes('create project') ||
      aria.includes('novo projeto') ||
      aria.includes('criar projeto') ||
      href.includes('/projects/new')
    );
  }) || null;
}

function flSetChatInputValue(chatInput, value) {
  chatInput.focus();
  if (chatInput instanceof HTMLTextAreaElement || chatInput instanceof HTMLInputElement) {
    const prototype = Object.getPrototypeOf(chatInput);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(chatInput, value);
    } else {
      chatInput.value = value;
    }
  } else {
    try {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(chatInput);
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand('delete', false);
      document.execCommand('insertText', false, value);
    } catch (e) {
      chatInput.innerHTML = '<p>' + value + '</p>';
      chatInput.textContent = value;
    }
  }
  chatInput.dispatchEvent(new InputEvent('beforeinput', {
    bubbles: true,
    data: value,
    inputType: 'insertText'
  }));
  chatInput.dispatchEvent(new InputEvent('input', {
    bubbles: true,
    data: value,
    inputType: 'insertText'
  }));
  chatInput.dispatchEvent(new Event('change', { bubbles: true }));
}

function flSubmitChatInput(chatInput) {
  const enterKeydown = new KeyboardEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true
  });
  const enterKeyup = new KeyboardEvent('keyup', {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true
  });

  chatInput.focus();
  chatInput.dispatchEvent(enterKeydown);
  chatInput.dispatchEvent(enterKeyup);

  if (chatInput instanceof HTMLTextAreaElement || chatInput instanceof HTMLInputElement) {
    chatInput.dispatchEvent(new KeyboardEvent('keypress', {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true
    }));
  }

  const form = chatInput.closest('form');
  if (form && typeof form.requestSubmit === 'function') {
    try {
      form.requestSubmit();
      return true;
    } catch (e) {}
  }

  const sendButton = flFindSendButton(chatInput);
  if (sendButton) {
    sendButton.click();
    return true;
  }

  return false;
}

function flClearCreateProjectPending() {
  flStorageRemove(['fl_create_project_pending']);
  flCreateProjectRunning = false;
}

function flStartCancelPolling(attempt) {
  const cancelBtn = flFindCancelButton();
  if (cancelBtn) {
    cancelBtn.click();
    flClearCreateProjectPending();
    return;
  }
  if (attempt >= 30) {
    flClearCreateProjectPending();
    return;
  }
  setTimeout(() => flStartCancelPolling(attempt + 1), 500);
}

function flWaitAndSubmit(chatInput, attempt) {
  const sendButton = flFindSendButton(chatInput);
  if (sendButton && !sendButton.disabled && sendButton.getAttribute('aria-disabled') !== 'true') {
    sendButton.click();
    setTimeout(() => flStartCancelPolling(0), 700);
    return;
  }
  if (attempt >= 20) {
    const submitted = flSubmitChatInput(chatInput);
    if (!submitted) flClearCreateProjectPending();
    else setTimeout(() => flStartCancelPolling(0), 700);
    return;
  }
  setTimeout(() => flWaitAndSubmit(chatInput, attempt + 1), 150);
}

function flMaybeCreateProject() {
  if (flCreateProjectRunning) return;
  chrome.storage.local.get(['fl_create_project_pending'], (res) => {
    const pending = res.fl_create_project_pending;
    if (!pending || !pending.enabled) return;
    if (pending.targetHost && pending.targetHost !== window.location.hostname) return;
    if (Date.now() - Number(pending.createdAt || 0) > 120000) {
      flClearCreateProjectPending();
      return;
    }

    const chatInput = flFindChatInput();
    if (!chatInput) {
      const createControl = flFindCreateProjectControl();
      if (createControl && !pending.projectOpened) {
        flCreateProjectRunning = true;
        try {
          flStorageSet({
            fl_create_project_pending: {
              ...pending,
              projectOpened: true
            }
          });
          createControl.click();
        } finally {
          flCreateProjectRunning = false;
        }
      }
      return;
    }

    flCreateProjectRunning = true;
    try {
      flSetChatInputValue(chatInput, pending.prompt || '.');
      setTimeout(() => {
        try {
          flWaitAndSubmit(chatInput, 0);
        } catch (e) {
          flClearCreateProjectPending();
        }
      }, 250);
    } catch (e) {
      flClearCreateProjectPending();
    }
  });
}

// Ativa a interceptação automaticamente
setInterval(() => {
  const chatInput = flFindChatInput();
  if (chatInput && !chatInput.dataset.flIntercepted) {
    chatInput.dataset.flIntercepted = "true";

    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        const prompt = (typeof chatInput.value === 'string' ? chatInput.value : chatInput.innerText).trim();
        if (prompt) {
          try {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (typeof chatInput.value === 'string') {
              chatInput.value = '';
            } else {
              chatInput.innerHTML = '<p><br></p>';
            }

            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
              flSafeSendRuntimeMessage({
                action: "OFFICIAL_PROMPT_CAPTURED",
                prompt: prompt
              });
            }

            showCaptureFeedback();
          } catch (err) {}
        }
      }
    }, true);
  }
  flMaybeCreateProject();
}, 2000);

function showCaptureFeedback() {
  document.getElementById('fl-capture-toast')?.remove();

  const feedback = document.createElement('div');
  feedback.id = 'fl-capture-toast';
  feedback.style.cssText = `
    position: fixed;
    top: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(16, 185, 129, 0.95);
    backdrop-filter: blur(8px);
    color: white;
    padding: 12px 20px;
    border-radius: 16px;
    font-size: 14px;
    font-weight: 600;
    font-family: 'Outfit', sans-serif;
    box-shadow: 0 10px 30px rgba(16, 185, 129, 0.4);
    z-index: 2147483647;
    display: flex;
    align-items: center;
    gap: 12px;
    animation: fl-slide-down 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
    border: 1px solid rgba(255, 255, 255, 0.2);
  `;

  feedback.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px;">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>Enviado via FuckLovDev</span>
    </div>
    <div id="fl-toast-close" style="cursor: pointer; padding: 4px; display: flex; align-items: center; border-left: 1px solid rgba(255,255,255,0.2); margin-left: 4px;">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"></line>
        <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
    </div>
  `;

  if (!document.getElementById('fl-toast-styles')) {
    const style = document.createElement('style');
    style.id = 'fl-toast-styles';
    style.textContent = `
      @keyframes fl-slide-down {
        from { opacity: 0; transform: translate(-50%, -20px); }
        to { opacity: 1; transform: translate(-50%, 0); }
      }
      @keyframes fl-slide-up {
        to { opacity: 0; transform: translate(-50%, -20px); }
      }
    `;
    document.head.appendChild(style);
  }

  document.body.appendChild(feedback);

  const closeToast = () => {
    feedback.style.animation = 'fl-slide-up 0.4s forwards';
    setTimeout(() => feedback.remove(), 400);
  };

  document.getElementById('fl-toast-close').onclick = closeToast;
  setTimeout(closeToast, 5000);
}