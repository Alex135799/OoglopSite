import { describe, expect, it } from 'vitest';
import { readCharacterCardFile } from '../domain/characterCardFile';

const pngSignature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const chunk = (type: string, data: Uint8Array): Uint8Array => {
  const output = new Uint8Array(12 + data.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, data.length);
  for (let index = 0; index < 4; index += 1) {
    output[4 + index] = type.charCodeAt(index);
  }
  output.set(data, 8);
  return output;
};

const textChunk = (key: string, value: string): Uint8Array => {
  const keyBytes = new TextEncoder().encode(key);
  const valueBytes = new TextEncoder().encode(value);
  const data = new Uint8Array(keyBytes.length + 1 + valueBytes.length);
  data.set(keyBytes, 0);
  data[keyBytes.length] = 0;
  data.set(valueBytes, keyBytes.length + 1);
  return chunk('tEXt', data);
};

const makePng = (chunks: Uint8Array[]): Uint8Array => {
  const length = pngSignature.length + chunks.reduce((sum, item) => sum + item.length, 0);
  const output = new Uint8Array(length);
  output.set(pngSignature, 0);
  let offset = pngSignature.length;
  for (const item of chunks) {
    output.set(item, offset);
    offset += item.length;
  }
  return output;
};

const card = {
  spec: 'chara_card_v3',
  spec_version: '3.0',
  data: {
    name: 'PNG Bot',
    description: 'From a PNG card',
    first_mes: 'Hi from PNG',
    tags: ['png'],
  },
};

describe('readCharacterCardFile', () => {
  it('reads JSON cards', async () => {
    const file = new File([JSON.stringify(card)], 'card.json', {
      type: 'application/json',
    });
    const character = await readCharacterCardFile(file);
    expect(character.name).toBe('PNG Bot');
    expect(character.firstMessage).toBe('Hi from PNG');
    expect(character.id).toBe('png-bot');
  });

  it('reads character metadata from a PNG tEXt chunk', async () => {
    const encoded = btoa(JSON.stringify(card));
    const png = makePng([textChunk('ccv3', encoded), chunk('IEND', new Uint8Array())]);
    const file = new File([png.buffer as ArrayBuffer], 'card.png', { type: 'image/png' });
    const character = await readCharacterCardFile(file);
    expect(character.name).toBe('PNG Bot');
    expect(character.description).toBe('From a PNG card');
  });

  it('prefers ccv3 over chara metadata', async () => {
    const v3 = btoa(JSON.stringify({ ...card, data: { ...card.data, name: 'V3 Name' } }));
    const v2 = btoa(JSON.stringify({ ...card, data: { ...card.data, name: 'V2 Name' } }));
    const png = makePng([
      textChunk('chara', v2),
      textChunk('ccv3', v3),
      chunk('IEND', new Uint8Array()),
    ]);
    const character = await readCharacterCardFile(
      new File([png.buffer as ArrayBuffer], 'card.png', { type: 'image/png' }),
    );
    expect(character.name).toBe('V3 Name');
  });

  it('rejects invalid files and PNGs without card metadata', async () => {
    await expect(
      readCharacterCardFile(new File(['not json'], 'card.json', { type: 'application/json' })),
    ).rejects.toThrow(/valid JSON/i);

    const png = makePng([chunk('IEND', new Uint8Array())]);
    await expect(
      readCharacterCardFile(new File([png.buffer as ArrayBuffer], 'card.png', { type: 'image/png' })),
    ).rejects.toThrow(/metadata/i);
  });
});
