const DEFAULT_APP_URL = 'http://localhost:3000';

const kindPostBtn = document.getElementById('kindPostBtn');
const kindJobBtn = document.getElementById('kindJobBtn');
const postFields = document.getElementById('postFields');
const jobFields = document.getElementById('jobFields');
const authorInput = document.getElementById('authorInput');
const jobTitleInput = document.getElementById('jobTitleInput');
const companyInput = document.getElementById('companyInput');
const recruiterInput = document.getElementById('recruiterInput');
const justAppliedInput = document.getElementById('justAppliedInput');
const textInput = document.getElementById('textInput');
const selectionHint = document.getElementById('selectionHint');
const statusBox = document.getElementById('statusBox');
const sendBtn = document.getElementById('sendBtn');
const regrabBtn = document.getElementById('regrabBtn');
const serverToggleBtn = document.getElementById('serverToggleBtn');
const serverPanel = document.getElementById('serverPanel');
const serverUrlInput = document.getElementById('serverUrlInput');
const accessPasswordInput = document.getElementById('accessPasswordInput');
const saveServerBtn = document.getElementById('saveServerBtn');

let currentKind = 'post';
let activeTabUrl = '';

chrome.storage.local.get(['serverUrl', 'accessPassword'], (stored) => {
  serverUrlInput.value = stored.serverUrl || DEFAULT_APP_URL;
  accessPasswordInput.value = stored.accessPassword || '';
});

serverToggleBtn.addEventListener('click', () => {
  serverPanel.classList.toggle('hidden');
});

