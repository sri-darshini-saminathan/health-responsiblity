import { GoogleGenAI, Type } from '@google/genai';
import type { ExtractedExerciseItem, ExtractedMedicineItem } from '../src/types/rehab.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface DocumentExtractionResult {
  patientNameInDoc: string;
  documentDateInDoc: string;
  doctorInstructions: string;
  exercises: ExtractedExerciseItem[];
  medicines: ExtractedMedicineItem[];
  precautions: string;
  restrictions: string;
  followUpInstructions: string;
  uncertainFields: string[];
  rawOcrText: string;
  safetyNote: string;
  aiModel: string;
}

export async function extractMedicalDocumentWithGemini(params: {
  fileBuffer?: Buffer;
  mimeType: string;
  textContent?: string;
  fileName: string;
}): Promise<DocumentExtractionResult> {
  const ai = getGeminiClient();

  const systemInstruction = [
    'You are a strict clinical document OCR and structured extraction assistant for REHABMATE.',
    'CRITICAL SAFETY RULES:',
    '1. Extract ONLY information that is explicitly written or visibly legible in the provided document.',
    '2. NEVER diagnose the patient or speculate about conditions not stated.',
    '3. NEVER invent prescriptions, medicine names, dosages, or timings.',
    '4. NEVER invent exercise names, repetitions, durations, or frequencies.',
    '5. NEVER assume missing information. If a field is absent, return "Not specified in document". If text is blurry, ambiguous, or incomplete, mark that field as "Doctor Verification Required" and list the field name in uncertainFields.',
    '6. Set uncertain: true on any exercise or medicine item whose repetitions, dosage, or instructions are unclear or incomplete.',
    '7. For mappedExerciseType, map to "finger_open_close", "finger_spread_close", "thumb_fingertip_touch", or "individual_finger_bend" ONLY if clearly matching; otherwise use "other".',
    '8. Always output a clean transcription of the document text in rawOcrText.',
  ].join('\n');

  const promptText = `Analyze the uploaded medical document ("${params.fileName}") and extract all explicitly stated rehabilitation, exercise, medication, precaution, restriction, and follow-up details strictly according to the safety rules.`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (params.fileBuffer && (params.mimeType.startsWith('image/') || params.mimeType === 'application/pdf')) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.fileBuffer.toString('base64'),
      },
    });
  }

  if (params.textContent && params.textContent.trim().length > 0) {
    parts.push({
      text: `Document Text Content:\n${params.textContent}`,
    });
  }

  parts.push({ text: promptText });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          patientNameInDoc: { type: Type.STRING },
          documentDateInDoc: { type: Type.STRING },
          doctorInstructions: { type: Type.STRING },
          exercises: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                repetitions: { type: Type.STRING },
                duration: { type: Type.STRING },
                frequency: { type: Type.STRING },
                uncertain: { type: Type.BOOLEAN },
                mappedExerciseType: { type: Type.STRING },
              },
              required: ['name', 'repetitions', 'duration', 'frequency', 'uncertain'],
            },
          },
          medicines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                dosage: { type: Type.STRING },
                timing: { type: Type.STRING },
                frequency: { type: Type.STRING },
                uncertain: { type: Type.BOOLEAN },
              },
              required: ['name', 'dosage', 'timing', 'frequency', 'uncertain'],
            },
          },
          precautions: { type: Type.STRING },
          restrictions: { type: Type.STRING },
          followUpInstructions: { type: Type.STRING },
          uncertainFields: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          rawOcrText: { type: Type.STRING },
        },
        required: [
          'patientNameInDoc',
          'documentDateInDoc',
          'doctorInstructions',
          'exercises',
          'medicines',
          'precautions',
          'restrictions',
          'followUpInstructions',
          'uncertainFields',
          'rawOcrText',
        ],
      },
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as Omit<DocumentExtractionResult, 'safetyNote' | 'aiModel'>;

  return {
    patientNameInDoc: parsed.patientNameInDoc || 'Doctor Verification Required',
    documentDateInDoc: parsed.documentDateInDoc || 'Doctor Verification Required',
    doctorInstructions: parsed.doctorInstructions || 'Doctor Verification Required',
    exercises: Array.isArray(parsed.exercises) ? parsed.exercises : [],
    medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
    precautions: parsed.precautions || 'Not specified in document',
    restrictions: parsed.restrictions || 'Not specified in document',
    followUpInstructions: parsed.followUpInstructions || 'Not specified in document',
    uncertainFields: Array.isArray(parsed.uncertainFields) ? parsed.uncertainFields : [],
    rawOcrText: parsed.rawOcrText || params.textContent || '',
    safetyNote:
      'AI extraction is strictly informational and reflects only visible text in the uploaded file. All instructions remain inactive until verified and approved by an authorized doctor or physiotherapist.',
    aiModel: 'gemini-4-hydrogen',
  };
}

export async function simplifyVerifiedInstructionWithGemini(params: {
  title: string;
  verifiedInstruction: string;
  precautions: string;
}): Promise<{ english: string; tamil: string; disclaimer: string }> {
  const ai = getGeminiClient();

  const systemInstruction = [
    'You simplify ONLY doctor-verified rehabilitation instructions into clear, gentle, everyday language in both English and Tamil.',
    'Do NOT add new exercises, change repetition counts, recommend medications, or diagnose any condition.',
    'Keep explanations faithful to the verified text, warm, and easy to follow at home.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Exercise Title: ${params.title}\nVerified Clinician Instruction: ${params.verifiedInstruction}\nVerified Precautions: ${params.precautions}\n\nProvide a simple, clear explanation in English and in Tamil.`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          english: { type: Type.STRING, description: 'Simple everyday English explanation of the verified instruction only.' },
          tamil: { type: Type.STRING, description: 'Simple everyday Tamil explanation (in Tamil script) of the verified instruction only.' },
        },
        required: ['english', 'tamil'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as { english?: string; tamil?: string };

  return {
    english: parsed.english || params.verifiedInstruction,
    tamil: parsed.tamil || 'மருத்துவர் அங்கீகரித்த வழிமுறைகளை மட்டுமே பின்பற்றவும்.',
    disclaimer:
      'This simplified explanation is generated solely to help you understand your doctor-verified instructions. It is not a replacement for professional medical advice.',
  };
}
