const DEFAULT_APP_URL = 'http://localhost:3000';

const tabCurrentBtn = document.getElementById('tabCurrentBtn');
const tabScanBtn = document.getElementById('tabScanBtn');
const scanCountBadge = document.getElementById('scanCountBadge');
const kindPostBtn = document.getElementById('kindPostBtn');
const kindJobBtn = document.getElementById('kindJobBtn');
const singleCaptureSection = document.getElementById('singleCaptureSection');
const scannerPanel = document.getElementById('scannerPanel');
const detectedKindPill = document.getElementById('detectedKindPill');
const detectedSummary = document.getElementById('detectedSummary');
const toggleDetailsBtn = document.getElementById('toggleDetailsBtn');
const detailsDrawer = document.getElementById('detailsDrawer');
const justAppliedRow = document.getElementById('justAppliedRow');
const presetInternBtn = document.getElementById('presetInternBtn');
const presetFounderBtn = document.getElementById('presetFounderBtn');
const presetStackBtn = document.getElementById('presetStackBtn');
const scanVisibleBtn = document.getElementById('scanVisibleBtn');
const scanScrollBtn = document.getElementById('scanScrollBtn');
const includeSeniorInput = document.getElementById('includeSeniorInput');
const selectTopBtn = document.getElementById('selectTopBtn');
const clearScanBtn = document.getElementById('clearScanBtn');
const batchBar = document.getElementById('batchBar');
const batchCountLabel = document.getElementById('batchCountLabel');
const batchPrepareBtn = document.getElementById('batchPrepareBtn');
const scanStatusBox = document.getElementById('scanStatusBox');
const scanResultsEl = document.getElementById('scanResults');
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
let activeTab = 'current';
let activeTabUrl = '';

chrome.storage.local.get(['serverUrl', 'accessPassword', 'scannedFeedQueue'], (stored) => {
  serverUrlInput.value = stored.serverUrl || DEFAULT_APP_URL;
  accessPasswordInput.value = stored.accessPassword || '';
  const queueLen = Array.isArray(stored.scannedFeedQueue) ? stored.scannedFeedQueue.length : 0;
  updateScanCountBadge(queueLen);
});

function updateScanCountBadge(count) {
  if (count > 0) {
    scanCountBadge.textContent = String(count);
    scanCountBadge.classList.remove('hidden');
  } else {
    scanCountBadge.classList.add('hidden');
  }
}

serverToggleBtn.addEventListener('click', () => {
  serverPanel.classList.toggle('hidden');
});

