const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
  "Content-Type": "text/html; charset=utf-8",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

const SHARED_STYLE = `
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    font-family: system-ui, -apple-system, Segoe UI, sans-serif;
    background: Canvas; color: CanvasText; padding: 1.5rem;
  }
  main { width: min(24rem, 100%); }
  h1 { font-size: 1.25rem; margin: 0 0 0.25rem; }
  p { margin: 0 0 1rem; color: GrayText; font-size: 0.95rem; }
  label { display: block; font-size: 0.9rem; margin: 0.75rem 0 0.25rem; }
  input, select, button {
    width: 100%; font: inherit; padding: 0.6rem 0.7rem;
    border-radius: 0.5rem; border: 1px solid GrayText; background: Field; color: FieldText;
  }
  button { cursor: pointer; border: 0; background: Highlight; color: HighlightText; font-weight: 600; }
  button[disabled] { opacity: 0.6; cursor: default; }
  .row { display: flex; gap: 0.5rem; margin-top: 1rem; }
  .row button { margin: 0; }
  .secondary { background: transparent; color: CanvasText; border: 1px solid GrayText; }
  .error { color: #b42318; min-height: 1.2rem; margin-top: 0.75rem; font-size: 0.9rem; }
  .meta { font-size: 0.9rem; color: GrayText; }
  #oauth-query { display: none; }
`;

export function renderSignInPage(): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Sign in</title>
<style>${SHARED_STYLE}</style>
</head>
<body>
<main>
  <h1>Sign in</h1>
  <p>Sign in to continue to the MCP server.</p>
  <form id="auth-form">
    <label for="mode">Account</label>
    <select id="mode">
      <option value="sign-in">Sign in</option>
      <option value="sign-up">Create an account</option>
    </select>
    <div id="name-field">
      <label for="name">Name (new accounts)</label>
      <input id="name" name="name" autocomplete="name" />
    </div>
    <label for="email">Email</label>
    <input id="email" name="email" type="email" autocomplete="email" required />
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required minlength="8" />
    <div class="error" id="error" role="alert"></div>
    <button type="submit" id="submit">Continue</button>
  </form>
</main>
<script>
(() => {
  const form = document.getElementById("auth-form");
  const mode = document.getElementById("mode");
  const name = document.getElementById("name");
  const email = document.getElementById("email");
  const password = document.getElementById("password");
  const error = document.getElementById("error");
  const submit = document.getElementById("submit");

  const requestedPrompt = new URLSearchParams(window.location.search).get("prompt");
  if (requestedPrompt === "create") {
    mode.value = "sign-up";
  }

  function syncMode() {
    const signUp = mode.value === "sign-up";
    name.parentElement.hidden = !signUp;
    password.autocomplete = signUp ? "new-password" : "current-password";
    submit.textContent = signUp ? "Create account" : "Sign in";
  }
  mode.addEventListener("change", syncMode);
  syncMode();

  function messageOf(data) {
    if (!data) return "";
    if (typeof data.message === "string") return data.message;
    if (typeof data.error === "string") return data.error;
    if (data.error && typeof data.error.message === "string") return data.error.message;
    return "";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    submit.disabled = true;

    const signUp = mode.value === "sign-up";
    const body = {
      email: email.value.trim(),
      password: password.value,
      oauth_query: window.location.search.slice(1),
    };
    if (signUp) {
      body.name = name.value.trim() || body.email.split("@")[0] || "New user";
    }

    try {
      const response = await fetch(signUp ? "/sign-up/email" : "/sign-in/email", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}

      if (data && typeof data.url === "string" && data.url) {
        window.location.assign(data.url);
        return;
      }
      if (!response.ok) {
        error.textContent = messageOf(data) || "Sign-in failed (" + response.status + ").";
        submit.disabled = false;
        return;
      }
      error.textContent = "Signed in, but the authorization flow did not return a redirect. Close this window and try again.";
    } catch (cause) {
      error.textContent = "Network error. Check your connection and try again.";
    }
    submit.disabled = false;
  });
})();
</script>
</body>
</html>`;

  return new Response(html, { status: 200, headers: SECURITY_HEADERS });
}

export function renderConsentPage(): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Authorize connection</title>
<style>${SHARED_STYLE}</style>
</head>
<body>
<main>
  <h1>Authorize this app?</h1>
  <p><strong id="client">An application</strong> wants to connect to your MCP server.</p>
  <p class="meta" id="scopes"></p>
  <div class="row">
    <button type="button" id="allow">Allow</button>
    <button type="button" class="secondary" id="deny">Deny</button>
  </div>
  <div class="error" id="error" role="alert"></div>
</main>
<script>
(() => {
  const params = new URLSearchParams(window.location.search);
  const client = params.get("client_id") || "An application";
  const scopes = (params.get("scope") || "").split(" ").filter(Boolean);
  document.getElementById("client").textContent = client;
  document.getElementById("scopes").textContent = scopes.length
    ? "Requested access: " + scopes.join(", ")
    : "";

  const error = document.getElementById("error");
  const allow = document.getElementById("allow");
  const deny = document.getElementById("deny");

  function messageOf(data) {
    if (!data) return "";
    if (typeof data.message === "string") return data.message;
    if (typeof data.error === "string") return data.error;
    if (data.error && typeof data.error.message === "string") return data.error.message;
    return "";
  }

  async function decide(accept) {
    allow.disabled = true;
    deny.disabled = true;
    error.textContent = "";
    try {
      const response = await fetch("/oauth2/consent", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ accept, oauth_query: window.location.search.slice(1) }),
      });
      const text = await response.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}
      if (data && typeof data.url === "string" && data.url) {
        window.location.assign(data.url);
        return;
      }
      error.textContent = messageOf(data) || "Could not complete consent (" + response.status + ").";
    } catch (cause) {
      error.textContent = "Network error. Check your connection and try again.";
    }
    allow.disabled = false;
    deny.disabled = false;
  }

  allow.addEventListener("click", () => decide(true));
  deny.addEventListener("click", () => decide(false));
})();
</script>
</body>
</html>`;

  return new Response(html, { status: 200, headers: SECURITY_HEADERS });
}
