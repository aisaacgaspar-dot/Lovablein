// fallback-official.js
// Se o motor remoto devolver um no-op, devolve o prompt ao chat oficial do Lovable.
(function () {
  const INPUT_SELECTORS = [
    'form#chat-input div[contenteditable="true"][aria-label="Chat input"]',
    '#chatinput div[contenteditable="true"][aria-label="Chat input"]',
    'textarea[placeholder*="Ask Lovable"]',
    'textarea[placeholder*="build a web app"]',
    'div[aria-label="Chat input"]',
    'textarea',
    'div[role="textbox"]',
    '[contenteditable="true"]'
  ];

  function visible(el) {
    if (!el) return false;
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
  }

  function findInput() {
    for (const selector of INPUT_SELECTORS) {
      const nodes = Array.from(document.querySelectorAll(selector));
      const found = nodes.find((el) => visible(el) && (
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLInputElement ||
        el.isContentEditable ||
        el.getAttribute('role') === 'textbox'
      ));
      if (found) return found;
    }
    return null;
  }

  function findSendButton(input) {
    const selectors = [
      'button#chatinput-send-message-button',
      'form#chat-input button[type="submit"]',
      'button[aria-label*="Send"]',
      'button[aria-label*="send"]',
      'button[data-testid*="send"]',
      'button[type="submit"]'
    ];
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && visible(el) && !el.disabled && el.closest('button')) return el.closest('button');
    }
    const form = input?.closest('form');
    if (form) {
      const buttons = Array.from(form.querySelectorAll('button')).filter((b) => visible(b) && !b.disabled);
      if (buttons.length) return buttons[buttons.length - 1];
    }
    return null;
  }

  function setValue(input, value) {
    input.focus();
    if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
      const proto = Object.getPrototypeOf(input);
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor?.set) descriptor.set.call(input, value);
      else input.value = value;
    } else {
      input.textContent = value;
    }
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function submitOfficialPrompt(prompt, attempt = 0) {
    const input = findInput();
    if (!input) {
      if (attempt < 30) setTimeout(() => submitOfficialPrompt(prompt, attempt + 1), 200);
      return;
    }

    setValue(input, prompt);
    const button = findSendButton(input);
    if (button) {
      button.click();
      return;
    }

    const form = input.closest('form');
    if (form?.requestSubmit) {
      try { form.requestSubmit(); return; } catch (_) {}
    }

    input.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
      bubbles: true, cancelable: true
    }));
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.action !== 'FL_FALLBACK_OFFICIAL_PROMPT' || !msg.prompt) return;
    setTimeout(() => submitOfficialPrompt(String(msg.prompt).trim()), 250);
  });
})();