toggleDetailsBtn.addEventListener('click', () => {
  const isHidden = detailsDrawer.classList.toggle('hidden');
  toggleDetailsBtn.textContent = isHidden ? 'Edit fields' : 'Hide fields';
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

function updateDetectedSummary() {
  if (currentKind === 'job') {
    const parts = [jobTitleInput.value.trim(), companyInput.value.trim()].filter(Boolean);
    const rec = recruiterInput.value.trim();
    detectedSummary.textContent =
      parts.length > 0
        ? `${parts.join(' · ')}${rec ? ` (${rec})` : ''}`
        : 'Job page captured — Gemini will extract missing fields';
  } else {
    const author = authorInput.value.trim();
    detectedSummary.textContent = author
      ? `Post by ${author} — ready to verify & draft`
      : textInput.value.trim()
        ? 'Post captured — Gemini will extract role, company & email'
        : 'Open a LinkedIn post/job or paste text below';
  }
}

function setPopupTab(tab) {
  activeTab = tab;
  if (tab === 'scan') {
    tabScanBtn.classList.add('active');
    tabCurrentBtn.classList.remove('active');
    singleCaptureSection.classList.add('hidden');
    scannerPanel.classList.remove('hidden');
    renderScanQueue();
  } else {
    tabCurrentBtn.classList.add('active');
    tabScanBtn.classList.remove('active');
    singleCaptureSection.classList.remove('hidden');
    scannerPanel.classList.add('hidden');
  }
}

function setKind(kind) {
  currentKind = kind === 'job' ? 'job' : 'post';
  if (currentKind === 'post') {
    kindPostBtn.classList.add('active');
    kindJobBtn.classList.remove('active');
    postFields.classList.remove('hidden');
    jobFields.classList.add('hidden');
    justAppliedRow.classList.add('hidden');
    detectedKindPill.textContent = 'Hiring Post';
  } else {
    kindJobBtn.classList.add('active');
    kindPostBtn.classList.remove('active');
    jobFields.classList.remove('hidden');
    postFields.classList.add('hidden');
    justAppliedRow.classList.remove('hidden');
    detectedKindPill.textContent = 'Job Listing';
  }
  updateDetectedSummary();
}

function showStatus(msg, isError = false) {
  statusBox.textContent = msg;
  statusBox.className = `status ${isError ? 'error' : 'ok'}`;
}

function showScanStatus(msg, isError = false) {
  scanStatusBox.textContent = msg;
  scanStatusBox.className = `status ${isError ? 'error' : 'ok'}`;
}

function hideStatus() {
  statusBox.className = 'status hidden';
}

tabCurrentBtn.addEventListener('click', () => setPopupTab('current'));
tabScanBtn.addEventListener('click', () => setPopupTab('scan'));
kindPostBtn.addEventListener('click', () => setKind('post'));
kindJobBtn.addEventListener('click', () => setKind('job'));
[authorInput, jobTitleInput, companyInput, recruiterInput, textInput].forEach((el) =>
  el.addEventListener('input', updateDetectedSummary)
);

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
    if (result.authorName) authorInput.value = result.authorName;
    if (result.recruiterName) recruiterInput.value = result.recruiterName;
    if (result.jobTitle) jobTitleInput.value = result.jobTitle;
    if (result.companyName) companyInput.value = result.companyName;
    if (result.text) textInput.value = result.text;
    justAppliedInput.checked = Boolean(result.justApplied);
    setKind(result.kind || 'post');
    if (result.fromSelection) {
      selectionHint.textContent = '(highlighted)';
    }

    // Auto-switch to Scan Feed tab when user opens popup on LinkedIn main feed / content search without highlighted text
    if (
      activeTab === 'current' &&
      !result.fromSelection &&
      activeTabUrl.includes('linkedin.com') &&
      (activeTabUrl.includes('/feed') || activeTabUrl.includes('/search/results/content'))
    ) {
      setPopupTab('scan');
    }
  } catch {
    updateDetectedSummary();
    showStatus('Could not auto-read this tab. Paste the post or JD below.', true);
  }
}

regrabBtn.addEventListener('click', grabFromCurrentTab);

async function sendIntakeToApp(payload) {
  const stored = await chrome.storage.local.get(['serverUrl', 'accessPassword']);
  const targetBaseUrl = (stored.serverUrl || DEFAULT_APP_URL).trim().replace(/\/+$/, '');
  const accessPassword = (stored.accessPassword || '').trim();

  const headers = { 'Content-Type': 'application/json' };
  if (accessPassword) {
    headers['x-hirereach-key'] = accessPassword;
  }

  const res = await fetch(`${targetBaseUrl}/api/extension-intake`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to send to HireReach AI');
  }

  const targetUrl = new URL(`${targetBaseUrl}/`);
  targetUrl.searchParams.set('intake', data.id);
  if (data.token) {
    targetUrl.searchParams.set('p', data.token);
  }
  await chrome.tabs.create({ url: targetUrl.toString() });
  return { targetBaseUrl };
}

sendBtn.addEventListener('click', async () => {
  hideStatus();
  const text = textInput.value.trim();
  if (!text) {
    showStatus('Please paste or highlight a hiring post or job description first.', true);
    return;
  }

  sendBtn.disabled = true;
  sendBtn.textContent = 'Sending to HireReach AI...';

  const stored = await chrome.storage.local.get(['serverUrl']);
  const targetBaseUrl = (stored.serverUrl || DEFAULT_APP_URL).trim().replace(/\/+$/, '');

  try {
    await sendIntakeToApp({
      kind: currentKind === 'job' ? 'job' : 'post',
      url: activeTabUrl,
      authorName: authorInput.value.trim(),
      recruiterName: recruiterInput.value.trim(),
      justApplied: justAppliedInput.checked,
      jobTitle: jobTitleInput.value.trim(),
      companyName: companyInput.value.trim(),
      text,
    });

    showStatus('Sent! Opening HireReach AI to tailor resume & draft email...');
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
    sendBtn.textContent = 'Verify & Draft in HireReach →';
  }
});

