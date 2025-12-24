
import { Shot } from "../types";

const baseUrl = 'https://ai.t8star.cn';

async function callGemini(model: string, apiKey: string, payload: any) {
  const response = await fetch(`${baseUrl}/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini API Error: ${err}`);
  }

  return await response.json();
}

export async function generateScript(input: string, apiKey: string): Promise<{ script: Shot[]; characterDesc: string }> {
  const payload = {
    contents: [{
      parts: [{
        text: `Transform this idea into a professional cinematic storyboard script. 
        Limit to exactly 9 shots. Ensure narrative coherence and cinematic quality. 
        IMPORTANT: Provide the "description" field in Chinese (for the director to read) 
        and the "visualPrompt" field in English (optimized for video AI generation).
        Idea: ${input}`
      }]
    }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          characterDesc: { type: "STRING", description: 'Detailed character description in Chinese' },
          shots: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                id: { type: "INTEGER" },
                description: { type: "STRING", description: 'Chinese description' },
                visualPrompt: { type: "STRING", description: 'Detailed English prompt for video generation' },
                duration: { type: "STRING" }
              },
              required: ['id', 'description', 'visualPrompt', 'duration']
            }
          }
        },
        required: ['characterDesc', 'shots']
      }
    }
  };

  const data = await callGemini('gemini-3-pro-preview', apiKey, payload);
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsedData = JSON.parse(text.trim());
  
  return {
    script: parsedData.shots,
    characterDesc: parsedData.characterDesc
  };
}

export async function generateCharacterImages(desc: string, apiKey: string): Promise<{ portrait: string; sheet: string }> {
  const portraitPayload = {
    contents: [{
      parts: [{ text: `Close-up cinematic character portrait based on: ${desc}. High detail, movie lighting, 8k.` }]
    }]
  };

  const sheetPayload = {
    contents: [{
      parts: [{ text: `Professional character design sheet showing multiple angles for: ${desc}. Concept art style.` }]
    }]
  };

  const [portraitData, sheetData] = await Promise.all([
    callGemini('gemini-2.5-flash-image', apiKey, portraitPayload),
    callGemini('gemini-2.5-flash-image', apiKey, sheetPayload)
  ]);

  let portrait = '';
  let sheet = '';

  const portraitPart = portraitData.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData);
  if (portraitPart) {
    portrait = `data:image/png;base64,${portraitPart.inlineData.data}`;
  }

  const sheetPart = sheetData.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData);
  if (sheetPart) {
    sheet = `data:image/png;base64,${sheetPart.inlineData.data}`;
  }

  return { portrait, sheet };
}
