import unittest

from shared.folder_rules import assert_folder_change, name_key
from shared.http import HttpError


def folder(folder_id, parent=None, name=None, sort_order=0):
    return {
        "folderId": folder_id,
        "parentFolderId": parent,
        "name": name or folder_id,
        "nameKey": name_key(name or folder_id),
        "sortOrder": sort_order,
    }


class FolderRulesTest(unittest.TestCase):
    def test_duplicate_sibling_names_are_case_insensitive(self):
        folders = [folder("root"), folder("a", "root", "Songs")]
        with self.assertRaises(HttpError) as context:
            assert_folder_change(folders, "root", "songs")
        self.assertIn("already exists", context.exception.message)

    def test_cannot_move_folder_into_descendant(self):
        folders = [folder("root"), folder("child", "root"), folder("grand", "child")]
        with self.assertRaises(HttpError) as context:
            assert_folder_change(folders, "grand", "Root", folder_id="root")
        self.assertIn("descendant", context.exception.message)

    def test_depth_limit_includes_subtree(self):
        folders = []
        parent = None
        for index in range(10):
            folder_id = f"f{index}"
            folders.append(folder(folder_id, parent, folder_id))
            parent = folder_id
        with self.assertRaises(HttpError) as context:
            assert_folder_change(folders, parent, "too deep")
        self.assertIn("at most", context.exception.message)


if __name__ == "__main__":
    unittest.main()
