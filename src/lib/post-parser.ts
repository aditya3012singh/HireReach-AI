import { GoogleGenAI } from '@google/genai';
import { OutreachMode, ParsedHiringPost } from '@/types';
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

  // Strip URLs before scanning for phone numbers so numeric IDs inside URLs aren't matched
  const textWithoutUrls = text.replace(URL_REGEX, ' ');
  const rawPhones = textWithoutUrls.match(PHONE_REGEX) || [];
  const phones = Array.from(
    new Set(
      rawPhones
        .map((p) => p.trim())
        .filter((p) => {
          const digits = p.replace(/\D/g, '');
          // Typical mobile/phone numbers are 10 to 13 digits; exclude years/IDs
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
  // Also preserve mailto: and tel: links before stripping tags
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

/**
 * Fetches post/job content from a public URL (Greenhouse, Lever, X oEmbed, LinkedIn public meta, or general web pages).
 */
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

  // 1. Greenhouse / Lever direct JSON API support
  if (host.includes('greenhouse.io') || host.includes('lever.co')) {
    try {
      const job = await importJobFromUrl(rawUrl);
      return {
        text: `${job.title} at ${job.company}\nLocation: ${job.location}\n\n${job.description}`,
        titleHint: job.title,
        companyHint: job.company,
      };
    } catch {
      // Fall through to general HTML fetch if URL wasn't a single job posting
    }
  }

  // 2. X / Twitter public oEmbed API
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
    return {
      text,
      authorHint: data.author_name || undefined,
    };
  }

  // 3. General HTML / LinkedIn fetch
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

  // LinkedIn login-wall detection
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

  // Public career pages / Notion / Blogs / Ashby / etc.
  const ogTitle = extractMetaContent(html, 'og:title');
  const ogDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');

  // Prefer <main> or <article> when available to avoid nav/footer noise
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

  return {
    text: combined.slice(0, 10000),
    titleHint: ogTitle || undefined,
  };
}

function heuristicParseHiringPost(
  postText: string,
  authorName?: string,
  hints?: { titleHint?: string; companyHint?: string; sourceUrl?: string; warning?: string }
): ParsedHiringPost {
  const { emails, phones, links } = extractContactsAndLinks(postText);
  const primaryEmail = emails[0] || '';

  let inferredCompany = hints?.companyHint || '';
  if (!inferredCompany && primaryEmail) {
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
      inferredCompany = base.charAt(0).toUpperCase() + base.slice(1);
    }
  }

  const roleMatch = postText.match(
    /(?:hiring|looking for|seeking|open role[s]? for|need)\s+(?:an?\s+)?([A-Z][a-zA-Z0-9/+\-.\s]{2,45}?)(?:\s+(?:at|in|for|who|with|to|!|\.|,|\n))/i
  );
  const jobTitle = hints?.titleHint || roleMatch?.[1]?.trim() || 'Software Engineer';

  if (!inferredCompany) {
    const companyMatch = postText.match(
      /\bat\s+([A-Z][a-zA-Z0-9&.\-\s]{1,30})(?:\s|[.,!\n]|$)/
    );
    inferredCompany = companyMatch?.[1]?.trim() || '';
  }

  const lower = postText.toLowerCase();
  let recommendedMode: OutreachMode = 'hiring_manager';
  if (lower.includes('refer') || lower.includes('my team')) {
    recommendedMode = 'referral';
  } else if (lower.includes('talent') || lower.includes('recruiter') || lower.includes('hr')) {
    recommendedMode = 'recruiter';
  }

  const contextAuthor = authorName?.trim() ? `${authorName.trim()}'s` : 'your';

  return {
    jobTitle,
    companyName: inferredCompany,
    recipientName: authorName?.trim() || '',
    recipientEmail: primaryEmail,
    recommendedMode,
    connectionContext: `Saw ${contextAuthor} hiring post for the ${jobTitle} role`,
    jobDescription: postText.trim(),
    extractedEmails: emails,
    extractedPhones: phones,
    extractedLinks: links,
    sourceUrl: hints?.sourceUrl,
    fetchWarning: hints?.warning,
    usedFallback: true,
  };
}

export async function parseHiringPost(params: {
  postText: string;
  authorName?: string;
  apiKey?: string;
}): Promise<ParsedHiringPost> {
  const rawInput = params.postText.trim();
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
    return heuristicParseHiringPost(resolvedText, resolvedAuthor, {
      titleHint,
      companyHint,
      sourceUrl,
      warning: fetchWarning,
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Author Name (if provided): ${resolvedAuthor || 'Unknown'}
Source URL (if fetched): ${sourceUrl || 'Pasted text'}

RAW HIRING POST / PAGE TEXT:
"""
${resolvedText}
"""

Detected emails: ${emails.join(', ') || 'None'}
Detected phone numbers: ${phones.join(', ') || 'None'}
Detected links: ${links.join(', ') || 'None'}

Extract structured outreach details as valid JSON:
{
  "jobTitle": "Extracted role title (e.g., Backend Engineer Intern)",
  "companyName": "Company name if mentioned or inferred from domain, else empty string",
  "recipientName": "Poster or contact person's name if mentioned",
  "recipientEmail": "Best email from post if present, else empty string",
  "recommendedMode": "hiring_manager | recruiter | referral",
  "connectionContext": "1 short natural hook referencing their post (e.g. Saw your LinkedIn post about scaling your payments backend)",
  "jobDescription": "Clean, structured summary of requirements, stack, and role details extracted from the post"
}`,
      config: {
        systemInstruction:
          'You extract structured job and contact info from informal LinkedIn/X hiring posts or job pages. Return JSON only. Never invent an email address that is not in the post.',
        responseMimeType: 'application/json',
        temperature: 0.2,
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
        : 'hiring_manager';

    return {
      jobTitle: parsed.jobTitle || titleHint || 'Software Engineer',
      companyName: parsed.companyName || companyHint || '',
      recipientName: parsed.recipientName || resolvedAuthor,
      recipientEmail: parsed.recipientEmail || emails[0] || '',
      recommendedMode: validMode,
      connectionContext:
        parsed.connectionContext || 'Saw your hiring post and wanted to reach out directly',
      jobDescription: parsed.jobDescription || resolvedText.trim(),
      extractedEmails: emails,
      extractedPhones: phones,
      extractedLinks: links,
      sourceUrl,
      fetchWarning,
      usedFallback: false,
    };
  } catch (err) {
    console.error('Error parsing hiring post with Gemini, using heuristic fallback:', err);
    return heuristicParseHiringPost(resolvedText, resolvedAuthor, {
      titleHint,
      companyHint,
      sourceUrl,
      warning: fetchWarning,
    });
  }
}
