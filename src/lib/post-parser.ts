import {
  EmailTone,
  InternFitCategory,
  OutreachMode,
  ParsedHiringPost,
  RecipientRoleType,
} from '@/types';
import { generateGeminiJsonText } from './gemini-client';
import { importJobFromUrl } from './job-discovery';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_REGEX = /https?:\/\/[^\s)<>"']+/g;
const PHONE_REGEX =
  /(?:\+?91[\s.-]?)?[6-9]\d{4}[\s.-]?\d{5}|\+\d{1,3}[\s.-]?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{4}|\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}/g;

const NOISE_EMAIL_PREFIXES = ['noreply@', 'no-reply@', 'donotreply@', 'do-not-reply@', 'mailer-daemon@'];

function extractContactsAndLinks(text: string): {
  emails: string[];
  phones: string[];
  links: string[];
} {
  const emails = Array.from(new Set(text.match(EMAIL_REGEX) || [])).filter((email) => {
    const lower = email.toLowerCase();
    if (NOISE_EMAIL_PREFIXES.some((prefix) => lower.startsWith(prefix))) return false;
    if (lower.endsWith('@example.com') || lower.endsWith('@email.com')) return false;
    return true;
  });
  const links = Array.from(new Set(text.match(URL_REGEX) || []));

  const textWithoutUrls = text.replace(URL_REGEX, ' ');
  const rawPhones = textWithoutUrls.match(PHONE_REGEX) || [];
  const phones = Array.from(
    new Set(
      rawPhones
        .map((p) => p.trim())
        .filter((p) => {
          // Reject likely salary ranges like 100000-150000 or pure hyphenated years
          if (/^\d{5,6}-\d{5,6}$/.test(p)) return false;
          const digits = p.replace(/\D/g, '');
          return digits.length >= 10 && digits.length <= 13;
        })
    )
  ).slice(0, 5);

  return { emails, phones, links };
}

export function isSingleUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(h)) {
    return true;
  }
  return false;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');
}

