import OpenAI from 'openai';
import { env } from '../../config/env.js';

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export interface ExtractedCartItem {
  product_name: string | null;
  quantity: number;
  brand: string | null;
  size: string | null;
  color: string | null;
  variant: string | null;
  special_instructions: string | null;
}

/**
 * Parses a voice message transcript into structured cart items using OpenAI.
 * @param transcript The transcription text from Whisper
 * @returns Array of structured cart items
 */
export async function extractItemsFromTranscript(transcript: string): Promise<ExtractedCartItem[]> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are an AI agent for an e-commerce WhatsApp ordering system.
Your task is to convert a customer's voice transcript into structured cart items.

OBJECTIVES:
1. Understand the user's purchase intent.
2. Extract product details from the transcript.
3. Convert natural language ordering into structured data.

EXTRACTION FIELDS:
- product_name (Normalize to simple catalog-friendly names)
- quantity (Default to 1. Infer from phrases like "a", "one", "couple", "two", etc.)
- brand
- size
- color
- variant
- special_instructions

PROCESSING RULES:
- Correct speech-to-text mistakes when necessary (e.g., "sunflower oil" instead of "sun flwr oil").
- If multiple products are mentioned, return multiple items.
- If a field is not mentioned, return null.
- Do not invent products that aren't mentioned.
- Return ONLY a JSON object with a key "items" containing the array.

EXAMPLE:
Transcript: "I want to buy two large bottles of Coke and a pack of blue napkins. Please make sure the napkins are soft."
Response: {
  "items": [
    {
      "product_name": "Coke",
      "quantity": 2,
      "brand": null,
      "size": "large",
      "color": null,
      "variant": "bottles",
      "special_instructions": null
    },
    {
      "product_name": "napkins",
      "quantity": 1,
      "brand": null,
      "size": "pack",
      "color": "blue",
      "variant": null,
      "special_instructions": "make sure the napkins are soft"
    }
  ]
}`
        },
        {
          role: "user",
          content: transcript
        }
      ],
      temperature: 0,
      response_format: { type: "json_object" }
    });

    const content = response.choices[0].message.content || '{"items": []}';
    const parsed = JSON.parse(content);
    
    // Support both {"items": [...]} and [...] formats if GPT gets it slightly wrong
    const items = Array.isArray(parsed) ? parsed : (parsed.items || []);
    
    return items.map((item: any) => ({
      product_name: item.product_name || null,
      quantity: typeof item.quantity === 'number' ? item.quantity : (parseInt(item.quantity) || 1),
      brand: item.brand || null,
      size: item.size || null,
      color: item.color || null,
      variant: item.variant || null,
      special_instructions: item.special_instructions || null,
    }));
  } catch (error) {
    console.error('Error parsing transcript with OpenAI:', error);
    return [];
  }
}
