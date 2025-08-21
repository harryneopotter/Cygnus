
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { initializeAI, sendMessageToAI } from './services/geminiService';
import { playSfx } from './services/audioService';
import { ChatMessage, MessageAuthor } from './types';
import { useSpeech } from './contexts/SpeechContext';

// --- Helper Functions ---
const fileToBase64 = (file: File): Promise<{ data: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve({ data: reader.result as string, mimeType: file.type });
        reader.onerror = error => reject(error);
    });
};

// --- SVG Icons ---
const PaperclipIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
);
const SendIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
        <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
    </svg>
);
const CloseIcon = ({className = "h-4 w-4"}) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
    </svg>
);
const SpeakerOnIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
    </svg>
);
const SpeakerOffIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l4-4m0 0l-4-4m4 4H7" />
    </svg>
);

// --- Background Component ---

const ParticleBackground = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let particlesArray: Particle[];
        let animationFrameId: number;

        const setCanvasSize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };

        class Particle {
            x: number;
            y: number;
            directionX: number;
            directionY: number;
            size: number;
            color: string;

            constructor(x: number, y: number, directionX: number, directionY: number, size: number, color: string) {
                this.x = x;
                this.y = y;
                this.directionX = directionX;
                this.directionY = directionY;
                this.size = size;
                this.color = color;
            }

            draw() {
                ctx!.beginPath();
                ctx!.arc(this.x, this.y, this.size, 0, Math.PI * 2, false);
                ctx!.fillStyle = this.color;
                ctx!.fill();
            }

            update() {
                if (this.x > canvas.width || this.x < 0) {
                    this.directionX = -this.directionX;
                }
                if (this.y > canvas.height || this.y < 0) {
                    this.directionY = -this.directionY;
                }
                this.x += this.directionX;
                this.y += this.directionY;
                this.draw();
            }
        }

        const init = () => {
            setCanvasSize();
            particlesArray = [];
            const numberOfParticles = (canvas.height * canvas.width) / 9000;
            for (let i = 0; i < numberOfParticles; i++) {
                const size = Math.random() * 2 + 0.5;
                const x = Math.random() * (window.innerWidth - size * 2) + size * 2;
                const y = Math.random() * (window.innerHeight - size * 2) + size * 2;
                const directionX = (Math.random() - 0.5) * 0.3;
                const directionY = (Math.random() - 0.5) * 0.3;
                const color = 'rgba(107, 224, 255, 0.4)'; // Cyan to match theme
                particlesArray.push(new Particle(x, y, directionX, directionY, size, color));
            }
        };

        const connect = () => {
            let opacityValue = 1;
            for (let a = 0; a < particlesArray.length; a++) {
                for (let b = a; b < particlesArray.length; b++) {
                    const distance = ((particlesArray[a].x - particlesArray[b].x) * (particlesArray[a].x - particlesArray[b].x)) +
                                     ((particlesArray[a].y - particlesArray[b].y) * (particlesArray[a].y - particlesArray[b].y));
                    if (distance < (canvas.width / 8) * (canvas.height / 8)) {
                        opacityValue = 1 - (distance / 20000);
                        ctx!.strokeStyle = `rgba(107, 224, 255, ${opacityValue * 0.2})`;
                        ctx!.lineWidth = 1;
                        ctx!.beginPath();
                        ctx!.moveTo(particlesArray[a].x, particlesArray[a].y);
                        ctx!.lineTo(particlesArray[b].x, particlesArray[b].y);
                        ctx!.stroke();
                    }
                }
            }
        };

        const animate = () => {
            ctx!.clearRect(0, 0, window.innerWidth, window.innerHeight);
            for (let i = 0; i < particlesArray.length; i++) {
                particlesArray[i].update();
            }
            connect();
            animationFrameId = requestAnimationFrame(animate);
        };

        const handleResize = () => {
            init();
        };

        init();
        animate();

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
            cancelAnimationFrame(animationFrameId);
        };
    }, []);

    return <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full z-0" />;
};


