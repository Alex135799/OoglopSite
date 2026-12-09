import { normalizeCharacter } from './characterCard';
import type { Character } from './types';

const decodeBase64Json = (value: string): unknown => {
  const binary = atob(value.trim());
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
};

const readPngCard = (buffer: ArrayBuffer): unknown => {
  const bytes = new Uint8Array(buffer);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || signature.some((byte, index) => bytes[index] !== byte)) {
    throw new Error('That file is not a PNG.');
  }

  const view = new DataView(buffer);
  const textChunks: Record<string, string> = {};
  const decoder = new TextDecoder();
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) break;

    if (type === 'tEXt') {
      const data = bytes.subarray(dataStart, dataEnd);
      const separator = data.indexOf(0);
      if (separator > 0) {
        const key = decoder.decode(data.subarray(0, separator));
        textChunks[key] = decoder.decode(data.subarray(separator + 1));
      }
    }
    if (type === 'IEND') break;
    offset = dataEnd + 4;
  }

  const raw = textChunks.ccv3 ?? textChunks.chara;
  if (!raw) {
    throw new Error('No SillyTavern character card metadata found in that PNG.');
  }
  return decodeBase64Json(raw);
};

export const readCharacterCardFile = async (file: File): Promise<Character> => {
  const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  if (isPng) {
    return normalizeCharacter(readPngCard(await file.arrayBuffer()));
  }
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not valid JSON or a SillyTavern PNG card.');
  }
  return normalizeCharacter(raw);
};
