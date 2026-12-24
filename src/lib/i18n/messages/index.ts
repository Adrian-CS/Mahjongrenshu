import { core } from "./core";
import { lecciones } from "./lecciones";
import { partida } from "./partida";
import { practica } from "./practica";
import type { Messages } from "./types";

/** One file per area of the app; the same key must get the same translation everywhere (tested). */
export const AREAS: Record<string, Messages> = { core, practica, partida, lecciones };

export const MESSAGES: Messages = Object.assign({}, ...Object.values(AREAS)) as Messages;