function extractMetaContent(html: string, key: string): string {
  const patternA = new RegExp(
    `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
    'i'
  );
  const match = html.match(patternA) || html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1]).trim() : '';
}

function htmlToPlainText(html: string): string {
  const withContactRefs = html
    .replace(/href=["']mailto:([^"'?]+)[^"']*["']/gi, ' ($1) ')
    .replace(/href=["']tel:([^"']+)["']/gi, ' ($1) ');

  return decodeHtmlEntities(
    withContactRefs
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|br|section|article)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

export async function fetchPostOrJobFromUrl(rawUrl: string): Promise<{
  text: string;
  authorHint?: string;
  titleHint?: string;
  companyHint?: string;
  warning?: string;
}> {
  const parsed = new URL(rawUrl.trim());
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('Private or local network URLs are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();

  if (host.includes('greenhouse.io') || host.includes('lever.co')) {
    try {
      const job = await importJobFromUrl(rawUrl);
      return {
        text: `${job.title} at ${job.company}\nLocation: ${job.location}\n\n${job.description}`,
        titleHint: job.title,
        companyHint: job.company,
      };
    } catch {
      // Fall through to general HTML fetch
    }
  }

  if (host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.com')) {
    const oembedUrl = `https://publish.twitter.com/oembed?omit_script=true&url=${encodeURIComponent(
      rawUrl.trim()
    )}`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(
        'Could not fetch this X/Twitter post automatically. Paste the post text directly instead.'
      );
    }
    const data = (await res.json()) as { html?: string; author_name?: string };
    const text = htmlToPlainText(data.html || '');
    if (!text) {
      throw new Error('X post returned empty text. Paste the post text directly instead.');
    }
    return { text, authorHint: data.author_name || undefined };
  }

  const res = await fetch(rawUrl.trim(), {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(
      `Could not fetch URL (HTTP ${res.status}). Paste the post or job description text directly.`
    );
  }

  const finalUrl = res.url.toLowerCase();
  const html = await res.text();

  if (host.includes('linkedin.com')) {
    const ogTitle = extractMetaContent(html, 'og:title');
    const ogDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');

    const hitAuthWall =
      finalUrl.includes('/authwall') ||
      finalUrl.includes('/login') ||
      finalUrl.includes('/uas/login') ||
      (!ogDesc && html.toLowerCase().includes('sign in to view'));

    if (hitAuthWall || !ogDesc) {
      throw new Error(
        'LinkedIn blocked full access behind a login wall. Copy & paste the post text directly (or click the HireReach Chrome Extension while viewing the post).'
      );
    }

    const isTruncated = ogDesc.trim().endsWith('...') || ogDesc.trim().endsWith('…');
    const authorMatch = ogTitle.match(/^([^|–\-:]+?)(?:\s+on LinkedIn|\s+posted|\s*[:|])/i);
    const rawAuthor = authorMatch?.[1]?.trim();
    const isLikelyCompanyPage =
      Boolean(rawAuthor) &&
      /\b(?:Pvt|Ltd|Inc|LLC|LLP|Technologies|Solutions|Systems|Labs|Studios|Corp|Digital|Services|Hiring|Careers|Official)\b/i.test(
        rawAuthor || ''
      );

    return {
      text: `${ogTitle ? `${ogTitle}\n\n` : ''}${ogDesc}`.trim(),
      authorHint: isLikelyCompanyPage ? undefined : rawAuthor,
      companyHint: isLikelyCompanyPage ? rawAuthor : undefined,
      warning: isTruncated
        ? 'LinkedIn only exposed a truncated preview without login. If the email/phone was cut off at the bottom, paste the full post text or use the Chrome Extension.'
        : undefined,
    };
  }

  const ogTitle = extractMetaContent(html, 'og:title');
  const ogDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
  const mainMatch =
    html.match(/<main[\s\S]*?<\/main>/i) || html.match(/<article[\s\S]*?<\/article>/i);
  const bodyPlain = htmlToPlainText(mainMatch?.[0] || html).slice(0, 9000);

  const combined =
    bodyPlain.length >= 120
      ? `${ogTitle ? `${ogTitle}\n\n` : ''}${bodyPlain}`
      : `${ogTitle}\n\n${ogDesc}\n\n${bodyPlain}`.trim();

  if (combined.length < 30) {
    throw new Error(
      'This page did not return readable job/post text (it may require JavaScript or login). Paste the text directly.'
    );
  }

  return { text: combined.slice(0, 10000), titleHint: ogTitle || undefined };
}

function buildToneHook(params: {
  tone: EmailTone;
  jobTitle: string;
  companyName: string;
  location?: string;
  jobId?: string;
  authorName?: string;
  isInternPivot?: boolean;
}): string {
  const role = params.jobTitle || 'open role';
  const company = params.companyName || 'your team';
  const reqPart = params.jobId ? ` (ID: ${params.jobId})` : '';
  const locPart = params.location ? ` in ${params.location}` : '';
  const pivotSuffix = params.isInternPivot
    ? ' — reaching out to pitch myself for an SDE Intern / Intern-to-FTE role'
    : '';

  if (params.tone === 'professional') {
    return `Following ${company}'s hiring announcement for the ${role}${reqPart}${locPart} role${pivotSuffix}.`;
  }
  if (params.tone === 'conversational') {
    const who = params.authorName ? `${params.authorName}'s` : 'your';
    return `Saw ${who} post about bringing on a ${role} at ${company}${locPart}${pivotSuffix || ' and wanted to reach out directly'}.`;
  }
  return `Re: ${role}${reqPart} opening at ${company}${locPart}${pivotSuffix}.`;
}

