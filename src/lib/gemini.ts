import { GenerateEmailRequest, GenerateEmailResponse } from '@/types';
import { generateGeminiJsonText } from './gemini-client';
import { buildSystemPrompt, buildUserPrompt, generateSmartFallback } from './prompts';

export async function generateOutreachEmail(req: GenerateEmailRequest): Promise<GenerateEmailResponse> {
  const apiKey = req.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();

  // If no API key is provided, return our smart fallback template with clear reason
  if (!apiKey) {
    return generateSmartFallback(
      req,
      'No GEMINI_API_KEY configured — add a key in Settings or .env.local for live AI writing.'
    );
  }

  try {
    const systemPrompt = buildSystemPrompt();
    const userPrompt = buildUserPrompt(req);

    const { text: responseText } = await generateGeminiJsonText({
      apiKey,
      contents: userPrompt,
      systemInstruction: systemPrompt,
      temperature: 0.6,
    });

    if (!responseText) {
      return generateSmartFallback(req, 'Gemini returned an empty response.');
    }

    const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson) as Partial<GenerateEmailResponse>;

    return {
      subject: parsed.subject || `Application for ${req.jobTitle} at ${req.companyName}`,
      suggestedSubjectAlternatives: parsed.suggestedSubjectAlternatives || [],
      body: parsed.body || '',
      matchHighlights: parsed.matchHighlights || ['Directly targeted to job requirements', 'Showcases proven experience'],
      matchScore: typeof parsed.matchScore === 'number' ? Math.min(100, Math.max(10, parsed.matchScore)) : 88,
      missingSkills: parsed.missingSkills || [],
      followUpPreview: parsed.followUpPreview || '',
      whatsappPitch:
        parsed.whatsappPitch ||
        `Hi${req.recipientName ? ` ${req.recipientName}` : ''}, I'm ${req.senderName || 'Aditya Singh'} — saw ${req.companyName || 'your'}'s ${req.jobTitle || 'SDE Intern'} opening. Sharing my resume PDF here—would love to connect!`,
      linkedinNote: (
        parsed.linkedinNote ||
        `Hi${req.recipientName ? ` ${req.recipientName}` : ''}, saw ${req.companyName || 'your'}'s ${req.jobTitle || 'SDE Intern'} post—would love to connect regarding an SDE Intern role!`
      ).slice(0, 295),
      isMockFallback: false,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown Gemini API error';
    console.error('Error generating email with Gemini API:', err);
    return generateSmartFallback(req, `Gemini API error (${msg.slice(0, 100)}).`);
  }
}
