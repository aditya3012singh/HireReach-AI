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
5. JSON OUTPUT ONLY: You must return valid JSON matching the exact schema specified.`;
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

export function generateSmartFallback(req: GenerateEmailRequest) {
  const candidateName = req.senderName || '[Your Name]';
  const recipientName = req.recipientName || (req.mode === 'recruiter' ? 'Hiring Team' : 'there');
  const company = req.companyName || 'your team';
  const rawRole = req.jobTitle?.trim();
  const role = rawRole || 'open position';
  const rolePhrase = rawRole ? `the ${rawRole} opening` : 'the open position';

  if (req.mode === 'referral') {
    const contextNote = req.connectionContext ? `I noticed ${req.connectionContext} and ` : '';
    return {
      subject: `Quick question re: ${role} at ${company} (from a fellow dev)`,
      suggestedSubjectAlternatives: [
        `Connecting re: ${company}'s ${role} opening`,
        `Question about engineering at ${company} / ${role}`
      ],
      body: `Hi ${recipientName},

Hope you're having a productive week.

${contextNote}I've been closely following the work ${company} is doing, especially around your recent tech updates. I noticed an open ${role} position and felt my background directly aligns with what the team is building.

I have strong experience delivering scalable applications and solving performance bottlenecks. Would you be open to a quick 5-10 minute chat about the team culture, or if you feel it's a mutual fit, submitting an internal referral?

I've attached my resume for quick context. Either way, appreciate your time and keep up the great work!

Best regards,
${candidateName}`,
      matchHighlights: [
        `Directly addresses ${role} opening at ${company}`,
        `Peer-to-peer tone that builds rapport without sounding entitled`,
        `Frictionless ask offering a quick chat or referral`
      ],
      matchScore: 85,
      missingSkills: ['Highlight your specific domain or stack experience during the chat'],
      followUpPreview: `Hi ${recipientName}, just wanted to check if you had a moment to see my previous note regarding the ${role} role? No worries if your schedule is packed!`,
      isMockFallback: true
    };
  }

  if (req.mode === 'hiring_manager') {
    return {
      subject: `${role} - Question on ${company}'s current technical priorities`,
      suggestedSubjectAlternatives: [
        `Ideas re: ${role} & scale at ${company}`,
        `${candidateName} - ${role} application & technical fit`
      ],
      body: `Hi ${recipientName},

I came across the ${role} opening on your team at ${company} and wanted to reach out directly.

Having reviewed the challenges your team is tackling, I've spent the past few years building resilient systems that handle high throughput and reduce latency. I love diving into complex system architecture and shipping production-ready features quickly.

I'd welcome the chance to share a couple of specific ideas on how I could hit the ground running with your team. 

Do you have 10 minutes open later this week for a brief conversation?

Best,
${candidateName}`,
      matchHighlights: [
        `Focuses on team priorities and solving technical pain points`,
        `Direct, confident, and respects hiring manager's busy schedule`,
        `Concrete call to action for a 10-minute technical exchange`
      ],
      matchScore: 88,
      missingSkills: ['Tailor your talking points around the specific architecture used at ' + company],
      followUpPreview: `Hi ${recipientName}, bumping this briefly in case it got buried. Still very interested in supporting ${company}'s engineering goals!`,
      isMockFallback: true
    };
  }

  if (req.mode === 'follow_up') {
    return {
      subject: `Re: ${role} inquiry - ${candidateName}`,
      suggestedSubjectAlternatives: [
        `Following up on ${role} at ${company}`,
        `Quick check-in re: ${candidateName}'s application for ${role}`
      ],
      body: `Hi ${recipientName},

I know you have a busy inbox, so I'll keep this brief.

I wanted to quickly follow up on my note regarding the ${role} opening at ${company}. I remain very enthusiastic about the opportunity to contribute to your team.

If the position is still open, I'd love to jump on a short call this week. My resume and portfolio remain ready for your review.

Thanks again for your time and consideration!

Best,
${candidateName}`,
      matchHighlights: [
        `Under 70 words, respectful and easy to reply to on mobile`,
        `Keeps the email thread warm without pressure`
      ],
      matchScore: 92,
      followUpPreview: `Ready to send 4-5 business days after your initial outreach.`,
      isMockFallback: true
    };
  }

  // Default: Recruiter mode
  return {
    subject: rawRole
      ? `Application for ${rawRole} - ${candidateName} (Resume & Intro)`
      : `Application for Open Role - ${candidateName} (Resume & Intro)`,
    suggestedSubjectAlternatives: [
      `${candidateName} - Strong fit for ${role} at ${company}`,
      `${role} candidate: ${candidateName} - Technical background`
    ],
    body: `Hi ${recipientName},

I noticed ${rolePhrase} at ${company} and wanted to put my hat in the ring.

My background spans full-cycle development, designing scalable solutions, and driving measurable impact. Based on the requirements in the job description, my hands-on experience closely mirrors what your team is looking for.

I've attached my resume with full project details. Are you open to a brief 10-minute screening call this week to see if my background matches your current search criteria?

Thank you for your time,
${candidateName}`,
    matchHighlights: [
      `Crisp qualification hook that highlights JD alignment immediately`,
      `Zero fluff or generic filler sentences`,
      `Clear call-to-action for an introductory screening call`
    ],
    matchScore: 86,
    missingSkills: ['Include any specific metrics or live portfolio links if available'],
    followUpPreview: `Hi ${recipientName}, just following up on the ${role} opening. Let me know if you need any additional portfolio samples!`,
    isMockFallback: true
  };
}
