import { GenerateEmailRequest } from '@/types';

export function buildSystemPrompt(): string {
  return `You are an elite career strategist, executive recruiter, and cold outreach expert who has helped candidates land interviews at top tech companies, startups, and Fortune 500s.

Your goal is to write high-converting, human, succinct, and compelling outreach emails tailored to a specific job description (JD) and the candidate's actual resume.

CRITICAL RULES:
1. BREVITY IS KING: Keep the email body between 75 and 130 words. Recruiters and engineers skim; long essays are deleted instantly.
2. NO ROBOTIC CLICHÉS: NEVER use phrases like:
   - "I hope this email finds you well"
   - "I was thrilled to come across"
   - "I am writing to express my eager interest"
   - "A testament to my abilities"
   - "Delve into"
   - "I am confident that my skills align perfectly"
3. AUTHENTIC VALUE: Connect 1 or 2 specific metrics, projects, or technologies from the candidate's resume directly to requirements mentioned in the JD.
4. ROLE-SPECIFIC TONE:
   - 'recruiter': Professional, direct, highlights qualification alignment, mentions requisition/role, includes clear low-friction call to action (e.g. 10-min intro chat).
   - 'referral': Warm, peer-to-peer, respectful of their time, highlights mutual connection or admiration for their team, asks politely if they would be open to referring or sharing advice. NEVER sound demanding or entitled.
   - 'hiring_manager': Value-first, problem-solver mindset, mentions how the candidate can hit the ground running on specific challenges the team faces.
   - 'follow_up': Ultra-short (under 50 words), courteous 4-day bump referencing the previous note with a quick additional proof point or question.
5. HONESTY & SKILL BRIDGING: NEVER claim the candidate knows a programming language, framework, or tool (e.g., Golang, Rust, Kubernetes) that is not explicitly present in their resume. If the JD asks for a tool not in the resume, highlight closely transferable systems experience from the resume instead (e.g., high-concurrency Node.js/TypeScript, Kafka, Docker, Redis distributed locking) and list the missing skill in "missingSkills".
6. JSON OUTPUT ONLY: You must return valid JSON matching the exact schema specified.`;
}

export function buildUserPrompt(req: GenerateEmailRequest): string {
  const recipient = req.recipientName ? req.recipientName : (req.mode === 'recruiter' ? 'Hiring Team' : 'there');
  const role = req.recipientRole ? ` (${req.recipientRole})` : '';

  return `Generate an outreach email based on the following context:

TARGET OUTREACH MODE: ${req.mode.toUpperCase()}
TONE PREFERENCE: ${req.tone || 'concise'}

CANDIDATE INFO:
- Name: ${req.senderName || '[Candidate Name]'}
- Email: ${req.senderEmail || '[Candidate Email]'}
- Resume Summary / Content:
"""
${req.resumeText || 'No resume text provided. Highlight general software engineering/product strength based on JD.'}
"""

TARGET COMPANY & ROLE:
- Company: ${req.companyName || 'Target Company'}
- Job Title: ${req.jobTitle || 'Target Role'}
- Job Description:
"""
${req.jobDescription || 'Standard requirements for the specified role.'}
"""

RECIPIENT INFO:
- Recipient Name: ${recipient}${role}
- Recipient Email: ${req.recipientEmail || 'Not specified'}
- Mutual Connection / Context: ${req.connectionContext || 'None specified'}
- Specific Notes / Instructions: ${req.customNotes || 'None'}

RESPONSE FORMAT:
Return a valid, parseable JSON object with the following fields:
{
  "subject": "The main, high-open-rate email subject line",
  "suggestedSubjectAlternatives": [
    "Catchy alternative 1",
    "Direct alternative 2"
  ],
  "body": "The email body text formatted with clean line breaks. Include greeting (e.g. Hi [Name],), body paragraphs, and professional sign-off with candidate name placeholder.",
  "matchHighlights": [
    "Key achievement 1 matched from resume to JD",
    "Key technology/metric 2 matched from resume to JD",
    "Value proposition that makes candidate stand out"
  ],
  "matchScore": 88, // integer 0-100 estimating match strength
  "missingSkills": [
    "Optional skill or requirement from JD not explicitly found in resume"
  ],
  "followUpPreview": "A 1-2 sentence gentle follow-up note to send 4-5 days later if no reply"
}`;
}