/**
 * Executed inside the active LinkedIn tab to scan visible feed/search posts
 * containing contact emails and classify SDE Intern vs Intern-Pivot fit.
 * Pauses cleanly if LinkedIn displays an auth/verification wall.
 */
async function feedPostScannerScript(scrollRounds) {
  const url = window.location.href.toLowerCase();
  const bodyLower = (document.body?.innerText || '').toLowerCase();
  if (
    !url.includes('linkedin.com') ||
    url.includes('/login') ||
    url.includes('/authwall') ||
    url.includes('/checkpoint') ||
    bodyLower.includes('verify you are a human')
  ) {
    return {
      blocked: true,
      reason:
        'Open your logged-in LinkedIn Feed or Hiring Posts search tab first (complete any verification in LinkedIn directly if shown).',
      items: [],
    };
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < scrollRounds; i++) {
    window.scrollBy({ top: Math.round(window.innerHeight * 0.9), behavior: 'smooth' });
    await sleep(1100);
  }

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const noisePrefixes = ['noreply@', 'no-reply@', 'donotreply@', 'mailer-daemon@'];

  const cards = Array.from(
    document.querySelectorAll(
      'div[data-urn*="activity"], div[data-urn*="ugcPost"], .feed-shared-update-v2, article[data-urn], [role="listitem"]'
    )
  );

  const seenBatch = new Set();
  const items = [];

  for (const card of cards) {
    // Expand inline "...see more" text when present inside post content (non-navigating button)
    const seeMoreBtn = card.querySelector(
      'button.feed-shared-inline-show-more-text__see-more-less-toggle, button[aria-label*="see more"]'
    );
    if (seeMoreBtn && seeMoreBtn.offsetParent !== null) {
      try {
        seeMoreBtn.click();
      } catch {
        // ignore
      }
    }

    const rawText = (card.innerText || '').trim();
    if (rawText.length < 40) continue;

    // 1. Prefer explicit mailto: anchors first (avoids DOM "mailto..." text concatenation)
    const mailtoEmails = Array.from(card.querySelectorAll('a[href^="mailto:"]'))
      .map((a) =>
        (a.getAttribute('href') || '')
          .replace(/^mailto:/i, '')
          .split('?')[0]
          .trim()
      )
      .filter(Boolean);

    const regexEmails = (rawText.match(emailRegex) || []).filter((e) => {
      const lowerEmail = e.toLowerCase();
      // Skip "mailto<realemail>" if the real email was already extracted via mailto: anchor
      if (
        lowerEmail.startsWith('mailto') &&
        mailtoEmails.some((m) => lowerEmail === `mailto${m.toLowerCase()}`)
      ) {
        return false;
      }
      return true;
    });

    const allEmails = Array.from(new Set([...mailtoEmails, ...regexEmails])).filter((e) => {
      const l = e.toLowerCase();
      return !noisePrefixes.some((p) => l.startsWith(p)) && !l.endsWith('@example.com');
    });
    if (allEmails.length === 0) continue;

    const primaryEmail = allEmails[0];
    const urn = card.getAttribute('data-urn') || card.getAttribute('data-id') || '';
    const dedupeKey = urn || `${primaryEmail.toLowerCase()}::${rawText.slice(0, 60)}`;
    if (seenBatch.has(dedupeKey)) continue;
    seenBatch.add(dedupeKey);

    const authorEl = card.querySelector(
      '.update-components-actor__title span[aria-hidden="true"], .update-components-actor__name span[aria-hidden="true"], .feed-shared-actor__name, a[href*="/in/"] span[aria-hidden="true"]'
    );
    let authorName = ((authorEl && (authorEl.innerText || authorEl.textContent)) || '')
      .split('\n')[0]
      .trim();
    if (!authorName) {
      const headerAuthorMatch = rawText.match(
        /^(?:Feed\s+post\s+)?([^\n•|]{2,45}?)\s*•\s*(?:1st|2nd|3rd\+?|Following|Verified)/i
      );
      if (headerAuthorMatch?.[1]) {
        authorName = headerAuthorMatch[1].replace(/^Feed\s+post\s+/i, '').trim();
      }
    }

    const textEl = card.querySelector(
      '.feed-shared-update-v2__description, .update-components-text, .feed-shared-inline-show-more-text'
    );
    const cleanText = ((textEl && textEl.innerText) || rawText).slice(0, 6000).trim();
    const snippetSource = cleanText
      .replace(/^Feed\s+post\s+[\s\S]{0,180}?(?:•\s*Follow\b|Follow\n)/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    const lower = cleanText.toLowerCase();

    const isSpam =
      /\b(unpaid|no\s+stipend|stipend\s+not\s+provided|training\s+fee|registration\s+fee|consultancy|placement\s+agency|bench\s+sales|pay\s+after\s+placement)\b/i.test(
        lower
      );
    const isUnrelated =
      /\b(us\s+it\s+recruiter|c2c|opt\/cpt|test\s+lead|manual\s+testing|qa\s+automation|selenium|sap\s+|salesforce|workday|servicenow|business\s+development|telecaller)\b/i.test(
        lower
      );
    const isDirectIntern =
      /\b(intern|internship|trainee|apprentice|co-?op|2026\s+batch|2027\s+batch)\b/i.test(lower);
    const expMatch = cleanText.match(/\b(\d{1,2})\s*(?:\+|to|-|–)?\s*(?:yrs?|years?)\b/i);
    const minYears = expMatch?.[1] ? parseInt(expMatch[1], 10) : 0;
    const isSenior =
      /\b(senior|sr\.?|staff|principal|lead|architect|manager|director|vp)\b/i.test(lower) ||
      minYears >= 3;

    const stackTerms = [
      'typescript',
      'javascript',
      'node',
      'react',
      'next',
      'postgres',
      'sql',
      'redis',
      'kafka',
      'rabbitmq',
      'bullmq',
      'docker',
      'grpc',
      'socket.io',
      'prisma',
      'mongodb',
      'express',
      'microservices',
      'rest api',
      'aws',
      'golang',
      'backend',
      'full stack',
      'fullstack',
      'sde',
      'software',
    ];
    let stackHits = 0;
    for (const term of stackTerms) {
      if (lower.includes(term)) stackHits++;
    }
    const fitScore = isUnrelated
      ? 15
      : Math.min(96, (isDirectIntern ? 65 : 52) + stackHits * 6);

    let category = 'convertible_sde';
    if (isSpam) category = 'spam_warning';
    else if (isUnrelated) category = 'unrelated_track';
    else if (isDirectIntern) category = 'direct_intern';
    else if (isSenior) category = 'senior_low_odds';

    const postLinkEl = card.querySelector('a[href*="/feed/update/"]');
    const postUrl = (postLinkEl && postLinkEl.href) || window.location.href;

    items.push({
      id: dedupeKey,
      urn,
      url: postUrl,
      authorName,
      email: primaryEmail,
      category,
      fitScore,
      snippet: (snippetSource || cleanText.replace(/\s+/g, ' ')).slice(0, 140),
      text: cleanText,
      scannedAt: new Date().toISOString(),
    });
  }

  return { blocked: false, items };
}

let cachedScanQueue = [];
let expandedPostId = null;
const selectedBatchIds = new Set();
const remoteSentEmails = new Set();
const remoteSentDomains = new Set();
let remoteSyncDone = false;

const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'proton.me',
  'icloud.com',
]);

