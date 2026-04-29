import OpenAI from 'openai';
import { config } from './config.js';
import { downloadMedia } from './whatsappClient.js';
import fs from 'fs';
import path from 'path';
import { findProductMatches, parseMultipleItems } from '../utils/whatsapp/textParser.js';
import { getAllProducts } from './productCatalog.js';

const openai = new OpenAI({
    apiKey: config.openai.apiKey,
});

export type VoiceResult =
    | { type: 'SUCCESS'; transcription: string; items: { product: any; quantity: number }[] }
    | { type: 'SUGGESTIONS'; transcription: string; suggestions: any[]; original: string }
    | { type: 'FALLBACK'; message: string; transcription?: string }
    | { type: 'ERROR'; message: string };

export async function processVoiceMessage(mediaId: string): Promise<VoiceResult> {
    const tempDir = './tmp'; // Ensure this exists or use os.tmpdir()
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    const audioPath = path.join(tempDir, `audio_${Date.now()}.ogg`);

    try {
        console.log(`Starting voice processing for media ID: ${mediaId}`);
        const audioBuffer = await downloadMedia(mediaId);

        if (!audioBuffer || audioBuffer.length === 0) {
            console.error('Failed to download media or buffer is empty');
            return { type: 'ERROR', message: 'Failed to download voice message' };
        }

        fs.writeFileSync(audioPath, audioBuffer);
        console.log(`Audio saved to temp file: ${audioPath} (${audioBuffer.length} bytes)`);

        console.log('Sending audio to Whisper API...');
        const transcription = await transcribeAudio(audioPath);
        console.log('Transcription result:', transcription);

        if (!transcription || transcription.trim().length < 2) {
            console.warn('Transcription is too short or empty');
            return {
                type: 'FALLBACK',
                message: "Sorry, I couldn't clearly understand the voice request. Please type the product name."
            };
        }

        const items = parseMultipleItems(transcription);
        console.log(`Parsed ${items.length} potential items from transcription`);
        const products = await getAllProducts();
        // ...
        // (rest of the logic remains same, just adding logs)
        const matchedItems: { product: any; quantity: number }[] = [];
        const suggestions: any[] = [];
        let firstUnknown: string = '';

        for (const item of items) {
            const matches = findProductMatches(item.product, products, 60);
            if (matches.length > 0) {
                const bestScore = matches[0].score;
                // If multiple matches have the same high score, it's ambiguous
                const topMatches = matches.filter(m => m.score === bestScore);
                
                if (topMatches.length > 1 && bestScore >= 80) {
                    suggestions.push(...topMatches.map(m => m.product));
                    if (!firstUnknown) firstUnknown = item.product;
                } else if (bestScore >= 90) {
                    matchedItems.push({ product: matches[0].product, quantity: item.quantity });
                } else {
                    suggestions.push(...matches.slice(0, 3).map(m => m.product));
                    if (!firstUnknown) firstUnknown = item.product;
                }
            } else {
                if (!firstUnknown) firstUnknown = item.product;
            }
        }

        if (matchedItems.length > 0 && suggestions.length === 0) {
            console.log(`Successfully matched ${matchedItems.length} products.`);
            return { type: 'SUCCESS', transcription, items: matchedItems };
        }

        if (suggestions.length > 0) {
            console.log(`Found ${suggestions.length} suggestions for unknown products.`);
            const uniqueSuggestions = Array.from(new Map(suggestions.map(p => [p.id, p])).values());
            return {
                type: 'SUGGESTIONS',
                transcription,
                suggestions: uniqueSuggestions,
                original: firstUnknown
            };
        }

        return {
            type: 'FALLBACK',
            transcription,
            message: "I couldn't identify the products you mentioned. Please try typing the product name."
        };

    } catch (error: any) {
        console.error('Error processing voice message:', error.message);
        if (error.response) {
            console.error('OpenAI API Error Details:', error.response.data);
        }
        return { type: 'ERROR', message: error.message };
    } finally {
        try {
            if (fs.existsSync(audioPath)) {
                fs.unlinkSync(audioPath);
                console.log(`Temporary audio file deleted: ${audioPath}`);
            }
        } catch (cleanupError: any) {
            console.error('Failed to cleanup temp audio file:', cleanupError.message);
        }
    }
}

async function transcribeAudio(audioPath: string) {
    try {
        const transcription = await openai.audio.transcriptions.create({
            file: fs.createReadStream(audioPath),
            model: 'whisper-1',
            language: 'en',
        });

        return transcription.text;
    } catch (error: any) {
        // Detailed logging for Whisper errors
        console.error('Whisper API Error:', error.message);
        throw error;
    }
}
