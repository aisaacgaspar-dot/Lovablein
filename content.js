// content.js - Ponte entre a página Lovable e a extensão.
// IMPORTANTE: o prompt do Lovable NÃO é mais interceptado.
// O Enter e o botão Enviar permanecem sob controle do Lovable.
const FL_PAGE_HOOK_SOURCE = "freelovable-page-hook";
const FL_CONTENT_SCRIPT_SOURCE = "freelovable-content-script";

(function injectHook() {
  try {
    if (document.documentElement.dataset.flPageHookInjected === "true") return;
    const script = document.createElement("script");
    script.src = chrome.runtime.getURL("pageHook.js");
    script.onload = () => script.remove();
    (document.head || document.documentElement).appendChild(script);
    document.documentElement.dataset.flPageHookInjected = "true";
  } catch (_) {}
})();

function flSafeSendRuntimeMessage(message) {
  try {
    if (chrome?.runtime?.id) {
      chrome.runtime.sendMessage(message, () => void chrome.runtime.lastError);
    }
  } catch (_) {}
}

// Captura passiva somente dos dados técnicos necessários pela extensão.
// Não intercepta prompts, Enter, formulários ou botões do Lovable.
window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (event.data?.source !== FL_PAGE_HOOK_SOURCE) return;
  if (event.data?.type !== "lovableTokenFound") return;

  flSafeSendRuntimeMessage({
    action: "LOVABLE_TOKEN_FOUND",
    token: event.data.token || null,
    projectId: event.data.projectId || null,
    sourceHost: event.data.sourceHost || window.location.hostname
  });
});

let flLastPath = location.pathname;
setInterval(() => {
  const currentPath = location.pathname;
  if (currentPath !== flLastPath) {
    flLastPath = currentPath;
    window.postMessage({
      source: FL_CONTENT_SCRIPT_SOURCE,
      type: "lovableRequestToken"
    }, window.location.origin);
  }
}, 1500);

// Deliberadamente não existe listener de keydown/Enter aqui.
// Isso permite que qualquer prompt seja enviado normalmente ao Lovable.
