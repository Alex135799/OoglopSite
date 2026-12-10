from .http import HttpError

MAX_FOLDER_DEPTH = 10
MAX_FOLDER_NAME_LENGTH = 80


def name_key(name: str) -> str:
    return name.strip().lower()


def _by_id(folders):
    return {folder["folderId"]: folder for folder in folders}


def folder_depth(folders, folder_id):
    if not folder_id:
        return 0
    index = _by_id(folders)
    depth = 0
    seen = set()
    current = index.get(folder_id)
    while current and current["folderId"] not in seen:
        seen.add(current["folderId"])
        depth += 1
        current = index.get(current.get("parentFolderId"))
    return depth


def subtree_height(folders, folder_id):
    children = {}
    for folder in folders:
        parent = folder.get("parentFolderId")
        if parent:
            children.setdefault(parent, []).append(folder)

    def walk(current_id, seen):
        if current_id in seen:
            return 0
        seen.add(current_id)
        descendants = children.get(current_id, [])
        if not descendants:
            return 1
        return 1 + max(walk(child["folderId"], seen) for child in descendants)

    return walk(folder_id, set())


def assert_folder_change(folders, parent_folder_id, name, folder_id=None):
    cleaned = name.strip()
    if not cleaned:
        raise HttpError(400, "Folder name is required.")
    if len(cleaned) > MAX_FOLDER_NAME_LENGTH:
        raise HttpError(400, f"Folder names must be {MAX_FOLDER_NAME_LENGTH} characters or fewer.")

    index = _by_id(folders)
    if folder_id and folder_id not in index:
        raise HttpError(404, "Folder not found.")

    if parent_folder_id:
        parent = index.get(parent_folder_id)
        if not parent:
            raise HttpError(400, "The parent folder does not exist.")
        if folder_id and parent_folder_id == folder_id:
            raise HttpError(400, "A folder cannot be its own parent.")

        seen = set()
        current = parent
        while current and current["folderId"] not in seen:
            seen.add(current["folderId"])
            if current["folderId"] == folder_id:
                raise HttpError(400, "A folder cannot be moved inside a descendant.")
            current = index.get(current.get("parentFolderId"))

    depth = folder_depth(folders, parent_folder_id)
    height = subtree_height(folders, folder_id) if folder_id else 1
    if depth + height > MAX_FOLDER_DEPTH:
        raise HttpError(400, f"Folders can be nested at most {MAX_FOLDER_DEPTH} levels deep.")

    duplicate = next(
        (
            folder
            for folder in folders
            if folder["folderId"] != folder_id
            and folder.get("parentFolderId") == parent_folder_id
            and folder.get("nameKey") == name_key(cleaned)
        ),
        None,
    )
    if duplicate:
        raise HttpError(409, "A folder with that name already exists in this location.")
