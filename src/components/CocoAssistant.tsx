import { useState, useRef, useEffect, type FormEvent } from 'react';
import { X, Send, RotateCcw } from 'lucide-react';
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
  '¿Qué restaurantes están abiertos hoy?',
  'Busco un servicio con cita previa',
  '¿Qué lugares históricos conocer en Cisneros?',
  '¿Cómo pido un domicilio en el Carriel?',
];

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'model',
  mood: 'amable',
  text: '¡Hola! Soy Cocoliso, tu guía en ATENNTO. Pregúntame qué comer, qué servicios con cita hay disponibles o cómo pedir en Cisneros.',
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
  const inFlightRef = useRef<boolean>(false);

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
    if (!trimmed || isLoading || inFlightRef.current) return;

    inFlightRef.current = true;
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
            'No fue posible obtener respuesta de Cocoliso. Verifica que el servidor esté activo.',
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
          : 'Ocurrió un inconveniente al consultar a Cocoliso.';
      setError(msg);
    } finally {
      inFlightRef.current = false;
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
        <div className="hidden lg:flex fixed bottom-6 right-6 z-40 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Abrir chat con Cocoliso, tu guía en ATENNTO"
            title="Pregúntale a Cocoliso · Tu guía en ATENNTO"
            className="group relative inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#6B1724] hover:bg-[#58121D] text-white shadow-xl border-2 border-white transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1724]"
          >
            <span className="w-11 h-11 rounded-full overflow-hidden bg-[#F8F9FA]">
              <ResilientImage
                src={COCO_AVATARS.amable.src}
                alt={COCO_AVATARS.amable.alt}
                className="w-full h-full object-cover object-top"
                fallbackLabel="Cocoliso"
              />
            </span>
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#059669] ring-2 ring-white"
            />
          </button>
          <button
            type="button"
            onClick={() => setFabMinimized(true)}
            aria-label="Ocultar botón flotante de Cocoliso"
            title="Ocultar acceso flotante de Cocoliso"
            className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/95 hover:bg-rose-50 text-slate-500 hover:text-[#6B1724] border border-slate-200 shadow-sm transition-colors shrink-0"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {isOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px]"
          onClick={() => onOpenChange(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="coco-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-6 sm:right-6 z-[60] w-auto sm:w-[420px] max-h-[82dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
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
                    Cocoliso, tu guía
                  </h3>
                  <p className="text-xs text-rose-100 break-words leading-snug">
                    Tu guía en ATENNTO
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reiniciar conversación"
                  aria-label="Reiniciar conversación con Cocoliso"
                  className="p-2 rounded-lg text-rose-100 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Cerrar chat de Cocoliso"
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
                    Cocoliso está consultando el directorio en vivo de ATENNTO...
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
                        disabled={isLoading}
                        onClick={() => void sendMessage(prompt)}
                        className="text-left text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1B4332] text-[#1D3557] transition-colors disabled:opacity-50"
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
                placeholder="Pregúntale a Cocoliso por comercios, citas o envíos..."
                aria-label="Escribe tu pregunta para Cocoliso"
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
