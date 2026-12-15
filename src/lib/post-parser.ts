import { GoogleGenAI } from '@google/genai';
import { EmailTone, OutreachMode, ParsedHiringPost } from '@/types';
import { importJobFromUrl } from './job-discovery';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_REGEX = /https?:\/\/[^\s)<>"']+/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}/g;

function extractContactsAndLinks(text: string): {
  emails: string[];
  phones: string[];
  links: string[];
} {
  const emails = Array.from(new Set(text.match(EMAIL_REGEX) || []));
  const links = Array.from(new Set(text.match(URL_REGEX) || []));

  const textWithoutUrls = text.replace(URL_REGEX, ' ');
  const rawPhones = textWithoutUrls.match(PHONE_REGEX) || [];
  const phones = Array.from(
    new Set(
      rawPhones
        .map((p) => p.trim())
        .filter((p) => {
          const digits = p.replace(/\D/g, '');
          if (digits.length < 10 || digits.length > 13) return false;
          if (/^(19|20)\d{2}/.test(digits) && digits.length === 8) return false;
          return true;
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

    return {
      text: `${ogTitle ? `${ogTitle}\n\n` : ''}${ogDesc}`.trim(),
      authorHint: authorMatch?.[1]?.trim(),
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
}): string {
  const role = params.jobTitle || 'open role';
  const company = params.companyName || 'your team';
  const reqPart = params.jobId ? ` (ID: ${params.jobId})` : '';
  const locPart = params.location ? ` in ${params.location}` : '';

  if (params.tone === 'professional') {
    return `Following ${company}'s hiring announcement for the ${role}${reqPart}${locPart} role.`;
  }
  if (params.tone === 'conversational') {
    const who = params.authorName ? `${params.authorName}'s` : 'your';
    return `Saw ${who} post about bringing on a ${role} at ${company}${locPart} and wanted to reach out directly.`;
  }
  return `Re: ${role}${reqPart} opening at ${company}${locPart}.`;
}

function extractJobId(text: string, sourceUrl?: string): string {
  const textMatch = text.match(
    /(?:job\s*id|req(?:uisition)?\s*(?:id|no|#)?|role\s*id|ref(?:erence)?\s*(?:id|#)?)\s*[:#-]?\s*([A-Z0-9_-]{3,24})/i
  );
  if (textMatch?.[1]) return textMatch[1].trim();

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
    // Strip glued company name if LinkedIn inline text merged lines (e.g. "Golang Backend DeveloperC-Zentrix Pvt. Ltd. is looking")
    const rawHeadline = headlineMatch[1]
      .replace(/[A-Z][a-zA-Z0-9&.\-\s]+(?:Pvt\.?\s*Ltd\.?|Inc\.?|LLC)\s+is\s+looking.*$/i, '')
      .replace(/\s+is\s+(?:looking|hiring|seeking).*$/i, '')
      .trim();
    if (rawHeadline.length >= 3 && rawHeadline.length <= 65) {
      return rawHeadline;
    }
  }

  // 2. Sentence format: "looking for a skilled and experienced Golang Backend Developer to join"
  const sentenceMatch = postText.match(
    /(?:hiring|looking for|seeking|open role[s]? for)\s+(?:an?\s+)?(?:(?:skilled|experienced|talented|passionate|motivated|strong)\s+(?:and\s+)?)*([A-Z][a-zA-Z0-9/+\-.\s]{2,55}?)(?:\s+(?:at|in|for|who|with|to\s+join|to\s+build|!|\.|,|\n))/i
  );
  if (sentenceMatch?.[1]) {
    const candidate = sentenceMatch[1].trim();
    if (!/^(professional|candidate|person|someone|individual|team)$/i.test(candidate)) {
      return candidate;
    }
  }

  return 'Software Engineer';
}

function extractCompanyHeuristic(postText: string, primaryEmail: string, companyHint?: string): string {
  if (companyHint) return companyHint;

  // 1. "<Company> is looking for / is hiring / is expanding"
  const companyLineMatch = postText.match(
    /(?:^|\n|\|)\s*(?:[A-Za-z\s]+?(?:Developer|Engineer|Intern|Manager|Analyst))?([A-Z][a-zA-Z0-9&.\-\s]{1,45}?(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Inc\.?|LLC|Ltd\.?|Labs|Technologies|Tech|Systems|Solutions)?)\s+is\s+(?:looking\s+for|hiring|seeking|expanding)/
  );
  if (companyLineMatch?.[1]) {
    return companyLineMatch[1].trim();
  }

  // 2. "at <Company>"
  const atMatch = postText.match(
    /\bat\s+([A-Z][a-zA-Z0-9&.\-\s]{1,35}?(?:Pvt\.?\s*Ltd\.?|Inc\.?|LLC)?)(?:\s*[!.,|\n]|$)/
  );
  if (atMatch?.[1]) return atMatch[1].trim();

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
  let recommendedMode: OutreachMode = 'hiring_manager';

  if (hasHrInbox || /\b(hr|recruiter|talent\s+acquisition)\b/i.test(lower)) {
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
    toneUsed: tone,
    connectionContext: buildToneHook({
      tone,
      jobTitle,
      companyName,
      location,
      jobId,
      authorName,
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
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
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

Extract and verify structured outreach details as valid JSON:
{
  "jobTitle": "Clean, exact role title without filler adjectives (e.g. Golang Backend Developer, NOT 'professional')",
  "companyName": "Exact company name from text (e.g. C-Zentrix Pvt. Ltd.), or empty string if unknown",
  "recipientName": "Recruiter or hiring person's full name if mentioned, else empty string",
  "recipientEmail": "Best contact email from post if present, else empty string",
  "jobId": "Job ID or Requisition ID if mentioned (e.g. REQ-4091), else empty string",
  "location": "Job location / work mode if mentioned (e.g. Gurugram (WFO) or Remote), else empty string",
  "recommendedMode": "recruiter | hiring_manager | referral (Note: 'Preferred Skills' is NOT a referral; if hr@/recruiter/HR is mentioned use 'recruiter')",
  "connectionContext": "Best 1-sentence opening hook tailored to '${tone}' tone referencing the role, company, or post",
  "jobDescription": "Clean, readable summary of responsibilities, required skills, and qualifications"
}`,
      config: {
        systemInstruction:
          'You verify and extract structured job and contact fields from hiring posts or job descriptions. Return valid JSON only. Never invent an email address, recruiter name, or Job ID not present in the source.',
        responseMimeType: 'application/json',
        temperature: 0.15,
      },
    });

    const raw = response.text?.trim() || '';
    const cleanJson = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson) as Partial<ParsedHiringPost>;

    const validMode: OutreachMode =
      parsed.recommendedMode === 'recruiter' ||
      parsed.recommendedMode === 'referral' ||
      parsed.recommendedMode === 'hiring_manager'
        ? parsed.recommendedMode
        : 'recruiter';

    return {
      jobTitle: parsed.jobTitle || titleHint || 'Software Engineer',
      companyName: parsed.companyName || companyHint || '',
      recipientName: parsed.recipientName || resolvedAuthor,
      recipientEmail: parsed.recipientEmail || emails[0] || '',
      jobId: parsed.jobId || extractJobId(resolvedText, sourceUrl) || undefined,
      location: parsed.location || undefined,
      recommendedMode: validMode,
      toneUsed: tone,
      connectionContext:
        parsed.connectionContext ||
        buildToneHook({
          tone,
          jobTitle: parsed.jobTitle || titleHint || 'Software Engineer',
          companyName: parsed.companyName || companyHint || '',
          location: parsed.location,
          jobId: parsed.jobId,
          authorName: resolvedAuthor,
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
