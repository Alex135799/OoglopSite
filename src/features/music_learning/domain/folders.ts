import type { FolderNode, MusicFolder } from './types';

export const MAX_FOLDER_DEPTH = 10;
export const MAX_FOLDER_NAME_LENGTH = 80;

export function siblingNameKey(name: string): string {
  return name.trim().toLocaleLowerCase();
}

function sortFolders(a: MusicFolder, b: MusicFolder): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
}

export function buildFolderTree(folders: MusicFolder[]): FolderNode[] {
  const byId = new Map<string, FolderNode>();
  for (const folder of folders) {
    byId.set(folder.folderId, { ...folder, children: [] });
  }

  const roots: FolderNode[] = [];
  for (const node of byId.values()) {
    const parent = node.parentFolderId ? byId.get(node.parentFolderId) : null;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortRecursive = (nodes: FolderNode[]) => {
    nodes.sort(sortFolders);
    for (const node of nodes) {
      sortRecursive(node.children);
    }
  };
  sortRecursive(roots);
  return roots;
}

export function breadcrumbs(folders: MusicFolder[], folderId: string | null): MusicFolder[] {
  if (!folderId) {
    return [];
  }
  const byId = new Map(folders.map((folder) => [folder.folderId, folder]));
  const chain: MusicFolder[] = [];
  const seen = new Set<string>();
  let current = byId.get(folderId);
  while (current && !seen.has(current.folderId)) {
    seen.add(current.folderId);
    chain.push(current);
    current = current.parentFolderId ? byId.get(current.parentFolderId) : undefined;
  }
  return chain.reverse();
}

export function folderDepth(folders: MusicFolder[], folderId: string | null): number {
  if (!folderId) {
    return 0;
  }
  return breadcrumbs(folders, folderId).length;
}

export function subtreeHeight(folders: MusicFolder[], folderId: string): number {
  const children = new Map<string, MusicFolder[]>();
  for (const folder of folders) {
    if (!folder.parentFolderId) {
      continue;
    }
    const list = children.get(folder.parentFolderId) ?? [];
    list.push(folder);
    children.set(folder.parentFolderId, list);
  }

  const walk = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) {
      return 0;
    }
    seen.add(id);
    const descendants = children.get(id) ?? [];
    if (descendants.length === 0) {
      return 1;
    }
    return 1 + Math.max(...descendants.map((child) => walk(child.folderId, seen)));
  };

  return walk(folderId, new Set<string>());
}

export interface FolderValidationInput {
  folders: MusicFolder[];
  folderId?: string;
  parentFolderId: string | null;
  name: string;
}

export function validateFolderChange(input: FolderValidationInput): string | null {
  const name = input.name.trim();
  if (!name) {
    return 'Folder name is required.';
  }
  if (name.length > MAX_FOLDER_NAME_LENGTH) {
    return `Folder names must be ${MAX_FOLDER_NAME_LENGTH} characters or fewer.`;
  }

  const byId = new Map(input.folders.map((folder) => [folder.folderId, folder]));
  if (input.folderId && !byId.has(input.folderId)) {
    return 'That folder no longer exists.';
  }

  let newParentDepth = 0;
  if (input.parentFolderId) {
    const parent = byId.get(input.parentFolderId);
    if (!parent) {
      return 'The parent folder does not exist.';
    }
    if (input.folderId && input.parentFolderId === input.folderId) {
      return 'A folder cannot be its own parent.';
    }

    const chain = breadcrumbs(input.folders, input.parentFolderId);
    if (chain.some((folder) => folder.folderId === input.folderId)) {
      return 'A folder cannot be moved inside itself or one of its descendants.';
    }
    newParentDepth = chain.length;
  }

  const height = input.folderId ? subtreeHeight(input.folders, input.folderId) : 1;
  if (newParentDepth + height > MAX_FOLDER_DEPTH) {
    return `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep.`;
  }

  const nameKey = siblingNameKey(name);
  const duplicate = input.folders.find(
    (folder) =>
      folder.folderId !== input.folderId &&
      folder.parentFolderId === input.parentFolderId &&
      folder.nameKey === nameKey,
  );
  if (duplicate) {
    return 'A folder with that name already exists in this location.';
  }

  return null;
}