saveServerBtn.addEventListener('click', () => {
  const cleanUrl = (serverUrlInput.value.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');
  const cleanPass = accessPasswordInput.value.trim();
  chrome.storage.local.set({ serverUrl: cleanUrl, accessPassword: cleanPass }, () => {
    serverUrlInput.value = cleanUrl;
    showStatus('Server settings saved.');
    serverPanel.classList.add('hidden');
  });
});

function setKind(kind) {
  currentKind = kind;
  if (kind === 'post') {
    kindPostBtn.classList.add('active');
    kindJobBtn.classList.remove('active');
    postFields.classList.remove('hidden');
    jobFields.classList.add('hidden');
  } else {
    kindJobBtn.classList.add('active');
    kindPostBtn.classList.remove('active');
    jobFields.classList.remove('hidden');
    postFields.classList.add('hidden');
  }
}

function showStatus(msg, isError = false) {
  statusBox.textContent = msg;
  statusBox.className = `status ${isError ? 'error' : 'ok'}`;
}

function hideStatus() {
  statusBox.className = 'status hidden';
}

kindPostBtn.addEventListener('click', () => setKind('post'));
kindJobBtn.addEventListener('click', () => setKind('job'));

/**
 * Executed inside the active browser tab to extract highlighted text,
 * LinkedIn hiring posts, LinkedIn jobs + "Meet the hiring team" recruiter,
 * X posts, or general job descriptions.
 */
function pageExtractorScript() {
  const url = window.location.href;
  const host = window.location.hostname.toLowerCase();
  const selection = (window.getSelection()?.toString() || '').trim();

  const queryAllDeep = (selector, root = document) => {
    const results = [];
    try {
      results.push(...root.querySelectorAll(selector));
    } catch {
      // ignore
    }
    const allNodes = root.querySelectorAll('*');
    for (const el of allNodes) {
      if (el.shadowRoot) {
        results.push(...queryAllDeep(selector, el.shadowRoot));
      }
    }
    return results;
  };

  const textOf = (selectors) => {
    for (const sel of selectors) {
      const matches = queryAllDeep(sel);
      for (const el of matches) {
        const txt = (el.innerText || el.textContent || '').trim();
        if (txt) return txt;
      }
    }
    return '';
  };

  const findHiringTeamRecruiter = () => {
    const direct = textOf([
      '.hirer-card__hirer-information a strong',
      '.hirer-card__hirer-information .t-bold',
      '.jobs-poster__name',
      '.hirer-card__hirer-information a',
    ]);
    if (direct) return direct.split('\n')[0].trim();

    const labels = queryAllDeep('h2, h3, h4, p, span');
    const teamLabel = labels.find((el) => {
      const txt = (el.textContent || '').trim().toLowerCase();
      return txt === 'meet the hiring team' || txt === 'job poster';
    });

    if (teamLabel) {
      let parent = teamLabel.parentElement;
      for (let i = 0; i < 5 && parent; i++) {
        const profileLink = parent.querySelector('a[href*="/in/"]');
        if (profileLink) {
          const nameEl =
            profileLink.querySelector('strong, span[aria-hidden="true"]') || profileLink;
          const clean = (nameEl.innerText || nameEl.textContent || '').split('\n')[0].trim();
          if (clean && !clean.toLowerCase().includes('message')) {
            return clean;
          }
        }
        parent = parent.parentElement;
      }
    }
    return '';
  };

  let kind = 'post';
  let authorName = '';
  let recruiterName = '';
  let jobTitle = '';
  let companyName = '';
  let extractedText = '';
  let fromSelection = false;
  let justApplied = false;

  if (selection && selection.length > 25) {
    extractedText = selection;
    fromSelection = true;
    if (url.includes('/jobs/')) {
      kind = 'job';
      recruiterName = findHiringTeamRecruiter();
    }
  } else if (host.includes('linkedin.com') && url.includes('/jobs')) {
    kind = 'job';
    const params = new URLSearchParams(window.location.search);
    const currentJobId = params.get('currentJobId') || '';

    const labels = queryAllDeep('h2, h3, h4, p, span');
    const aboutHeading = labels.find(
      (el) => (el.textContent || '').trim().toLowerCase() === 'about the job'
    );
    let detailPane = document;
    if (aboutHeading) {
      let node = aboutHeading.parentElement;
      for (let i = 0; i < 12 && node && node !== document.body; i++) {
        if (node.querySelectorAll('a[href*="/jobs/view/"]').length > 5) break;
        if (node.querySelector('a[href*="/company/"]') && node.querySelector('h1, h2, p, a[href*="/jobs/view/"]')) {
          detailPane = node;
          break;
        }
        node =
          node.parentElement ||
          (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
      }
    }

    const textInPane = (selectors) => {
      for (const sel of selectors) {
        const matches = queryAllDeep(sel, detailPane);
        for (const el of matches) {
          const txt = (el.innerText || el.textContent || '').trim();
          if (txt) return txt;
        }
      }
      return '';
    };

    jobTitle = textInPane([
      '.job-details-jobs-unified-top-card__job-title h1',
      '.jobs-unified-top-card__job-title',
      '.t-24.t-bold',
      'h1',
    ])
      .split('\n')[0]
      .trim();

    if (!jobTitle && currentJobId) {
      const activeCard = queryAllDeep(`[data-job-id="${currentJobId}"]`)[0];
      if (activeCard) {
        const cardTitle = activeCard.querySelector('a[href*="/jobs/view/"] strong, a[href*="/jobs/view/"], .artdeco-entity-lockup__title');
        if (cardTitle?.innerText?.trim()) jobTitle = cardTitle.innerText.split('\n')[0].trim();
        const cardCompany = activeCard.querySelector('.artdeco-entity-lockup__subtitle, a[href*="/company/"]');
        if (!companyName && cardCompany?.innerText?.trim()) companyName = cardCompany.innerText.split('\n')[0].trim();
      }
      if (!jobTitle) {
        const activeJobLink = queryAllDeep(`a[href*="/jobs/view/${currentJobId}"]`).find(
          (el) => (el.innerText || '').trim().length > 2
        );
        if (activeJobLink) jobTitle = (activeJobLink.innerText || '').split('\n')[0].trim();
      }
    }

    companyName = textInPane([
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name a',
      '.jobs-unified-top-card__company-name',
    ])
      .split('\n')[0]
      .trim();

    if (!companyName) {
      const companyLink = queryAllDeep('a[href*="/company/"]', detailPane).find(
        (el) => (el.innerText || '').trim().length > 1
      );
      if (companyLink) companyName = (companyLink.innerText || '').split('\n')[0].trim();
    }

    if (!companyName) {
      companyName = (params.get('companyName') || '').trim();
    }

    const cleanDocTitle = document.title.replace(/^\(\d+\)\s*/, '').trim();
    const titleParts = cleanDocTitle.split('|').map((s) => s.trim());
    if (titleParts.length >= 3 && titleParts[titleParts.length - 1].toLowerCase() === 'linkedin') {
      if (!jobTitle) jobTitle = titleParts[0];
      if (!companyName) companyName = titleParts[1];
    }

    recruiterName = findHiringTeamRecruiter();
    extractedText = textInPane([
      '#job-details',
      '.jobs-description__content',
      '.jobs-box__html-content',
      '[class*="jobs-description"]',
    ]);

    if (!extractedText && aboutHeading) {
      let container = aboutHeading.parentElement;
      for (let i = 0; i < 4 && container; i++) {
        const txt = (container.innerText || '').trim();
        if (txt.length > 80) {
          extractedText = txt.replace(/^About the job\s*/i, '').trim();
          break;
        }
        container = container.parentElement;
      }
    }

    const bodyText = (document.body.innerText || '').toLowerCase();
    if (
      bodyText.includes('application sent') ||
      bodyText.includes('your application was sent') ||
      bodyText.includes('application submitted') ||
      queryAllDeep('.jobs-s-apply__application-date').length > 0
    ) {
      justApplied = true;
    }
  } else if (host.includes('linkedin.com')) {
    kind = 'post';
    authorName = textOf([
      '.update-components-actor__title span[aria-hidden="true"]',
      '.update-components-actor__name span[aria-hidden="true"]',
      '.feed-shared-actor__name',
    ]);
    extractedText = textOf([
      '.feed-shared-update-v2__description',
      '.update-components-text',
      '.feed-shared-inline-show-more-text',
      'main',
    ]);
  } else if (host.includes('x.com') || host.includes('twitter.com')) {
    kind = 'post';
    authorName = textOf(['article [data-testid="User-Name"] span']);
    extractedText = textOf(['article [data-testid="tweetText"]', 'main']);
  } else {
    kind = 'job';
    jobTitle = textOf(['h1']);
    extractedText = textOf(['main', 'article']) || document.body.innerText || '';
  }

  return {
    kind,
    url,
    authorName: authorName.split('\n')[0].trim(),
    recruiterName: recruiterName.split('\n')[0].trim(),
    jobTitle: jobTitle.split('\n')[0].trim(),
    companyName: companyName.split('\n')[0].trim(),
    text: extractedText.slice(0, 8000).trim(),
    fromSelection,
    justApplied,
  };
}

async function grabFromCurrentTab() {
  hideStatus();
  selectionHint.textContent = '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    activeTabUrl = tab.url || '';

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: pageExtractorScript,
    });

    if (!result) return;
    setKind(result.kind || 'post');
    if (result.authorName) authorInput.value = result.authorName;
    if (result.recruiterName) recruiterInput.value = result.recruiterName;
    if (result.jobTitle) jobTitleInput.value = result.jobTitle;
    if (result.companyName) companyInput.value = result.companyName;
    if (result.text) textInput.value = result.text;
    justAppliedInput.checked = Boolean(result.justApplied);
    if (result.fromSelection) {
      selectionHint.textContent = '(from your highlighted selection)';
    }
  } catch {
    showStatus('Could not auto-read this tab. Paste the post or JD below.', true);
  }
}