async function getApiAuth() {
  const stored = await chrome.storage.local.get(['serverUrl', 'accessPassword']);
  const baseUrl = (stored.serverUrl || DEFAULT_APP_URL).trim().replace(/\/+$/, '');
  const pass = (stored.accessPassword || '').trim();
  const headers = { 'Content-Type': 'application/json' };
  if (pass) headers['x-hirereach-key'] = pass;
  return { baseUrl, headers };
}

async function syncRemoteSentTracker() {
  if (remoteSyncDone) return;
  remoteSyncDone = true;
  try {
    const { baseUrl, headers } = await getApiAuth();

    const [appsRes, feedRes] = await Promise.all([
      fetch(`${baseUrl}/api/applications`, { headers }).catch(() => null),
      fetch(`${baseUrl}/api/feed-queue`, { headers }).catch(() => null),
    ]);

    if (appsRes && appsRes.ok) {
      const data = await appsRes.json();
      const apps = Array.isArray(data.applications) ? data.applications : [];
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      for (const app of apps) {
        const em = (app.recipientEmail || '').trim().toLowerCase();
        if (!em) continue;
        const ts = Date.parse(app.createdAt || '');
        if (!Number.isNaN(ts) && ts < cutoff) continue;
        remoteSentEmails.add(em);
        const dom = em.split('@')[1] || '';
        if (dom && !GENERIC_EMAIL_DOMAINS.has(dom)) {
          remoteSentDomains.add(dom);
        }
      }
    }

    if (feedRes && feedRes.ok) {
      const feedData = await feedRes.json();
      const remoteQueue = Array.isArray(feedData.queue) ? feedData.queue : [];
      const remoteDismissed = Array.isArray(feedData.dismissedIds) ? feedData.dismissedIds : [];

      await new Promise((resolve) => {
        chrome.storage.local.get(['scannedFeedQueue', 'dismissedPostIds'], (local) => {
          const localQueue = Array.isArray(local.scannedFeedQueue) ? local.scannedFeedQueue : [];
          const mergedDismissed = Array.from(
            new Set([
              ...(Array.isArray(local.dismissedPostIds) ? local.dismissedPostIds : []),
              ...remoteDismissed,
            ])
          ).slice(-300);
          const dismissedSet = new Set(mergedDismissed);

          // Remote Redis queue + any unsynced local items not in dismissed
          const byId = new Map();
          for (const item of [...remoteQueue, ...localQueue]) {
            if (item && item.id && !dismissedSet.has(item.id) && !byId.has(item.id)) {
              byId.set(item.id, item);
            }
          }
          const mergedQueue = sortScanQueue(Array.from(byId.values())).slice(0, 60);
          cachedScanQueue = mergedQueue;
          chrome.storage.local.set(
            { scannedFeedQueue: mergedQueue, dismissedPostIds: mergedDismissed },
            resolve
          );
        });
      });
    }

    renderScanQueue();
  } catch {
    // Offline or locked — ignore cleanly
  }
}