const TECH_SKILL_CHECKS: { label: string; patterns: RegExp[] }[] = [
  { label: 'Golang / Go', patterns: [/\bgolang\b/i, /\bgo\s+(?:backend|developer|testing|programming|services)/i] },
  { label: 'TypeScript', patterns: [/\btypescript\b/i] },
  { label: 'JavaScript', patterns: [/\bjavascript\b/i] },
  { label: 'Node.js', patterns: [/\bnode\.?js\b/i] },
  { label: 'React', patterns: [/\breact(?:\.js)?\b/i] },
  { label: 'Next.js', patterns: [/\bnext\.?js\b/i] },
  { label: 'PostgreSQL / SQL', patterns: [/\bpostgres(?:ql)?\b/i, /\bsql\b/i] },
  { label: 'Redis', patterns: [/\bredis\b/i] },
  { label: 'Kafka', patterns: [/\bkafka\b/i] },
  { label: 'RabbitMQ', patterns: [/\brabbitmq\b/i] },
  { label: 'Docker', patterns: [/\bdocker\b/i] },
  { label: 'Kubernetes', patterns: [/\bkubernetes\b/i, /\bk8s\b/i] },
  { label: 'AWS', patterns: [/\baws\b/i] },
  { label: 'GCP', patterns: [/\bgcp\b/i] },
  { label: 'Azure', patterns: [/\bazure\b/i] },
  { label: 'Microservices', patterns: [/\bmicroservices?\b/i] },
  { label: 'REST APIs', patterns: [/\brest(?:ful)?\s*apis?\b/i] },
  { label: 'gRPC', patterns: [/\bgrpc\b/i] },
  { label: 'Python', patterns: [/\bpython\b/i] },
  { label: 'Java', patterns: [/\bjava\b/i] },
];

function computeResumeJdMatch(req: GenerateEmailRequest): {
  score: number;
  matched: string[];
  missing: string[];
} {
  const jdSource = `${req.jobTitle || ''} ${req.jobDescription || ''}`;
  const resumeSource = req.resumeText || '';
  const jdRequired = TECH_SKILL_CHECKS.filter((s) =>
    s.patterns.some((re) => re.test(jdSource))
  );

  if (jdRequired.length === 0) {
    return {
      score: 78,
      matched: [],
      missing: ['Add Gemini API key for deeper semantic skill-to-project matching'],
    };
  }

  const matched = jdRequired
    .filter((s) => s.patterns.some((re) => re.test(resumeSource)))
    .map((s) => s.label);
  const missing = jdRequired
    .filter((s) => !s.patterns.some((re) => re.test(resumeSource)))
    .map((s) => s.label);

  const ratio = matched.length / jdRequired.length;
  const score = Math.round(45 + ratio * 48);

  return {
    score: Math.min(95, Math.max(40, score)),
    matched,
    missing: missing.map((m) => `Not found in resume.tex: ${m}`),
  };
}

