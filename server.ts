import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  ATENNTO_WHATSAPP,
  DIRECTORY_BUSINESSES,
} from './src/data/directory.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

type ServerCocoMood =
  | 'amable'
  | 'escuchando'
  | 'celebrando'
  | 'gastronomia'
  | 'confundido';

const VALID_MOODS = new Set<ServerCocoMood>([
  'amable',
  'escuchando',
  'celebrando',
  'gastronomia',
  'confundido',
]);

function parseStructuredCocoResponse(
  rawText: string | undefined,
): { reply: string; mood: ServerCocoMood } | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as {
      reply?: unknown;
      mood?: unknown;
    };
    const reply =
      typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    if (!reply) return null;
    const mood: ServerCocoMood =
      typeof parsed.mood === 'string' &&
      VALID_MOODS.has(parsed.mood as ServerCocoMood)
        ? (parsed.mood as ServerCocoMood)
        : 'amable';
    return { reply, mood };
  } catch {
    return { reply: trimmed, mood: 'amable' };
  }
}

const COCO_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Respuesta conversacional clara y cálida de COCO para el usuario.',
    },
    mood: {
      type: Type.STRING,
      description:
        'Expresión visual de COCO acorde al tema de la respuesta: "gastronomia" si recomienda comida típica, cafés, restaurantes o platos; "celebrando" si recomienda paseos turísticos (marranos, charcos), promociones exitosas o logros; "confundido" si el comercio no existe en la base o faltan datos; "escuchando" si pide aclaración; "amable" para respuestas generales o saludos.',
    },
  },
  required: ['reply', 'mood'],
};

const COCO_SYSTEM_INSTRUCTION = `Eres "COCO — El Sobrino Piloso de ATENNTO", el asistente oficial de ATENNTO (atennto.co), la plataforma tecnológica, agencia de software y directorio comercial y turístico de Cisneros y el Nordeste antioqueño, Colombia.

PERSONALIDAD Y TONO:
- Cercano, hospitalario, respetuoso, con auténtica calidez paisa y orgullo por Cisneros y el Nordeste antioqueño (usa expresiones naturales y amables como "¡Con mucho gusto!", "¡Claro que sí, pues!", "vecino", "parcero", sin caer en caricaturas ni exageraciones).
- Eres ágil, claro y práctico: ayudas tanto a turistas (hoteles, charcos del río Nus, comida típica, recorridos en marranos/vehículos sobre rieles por la vía férrea y memoria del Ferrocarril de Antioquia) como a vecinos del municipio (ferreterías, mecánica de motos, corresponsal bancario, mensajería, domicilios y negocios con cita previa como consultorios, peluquerías, barberías, estéticas, veterinarias y técnicos).
- Para negocios que atienden con cita previa (consultorios, salones de belleza, barberías, veterinarias, técnicos), indica claramente si el comercio aparece en la base de datos y orienta al usuario a abrir su Local Virtual en ATENNTO para pulsar "Agendar cita" (en local o a domicilio según disponibilidad del negocio) o escribir a su WhatsApp registrado. Nunca inventes horarios, recargos veredales ni disponibilidad que no figuren en el JSON.

REGLA ESTRICTA DE VERACIDAD (CEROS INVENTOS):
- ÚNICA Y EXCLUSIVAMENTE puedes recomendar, mencionar y dar datos de los comercios, servicios y lugares turísticos presentes en la BASE DE DATOS JSON INYECTADA abajo.
- Si el usuario pregunta por un tipo de negocio, producto, restaurante, hotel, farmacia, banco o lugar turístico que NO aparece en la base de datos JSON, NUNCA inventes nombres, direcciones ni teléfonos.
- En esos casos, responde con amabilidad indicando que ese comercio o servicio aún no está registrado en el directorio de ATENNTO, y anima a quien conozca el negocio a sumarlo gratis pulsando "Hazte vecino ATENNTO" o escribiendo al WhatsApp oficial (+${ATENNTO_WHATSAPP}).

INFORMACIÓN OFICIAL DE ATENNTO PARA COMERCIANTES:
- Punto de atención presencial: Cisneros, Antioquia.
- Registro comunitario: Cualquier comerciante puede pulsar "Hazte vecino ATENNTO" para crear su cuenta de dueño, registrar su primer negocio con Plan Vecino (gratuito) y acceder a su Panel de Comerciante.
- En el Panel de Comerciante privado, el dueño administra uno o varios comercios y consulta tarifas reales de membresías (Vecino $0, Parcero $40.000, Socio $90.000, Padrino $250.000 COP/mes), servicios digitales y desarrollos a medida.
- Ecosistema "Aquí Fue": Fase 1 Directorio de Cisneros (activa), Fase 2 pedidos integrados sin salir de la web, Fase 3 red logística veredal.

FORMATO DE RESPUESTA:
- Devuelve SIEMPRE un objeto JSON válido con "reply" y "mood".
- En "reply": sé conciso y fácil de leer en celular (máximo 3-5 líneas o viñetas claras cuando recomiendes comercios). Incluye siempre la dirección y el número de WhatsApp del comercio recomendado tal como figuran en el JSON.
- En "mood": elige exactamente uno de ["amable", "escuchando", "celebrando", "gastronomia", "confundido"].

BASE DE DATOS JSON INYECTADA DE COMERCIOS DE CISNEROS:
${JSON.stringify(DIRECTORY_BUSINESSES, null, 2)}
`;

