import dns from 'dns/promises';
import { EmailCandidate, FindEmailResponse } from '@/types';

function normalizeDomain(companyName: string, explicitDomain?: string): string {
  if (explicitDomain?.trim()) {
    return explicitDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
  }

  const cleaned = companyName
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|corp|corporation|technologies|tech|labs|hq|ai|io)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();

  return cleaned ? `${cleaned}.com` : '';
}

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s-]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  return {
    first: parts[0] || '',
    last: parts.length > 1 ? parts[parts.length - 1] : '',
  };
}

export async function findRecruiterEmails(params: {
  recipientName?: string;
  companyName?: string;
  companyDomain?: string;
  hunterApiKey?: string;
}): Promise<FindEmailResponse> {
  const domain = normalizeDomain(params.companyName || '', params.companyDomain);
  if (!domain) {
    throw new Error('Please provide a Company Name or Domain (e.g. stripe.com).');
  }

  let mxRecords: string[] = [];
  let mxValid = false;
  try {
    const records = await dns.resolveMx(domain);
    mxRecords = records
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange)
      .slice(0, 3);
    mxValid = mxRecords.length > 0;
  } catch {
    mxValid = false;
  }

  const candidates: EmailCandidate[] = [];
  const hunterKey = params.hunterApiKey?.trim() || process.env.HUNTER_API_KEY?.trim();
  const { first, last } = splitName(params.recipientName || '');

  // 1. Optional Hunter.io lookup if user configured HUNTER_API_KEY
  if (hunterKey) {
    try {
      if (first && last) {
        const url = `https://api.hunter.io/v2/email-finder?domain=${encodeURIComponent(
          domain
        )}&first_name=${encodeURIComponent(first)}&last_name=${encodeURIComponent(
          last
        )}&api_key=${encodeURIComponent(hunterKey)}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          if (json?.data?.email) {
            candidates.push({
              email: json.data.email,
              label: `Verified match (${json.data.score || 90}% score)`,
              confidence: 'high',
              source: 'Hunter.io',
            });
          }
        }
      } else {
        const url = `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(
          domain
        )}&department=hr&limit=5&api_key=${encodeURIComponent(hunterKey)}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          const emails = json?.data?.emails || [];
          for (const item of emails) {
            candidates.push({
              email: item.value,
              label: `${item.first_name || ''} ${item.last_name || ''} (${item.position || 'HR/Talent'})`.trim(),
              confidence: item.confidence >= 80 ? 'high' : 'medium',
              source: 'Hunter.io',
            });
          }
        }
      }
    } catch (err) {
      console.error('Hunter.io lookup failed:', err);
    }
  }

  // 2. Smart corporate email permutations if a contact name was provided
  if (first && last) {
    const patterns: { email: string; label: string }[] = [
      { email: `${first}.${last}@${domain}`, label: 'Most common corporate format (first.last)' },
      { email: `${first}@${domain}`, label: 'Startup / flat org format (first)' },
      { email: `${first[0]}${last}@${domain}`, label: 'Compact format (flast)' },
      { email: `${first}${last}@${domain}`, label: 'Joined format (firstlast)' },
      { email: `${first}_${last}@${domain}`, label: 'Underscore format (first_last)' },
    ];
    for (const p of patterns) {
      if (!candidates.some((c) => c.email === p.email)) {
        candidates.push({
          email: p.email,
          label: p.label,
          confidence: 'pattern',
          source: mxValid ? 'Pattern + MX Verified Domain' : 'Pattern Guess',
        });
      }
    }
  } else if (first) {
    candidates.push({
      email: `${first}@${domain}`,
      label: 'First name format',
      confidence: 'pattern',
      source: mxValid ? 'Pattern + MX Verified Domain' : 'Pattern Guess',
    });
  }

  // 3. Always include standard recruiting / talent inboxes as fallback
  const teamInboxes = [
    { email: `recruiting@${domain}`, label: 'Recruiting Team Inbox' },
    { email: `talent@${domain}`, label: 'Talent Acquisition Inbox' },
    { email: `careers@${domain}`, label: 'Careers Inbox' },
    { email: `jobs@${domain}`, label: 'Jobs Inbox' },
  ];
  for (const inbox of teamInboxes) {
    if (!candidates.some((c) => c.email === inbox.email)) {
      candidates.push({
        email: inbox.email,
        label: inbox.label,
        confidence: 'pattern',
        source: mxValid ? 'MX Verified Domain' : 'Common Inbox',
      });
    }
  }

  const note = hunterKey
    ? `Queried Hunter.io and verified MX records for ${domain}.`
    : mxValid
      ? `${domain} has active mail servers (${mxRecords[0]}). Enter a recruiter's name for personalized formats, or add HUNTER_API_KEY in .env.local for verified lookups.`
      : `Could not verify MX records for ${domain}. Double-check the company domain (e.g. use .io, .ai, or .in if applicable).`;

  return {
    domain,
    mxValid,
    mxRecords,
    candidates,
    note,
  };
}
