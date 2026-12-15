const DEFAULT_APP_URL = 'http://localhost:3000';

async function getExtensionConfig() {
  try {
    const stored = await chrome.storage.local.get(['serverUrl', 'accessPassword']);
    const rawUrl = (stored.serverUrl || DEFAULT_APP_URL).trim().replace(/\/+$/, '');
    return {
      serverUrl: rawUrl || DEFAULT_APP_URL,
      accessPassword: (stored.accessPassword || '').trim(),
    };
  } catch {
    return { serverUrl: DEFAULT_APP_URL, accessPassword: '' };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'HIREREACH_INTAKE' || !message.payload) {
    return false;
  }

  getExtensionConfig()
    .then(async ({ serverUrl, accessPassword }) => {
      const headers = { 'Content-Type': 'application/json' };
      if (accessPassword) {
        headers['x-hirereach-key'] = accessPassword;
      }

      const res = await fetch(`${serverUrl}/api/extension-intake`, {
        method: 'POST',
        headers,
        body: JSON.stringify(message.payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save intake');

      const targetUrl = new URL(`${serverUrl}/`);
      targetUrl.searchParams.set('intake', data.id);
      if (data.token) {
        targetUrl.searchParams.set('p', data.token);
      }

      await chrome.tabs.create({
        url: targetUrl.toString(),
      });
      sendResponse({ ok: true, id: data.id });
    })
    .catch((err) => {
      sendResponse({
        ok: false,
        error: err?.message || 'Could not reach HireReach AI server.',
      });
    });

  return true;
});
