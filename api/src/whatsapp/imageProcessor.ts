import OpenAI from 'openai';
import { config } from './config.js';
import { getAllProducts } from './productCatalog.js';

const openai = new OpenAI({
    apiKey: config.openai.apiKey,
});

/**
 * Processes an image message to extract a list of products and their quantities.
 * Can handle handwritten lists, product photos, etc.
 * @param {Buffer} imageBuffer - The image data
 * @returns {Promise<Array<{product: string, quantity: number}>>} 
 */
export async function processImageMessage(imageBuffer: Buffer) {
    try {
        const products = await getAllProducts();
        if (products.length === 0) return [];

        const productNames = products.map(p => p.name).join(', ');

        const base64Image = imageBuffer.toString('base64');

        const response = await openai.chat.completions.create({
            model: "gpt-4o",
            messages: [
                {
                    role: "system",
                    content: `You are a shopping list parser for a grocery store.
          Extract products and their quantities from the image.
          The image might be a handwritten list, a printed receipt, or photos of products.
          
          Our Catalog: [${productNames}]
          
          Instructions:
          1. Identify EVERY single product/item listed or shown in the image.
          2. For each item, match it to the closest product name in "Our Catalog" ONLY if it is an obvious match.
          3. If an item is NOT in our catalog, or if you are unsure, you MUST still return it using the exact name written in the image.
          4. DO NOT ignore any written text that looks like a product name.
          5. Extract the quantity (default to 1 if not specified).
          6. Return ONLY a JSON array of objects like: [{"product": "Sun Flower Oil", "quantity": 1}, ...]
          7. If no items are found, return [].
          8. Return ONLY the JSON, no Markdown formatting or extra text.`
                },
                {
                    role: "user",
                    content: [
                        {
                            type: "image_url",
                            image_url: {
                                url: `data:image/jpeg;base64,${base64Image}`,
                            },
                        },
                    ],
                },
            ],
            max_tokens: 500,
        });

        const content = response?.choices[0]?.message?.content?.trim() || '[]';
        console.log('OpenAI Vision Response:', content);

        // More robust JSON extraction (handles markdown blocks anywhere in text)
        let jsonStr = content;
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
            jsonStr = jsonMatch[1];
        } else if (content.startsWith('{') || content.startsWith('[')) {
            // It might be raw JSON already
            jsonStr = content;
        }

        try {
            const extractedItems = JSON.parse(jsonStr);
            if (Array.isArray(extractedItems)) {
                console.log(`Successfully extracted ${extractedItems.length} items from image.`);
                return extractedItems;
            }
        } catch (e: any) {
            console.error('Failed to parse vision JSON. Raw content:', content);
            console.error('Parsing error:', e.message);
        }

        return [];
    } catch (error: any) {
        console.error('Error in processImageMessage:', error.message);
        if (error.response) {
            console.error('OpenAI API Error Details:', error.response.data);
        }
        return [];
    }
}