function isAlreadySent(item, pitchedSet) {
  const emailLower = (item.email || '').toLowerCase();
  const dom = emailLower.split('@')[1] || '';
  if (pitchedSet.has(item.id) || pitchedSet.has(emailLower)) return true;
  if (remoteSentEmails.has(emailLower)) return true;
  if (dom && !GENERIC_EMAIL_DOMAINS.has(dom) && remoteSentDomains.has(dom)) return true;
  return false;
}

function sortScanQueue(items) {
  const weight = (cat) => {
    if (cat === 'direct_intern') return 4;
    if (cat === 'convertible_sde') return 3;
    if (cat === 'senior_low_odds') return 2;
    return 1;
  };
  return [...items].sort((a, b) => {
    const dw = weight(b.category) - weight(a.category);
    if (dw !== 0) return dw;
    return (b.fitScore || 50) - (a.fitScore || 50);
  });
}

function updateBatchBar() {
  const count = selectedBatchIds.size;
  if (count > 0) {
    batchBar.classList.remove('hidden');
    batchCountLabel.textContent = `${count} selected`;
  } else {
    batchBar.classList.add('hidden');
  }
}

function getBadgeMeta(category) {
  if (category === 'direct_intern') return { label: 'Direct Intern', cls: 'badge-intern' };
  if (category === 'senior_low_odds') return { label: 'Senior (3+ yrs)', cls: 'badge-senior' };
  if (category === 'unrelated_track') return { label: 'Non-SDE Track', cls: 'badge-senior' };
  if (category === 'spam_warning') return { label: 'Flagged / Unpaid', cls: 'badge-spam' };
  return { label: 'SDE → Intern-Pivot', cls: 'badge-pivot' };
}

