import { describe, expect, it } from 'vitest';
import {
  breadcrumbs,
  buildFolderTree,
  MAX_FOLDER_DEPTH,
  validateFolderChange,
} from '../domain/folders';
import type { MusicFolder } from '../domain/types';

function folder(
  folderId: string,
  parentFolderId: string | null,
  name = folderId,
  sortOrder = 0,
): MusicFolder {
  return {
    userId: 'u1',
    folderId,
    entityType: 'FOLDER',
    name,
    nameKey: name.toLowerCase(),
    parentFolderId,
    sortOrder,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('folder domain', () => {
  it('builds a sorted tree', () => {
    const tree = buildFolderTree([
      folder('b', null, 'B', 2),
      folder('a', null, 'A', 1),
      folder('a1', 'a', 'A1'),
    ]);
    expect(tree.map((node) => node.folderId)).toEqual(['a', 'b']);
    expect(tree[0].children.map((node) => node.folderId)).toEqual(['a1']);
  });

  it('builds breadcrumbs from the root down', () => {
    const folders = [folder('root', null, 'Root'), folder('child', 'root', 'Child')];
    expect(breadcrumbs(folders, 'child').map((item) => item.folderId)).toEqual(['root', 'child']);
  });

  it('rejects duplicate sibling names case-insensitively', () => {
    const folders = [folder('root', null, 'Root'), folder('a', 'root', 'Songs')];
    expect(
      validateFolderChange({ folders, parentFolderId: 'root', name: 'songs' }),
    ).toContain('already exists');
  });

  it('rejects moving a folder into its descendant', () => {
    const folders = [
      folder('root', null, 'Root'),
      folder('child', 'root', 'Child'),
      folder('grandchild', 'child', 'Grandchild'),
    ];
    expect(
      validateFolderChange({
        folders,
        folderId: 'root',
        parentFolderId: 'grandchild',
        name: 'Root',
      }),
    ).toContain('descendants');
  });

  it('rejects nesting deeper than the limit, including subtree height', () => {
    const folders: MusicFolder[] = [];
    let parent: string | null = null;
    for (let index = 0; index < MAX_FOLDER_DEPTH; index += 1) {
      const id = `f${index}`;
      folders.push(folder(id, parent, id));
      parent = id;
    }
    expect(
      validateFolderChange({
        folders,
        parentFolderId: parent,
        name: 'too deep',
      }),
    ).toContain('at most');
  });
});