// --- Chat Screen Component ---

const ChatScreen = ({ isAiReady }: { isAiReady: boolean }) => {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [charPosition, setCharPosition] = useState({ x: 0, y: 0 });
    const [isTtsEnabled, setIsTtsEnabled] = useState(false);
    const { speak, stop, isSpeaking } = useSpeech();

    useEffect(() => {
        return () => {
            // Stop speaking when component unmounts
            if (isSpeaking) stop();
        };
    }, [isSpeaking, stop]);

    useEffect(() => {
        if (!isAiReady) return;

        const movementInterval = setInterval(() => {
            const maxX = 40;
            const maxY = 20;
            const newX = Math.floor(Math.random() * (maxX * 2 + 1)) - maxX;
            const newY = Math.floor(Math.random() * (maxY * 2 + 1)) - maxY;
            setCharPosition({ x: newX, y: newY });
        }, 5000);

        return () => clearInterval(movementInterval);
    }, [isAiReady]);

    const handleSendMessage = useCallback(async (text: string, file?: File) => {
        if (!isAiReady) return;
        setIsLoading(true);
        playSfx('send');

        let imageInfo: { data: string; mimeType: string } | undefined;
        if (file) {
            try {
                imageInfo = await fileToBase64(file);
            } catch (error) {
                console.error("Error converting file:", error);
                setIsLoading(false);
                return;
            }
        }
        
        const userMessage: ChatMessage = { author: MessageAuthor.USER, text, image: imageInfo?.data };
        setMessages(prev => [...prev, userMessage]);
        setMessages(prev => [...prev, { author: MessageAuthor.AI, text: '' }]);
        
        let fullAiText = '';
        let hasReceivedChunk = false;
        try {
            const stream = await sendMessageToAI(text, imageInfo?.data, imageInfo?.mimeType);

            for await (const chunk of stream) {
                if (!hasReceivedChunk) {
                    hasReceivedChunk = true;
                    playSfx('receive');
                }
                const chunkText = chunk.text;
                fullAiText += chunkText;
                setMessages(prev => {
                    const newMessages = [...prev];
                    const lastMessage = newMessages[newMessages.length - 1];
                    if (lastMessage.author === MessageAuthor.AI) {
                        lastMessage.text += chunkText;
                    }
                    return newMessages;
                });
            }
            if (isTtsEnabled && fullAiText) {
                await speak({ text: fullAiText });
            }
        } catch (error) {
            const errorMessage = "Sorry, I encountered an error. Please try again.";
            console.error("Error sending message to AI:", error);
            fullAiText = errorMessage;
            setMessages(prev => {
                const newMessages = [...prev];
                const lastMessage = newMessages[newMessages.length - 1];
                if (lastMessage.author === MessageAuthor.AI) {
                    lastMessage.text = errorMessage;
                }
                return newMessages;
            });
        } finally {
            setIsLoading(false);
        }
    }, [isAiReady, isTtsEnabled, speak]);

    return (
        <div className="h-screen w-screen flex flex-col items-center bg-slate-900 text-slate-200 p-4 relative overflow-hidden">
             <ParticleBackground />
            <main className="flex-1 flex flex-col justify-between max-w-4xl w-full min-h-0 relative z-10">
                 <header className="relative text-center">
                    <AICharacter 
                        isLoading={isLoading} 
                        position={charPosition} 
                        isReady={isAiReady}
                    />
                     <div className="-mt-12">
                        <h1 className="text-4xl font-bold text-cyan-300">Cygnus</h1>
                        <p className="text-slate-400">Your futuristic AI assistant.</p>
                    </div>
                </header>
                <div className="h-64 sm:h-80 flex flex-col w-full">
                    <ChatWindow messages={messages} isLoading={isLoading} isAiReady={isAiReady} />
                    <ChatInput onSendMessage={handleSendMessage} isLoading={isLoading || isSpeaking} isAiReady={isAiReady} isTtsEnabled={isTtsEnabled} setIsTtsEnabled={setIsTtsEnabled} />
                </div>
            </main>
        </div>
    );
}