function removeScanCard(itemId) {
  selectedBatchIds.delete(itemId);
  chrome.storage.local.get(['scannedFeedQueue', 'dismissedPostIds'], async (stored) => {
    const queue = Array.isArray(stored.scannedFeedQueue) ? stored.scannedFeedQueue : cachedScanQueue;
    const nextQueue = queue.filter((i) => i.id !== itemId);
    const dismissed = Array.from(
      new Set([...(Array.isArray(stored.dismissedPostIds) ? stored.dismissedPostIds : []), itemId])
    ).slice(-300);

    cachedScanQueue = nextQueue;
    if (expandedPostId === itemId) expandedPostId = null;
    chrome.storage.local.set({ scannedFeedQueue: nextQueue, dismissedPostIds: dismissed }, () => {
      renderScanQueue();
    });

    try {
      const { baseUrl, headers } = await getApiAuth();
      await fetch(`${baseUrl}/api/feed-queue?id=${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
        headers,
      });
    } catch {
      // Offline fallback: local dismissedPostIds already saved
    }
  });
}

function renderScanQueue() {
  if (!remoteSyncDone) {
    syncRemoteSentTracker();
  }

  chrome.storage.local.get(['scannedFeedQueue', 'pitchedPostIds'], (stored) => {
    const rawQueue = Array.isArray(stored.scannedFeedQueue) ? stored.scannedFeedQueue : cachedScanQueue;
    const queue = sortScanQueue(rawQueue);
    const pitchedSet = new Set(Array.isArray(stored.pitchedPostIds) ? stored.pitchedPostIds : []);
    cachedScanQueue = queue;
    updateScanCountBadge(queue.length);

    const showSenior = includeSeniorInput.checked;
    const visible = queue.filter(
      (item) =>
        showSenior ||
        item.category === 'direct_intern' ||
        item.category === 'convertible_sde'
    );

    scanResultsEl.innerHTML = '';
    updateBatchBar();

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent =
        queue.length === 0
          ? 'Open LinkedIn Feed or use the 24h Search Presets above, then scan for posts with contact emails.'
          : 'Only Senior/Non-SDE posts remain. Toggle "Show Senior / Unrelated" to inspect them.';
      scanResultsEl.appendChild(empty);
      return;
    }

    for (const item of visible) {
      const sentAlready = isAlreadySent(item, pitchedSet);
      const isExpanded = expandedPostId === item.id;
      const badge = getBadgeMeta(item.category);

      const card = document.createElement('div');
      card.className = `scan-card ${sentAlready ? 'pitched' : ''}`;

      const toggleArea = document.createElement('div');
      toggleArea.className = 'scan-card-toggle';
      toggleArea.title = isExpanded ? 'Click to collapse post' : 'Click to read full post / JD';
      toggleArea.addEventListener('click', () => {
        expandedPostId = expandedPostId === item.id ? null : item.id;
        renderScanQueue();
      });

      const top = document.createElement('div');
      top.className = 'scan-card-top';

      const authorWrap = document.createElement('div');
      authorWrap.className = 'scan-author-wrap';

      if (!sentAlready) {
        const selectCb = document.createElement('input');
        selectCb.type = 'checkbox';
        selectCb.className = 'scan-select-cb';
        selectCb.checked = selectedBatchIds.has(item.id);
        selectCb.title = 'Select for Batch Queue';
        selectCb.addEventListener('click', (e) => e.stopPropagation());
        selectCb.addEventListener('change', (e) => {
          if (e.target.checked) selectedBatchIds.add(item.id);
          else selectedBatchIds.delete(item.id);
          updateBatchBar();
        });
        authorWrap.appendChild(selectCb);
      }

      const authorSpan = document.createElement('span');
      authorSpan.className = 'scan-author';
      authorSpan.textContent = item.authorName || 'LinkedIn Hiring Post';
      authorWrap.appendChild(authorSpan);

      const topRight = document.createElement('div');
      topRight.className = 'scan-top-right';

      if (typeof item.fitScore === 'number') {
        const fitPill = document.createElement('span');
        fitPill.className = 'fit-pill';
        fitPill.textContent = `${item.fitScore}%`;
        topRight.appendChild(fitPill);
      }

      const badgeSpan = document.createElement('span');
      badgeSpan.className = `scan-badge ${badge.cls}`;
      badgeSpan.textContent = badge.label;

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'card-delete-btn';
      deleteBtn.textContent = '×';
      deleteBtn.title = 'Remove from queue';
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeScanCard(item.id);
      });

      topRight.appendChild(badgeSpan);
      topRight.appendChild(deleteBtn);

      top.appendChild(authorWrap);
      top.appendChild(topRight);
      toggleArea.appendChild(top);

      if (isExpanded) {
        const fullBox = document.createElement('div');
        fullBox.className = 'scan-fulltext';
        fullBox.textContent = item.text || item.snippet;
        toggleArea.appendChild(fullBox);
      } else {
        const snippet = document.createElement('div');
        snippet.className = 'scan-snippet';
        snippet.textContent = item.snippet;
        toggleArea.appendChild(snippet);
      }

      const bottom = document.createElement('div');
      bottom.className = 'scan-card-bottom';

      const emailSpan = document.createElement('span');
      emailSpan.className = 'scan-email';
      emailSpan.textContent = item.email;

      const pitchBtn = document.createElement('button');
      pitchBtn.type = 'button';
      pitchBtn.className = 'pitch-btn';
      pitchBtn.textContent = sentAlready ? 'Emailed ✓' : 'Pitch Intern →';
      pitchBtn.disabled = sentAlready;
      pitchBtn.addEventListener('click', async () => {
        pitchBtn.disabled = true;
        pitchBtn.textContent = 'Opening...';
        try {
          await sendIntakeToApp({
            kind: 'post',
            url: item.url,
            authorName: item.authorName,
            recruiterName: '',
            justApplied: false,
            jobTitle: '',
            companyName: '',
            text: item.text,
          });
          selectedBatchIds.delete(item.id);
          chrome.storage.local.get(['pitchedPostIds'], (s2) => {
            const nextIds = Array.from(
              new Set([
                ...(Array.isArray(s2.pitchedPostIds) ? s2.pitchedPostIds : []),
                item.id,
                item.email.toLowerCase(),
              ])
            ).slice(-300);
            chrome.storage.local.set({ pitchedPostIds: nextIds }, () => renderScanQueue());
          });
        } catch (err) {
          pitchBtn.disabled = false;
          pitchBtn.textContent = 'Pitch Intern →';
          showScanStatus(err?.message || 'Could not reach HireReach AI server.', true);
        }
      });

      bottom.appendChild(emailSpan);
      bottom.appendChild(pitchBtn);

      card.appendChild(toggleArea);
      card.appendChild(bottom);
      scanResultsEl.appendChild(card);
    }
  });
}

async function runFeedScan(scrollRounds) {
  scanStatusBox.className = 'status hidden';
  scanVisibleBtn.disabled = true;
  scanScrollBtn.disabled = true;
  showScanStatus(
    scrollRounds > 0 ? 'Scrolling politely & scanning posts for emails...' : 'Scanning visible posts...'
  );

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active browser tab found.');

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: feedPostScannerScript,
      args: [scrollRounds],
    });

    if (!result) throw new Error('Could not read page content.');
    if (result.blocked) {
      showScanStatus(result.reason, true);
      return;
    }

    chrome.storage.local.get(['scannedFeedQueue', 'dismissedPostIds'], async (stored) => {
      const existing = Array.isArray(stored.scannedFeedQueue) ? stored.scannedFeedQueue : [];
      const dismissedSet = new Set(
        Array.isArray(stored.dismissedPostIds) ? stored.dismissedPostIds : []
      );
      const byId = new Map(existing.map((i) => [i.id, i]));
      for (const item of result.items) {
        if (!dismissedSet.has(item.id) && !byId.has(item.id)) {
          byId.set(item.id, item);
        }
      }
      const merged = sortScanQueue(Array.from(byId.values())).slice(0, 60);
      cachedScanQueue = merged;
      chrome.storage.local.set({ scannedFeedQueue: merged }, () => {
        const directOrPivot = result.items.filter(
          (i) => i.category === 'direct_intern' || i.category === 'convertible_sde'
        ).length;
        showScanStatus(
          `Found ${result.items.length} post(s) with emails (${directOrPivot} Intern / Intern-Pivot match).`
        );
        renderScanQueue();
      });

      try {
        const { baseUrl, headers } = await getApiAuth();
        await fetch(`${baseUrl}/api/feed-queue`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ items: result.items }),
        });
      } catch {
        // Offline fallback: saved in chrome.storage.local
      }
    });
  } catch (err) {
    showScanStatus(err?.message || 'Scan failed on this tab.', true);
  } finally {
    scanVisibleBtn.disabled = false;
    scanScrollBtn.disabled = false;
  }
}

function openPresetSearch(keywords) {
  const url = `https://www.linkedin.com/search/results/content/?datePosted=%22past-24h%22&keywords=${encodeURIComponent(
    keywords
  )}&origin=FACETED_SEARCH&sortBy=%22date_posted%22`;
  chrome.tabs.create({ url });
}

presetInternBtn.addEventListener('click', () =>
  openPresetSearch('(hiring OR intern) AND ("software intern" OR "SDE intern" OR "developer intern")')
);
presetFounderBtn.addEventListener('click', () =>
  openPresetSearch('(founder OR CTO OR "co-founder") AND hiring AND ("@" OR engineer OR intern)')
);
presetStackBtn.addEventListener('click', () =>
  openPresetSearch('hiring AND (Next.js OR Node.js OR TypeScript OR React OR PostgreSQL) AND "@"')
);

scanVisibleBtn.addEventListener('click', () => runFeedScan(0));
scanScrollBtn.addEventListener('click', () => runFeedScan(3));
includeSeniorInput.addEventListener('change', () => renderScanQueue());

selectTopBtn.addEventListener('click', () => {
  chrome.storage.local.get(['scannedFeedQueue', 'pitchedPostIds'], (stored) => {
    const queue = sortScanQueue(
      Array.isArray(stored.scannedFeedQueue) ? stored.scannedFeedQueue : cachedScanQueue
    );
    const pitchedSet = new Set(Array.isArray(stored.pitchedPostIds) ? stored.pitchedPostIds : []);
    selectedBatchIds.clear();
    let count = 0;
    for (const item of queue) {
      if (count >= 5) break;
      if (
        (item.category === 'direct_intern' || item.category === 'convertible_sde') &&
        !isAlreadySent(item, pitchedSet)
      ) {
        selectedBatchIds.add(item.id);
        count++;
      }
    }
    renderScanQueue();
  });
});

batchPrepareBtn.addEventListener('click', async () => {
  const chosen = cachedScanQueue.filter((i) => selectedBatchIds.has(i.id)).slice(0, 10);
  if (chosen.length === 0) return;

  batchPrepareBtn.disabled = true;
  batchPrepareBtn.textContent = 'Opening Batch…';
  try {
    await sendIntakeToApp({
      kind: 'batch',
      url: activeTabUrl,
      batchItems: chosen.map((c) => ({
        id: c.id,
        url: c.url,
        authorName: c.authorName,
        email: c.email,
        category: c.category,
        text: c.text,
      })),
    });

    chrome.storage.local.get(['pitchedPostIds'], (s2) => {
      const nextIds = Array.from(
        new Set([
          ...(Array.isArray(s2.pitchedPostIds) ? s2.pitchedPostIds : []),
          ...chosen.map((c) => c.id),
          ...chosen.map((c) => c.email.toLowerCase()),
        ])
      ).slice(-300);
      selectedBatchIds.clear();
      chrome.storage.local.set({ pitchedPostIds: nextIds }, () => window.close());
    });
  } catch (err) {
    showScanStatus(err?.message || 'Failed to launch Batch Queue.', true);
    batchPrepareBtn.disabled = false;
    batchPrepareBtn.textContent = 'Batch Prepare in Studio →';
  }
});

clearScanBtn.addEventListener('click', async () => {
  cachedScanQueue = [];
  expandedPostId = null;
  selectedBatchIds.clear();
  chrome.storage.local.set({ scannedFeedQueue: [], dismissedPostIds: [] }, () => {
    showScanStatus('Scan queue cleared.');
    renderScanQueue();
  });

  try {
    const { baseUrl, headers } = await getApiAuth();
    await fetch(`${baseUrl}/api/feed-queue?clear=1`, {
      method: 'DELETE',
      headers,
    });
  } catch {
    // Offline fallback
  }
});

// Auto-grab immediately when popup opens
grabFromCurrentTab();
