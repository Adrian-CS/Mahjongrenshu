import type { Shape } from "@/lib/mahjong";
import { msg } from "@/lib/i18n/core";

/** Spanish keys: show them with t(SHAPE_LABELS[shape]). */
export const SHAPE_LABELS: Record<Shape, string> = {
  "isolated-honor": msg("Honor aislado"),
  "isolated-terminal": msg("Terminal aislado (1/9)"),
  "isolated-simple": msg("Tile aislado (2–8)"),
  kanchan: msg("Kanchan"),
  penchan: msg("Penchan"),
  ryanmen: msg("Ryanmen"),
  pair: msg("Pareja"),
  triplet: msg("Trío"),
  sequence: msg("Secuencia"),
};
