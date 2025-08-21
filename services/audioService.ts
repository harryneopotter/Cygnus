// A small library to handle sound effects using the Web Audio API for better reliability.

// --- Web Audio API Setup ---
let audioContext: AudioContext | null = null;
const sfxBuffers: { [key: string]: AudioBuffer } = {};
let isLoading = false;
let loadPromise: Promise<void> | null = null;

// --- Sound Effects Data ---
const sfxData = {
    click: "data:audio/wav;base64,UklGRlYAAABXQVZFZm10IBAAAAABAAEAESsAAIIsAQACABAAZGF0YQIAAADb/28A4v/1ANoA8/+rAN//nQD0AJsA6gCQAGsAUwA=",
    send: "data:audio/wav;base64,UklGRkIAAABXQVZFZm10IBAAAAABAAIARKwAABCxAgAEABAAZGF0YUwBAACg/zL/1v/e/5D/mv+y/8P/zv/Q/8v/yf/G/8T/v/+1/6P/kv94/2D/UP9F/z3/M/8r/yP/HP8c/xr/G/8a/xv/G/8d/x7/IP8l/yn/MP84/z//RP9L/1T/Xv9l/3T/fv+K/5b/ov+z/7//x//N/9H/0f/Q/9D/0P/P/87/zf/L/8j/xf/C/73/tf+m/5T/hv9//3P/Zf9X/0v/Q/85/zL/KQ==",
    receive: "data:audio/wav;base64,UklGRlIAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YUgAAAD//wD/APgA8gDmAOMAzwDGAKwAoABlAFUAQAAzACgAHgAVAA0ABgABAAAAAAABAAUADAAUABwAIwAsADMAQQBUAGgAogCvAMsA4gD3AP8A/wD/AP8="
};

// --- Helper Functions ---
const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
    const binaryString = window.atob(base64.split(',')[1]);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
};

// --- Core Audio Logic ---

/**
 * Initializes the audio context and decodes all SFX data into AudioBuffers.
 * This function is idempotent.
 */
const initializeAudio = (): Promise<void> => {
    if (loadPromise) {
        return loadPromise;
    }

    const doLoad = async () => {
        // Create AudioContext if it doesn't exist
        if (!audioContext) {
            try {
                audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
            } catch (e) {
                console.error("Web Audio API is not supported in this browser.", e);
                return; // Exit if context can't be created
            }
        }
        
        // Decode all SFX that haven't been decoded yet
        const decodePromises: Promise<void>[] = [];
        for (const key in sfxData) {
            if (!sfxBuffers[key]) {
                const sfxKey = key as keyof typeof sfxData;
                const p = (async () => {
                    try {
                        const arrayBuffer = base64ToArrayBuffer(sfxData[sfxKey]);
                        sfxBuffers[sfxKey] = await audioContext!.decodeAudioData(arrayBuffer);
                    } catch (e) {
                        console.error(`Failed to decode SFX: ${sfxKey}`, e);
                    }
                })();
                decodePromises.push(p);
            }
        }
        await Promise.all(decodePromises);
    };

    isLoading = true;
    loadPromise = doLoad().finally(() => {
        isLoading = false;
    });

    return loadPromise;
};

/**
 * Plays a sound effect.
 * It will initialize and resume the AudioContext on the first call made from a user gesture.
 * @param type The type of sound effect to play ('click', 'send', 'receive').
 */
export const playSfx = async (type: keyof typeof sfxData) => {
    if (isLoading) {
        await loadPromise;
    } else if (!loadPromise) {
        await initializeAudio();
    }

    if (!audioContext) {
        return; // Audio is not supported or failed to initialize.
    }

    // Resume the context if it's suspended (required by browser autoplay policies)
    if (audioContext.state === 'suspended') {
        await audioContext.resume();
    }

    const buffer = sfxBuffers[type];
    if (buffer) {
        try {
            const source = audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(audioContext.destination);
            source.start(0);
        } catch (e) {
            console.error("SFX play failed:", e);
        }
    } else {
        console.warn(`SFX buffer for "${type}" not found.`);
    }
};

// Eagerly start the loading process. The context will remain suspended
// until the first playSfx call from a user gesture.
initializeAudio();