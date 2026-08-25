// content.js - fluxo oficial do Lovable.
// A extensão captura apenas informações de contexto e não intercepta o envio do chat.
const FL_PAGE_HOOK_SOURCE = "freelovable-page-hook";
const FL_CONTENT_SCRIPT_SOURCE = "freelovable-content-script";

(function injectHook() {
  try {
    if (document.documentElement.dataset.flPageHookInjected === "true") return;
    const s = document.createElement("script");
    s.src = chrome.runtime.getURL("pageHook.js");
    s.onload = () => s.remove();
    (document.head || document.documentElement).appendChild(s);
    document.documentElement.dataset.flPageHookInjected = "true";
  } catch (_) {}
})();

function flSafeSendRuntimeMessage(message) {
  try {
    if (chrome?.runtime?.id) chrome.runtime.sendMessage(message, () => void chrome.runtime.lastError);
  } catch (_) {}
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (event.data?.source !== FL_PAGE_HOOK_SOURCE || event.data?.type !== "lovableTokenFound") return;
  flSafeSendRuntimeMessage({
    action: "lovableSync",
    token: event.data.token || null,
    projectId: event.data.projectId || null
  });
});

// Solicita dados novamente após navegação interna do Lovable.
let flLastPath = location.pathname;
setInterval(() => {
  if (location.pathname === flLastPath) return;
  flLastPath = location.pathname;
  window.postMessage({ source: FL_CONTENT_SCRIPT_SOURCE, type: "lovableRequestToken" }, window.location.origin);
}, 1500);

// Deliberadamente não existe listener de keydown/Enter aqui.
// O campo, Enter e botão Enviar pertencem ao fluxo oficial do Lovable.