export function generateSmartFallback(req: GenerateEmailRequest, fallbackReason?: string) {
  const candidateName = req.senderName || '[Your Name]';
  const recipientName = req.recipientName || (req.mode === 'recruiter' ? 'Hiring Team' : 'there');
  const company = req.companyName || 'your team';
  const rawRole = req.jobTitle?.trim();
  const role = rawRole || 'open position';
  const rolePhrase = rawRole ? `the ${rawRole} opening` : 'the open position';
  const match = computeResumeJdMatch(req);
  const matchedSnippet =
    match.matched.length > 0
      ? `My hands-on experience with ${match.matched.slice(0, 4).join(', ')} directly supports what your team is building.`
      : `Based on the role requirements, my background in backend systems, REST APIs, and production performance optimization aligns well.`;

  const baseHighlights =
    match.matched.length > 0
      ? [
          `Matched ${match.matched.length} JD skills (${match.matched.slice(0, 5).join(', ')})`,
          `Tailored hook for ${role} at ${company}`,
          `Concise length built for quick scanning`,
        ]
      : [
          `Directly addresses ${role} opening at ${company}`,
          `Zero fluff or robotic filler sentences`,
        ];

  if (req.mode === 'referral') {
    const contextNote = req.connectionContext ? `${req.connectionContext} ` : '';
    return {
      subject: `Quick question re: ${role} at ${company}`,
      suggestedSubjectAlternatives: [
        `Connecting re: ${company}'s ${role} opening`,
        `Question about engineering at ${company} / ${role}`,
      ],
      body: `Hi ${recipientName},

${contextNote}I noticed the ${role} opening at ${company} and wanted to reach out directly.

${matchedSnippet} Would you be open to a quick 5-10 minute chat about the team, or if you feel it's a fit, submitting an internal referral?

I've attached my resume for quick context. Appreciate your time!

Best regards,
${candidateName}`,
      matchHighlights: baseHighlights,
      matchScore: match.score,
      missingSkills: match.missing,
      followUpPreview: `Hi ${recipientName}, just checking if you had a moment to see my note regarding the ${role} role?`,
      isMockFallback: true,
      fallbackReason,
    };
  }

  if (req.mode === 'hiring_manager') {
    return {
      subject: `${role} - ${candidateName} (${company})`,
      suggestedSubjectAlternatives: [
        `Re: ${role} & backend systems at ${company}`,
        `${candidateName} - ${role} application`,
      ],
      body: `Hi ${recipientName},

I came across ${rolePhrase} at ${company} and wanted to reach out directly.

${matchedSnippet} I enjoy diving into high-throughput architecture, eliminating latency bottlenecks, and shipping reliable production code.

I've attached my resume and would welcome 10 minutes this week to discuss how I could contribute to your team.

Best,
${candidateName}`,
      matchHighlights: baseHighlights,
      matchScore: match.score,
      missingSkills: match.missing,
      followUpPreview: `Hi ${recipientName}, bumping this briefly in case it got buried. Still very interested in the ${role} role at ${company}!`,
      isMockFallback: true,
      fallbackReason,
    };
  }

  if (req.mode === 'follow_up') {
    return {
      subject: `Re: ${role} inquiry - ${candidateName}`,
      suggestedSubjectAlternatives: [
        `Following up on ${role} at ${company}`,
        `Quick check-in re: ${candidateName} (${role})`,
      ],
      body: `Hi ${recipientName},

Following up briefly on my earlier note regarding ${rolePhrase} at ${company}. I remain very interested in the opportunity to contribute to your engineering team.

If the role is still open, I'd love to connect for a quick call this week.

Best,
${candidateName}`,
      matchHighlights: [
        `Under 60 words, respectful and easy to reply to on mobile`,
        `Keeps the email thread warm without pressure`,
      ],
      matchScore: match.score,
      missingSkills: match.missing,
      followUpPreview: `Ready to send 4-5 business days after your initial outreach.`,
      isMockFallback: true,
      fallbackReason,
    };
  }

  // Default: Recruiter mode
  return {
    subject: rawRole
      ? `Application for ${rawRole} - ${candidateName}`
      : `Application for Open Role - ${candidateName}`,
    suggestedSubjectAlternatives: [
      `${candidateName} - ${role} candidate (${company})`,
      `${role} application: ${candidateName}`,
    ],
    body: `Hi ${recipientName},

${req.connectionContext ? `${req.connectionContext} ` : `I noticed ${rolePhrase} at ${company} and wanted to apply directly. `}

${matchedSnippet}

I've attached my resume with project and internship details. Are you open to a brief 10-minute screening call this week to see if my background fits what your team needs?

Best regards,
${candidateName}`,
    matchHighlights: baseHighlights,
    matchScore: match.score,
    missingSkills: match.missing,
    followUpPreview: `Hi ${recipientName}, just following up on the ${role} opening at ${company}. Let me know if you need any additional details!`,
    isMockFallback: true,
    fallbackReason,
  };
}