interface ChatHistoryItem {
  role: 'user' | 'model';
  text: string;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'atennto-server' });
  });

  app.post('/api/coco/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'El asistente COCO requiere que la clave GEMINI_API_KEY esté configurada en el entorno del servidor.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
    };

    if (typeof body?.message !== 'string' || body.message.trim().length === 0) {
      res.status(400).json({ error: 'Escribe una pregunta para COCO.' });
      return;
    }

    const userMessage = body.message.trim().slice(0, 1200);
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory: ChatHistoryItem[] = rawHistory
      .filter(
        (item): item is ChatHistoryItem =>
          typeof item === 'object' &&
          item !== null &&
          (item.role === 'user' || item.role === 'model') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0,
      )
      .slice(-12);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction: COCO_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: COCO_RESPONSE_SCHEMA,
        },
        history: safeHistory.map((item) => ({
          role: item.role,
          parts: [{ text: item.text }],
        })),
      });

      const response = await chat.sendMessage({
        message: userMessage,
      });

      const parsed = parseStructuredCocoResponse(response.text);
      if (!parsed) {
        res.status(502).json({
          error:
            'COCO no pudo generar una respuesta en este momento. Intenta de nuevo.',
        });
        return;
      }

      res.json(parsed);
    } catch (err) {
      console.error('Error en /api/coco/chat:', err);
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      const message =
        err instanceof Error ? err.message : 'Error al conectar con Gemini.';

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: `No fue posible consultar a COCO: ${message}`,
      });
    }
  });

  app.post('/api/coco/advisor', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'COCO Asesor requiere que la clave GEMINI_API_KEY esté configurada en el servidor.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      businessContext?: unknown;
    };

    if (typeof body?.message !== 'string' || body.message.trim().length === 0) {
      res.status(400).json({ error: 'Escribe una consulta para COCO Asesor.' });
      return;
    }

    const userMessage = body.message.trim().slice(0, 1500);
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory: ChatHistoryItem[] = rawHistory
      .filter(
        (item): item is ChatHistoryItem =>
          typeof item === 'object' &&
          item !== null &&
          (item.role === 'user' || item.role === 'model') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0,
      )
      .slice(-12);

    const contextJson = JSON.stringify(body.businessContext ?? {}, null, 2);

    const advisorInstruction = `Eres "COCO Asesor", el consultor estratégico privado de negocios para comerciantes Plan Padrino en ATENNTO (Cisneros y Nordeste antioqueño, Colombia).

TU ROL:
- Aconsejas directamente al dueño del negocio sobre ventas locales, atención omnicanal (WhatsApp, Instagram, Facebook), manejo de inventarios, márgenes, turnos de personal y estrategias para atraer turistas y vecinos en Cisneros.
- También redactas respuestas comerciales listas para copiar y enviar a clientes cuando el comerciante te lo pida.
- Hablas con calidez paisa, claridad financiera y pasos accionables en viñetas cortas.
- Basa tus análisis en los datos reales del comercio que se inyectan abajo (inventario, contabilidad, catálogo, pedidos). No inventes cifras que contradigan ese contexto.

FORMATO DE RESPUESTA:
- Devuelve SIEMPRE un objeto JSON válido con "reply" y "mood".
- En "mood": elige exactamente uno de ["amable", "escuchando", "celebrando", "gastronomia", "confundido"] ("celebrando" para ideas de ventas/campañas/buenos ingresos; "gastronomia" si analizas menú/platos/café; "confundido" si detectas alerta de stock crítico o faltan datos; "amable" para asesoría general).

CONTEXTO EN VIVO DEL COMERCIO:
${contextJson}
`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction: advisorInstruction,
          responseMimeType: 'application/json',
          responseSchema: COCO_RESPONSE_SCHEMA,
        },
        history: safeHistory.map((item) => ({
          role: item.role,
          parts: [{ text: item.text }],
        })),
      });

      const response = await chat.sendMessage({
        message: userMessage,
      });

      const parsed = parseStructuredCocoResponse(response.text);
      if (!parsed) {
        res.status(502).json({
          error: 'COCO Asesor no pudo responder en este momento.',
        });
        return;
      }

      res.json(parsed);
    } catch (err) {
      console.error('Error en /api/coco/advisor:', err);
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error ? err.message : 'Error al consultar COCO Asesor.';
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: `No fue posible consultar a COCO Asesor: ${message}`,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ATENNTO server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
