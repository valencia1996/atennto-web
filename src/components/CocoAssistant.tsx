import { useState, useRef, useEffect, type FormEvent } from 'react';
import { X, Send, RotateCcw, MessageSquare } from 'lucide-react';
import {
  COCO_AVATARS,
  COCO_CISNEROS_SCENE,
  normalizeCocoMood,
  type CocoMood,
} from '../data/cocoAvatars';
import { ResilientImage } from './ResilientImage';
import { apiAskCoco } from '../utils/apiClient';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  mood?: CocoMood;
}

interface CocoAssistantProps {
  isOpen: boolean;
  hideFloatingButton?: boolean;
  initialPrompt?: string;
  onOpenChange: (open: boolean) => void;
  onClearInitialPrompt: () => void;
}

const COCO_FAB_MINIMIZED_KEY = 'atennto_coco_fab_minimized_v1';

const STARTER_PROMPTS = [
  '¿Dónde comer comida típica cerca de la estación?',
  '¿Quién hace paseos en marranos sobre rieles?',
  '¿Qué peluquerías, consultorios o veterinarias atienden con cita?',
  '¿Qué charcos o planes naturales recomiendas?',
];

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'model',
  mood: 'amable',
  text: '¡Hola! Soy COCO. Pregúntame qué comer, dónde dormir o qué hacer hoy en Cisneros.',
};

