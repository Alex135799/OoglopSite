import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import type { FolderNode } from '../domain/types';

interface FolderTreeProps {
  nodes: FolderNode[];
  selectedId: string | null;
  onSelect: (folderId: string | null) => void;
  onAddChild: (parent: FolderNode) => void;
  onEdit: (folder: FolderNode) => void;
  counts?: Map<string | null, number>;
}

export function FolderTree({ nodes, selectedId, onSelect, onAddChild, onEdit, counts }: FolderTreeProps) {
  return (
    <Box>
      <List dense disablePadding>
        <ListItem disablePadding>
          <ListItemButton selected={selectedId === null} onClick={() => onSelect(null)}>
            <ListItemText primary="All songs" secondary={`${counts?.get(null) ?? 0} songs`} />
          </ListItemButton>
        </ListItem>
      </List>
      <FolderBranch
        nodes={nodes}
        selectedId={selectedId}
        onSelect={onSelect}
        onAddChild={onAddChild}
        onEdit={onEdit}
        counts={counts}
        depth={0}
      />
      {nodes.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, py: 1 }}>
          No folders yet.
        </Typography>
      )}
    </Box>
  );
}

function FolderBranch({
  nodes,
  selectedId,
  onSelect,
  onAddChild,
  onEdit,
  counts,
  depth,
}: FolderTreeProps & { depth: number }) {
  return (
    <Box sx={{ pl: depth > 0 ? 2 : 0 }}>
      {nodes.map((node) => (
        <Box key={node.folderId}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <ListItemButton
              selected={selectedId === node.folderId}
              onClick={() => onSelect(node.folderId)}
              sx={{ flex: 1, minWidth: 0 }}
            >
              <ListItemText
                primary={node.name}
                secondary={`${counts?.get(node.folderId) ?? 0} songs`}
                slotProps={{ primary: { noWrap: true } }}
              />
            </ListItemButton>
            <Button size="small" onClick={() => onAddChild(node)} aria-label={`Add folder inside ${node.name}`}>
              +
            </Button>
            <Button size="small" onClick={() => onEdit(node)} aria-label={`Edit ${node.name}`}>
              Edit
            </Button>
          </Box>
          {node.children.length > 0 && (
            <FolderBranch
              nodes={node.children}
              selectedId={selectedId}
              onSelect={onSelect}
              onAddChild={onAddChild}
              onEdit={onEdit}
              counts={counts}
              depth={depth + 1}
            />
          )}
        </Box>
      ))}
    </Box>
  );
}