function extractJobId(text: string, sourceUrl?: string): string {
  const textMatch = text.match(
    /\b(?:job\s*(?:id|code|no\.?|#)|requisition\s*(?:id|no\.?|#)?|req(?:\s*(?:id|no\.?|#)|\s*:)|role\s*(?:id|code|#)|ref(?:erence)?(?:\s*(?:id|no\.?|#)|\s*:))\s*[:#-]?\s*([A-Z0-9][A-Z0-9_-]{1,23})\b/i
  );
  if (textMatch?.[1] && /\d/.test(textMatch[1])) {
    return textMatch[1].trim();
  }

  if (sourceUrl) {
    try {
      const u = new URL(sourceUrl);
      const currentJobId = u.searchParams.get('currentJobId');
      if (currentJobId) return currentJobId;
      const viewMatch = u.pathname.match(/\/jobs\/view\/(\d+)/);
      if (viewMatch?.[1]) return viewMatch[1];
    } catch {
      // ignore
    }
  }
  return '';
}

function extractJobTitleHeuristic(postText: string, titleHint?: string): string {
  if (titleHint) return titleHint;

  // 1. Headline format: "We're Hiring | Golang Backend Developer" or "Hiring: Backend Engineer"
  const headlineMatch = postText.match(
    /(?:we(?:'|’)?re\s+hiring|hiring\s+alert|open\s+position|hiring)\s*[|:\-–—]\s*([^\n|•📍🏢]{3,65})/i
  );
  if (headlineMatch?.[1]) {
    // Strip glued company name or filler prefix if LinkedIn inline text merged lines
    const rawHeadline = headlineMatch[1]
      .replace(/^(?:urgent|immediate\s+joiners?|openings?\s+for)\s*[:!\-–—]?\s*/i, '')
      .replace(/[A-Z][a-zA-Z0-9&.\-\s]+(?:Pvt\.?\s*Ltd\.?|Inc\.?|LLC)\s+is\s+looking.*$/i, '')
      .replace(/\s+is\s+(?:looking|hiring|seeking).*$/i, '')
      .trim();
    if (
      rawHeadline.length >= 3 &&
      rawHeadline.length <= 65 &&
      !/^(at\s+|we\s+are\s+|looking\s+for\s+)/i.test(rawHeadline)
    ) {
      return rawHeadline;
    }
  }

  // 2. Sentence format: "looking for a skilled and experienced Golang Backend Developer to join"
  const sentenceMatch = postText.match(
    /(?:hiring|looking for|seeking|open roles? for)\s+(?:an?\s+)?(?:(?:skilled|experienced|talented|passionate|motivated|strong)\s+(?:and\s+)?)*([A-Z][a-zA-Z0-9/+\-.\s]{2,55}?)(?:\s+(?:at|in|for|who|with|to\s+join|to\s+build|!|\.|,|\n))/
  );
  if (sentenceMatch?.[1]) {
    const candidate = sentenceMatch[1].trim();
    if (
      !/^(professional|candidate|person|someone|individual|team|fresher|freshers|role|opening)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return 'Software Engineer';
}

const NON_COMPANY_AFTER_AT = new Set([
  'gurugram',
  'gurgaon',
  'bangalore',
  'bengaluru',
  'noida',
  'hyderabad',
  'pune',
  'mumbai',
  'delhi',
  'new delhi',
  'chennai',
  'kolkata',
  'ahmedabad',
  'jaipur',
  'india',
  'remote',
  'hybrid',
  'wfo',
  'work',
  'present',
  'least',
  'scale',
  'risk',
  'speed',
  'start',
  'hr',
  'all',
]);

function extractCompanyHeuristic(postText: string, primaryEmail: string, companyHint?: string): string {
  if (companyHint) return companyHint;

  // 1. "<Company> is looking for / is hiring / is expanding"
  const companyLineMatch = postText.match(
    /(?:^|\n|\|)\s*(?:[A-Za-z\s]+?(?:Developer|Engineer|Intern|Manager|Analyst))?([A-Z][a-zA-Z0-9&.\-\s]{1,45}?(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Inc\.?|LLC|Ltd\.?|Labs|Technologies|Tech|Systems|Solutions)?)\s+is\s+(?:looking\s+for|hiring|seeking|expanding)/
  );
  if (companyLineMatch?.[1]) {
    const candidate = companyLineMatch[1].trim();
    if (!/^(our\s+client|our\s+team|our\s+company|we|client)$/i.test(candidate)) {
      return candidate;
    }
  }

  // 2. "at <Company>" (excluding cities / generic nouns)
  const atMatches = postText.matchAll(
    /\bat\s+([A-Z][a-zA-Z0-9&.\-\s]{1,35}?(?:Pvt\.?\s*Ltd\.?|Inc\.?|LLC)?)(?:\s*[!.,|\n]|$)/g
  );
  for (const m of atMatches) {
    const candidate = (m[1] || '').trim();
    if (candidate && !NON_COMPANY_AFTER_AT.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  // 3. Domain fallback
  if (primaryEmail) {
    const domain = primaryEmail.split('@')[1]?.toLowerCase() || '';
    const generic = [
      'gmail.com',
      'yahoo.com',
      'outlook.com',
      'hotmail.com',
      'proton.me',
      'icloud.com',
    ];
    if (domain && !generic.includes(domain)) {
      const base = domain.split('.')[0] || '';
      return base.charAt(0).toUpperCase() + base.slice(1);
    }
  }
  return '';
}

function classifyInternFitAndRecipient(params: {
  postText: string;
  jobTitle: string;
  primaryEmail: string;
  authorName?: string;
}): {
  internFitCategory: InternFitCategory;
  internFitReason: string;
  yearsRequired: string;
  isInternPivot: boolean;
  recipientRoleType: RecipientRoleType;
} {
  const { postText, jobTitle, primaryEmail, authorName } = params;
  const combined = `${jobTitle}\n${postText}`;
  const lower = combined.toLowerCase();

  // Detect years of experience requested
  const expMatch = combined.match(
    /\b(\d{1,2})\s*(?:\+|to|-|–)?\s*(\d{1,2})?\s*(?:yrs?|years?)\s*(?:of\s+)?(?:exp(?:erience)?|in)?/i
  );
  const minYears = expMatch?.[1] ? parseInt(expMatch[1], 10) : undefined;
  const maxYears = expMatch?.[2] ? parseInt(expMatch[2], 10) : undefined;
  const yearsRequired =
    minYears !== undefined
      ? maxYears !== undefined
        ? `${minYears}-${maxYears} yrs`
        : `${minYears}+ yrs`
      : 'Not specified';

  // Detect recipient type
  const localEmail = primaryEmail.split('@')[0]?.toLowerCase() || '';
  const hasFounderCue =
    /^(founder|co-?founder|ceo|cto)/.test(localEmail) ||
    /\b(?:founder|co-?founder|ceo|cto|founding\s+engineer)\b/i.test(
      `${authorName || ''}\n${postText.slice(0, 600)}`
    );
  const hasHrCue =
    /^(hr|careers|talent|recruiting|jobs|people)$/.test(localEmail) ||
    /\b(hr|recruiter|talent\s+acquisition|people\s+ops)\b/i.test(lower);

  const recipientRoleType: RecipientRoleType = hasFounderCue
    ? 'founder_cto'
    : hasHrCue
      ? 'hr'
      : 'hiring_manager';

  // 1. Consultancy / unpaid spam filter
  if (
    /\b(unpaid|no\s+stipend|stipend\s+not\s+provided|training\s+fee|registration\s+fee|consultancy|placement\s+agency|bench\s+sales|pay\s+after\s+placement)\b/i.test(
      lower
    )
  ) {
    return {
      internFitCategory: 'spam_warning',
      internFitReason: 'Unpaid / consultancy / fee-based indicators found in post.',
      yearsRequired,
      isInternPivot: false,
      recipientRoleType,
    };
  }

  // 2. Explicit Intern opening
  if (
    /\b(intern|internship|trainee|apprentice|co-?op|summer\s+analyst|winter\s+intern|2026\s+batch|2027\s+batch)\b/i.test(
      combined
    )
  ) {
    return {
      internFitCategory: 'direct_intern',
      internFitReason: 'Direct SDE Intern / trainee opening matched.',
      yearsRequired,
      isInternPivot: false,
      recipientRoleType,
    };
  }

  // 3. Senior / high-experience role warning (low chance of intern conversion)
  const hasSeniorTitle =
    /\b(senior|sr\.?|staff|principal|lead|architect|engineering\s+manager|head\s+of|director|vp)\b/i.test(
      jobTitle
    );
  if (hasSeniorTitle || (minYears !== undefined && minYears >= 3)) {
    return {
      internFitCategory: 'senior_low_odds',
      internFitReason: hasSeniorTitle
        ? `Senior title (${jobTitle}) — lower intern conversion odds, review before pitching.`
        : `Requires ${yearsRequired} — lower intern conversion odds unless pitched as a trial sprint.`,
      yearsRequired,
      isInternPivot: false,
      recipientRoleType,
    };
  }

  // 4. Convertible SDE role -> Auto Intern-Pivot Pitch
  return {
    internFitCategory: 'convertible_sde',
    internFitReason: `Non-intern SDE role (${yearsRequired}) — auto-pivoting pitch to SDE Intern / Intern-to-FTE trial.`,
    yearsRequired,
    isInternPivot: true,
    recipientRoleType,
  };
}

function heuristicParseHiringPost(
  postText: string,
  authorName?: string,
  tone: EmailTone = 'concise',
  hints?: {
    titleHint?: string;
    companyHint?: string;
    sourceUrl?: string;
    warning?: string;
    aiError?: string;
  }
): ParsedHiringPost {
  const { emails, phones, links } = extractContactsAndLinks(postText);
  const primaryEmail = emails[0] || '';

  const jobTitle = extractJobTitleHeuristic(postText, hints?.titleHint);
  const companyName = extractCompanyHeuristic(postText, primaryEmail, hints?.companyHint);
  const jobId = extractJobId(postText, hints?.sourceUrl);
  const locationMatch = postText.match(/location\s*[:\-]\s*([^\n🏢💼📍]{2,45})/i);
  const location = locationMatch?.[1]?.trim() || '';

  const lower = postText.toLowerCase();
  const hasHrInbox = /^(hr|careers|talent|recruiting|jobs)@/i.test(primaryEmail);
  const internInfo = classifyInternFitAndRecipient({
    postText,
    jobTitle,
    primaryEmail,
    authorName,
  });

  let recommendedMode: OutreachMode =
    internInfo.recipientRoleType === 'founder_cto' ? 'hiring_manager' : 'hiring_manager';

  if (hasHrInbox || (/\b(hr|recruiter|talent\s+acquisition)\b/i.test(lower) && internInfo.recipientRoleType !== 'founder_cto')) {
    recommendedMode = 'recruiter';
  } else if (/\brefer(?:ral|ring|red)?\b/i.test(lower) || /\bmy\s+team\b/i.test(lower)) {
    recommendedMode = 'referral';
  }

  return {
    jobTitle,
    companyName,
    recipientName: authorName?.trim() || '',
    recipientEmail: primaryEmail,
    jobId: jobId || undefined,
    location: location || undefined,
    recommendedMode,
    recipientRoleType: internInfo.recipientRoleType,
    internFitCategory: internInfo.internFitCategory,
    internFitReason: internInfo.internFitReason,
    yearsRequired: internInfo.yearsRequired,
    isInternPivot: internInfo.isInternPivot,
    originalPostedRole: internInfo.isInternPivot ? jobTitle : undefined,
    toneUsed: tone,
    connectionContext: buildToneHook({
      tone,
      jobTitle,
      companyName,
      location,
      jobId,
      authorName,
      isInternPivot: internInfo.isInternPivot,
    }),
    jobDescription: postText.trim(),
    extractedEmails: emails,
    extractedPhones: phones,
    extractedLinks: links,
    sourceUrl: hints?.sourceUrl,
    fetchWarning: hints?.warning,
    aiError: hints?.aiError,
    usedFallback: true,
  };
}

export async function parseHiringPost(params: {
  postText: string;
  authorName?: string;
  tone?: EmailTone;
  apiKey?: string;
}): Promise<ParsedHiringPost> {
  const rawInput = params.postText.trim();
  const tone: EmailTone = params.tone || 'concise';
  let resolvedText = rawInput;
  let resolvedAuthor = params.authorName?.trim() || '';
  let sourceUrl: string | undefined;
  let fetchWarning: string | undefined;
  let titleHint: string | undefined;
  let companyHint: string | undefined;

  if (isSingleUrl(rawInput)) {
    sourceUrl = rawInput;
    const fetched = await fetchPostOrJobFromUrl(rawInput);
    resolvedText = fetched.text;
    if (!resolvedAuthor && fetched.authorHint) resolvedAuthor = fetched.authorHint;
    fetchWarning = fetched.warning;
    titleHint = fetched.titleHint;
    companyHint = fetched.companyHint;
  }

  const { emails, phones, links } = extractContactsAndLinks(resolvedText);
  const apiKey = params.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return heuristicParseHiringPost(resolvedText, resolvedAuthor, tone, {
      titleHint,
      companyHint,
      sourceUrl,
      warning: fetchWarning,
      aiError: 'GEMINI_API_KEY is not configured — used heuristic parser.',
    });
  }

  try {
    const { text: raw } = await generateGeminiJsonText({
      apiKey,
      contents: `Author Name (if provided): ${resolvedAuthor || 'Unknown'}
Source URL (if fetched): ${sourceUrl || 'Pasted text'}
Desired Email Tone: ${tone.toUpperCase()}

RAW HIRING POST / PAGE TEXT:
"""
${resolvedText}
"""

Detected emails: ${emails.join(', ') || 'None'}
Detected phone numbers: ${phones.join(', ') || 'None'}
Detected links: ${links.join(', ') || 'None'}

Extract and verify structured outreach details as valid JSON (the candidate ONLY applies for SDE Intern roles; if a posting is a 0-2 yr / Startup SDE role rather than an explicit Intern role, mark it so we can pitch an SDE Intern / Intern-to-FTE sprint):
{
  "jobTitle": "Clean, exact role title without filler adjectives (e.g. Golang Backend Developer, NOT 'professional')",
  "companyName": "Exact company name from text (e.g. C-Zentrix Pvt. Ltd.), or empty string if unknown",
  "recipientName": "Recruiter, Founder, or hiring person's full name ONLY if it is a person's name (never a company name), else empty string",
  "recipientEmail": "Best contact email from post if present, else empty string",
  "jobId": "Explicit numeric/alphanumeric Job ID or Requisition ID ONLY if present (never match 'Required'), else empty string",
  "location": "Job location / work mode if mentioned (e.g. Gurugram (WFO) or Remote), else empty string",
  "yearsRequired": "Experience requested (e.g. '0-2 yrs', '3+ yrs', or 'Not specified')",
  "internFitCategory": "direct_intern (if Intern/Trainee/2026-27 batch) | convertible_sde (if Junior/Startup/0-2yr/unspecified SDE role good for pitching Intern-to-FTE) | senior_low_odds (if Senior/Lead/Staff/3+ yrs) | spam_warning (if unpaid/training fee/consultancy)",
  "internFitReason": "Concise 1-line reason explaining why it fits SDE Intern or Intern-to-FTE conversion (or why it is senior/spam)",
  "recipientRoleType": "founder_cto (if Founder/CEO/CTO/Co-founder) | hr (if HR/Talent/Recruiter) | hiring_manager | peer",
  "recommendedMode": "recruiter | hiring_manager | referral (Use 'hiring_manager' for Founder/CTO; 'recruiter' for HR; 'Preferred Skills' is NOT a referral)",
  "connectionContext": "Best 1-sentence opening hook tailored to '${tone}' tone referencing their role, and if non-intern, noting interest in contributing as an SDE Intern / Intern-to-FTE",
  "jobDescription": "Clean, readable summary of responsibilities, required skills, and qualifications"
}`,
      systemInstruction:
        'You verify and extract structured job and contact fields from hiring posts or job descriptions for an SDE Intern candidate. Return valid JSON only. Never invent an email address, recruiter name, or Job ID not present in the source.',
      temperature: 0.15,
    });

    const cleanJson = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson) as Partial<ParsedHiringPost>;

    const finalTitle = parsed.jobTitle || titleHint || 'Software Engineer';
    const finalCompany = parsed.companyName || companyHint || '';
    const finalEmail = parsed.recipientEmail || emails[0] || '';
    const fallbackClassified = classifyInternFitAndRecipient({
      postText: resolvedText,
      jobTitle: finalTitle,
      primaryEmail: finalEmail,
      authorName: parsed.recipientName || resolvedAuthor,
    });

    const validInternFit: InternFitCategory =
      parsed.internFitCategory === 'direct_intern' ||
      parsed.internFitCategory === 'convertible_sde' ||
      parsed.internFitCategory === 'senior_low_odds' ||
      parsed.internFitCategory === 'spam_warning'
        ? parsed.internFitCategory
        : fallbackClassified.internFitCategory;

    const validRecipientType: RecipientRoleType =
      parsed.recipientRoleType === 'hr' ||
      parsed.recipientRoleType === 'founder_cto' ||
      parsed.recipientRoleType === 'hiring_manager' ||
      parsed.recipientRoleType === 'peer'
        ? parsed.recipientRoleType
        : fallbackClassified.recipientRoleType;

    const isInternPivot = validInternFit === 'convertible_sde';

    const validMode: OutreachMode =
      parsed.recommendedMode === 'recruiter' ||
      parsed.recommendedMode === 'referral' ||
      parsed.recommendedMode === 'hiring_manager'
        ? parsed.recommendedMode
        : validRecipientType === 'founder_cto'
          ? 'hiring_manager'
          : 'recruiter';

    return {
      jobTitle: finalTitle,
      companyName: finalCompany,
      recipientName: parsed.recipientName || resolvedAuthor,
      recipientEmail: finalEmail,
      jobId: parsed.jobId || extractJobId(resolvedText, sourceUrl) || undefined,
      location: parsed.location || undefined,
      recommendedMode: validMode,
      recipientRoleType: validRecipientType,
      internFitCategory: validInternFit,
      internFitReason: parsed.internFitReason || fallbackClassified.internFitReason,
      yearsRequired: parsed.yearsRequired || fallbackClassified.yearsRequired,
      isInternPivot,
      originalPostedRole: isInternPivot ? finalTitle : undefined,
      toneUsed: tone,
      connectionContext:
        parsed.connectionContext ||
        buildToneHook({
          tone,
          jobTitle: finalTitle,
          companyName: finalCompany,
          location: parsed.location,
          jobId: parsed.jobId,
          authorName: resolvedAuthor,
          isInternPivot,
        }),
      jobDescription: parsed.jobDescription || resolvedText.trim(),
      extractedEmails: emails,
      extractedPhones: phones,
      extractedLinks: links,
      sourceUrl,
      fetchWarning,
      usedFallback: false,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Gemini request failed';
    console.error('Error parsing hiring post with Gemini, using heuristic fallback:', err);
    return heuristicParseHiringPost(resolvedText, resolvedAuthor, tone, {
      titleHint,
      companyHint,
      sourceUrl,
      warning: fetchWarning,
      aiError: `Gemini verification failed (${errMsg.slice(0, 100)}) — used heuristic parser.`,
    });
  }
}