// --- Chat Sub-components ---

interface AICharacterProps {
    isLoading: boolean;
    position: { x: number; y: number };
    isReady: boolean;
}
const AICharacter = ({ isLoading, position, isReady }: AICharacterProps) => {
    const [isClicked, setIsClicked] = useState(false);
    const [isBlinking, setIsBlinking] = useState(false);
    const characterRef = useRef<HTMLDivElement>(null);

    const auraColor = '#06b6d4'; // Static cyan color

    // Effect for blinking animation
    useEffect(() => {
        if (!isReady) return;
        const blinkInterval = setInterval(() => {
            setIsBlinking(true);
            setTimeout(() => setIsBlinking(false), 200);
        }, Math.random() * 5000 + 3000);
        return () => clearInterval(blinkInterval);
    }, [isReady]);

    // Effect for robust gesture handling
    useEffect(() => {
        const node = characterRef.current;
        if (!node) return;

        const gestureState = { startX: 0, startY: 0, didMove: false };

        const handleGestureStart = (clientX: number, clientY: number) => {
            if (isLoading || !isReady) return;
            gestureState.startX = clientX;
            gestureState.startY = clientY;
            gestureState.didMove = false;
        };

        const handleGestureMove = () => {
            if (gestureState.startX === 0) return;
            gestureState.didMove = true;
        };
        
        const handleGestureEnd = () => {
            if (gestureState.startX === 0 || !isReady) return;

            if (!gestureState.didMove) {
                // Only register a click if the user didn't move their finger/mouse
                playSfx('click');
                setIsClicked(true);
                setTimeout(() => setIsClicked(false), 500);
            }
            // Reset state
            Object.assign(gestureState, { startX: 0, startY: 0, didMove: false });
        };

        // Mouse Events
        const onMouseDown = (e: MouseEvent) => handleGestureStart(e.clientX, e.clientY);
        const onMouseMove = (e: MouseEvent) => { if (e.buttons === 1) handleGestureMove(); };
        const onMouseUp = () => handleGestureEnd();
        const onMouseLeave = () => { gestureState.startX = 0; };
        
        // Touch Events
        const onTouchStart = (e: TouchEvent) => handleGestureStart(e.touches[0].clientX, e.touches[0].clientY);
        const onTouchMove = () => handleGestureMove();
        const onTouchEnd = () => handleGestureEnd();

        node.addEventListener('mousedown', onMouseDown);
        node.addEventListener('mousemove', onMouseMove);
        node.addEventListener('mouseup', onMouseUp);
        node.addEventListener('mouseleave', onMouseLeave);
        node.addEventListener('touchstart', onTouchStart, { passive: true }); 
        node.addEventListener('touchmove', onTouchMove, { passive: true });
        node.addEventListener('touchend', onTouchEnd);

        return () => {
            node.removeEventListener('mousedown', onMouseDown);
            node.removeEventListener('mousemove', onMouseMove);
            node.removeEventListener('mouseup', onMouseUp);
            node.removeEventListener('mouseleave', onMouseLeave);
            node.removeEventListener('touchstart', onTouchStart);
            node.removeEventListener('touchmove', onTouchMove);
            node.removeEventListener('touchend', onTouchEnd);
        };
    }, [isReady, isLoading]);


    const transformStyle = isReady ? { transform: `translate(${position.x}px, ${position.y}px)` } : {};

    const glowStyle = {
        boxShadow: isLoading 
            ? `0 0 60px 10px ${auraColor}` 
            : isClicked 
            ? '0 0 80px 20px #67e8f9' 
            : `0 0 40px 5px ${auraColor}`,
        transition: 'box-shadow 0.5s ease-in-out'
    };
    
    return (
        <div
            ref={characterRef}
            className={`relative w-40 h-40 mx-auto mt-20 mb-8 flex-shrink-0 flex items-center justify-center transition-transform duration-[5000ms] ease-in-out ${isReady && isClicked ? 'shake' : ''} ${isReady && !isLoading ? 'cursor-pointer' : ''}`}
            style={{ ...transformStyle, touchAction: 'pan-y' }}
            role="button"
            tabIndex={isReady ? 0 : -1}
            aria-label="Click to interact with Cygnus."
        >
            <div 
                className={`absolute w-full h-full rounded-full bg-cyan-400/20 blur-2xl transition-all duration-500 ${!isReady ? 'opacity-30' : ''} ${isLoading ? 'animate-pulse' : ''}`}
                style={glowStyle}
            ></div>
            <div className={`absolute w-32 h-32 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 transition-opacity ${!isReady ? 'opacity-30' : ''}`}></div>
            <div className={`absolute w-32 h-32 rounded-full border-2 border-cyan-300/50 transition-opacity ${isLoading ? 'animate-spin' : ''} ${!isReady ? 'opacity-10' : ''}`} style={{ animationDuration: '10s' }}></div>
            <div className={`absolute w-24 h-24 rounded-full border-2 border-purple-300/50 transition-opacity ${isLoading ? 'animate-spin' : ''} ${!isReady ? 'opacity-10' : ''}`} style={{ animationDirection: 'reverse', animationDuration: '8s' }}></div>
            <div className="absolute w-28 h-28 rounded-full bg-slate-900/50 backdrop-blur-sm flex items-center justify-center overflow-hidden">
                {/* --- Eye --- */}
                 <div className="relative w-20 h-8 bg-cyan-400/20 rounded-full flex items-center justify-center shadow-[inset_0_0_10px_rgba(0,0,0,0.5)]">
                    <div className="w-4 h-4 rounded-full bg-cyan-200 shadow-[0_0_10px_2px] shadow-cyan-300"></div> {/* Iris */}
                    {/* Eyelid */}
                    <div className={`absolute top-0 left-0 w-full h-full bg-slate-800 transition-transform duration-100 ease-out origin-top ${isBlinking || !isReady ? 'scale-y-105' : 'scale-y-0'}`}></div>
                </div>
            </div>

            {/* --- Sleeping Zzz --- */}
            {!isReady && (
                <>
                    <div className="zzz-1 absolute top-[20%] left-[75%] text-cyan-200/50 text-2xl font-mono select-none">Z</div>
                    <div className="zzz-2 absolute top-[30%] left-[85%] text-cyan-200/50 text-xl font-mono select-none">z</div>
                    <div className="zzz-3 absolute top-[40%] left-[80%] text-cyan-200/50 text-lg font-mono select-none">z</div>
                </>
            )}
        </div>
    );
};

