
import React, { createContext, useState, useCallback, useRef, useContext, useEffect } from 'react';

// --- Language Detection & Native TTS Fallback Logic ---

const detectLanguage = (text: string): 'hi-IN' | 'en-IN' => {
    // Basic check for Devanagari script characters (U+0900 to U+097F).
    const hindiRegex = /[\u0900-\u097F]/;
    if (hindiRegex.test(text)) {
        return 'hi-IN';
    }
    return 'en-IN'; // Default to Indian English
};

const getNativeVoices = (lang: string): Promise<SpeechSynthesisVoice[]> => {
    return new Promise((resolve) => {
        let voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
            resolve(voices.filter(v => v.lang.startsWith(lang.split('-')[0]))); // Match 'hi' or 'en'
            return;
        }
        window.speechSynthesis.onvoiceschanged = () => {
            voices = window.speechSynthesis.getVoices();
            resolve(voices.filter(v => v.lang.startsWith(lang.split('-')[0])));
        };
    });
};

const playWithNativeTTS = async (text: string) => {
    if (!text || typeof window === 'undefined' || !window.speechSynthesis) {
        return;
    }
    if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
    }

    const lang = detectLanguage(text);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang; // Set the language on the utterance

    const voices = await getNativeVoices(lang);
    const defaultVoice =
        // Prioritize a specific high-quality voice if available
        voices.find(v => v.name === (lang === 'hi-IN' ? 'Google हिन्दी' : 'Google US English')) ||
        // Otherwise, find a local service voice for the language
        voices.find(v => v.lang.startsWith(lang.split('-')[0]) && v.localService) ||
        // Or any voice for the language
        voices.find(v => v.lang.startsWith(lang.split('-')[0])) ||
        // Fallback to the browser's default voice
        voices.find(v => v.default) ||
        // Absolute fallback to the first available voice
        voices[0];

    if (defaultVoice) {
        utterance.voice = defaultVoice;
    }
    utterance.pitch = 1.0;
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
};


// --- Context Definition ---
interface SpeechContextType {
    isSpeaking: boolean;
    speak: (params: { text: string }) => Promise<void>;
    stop: () => void;
    isSupported: boolean;
}

const SpeechContext = createContext<SpeechContextType | undefined>(undefined);

// --- ElevenLabs Configuration ---
const ELEVENLABS_VOICE_ID = 'YOq2y2Up4RgXP2HyXjE5';
const ELEVENLABS_API_URL = `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;

// --- Provider Component ---
export const SpeechProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [isSpeaking, setIsSpeaking] = useState(false);
    const audioContextRef = useRef<AudioContext | null>(null);
    const sourceRef = useRef<AudioBufferSourceNode | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        if (!audioContextRef.current) {
            try {
                audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            } catch (e) {
                console.error("Web Audio API is not supported in this browser.", e);
            }
        }
        return () => {
            audioContextRef.current?.close().catch(e => console.error("Error closing AudioContext", e));
        };
    }, []);
    
    const stop = useCallback(() => {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;

        if (sourceRef.current) {
            try {
                sourceRef.current.stop();
            } catch(e) { /* ignore error on already stopped source */ }
            sourceRef.current = null;
        }
        
        if (typeof window !== 'undefined' && window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }

        setIsSpeaking(false);
    }, []);

    const speak = useCallback(async ({ text }: { text: string }) => {
        if (!text.trim()) return;
        
        stop();
        setIsSpeaking(true);
        
        const currentApiKey = ELEVENLABS_API_KEY;

        const fallbackToNative = (reason: string) => {
            console.log(`%c[Speech] ${reason} Falling back to native browser TTS.`, 'color: orange;');
            playWithNativeTTS(text);
            // A bit of a hack to track when native speech ends, as onend is not always reliable.
            const checkSpeaking = setInterval(() => {
                 if (!window.speechSynthesis.speaking) {
                     setIsSpeaking(false);
                     clearInterval(checkSpeaking);
                 }
             }, 250);
        };

        if (currentApiKey && audioContextRef.current) {
            console.log(`%c[Speech] ElevenLabs API Key found. Attempting to use ElevenLabs API.`, 'color: lightgreen;');
            
            const audioContext = audioContextRef.current;
            abortControllerRef.current = new AbortController();
            
            try {
                const response = await fetch(ELEVENLABS_API_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'xi-api-key': currentApiKey,
                    },
                    body: JSON.stringify({
                        text,
                        model_id: 'eleven_multilingual_v2',
                        voice_settings: {
                            stability: 0.71,
                            similarity_boost: 0.64,
                            style: 0.36,
                            use_speaker_boost: true
                        }
                    }),
                    signal: abortControllerRef.current.signal,
                });

                if (!response.ok) {
                    const errorBody = await response.text();
                    throw new Error(`ElevenLabs API request failed with status ${response.status}: ${errorBody}`);
                }
                
                const arrayBuffer = await response.arrayBuffer();
                if (arrayBuffer.byteLength < 1000) { // Very small files are likely errors
                    throw new Error("Received an empty or invalid audio file from ElevenLabs.");
                }

                await audioContext.decodeAudioData(arrayBuffer, 
                    (buffer) => {
                        console.log('%c[Speech] Successfully decoded ElevenLabs audio.', 'color: lightgreen;');
                        if (audioContext.state === 'suspended') {
                            audioContext.resume();
                        }
                        const source = audioContext.createBufferSource();
                        source.buffer = buffer;
                        source.connect(audioContext.destination);
                        source.start(0);
                        sourceRef.current = source;
                        source.onended = () => {
                            setIsSpeaking(false);
                            sourceRef.current = null;
                        };
                    },
                    (decodeError) => {
                        console.error("Error decoding audio data:", decodeError);
                        fallbackToNative("Could not decode ElevenLabs audio.");
                    }
                );
            } catch (error) {
                if ((error as Error).name !== 'AbortError') {
                    console.error("Error fetching from ElevenLabs:", error);
                    fallbackToNative(`API call to ElevenLabs failed.`);
                } else {
                    setIsSpeaking(false);
                }
            }
        } else {
            fallbackToNative("ElevenLabs API Key not found.");
        }
    }, [stop]);
    
    const isSupported = (typeof window !== 'undefined' && !!window.speechSynthesis);

    return (
        <SpeechContext.Provider value={{ isSpeaking, speak, stop, isSupported }}>
            {children}
        </SpeechContext.Provider>
    );
};

// --- Hook ---
export const useSpeech = () => {
    const context = useContext(SpeechContext);
    if (context === undefined) {
        throw new Error('useSpeech must be used within a SpeechProvider');
    }
    return context;
};
