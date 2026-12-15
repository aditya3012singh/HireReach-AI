(() => {
  const BANNER_ID = 'hirereach-applied-banner';
  let lastPromptedJobKey = '';
  let lastEasyApplyClickAt = 0;

  function queryAllDeep(selector, root = document) {
    const results = [];
    try {
      results.push(...root.querySelectorAll(selector));
    } catch {
      // ignore invalid selector in subtree
    }
    const allNodes = root.querySelectorAll('*');
    for (const el of allNodes) {
      if (el.shadowRoot) {
        results.push(...queryAllDeep(selector, el.shadowRoot));
      }
    }
    return results;
  }

  function getAllVisibleTextDeep(root = document.body) {
    if (!root) return '';
    let text = root.innerText || '';
    const allNodes = root.querySelectorAll('*');
    for (const el of allNodes) {
      if (el.shadowRoot) {
        text += '\n' + getAllVisibleTextDeep(el.shadowRoot);
      }
    }
    return text;
  }

  function textOfDeep(selectors, root = document) {
    for (const sel of selectors) {
      const matches = queryAllDeep(sel, root);
      for (const el of matches) {
        const txt = (el.innerText || el.textContent || '').trim();
        if (txt) return txt;
      }
    }
    return '';
  }

  function getJobKey() {
    const params = new URLSearchParams(window.location.search);
    return params.get('currentJobId') || window.location.pathname;
  }

  function findDetailPane() {
    const labels = queryAllDeep('h2, h3, h4, p, span');
    const aboutHeading = labels.find(
      (el) => (el.textContent || '').trim().toLowerCase() === 'about the job'
    );
    if (aboutHeading) {
      let node = aboutHeading.parentElement;
      for (let i = 0; i < 12 && node && node !== document.body; i++) {
        // Stop before hitting the shared split-pane container that holds the whole left list
        if (node.querySelectorAll('a[href*="/jobs/view/"]').length > 5) {
          break;
        }
        const hasCompanyLink = node.querySelector('a[href*="/company/"]');
        const hasTitle = node.querySelector('h1, h2, p, a[href*="/jobs/view/"]');
        if (hasCompanyLink && hasTitle) {
          return node;
        }
        node =
          node.parentElement ||
          (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
      }
    }
    return document;
  }

  function extractAboutTheJobText(detailPane) {
    const legacy = textOfDeep(
      [
        '#job-details',
        '.jobs-description__content',
        '.jobs-box__html-content',
        '[class*="jobs-description"]',
      ],
      detailPane
    );
    if (legacy && legacy.length > 40) return legacy;

    const labels = queryAllDeep('h2, h3, h4, p, span', detailPane);
    const aboutHeading = labels.find(
      (el) => (el.textContent || '').trim().toLowerCase() === 'about the job'
    );
    if (aboutHeading) {
      let container = aboutHeading.parentElement;
      for (let i = 0; i < 4 && container; i++) {
        const txt = (container.innerText || '').trim();
        if (txt.length > 80) {
          return txt.replace(/^About the job\s*/i, '').trim();
        }
        container = container.parentElement;
      }
    }

    const paneText = (detailPane.innerText || '').trim();
    if (paneText.length > 80) return paneText;

    return getAllVisibleTextDeep(document.body).slice(0, 6000).trim();
  }

  function extractHiringTeamName(detailPane) {
    const direct = textOfDeep(
      [
        '.hirer-card__hirer-information a strong',
        '.hirer-card__hirer-information .t-bold',
        '.jobs-poster__name',
        '.hirer-card__hirer-information a',
      ],
      detailPane
    );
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
  }

  function extractLinkedInJobDetails() {
    const params = new URLSearchParams(window.location.search);
    const currentJobId = params.get('currentJobId') || '';
    const detailPane = findDetailPane();

    // 1. Job Title extraction (classic selectors -> SDUI detail pane -> active job link -> document.title)
    let companyName = '';
    let jobTitle = textOfDeep(
      [
        '.job-details-jobs-unified-top-card__job-title h1',
        '.jobs-unified-top-card__job-title',
        '.t-24.t-bold',
        'h1',
      ],
      detailPane
    )
      .split('\n')[0]
      .trim();

    if (!jobTitle && currentJobId) {
      const activeCard = queryAllDeep(`[data-job-id="${currentJobId}"]`)[0];
      if (activeCard) {
        const cardTitle = textOfDeep(['a[href*="/jobs/view/"] strong', 'a[href*="/jobs/view/"]', '.artdeco-entity-lockup__title'], activeCard);
        if (cardTitle) jobTitle = cardTitle.split('\n')[0].trim();
        if (!companyName) {
          const cardCompany = textOfDeep(['.artdeco-entity-lockup__subtitle', 'a[href*="/company/"]'], activeCard);
          if (cardCompany) companyName = cardCompany.split('\n')[0].trim();
        }
      }
      if (!jobTitle) {
        const activeJobLink = queryAllDeep(`a[href*="/jobs/view/${currentJobId}"]`).find(
          (el) => (el.innerText || '').trim().length > 2
        );
        if (activeJobLink) {
          jobTitle = (activeJobLink.innerText || '').split('\n')[0].trim();
        }
      }
    }

    if (!jobTitle && detailPane !== document) {
      const detailLink = queryAllDeep('a[href*="/jobs/view/"], h2, p', detailPane).find((el) => {
        const t = (el.innerText || '').trim();
        return t.length > 3 && t.length < 90 && !t.toLowerCase().includes('about the job');
      });
      if (detailLink) jobTitle = (detailLink.innerText || '').split('\n')[0].trim();
    }

    // 2. Company Name extraction (classic selectors -> modal text -> company link in detail pane -> URL)
    if (!companyName) {
      companyName = textOfDeep(
      [
        '.job-details-jobs-unified-top-card__company-name a',
        '.job-details-jobs-unified-top-card__company-name',
        '.jobs-unified-top-card__company-name a',
        '.jobs-unified-top-card__company-name',
      ],
      detailPane
    )
      .split('\n')[0]
      .trim();
    }

    if (!companyName) {
      const dialogs = queryAllDeep('[role="dialog"], dialog, .artdeco-modal');
      for (const dlg of dialogs) {
        const match = (dlg.innerText || '').match(/your application was sent to\s+([^\n!]+)/i);
        if (match?.[1]) {
          companyName = match[1].trim();
          break;
        }
      }
    }

    if (!companyName) {
      const companyLink = queryAllDeep('a[href*="/company/"]', detailPane).find(
        (el) => (el.innerText || '').trim().length > 1
      );
      if (companyLink) {
        companyName = (companyLink.innerText || '').split('\n')[0].trim();
      }
    }

    if (!companyName) {
      companyName = (params.get('companyName') || '').trim();
    }

    // 3. Fallback from document.title ("Role | Company | LinkedIn")
    const cleanDocTitle = document.title.replace(/^\(\d+\)\s*/, '').trim();
    const titleParts = cleanDocTitle.split('|').map((s) => s.trim());
    if (titleParts.length >= 3 && titleParts[titleParts.length - 1].toLowerCase() === 'linkedin') {
      if (!jobTitle) jobTitle = titleParts[0];
      if (!companyName) companyName = titleParts[1];
    }

    const text = extractAboutTheJobText(detailPane).slice(0, 8000);
    const recruiterName = extractHiringTeamName(detailPane);

    return {
      kind: 'job',
      url: window.location.href,
      jobTitle,
      companyName,
      recruiterName,
      justApplied: true,
      text: text || `${jobTitle} at ${companyName}`.trim(),
    };
  }

  function hasApplicationSentSignal() {
    if (!window.location.pathname.includes('/jobs')) return false;

    const dialogs = queryAllDeep(
      '[role="dialog"], dialog, .artdeco-modal, .artdeco-toast-item'
    );
    for (const dlg of dialogs) {
      const txt = (dlg.innerText || dlg.textContent || '').toLowerCase();
      if (
        txt.includes('application sent') ||
        txt.includes('your application was sent') ||
        txt.includes('application submitted')
      ) {
        return true;
      }
    }

    const allText = getAllVisibleTextDeep(document.body).toLowerCase();
    if (
      allText.includes('your application was sent to') ||
      allText.includes('application submitted\nnow') ||
      allText.includes('application submitted now')
    ) {
      return true;
    }

    if (Date.now() - lastEasyApplyClickAt < 5 * 60 * 1000) {
      const applyAreas = queryAllDeep(
        '.jobs-s-apply, .jobs-apply-button--top-card, .artdeco-inline-feedback'
      );
      for (const area of applyAreas) {
        const t = (area.innerText || area.textContent || '').toLowerCase();
        if (t.includes('applied') || t.includes('application sent')) {
          return true;
        }
      }
    }

    return false;
  }

  function showFollowUpPrompt() {
    if (document.getElementById(BANNER_ID)) return;

    const details = extractLinkedInJobDetails();
    const wrapper = document.createElement('div');
    wrapper.id = BANNER_ID;
    wrapper.style.cssText = [
      'position: fixed',
      'bottom: 24px',
      'right: 24px',
      'z-index: 2147483647',
      'background: #ffffff',
      'color: #18181b',
      'border: 1px solid #d4d4d8',
      'border-radius: 14px',
      'padding: 13px 15px',
      'box-shadow: 0 16px 36px rgba(0, 0, 0, 0.22)',
      'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      'max-width: 340px',
      'display: flex',
      'flex-direction: column',
      'gap: 8px',
    ].join(';');

    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:13px;font-weight:700;color:#18181b;';
    title.textContent = details.recruiterName
      ? `Applied! Follow up with ${details.recruiterName}?`
      : 'Applied! Email the recruiter now?';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.style.cssText =
      'border:none;background:transparent;color:#71717a;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;';
    closeBtn.onclick = () => wrapper.remove();

    topRow.appendChild(title);
    topRow.appendChild(closeBtn);

    const sub = document.createElement('div');
    sub.style.cssText = 'font-size:11.5px;color:#52525b;line-height:1.35;';
    sub.textContent = `${details.jobTitle || 'Role'} at ${details.companyName || 'Company'} — tailor resume.tex & draft follow-up.`;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.textContent = 'Email Recruiter via HireReach →';
    actionBtn.style.cssText = [
      'width: 100%',
      'padding: 9px 12px',
      'border: none',
      'border-radius: 9px',
      'background: #18181b',
      'color: #ffffff',
      'font-size: 12px',
      'font-weight: 600',
      'cursor: pointer',
    ].join(';');

    actionBtn.onclick = () => {
      actionBtn.disabled = true;
      actionBtn.textContent = 'Sending to HireReach AI...';
      const freshDetails = extractLinkedInJobDetails();
      try {
        chrome.runtime.sendMessage(
          { type: 'HIREREACH_INTAKE', payload: freshDetails },
          (resp) => {
            if (resp?.ok) {
              wrapper.remove();
            } else {
              actionBtn.disabled = false;
              actionBtn.textContent = 'Retry (Start npm run dev first)';
            }
          }
        );
      } catch {
        actionBtn.disabled = false;
        actionBtn.textContent = 'Refresh LinkedIn tab & retry';
      }
    };

    wrapper.appendChild(topRow);
    wrapper.appendChild(sub);
    wrapper.appendChild(actionBtn);
    document.body.appendChild(wrapper);
  }

  document.addEventListener(
    'click',
    (e) => {
      const target = e.target instanceof Element ? e.target.closest('button, a') : null;
      const label = (target?.textContent || '').toLowerCase();
      if (label.includes('easy apply') || label.includes('submit application')) {
        lastEasyApplyClickAt = Date.now();
      }
    },
    true
  );

  function checkAndPrompt() {
    const jobKey = getJobKey();
    if (jobKey !== lastPromptedJobKey && hasApplicationSentSignal()) {
      lastPromptedJobKey = jobKey;
      showFollowUpPrompt();
    }
  }

  const observer = new MutationObserver(checkAndPrompt);
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  setInterval(checkAndPrompt, 1200);
})();