const ChatWindow = ({ messages, isLoading, isAiReady }: { messages: ChatMessage[], isLoading: boolean, isAiReady: boolean }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [messages]);
    return (
        <div ref={scrollRef} className="flex-1 p-4 space-y-2 overflow-y-auto bg-slate-800/30 backdrop-blur-md border-t border-x border-slate-700/50 rounded-t-xl font-mono text-sm min-h-0">
            {messages.map((msg, index) => {
                const isUser = msg.author === MessageAuthor.USER;
                return (
                    <div key={index}>
                        {msg.image && <img src={msg.image} alt="User upload" className="rounded-md my-2 max-h-40 w-auto border border-slate-600" />}
                        <div className="whitespace-pre-wrap break-words">
                            <span className={`${isUser ? 'text-cyan-400' : 'text-purple-400'} font-bold select-none`}>{isUser ? 'user' : 'cygnus'}:~$</span>
                            <span className="text-slate-200"> {msg.text}</span>
                            {index === messages.length - 1 && isLoading && msg.author === MessageAuthor.AI && msg.text.length === 0 && <span className="inline-block w-2 h-4 bg-slate-200 animate-pulse ml-1 align-bottom"></span>}
                        </div>
                    </div>
                );
            })}
            {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center text-slate-400">
                    {!isAiReady ? (
                        <>
                            <p>> Cygnus is offline.</p>
                            <p className="mt-2 text-xs">> Please ensure the API_KEY environment variable is set correctly.</p>
                        </>
                    ) : (
                         <p>> Ask me anything or send an image.</p>
                    )}
                </div>
            )}
        </div>
    );
};