regrabBtn.addEventListener('click', grabFromCurrentTab);

sendBtn.addEventListener('click', async () => {
  hideStatus();
  const text = textInput.value.trim();
  if (!text) {
    showStatus('Please paste or highlight a hiring post or job description first.', true);
    return;
  }

  sendBtn.disabled = true;
  sendBtn.textContent = 'Sending to HireReach AI...';

  const stored = await chrome.storage.local.get(['serverUrl', 'accessPassword']);
  const targetBaseUrl = (stored.serverUrl || DEFAULT_APP_URL).trim().replace(/\/+$/, '');
  const accessPassword = (stored.accessPassword || '').trim();

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (accessPassword) {
      headers['x-hirereach-key'] = accessPassword;
    }

    const res = await fetch(`${targetBaseUrl}/api/extension-intake`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        kind: currentKind,
        url: activeTabUrl,
        authorName: authorInput.value.trim(),
        recruiterName: recruiterInput.value.trim(),
        justApplied: justAppliedInput.checked,
        jobTitle: jobTitleInput.value.trim(),
        companyName: companyInput.value.trim(),
        text,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to send to HireReach AI');
    }

    showStatus('Sent! Opening HireReach AI to tailor resume & draft email...');
    const targetUrl = new URL(`${targetBaseUrl}/`);
    targetUrl.searchParams.set('intake', data.id);
    if (data.token) {
      targetUrl.searchParams.set('p', data.token);
    }
    await chrome.tabs.create({ url: targetUrl.toString() });
    window.close();
  } catch (err) {
    showStatus(
      err?.message && !String(err.message).includes('Failed to fetch')
        ? err.message
        : `Could not reach ${targetBaseUrl}. Make sure the server is running or check ⚙ Server URL.`,
      true
    );
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send to HireReach AI →';
  }
});

// Auto-grab immediately when popup opens
grabFromCurrentTab();
