import { GoogleGenAI } from '@google/genai';
import { OutreachMode, ParsedHiringPost } from '@/types';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_REGEX = /https?:\/\/[^\s)<>"']+/g;

function extractEmailsAndLinks(text: string): {
  emails: string[];
  links: string[];
} {
  const emails = Array.from(new Set(text.match(EMAIL_REGEX) || []));
  const links = Array.from(new Set(text.match(URL_REGEX) || []));
  return { emails, links };
}

function heuristicParseHiringPost(
  postText: string,
  authorName?: string
): ParsedHiringPost {
  const { emails, links } = extractEmailsAndLinks(postText);
  const primaryEmail = emails[0] || '';

  // Try to infer company from email domain if not generic
  let inferredCompany = '';
  if (primaryEmail) {
    const domain = primaryEmail.split('@')[1]?.toLowerCase() || '';
    const generic = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'proton.me', 'icloud.com'];
    if (domain && !generic.includes(domain)) {
      const base = domain.split('.')[0] || '';
      inferredCompany = base.charAt(0).toUpperCase() + base.slice(1);
    }
  }

  // Try to extract role from common hiring phrases
  const roleMatch = postText.match(
    /(?:hiring|looking for|seeking|open role[s]? for|need)\s+(?:an?\s+)?([A-Z][a-zA-Z0-9/+\-.\s]{2,45}?)(?:\s+(?:at|in|for|who|with|to|!|\.|,|\n))/i
  );
  const jobTitle = roleMatch?.[1]?.trim() || 'Software Engineer';

  // Try to infer company from "at <Company>" if still empty
  if (!inferredCompany) {
    const companyMatch = postText.match(/\bat\s+([A-Z][a-zA-Z0-9&.\-\s]{1,30})(?:\s|[.,!\n]|$)/);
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
    extractedLinks: links,
    usedFallback: true,
  };
}

export async function parseHiringPost(params: {
  postText: string;
  authorName?: string;
  apiKey?: string;
}): Promise<ParsedHiringPost> {
  const { postText, authorName } = params;
  const { emails, links } = extractEmailsAndLinks(postText);
  const apiKey = params.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return heuristicParseHiringPost(postText, authorName);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Author Name (if provided): ${authorName || 'Unknown'}

RAW HIRING POST:
"""
${postText}
"""

Detected emails: ${emails.join(', ') || 'None'}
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
          'You extract structured job and contact info from informal LinkedIn/X hiring posts. Return JSON only. Never invent an email address that is not in the post.',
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
      jobTitle: parsed.jobTitle || 'Software Engineer',
      companyName: parsed.companyName || '',
      recipientName: parsed.recipientName || authorName?.trim() || '',
      recipientEmail: parsed.recipientEmail || emails[0] || '',
      recommendedMode: validMode,
      connectionContext:
        parsed.connectionContext || 'Saw your hiring post and wanted to reach out directly',
      jobDescription: parsed.jobDescription || postText.trim(),
      extractedEmails: emails,
      extractedLinks: links,
      usedFallback: false,
    };
  } catch (err) {
    console.error('Error parsing hiring post with Gemini, using heuristic fallback:', err);
    return heuristicParseHiringPost(postText, authorName);
  }
}