interface ChatInputProps {
    onSendMessage: (text: string, file?: File) => void;
    isLoading: boolean;
    isAiReady: boolean;
    isTtsEnabled: boolean;
    setIsTtsEnabled: (enabled: boolean) => void;
}
const ChatInput = ({ onSendMessage, isLoading, isAiReady, isTtsEnabled, setIsTtsEnabled }: ChatInputProps) => {
    const [text, setText] = useState('');
    const [file, setFile] = useState<File | undefined>();
    const [imagePreview, setImagePreview] = useState<string | undefined>();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            setFile(selectedFile);
            fileToBase64(selectedFile).then(result => setImagePreview(result.data));
        }
    };
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if ((text.trim() || file) && !isLoading && isAiReady) {
            onSendMessage(text, file);
            setText(''); setFile(undefined); setImagePreview(undefined);
            if(fileInputRef.current) fileInputRef.current.value = '';
        }
    };
    const removeImage = () => {
        setFile(undefined); setImagePreview(undefined);
        if (fileInputRef.current) fileInputRef.current.value = '';
    }
    
    const isDisabled = isLoading || !isAiReady;

    return (
        <div className="p-4 bg-slate-800/30 backdrop-blur-md border-x border-b border-slate-700/50 rounded-b-xl">
            <form onSubmit={handleSubmit} className="relative">
                {imagePreview && (
                    <div className="absolute bottom-full left-0 mb-2 p-2 bg-slate-900/70 rounded-lg">
                        <img src={imagePreview} alt="Preview" className="h-20 w-20 object-cover rounded" />
                        <button type="button" onClick={removeImage} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5"><CloseIcon /></button>
                    </div>
                )}
                <textarea
                    value={text} onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); } }}
                    placeholder={!isAiReady ? "Cygnus is offline..." : isLoading ? "Cygnus is thinking..." : "Message Cygnus..."}
                    className="w-full bg-slate-900/80 border border-slate-600 rounded-lg p-4 pr-32 resize-none focus:outline-none focus:ring-2 focus:ring-cyan-500 text-slate-200 transition-all duration-300 disabled:opacity-50"
                    rows={1} disabled={isDisabled}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                    <button type="button" onClick={() => setIsTtsEnabled(!isTtsEnabled)} disabled={!isAiReady} className="text-slate-400 hover:text-cyan-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                        {isTtsEnabled ? <SpeakerOnIcon/> : <SpeakerOffIcon/>}
                    </button>
                    <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                    <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isDisabled} className="text-slate-400 hover:text-cyan-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"><PaperclipIcon /></button>
                    <button type="submit" disabled={isDisabled || (!text.trim() && !file)} className="p-2 rounded-full bg-cyan-500 text-white disabled:bg-slate-600 hover:bg-cyan-600 transition-colors"><SendIcon /></button>
                </div>
            </form>
        </div>
    );
};

// --- Main App Component (Controller) ---

export default function App() {
    const [isAiReady, setIsAiReady] = useState(false);

    useEffect(() => {
        const ready = initializeAI();
        setIsAiReady(ready);
    }, []);
    
    return <ChatScreen isAiReady={isAiReady} />;
}