export function CocoAssistant({
  isOpen,
  hideFloatingButton = false,
  initialPrompt,
  onOpenChange,
  onClearInitialPrompt,
}: CocoAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastReplyMood, setLastReplyMood] = useState<CocoMood>('amable');
  const [fabMinimized, setFabMinimized] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COCO_FAB_MINIMIZED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeMood: CocoMood = error
    ? 'confundido'
    : isLoading || (isInputFocused && input.trim().length > 0)
      ? 'escuchando'
      : lastReplyMood;

  const activeAvatar = COCO_AVATARS[activeMood];

  useEffect(() => {
    try {
      window.localStorage.setItem(
        COCO_FAB_MINIMIZED_KEY,
        fabMinimized ? '1' : '0',
      );
    } catch {
      // Ignore storage errors
    }
  }, [fabMinimized]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, isLoading]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onOpenChange]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await apiAskCoco(trimmed, historyPayload);

      if (!result.ok || !result.reply) {
        throw new Error(
          result.error ||
            'No fue posible obtener respuesta de COCO. Verifica que el servidor esté activo.',
        );
      }

      const resolvedMood = normalizeCocoMood(result.mood);
      setLastReplyMood(resolvedMood);
      setMessages((prev) => [
        ...prev,
        {
          id: `model-${Date.now()}`,
          role: 'model',
          text: result.reply as string,
          mood: resolvedMood,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Ocurrió un inconveniente al consultar a COCO.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialPrompt && initialPrompt.trim().length > 0) {
      const prompt = initialPrompt;
      onClearInitialPrompt();
      void sendMessage(prompt);
    }
  }, [isOpen, initialPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleReset = () => {
    setMessages([WELCOME_MESSAGE]);
    setError(null);
    setInput('');
    setLastReplyMood('amable');
  };

  const showFloatingButton = !isOpen && !hideFloatingButton && !fabMinimized;

  return (
    <>
      {showFloatingButton && (
        <div className="fixed bottom-4 right-3 sm:bottom-6 sm:right-6 z-20 flex items-center gap-1 max-w-[calc(100vw-1.5rem)]">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Abrir chat con COCO — El Sobrino Piloso de ATENNTO"
            className="inline-flex items-center gap-2.5 pl-2 pr-3.5 py-2 rounded-full bg-[#6B1724] hover:bg-[#58121D] text-white shadow-lg border border-white/20 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1724]"
          >
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border border-white/40 bg-[#F8F9FA] shrink-0">
              <ResilientImage
                src={COCO_AVATARS.amable.src}
                alt={COCO_AVATARS.amable.alt}
                className="w-full h-full object-cover object-top"
                fallbackLabel="COCO"
              />
            </span>
            <span className="text-left leading-tight">
              <span className="block font-display text-xs sm:text-sm font-bold whitespace-nowrap">
                COCO · Guía Local
              </span>
              <span className="hidden sm:block text-[11px] text-rose-100 whitespace-nowrap">
                El Sobrino Piloso de ATENNTO
              </span>
            </span>
            <MessageSquare
              className="w-4 h-4 text-rose-100 shrink-0 sm:hidden"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => setFabMinimized(true)}
            aria-label="Ocultar botón flotante de COCO"
            title="Minimizar botón flotante"
            className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/95 hover:bg-rose-50 text-[#6B1724] border border-slate-200 shadow-md transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]"
          onClick={() => onOpenChange(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="coco-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 w-auto sm:w-[420px] max-h-[82dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 bg-[#6B1724] text-white px-4 py-3.5 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border-2 border-white/50 bg-[#F8F9FA] shrink-0 transition-transform duration-200">
                  <ResilientImage
                    src={activeAvatar.src}
                    alt={activeAvatar.alt}
                    className="w-full h-full object-cover object-top"
                    fallbackLabel="COCO"
                  />
                </div>
                <div className="min-w-0">
                  <h3
                    id="coco-modal-title"
                    className="font-display text-sm font-bold break-words leading-snug"
                  >
                    COCO — El Sobrino Piloso
                  </h3>
                  <p className="text-xs text-rose-100 break-words leading-snug">
                    {activeAvatar.label} · Cisneros
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reiniciar conversación"
                  aria-label="Reiniciar conversación con COCO"
                  className="p-2 rounded-lg text-rose-100 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Cerrar chat de COCO"
                  className="p-2 rounded-lg text-rose-100 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5 bg-[#F8F9FA] min-h-[220px]"
            >
              {messages.length === 1 && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                    <ResilientImage
                      src={COCO_CISNEROS_SCENE.src}
                      alt={COCO_CISNEROS_SCENE.alt}
                      className="w-full h-full object-cover object-top"
                      fallbackLabel="COCO · Cisneros, Antioquia"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                  />
                  <div className="absolute bottom-0 inset-x-0 px-3.5 py-2.5 text-white">
                    <p className="text-[11px] font-semibold text-emerald-200">
                      Bienvenido a Cisneros, Nordeste Antioqueño
                    </p>
                    <p className="font-display text-xs font-bold leading-snug">
                      Desde el parque principal te guío por comercio, comida y turismo.
                    </p>
                  </div>
                </div>
              )}

              {messages.map((msg) => {
                const bubbleAvatar = COCO_AVATARS[msg.mood ?? 'amable'];
                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {msg.role === 'model' && (
                      <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200 bg-white shrink-0">
                        <ResilientImage
                          src={bubbleAvatar.src}
                          alt={bubbleAvatar.alt}
                          className="w-full h-full object-cover object-top"
                          fallbackLabel="COCO"
                        />
                      </div>
                    )}
                    <div
                      className={`max-w-[84%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line break-words ${
                        msg.role === 'user'
                          ? 'bg-[#1D3557] text-white'
                          : 'bg-white text-slate-800 border border-slate-200'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })}

              {isLoading && (
                <div className="flex items-center gap-2 justify-start">
                  <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-200 bg-white shrink-0">
                    <ResilientImage
                      src={COCO_AVATARS.escuchando.src}
                      alt={COCO_AVATARS.escuchando.alt}
                      className="w-full h-full object-cover object-top"
                      fallbackLabel="COCO"
                    />
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-500">
                    COCO está consultando el directorio en vivo de Cisneros...
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed break-words"
                >
                  {error}
                </div>
              )}

              {messages.length === 1 && !isLoading && (
                <div className="pt-1 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Preguntas rápidas
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="text-left text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1B4332] text-[#1D3557] transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleSubmit}
              className="shrink-0 p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onFocus={() => setIsInputFocused(true)}
                onBlur={() => setIsInputFocused(false)}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Pregúntale a COCO por comercios o turismo..."
                aria-label="Escribe tu pregunta para COCO"
                disabled={isLoading}
                className="flex-1 min-w-0 px-3.5 py-2.5 bg-[#F8F9FA] border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#6B1724] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isLoading || input.trim().length === 0}
                aria-label="Enviar mensaje"
                className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white disabled:opacity-40 transition-colors shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
