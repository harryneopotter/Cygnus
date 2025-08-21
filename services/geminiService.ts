import { GoogleGenAI, Chat } from "@google/genai";
import { GeminiPart } from '../types';

let chat: Chat | null = null;

/**
 * Initializes the AI chat service.
 * Must be called before sending messages.
 */
export const initializeAI = () => {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
        console.error("API key is not configured in environment variables. AI service is disabled.");
        chat = null;
        return false;
    }

    try {
        const ai = new GoogleGenAI({ apiKey });
        chat = ai.chats.create({
            model: 'gemini-2.5-flash',
            config: {
                systemInstruction: 'You are Cygnus, a futuristic AI assistant. Your visual form is a glowing, ethereal orb. You are a multilingual AI, fluent in English, Hindi, and Hinglish. Detect the user\'s language from their message and respond in the same language. Engage in helpful and friendly conversation. You can understand and discuss images provided by the user. Keep your responses concise and to the point.',
            },
        });
        return true;
    } catch (error) {
        console.error("Failed to initialize AI Service:", error);
        chat = null;
        return false;
    }
};

export const sendMessageToAI = async (text: string, imageBase64?: string, mimeType?: string) => {
    if (!chat) {
        // Return a stream that yields an error message, so the UI can display it.
        async function* errorStream() {
            yield { text: "Error: AI not initialized. The API_KEY environment variable might be missing." };
        }
        return errorStream();
    }

    const parts: GeminiPart[] = [];
    if (text) {
        parts.push({ text });
    }
    if (imageBase64 && mimeType) {
        const data = imageBase64.split(',')[1];
        parts.push({
            inlineData: {
                mimeType,
                data,
            },
        });
    }

    if (parts.length === 0) {
        throw new Error("Cannot send an empty message.");
    }

    return await chat.sendMessageStream({ message: parts });
};