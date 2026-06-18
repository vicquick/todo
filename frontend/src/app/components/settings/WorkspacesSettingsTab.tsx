import { useEffect, useRef, useState } from "react";
import { Layers, Plus, Pencil, Trash2, Check, X, Loader2, GripVertical } from "lucide-react";
import { useDrag, useDrop } from "react-dnd";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../ui/alert-dialog";
import { useAppData } from "../../state/AppDataContext";
import { DndRoot, reorderPosition } from "../../dnd";
import type { Workspace } from "../../api/client";

export function WorkspacesSettingsTab() {
  const {
    workspaces, activeWorkspaceId, setActiveWorkspace,
    createWorkspace, renameWorkspace, reorderWorkspace, deleteWorkspace,
  } = useAppData();

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = newName.trim();
    if (!t) return;
    setCreating(true);
    try {
      const w = await createWorkspace(t);
      setActiveWorkspace(w.id);
      setNewName("");
      toast.success(`Workspace "${t}" created`);
    } catch (err: any) {
      toast.error("Couldn't create workspace", { description: err?.message });
    } finally { setCreating(false); }
  };

  const startEdit = (id: string, name: string) => { setEditing(id); setEditDraft(name); };
  const cancelEdit = () => { setEditing(null); setEditDraft(""); };
  const saveEdit = async (id: string) => {
    const t = editDraft.trim();
    if (!t) return;
    try {
      await renameWorkspace(id, t);
      toast.success("Workspace renamed");
      cancelEdit();
    } catch (err: any) {
      toast.error("Couldn't rename", { description: err?.message });
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { id, name } = pendingDelete;
    setPendingDelete(null);
    try {
      await deleteWorkspace(id);
      toast(`Deleted "${name}"`);
    } catch (err: any) {
      toast.error("Couldn't delete", { description: err?.message });
    }
  };

  const onReorder = async (id: string, position: number) => {
    try {
      await reorderWorkspace(id, position);
    } catch (err: any) {
      toast.error("Couldn't reorder", { description: err?.message });
    }
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-card shadow-soft-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h3>Workspaces</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Workspaces group your lists. Switch between them at any time.
          </p>
        </div>
        <div className="p-5">
          <form onSubmit={onCreate} className="flex items-center gap-2 mb-5">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)}
              placeholder="New workspace name…" maxLength={50}
              className="h-10 bg-input-background border-border" />
            <Button type="submit" disabled={creating || !newName.trim()} className="gap-1.5">
              {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Create
            </Button>
          </form>

          {workspaces.length === 0 ? (
            <p className="text-sm text-muted-foreground">No workspaces yet.</p>
          ) : (
            <DndRoot>
              <ul className="divide-y divide-border border border-border rounded-lg overflow-hidden">
                {workspaces.map((w) => (
                  <WorkspaceRow
                    key={w.id}
                    workspace={w}
                    workspaces={workspaces}
                    isActive={w.id === activeWorkspaceId}
                    isEditing={editing === w.id}
                    editDraft={editDraft}
                    setEditDraft={setEditDraft}
                    onSwitch={() => setActiveWorkspace(w.id)}
                    onStartEdit={() => startEdit(w.id, w.name)}
                    onSaveEdit={() => saveEdit(w.id)}
                    onCancelEdit={cancelEdit}
                    onDelete={() => setPendingDelete({ id: w.id, name: w.name })}
                    onReorder={onReorder}
                  />
                ))}
              </ul>
            </DndRoot>
          )}
        </div>
      </div>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{pendingDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              All lists and tasks inside this workspace will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete workspace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function WorkspaceRow({
  workspace: w, workspaces, isActive, isEditing, editDraft, setEditDraft,
  onSwitch, onStartEdit, onSaveEdit, onCancelEdit, onDelete, onReorder,
}: {
  workspace: Workspace;
  workspaces: Workspace[];
  isActive: boolean;
  isEditing: boolean;
  editDraft: string;
  setEditDraft: (v: string) => void;
  onSwitch: () => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  onReorder: (id: string, position: number) => void;
}) {
  const liRef = useRef<HTMLLIElement | null>(null);
  const gapRef = useRef<"above" | "below">("above");
  const [gap, setGap] = useState<"above" | "below" | null>(null);

  const [{ isDragging }, dragRef, previewRef] = useDrag(
    () => ({
      type: "ws-row",
      item: { id: w.id },
      canDrag: !isEditing,
      collect: (m) => ({ isDragging: m.isDragging() }),
    }),
    [w.id, isEditing],
  );
  const [{ isOver }, dropRef] = useDrop(
    () => ({
      accept: "ws-row",
      hover: (_d, monitor) => {
        const node = liRef.current;
        const off = monitor.getClientOffset();
        if (!node || !off) return;
        const rect = node.getBoundingClientRect();
        gapRef.current = off.y < rect.top + rect.height / 2 ? "above" : "below";
        setGap(gapRef.current);
      },
      drop: (d: { id: string }) => {
        if (d.id === w.id) return;
        const ordered = [...workspaces]
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .filter((x) => x.id !== d.id);
        const pos = reorderPosition(ordered, w.id, gapRef.current);
        if (pos !== null) onReorder(d.id, pos);
      },
      collect: (m) => ({ isOver: m.isOver() }),
    }),
    [w.id, workspaces, onReorder],
  );
  useEffect(() => { if (!isOver) setGap(null); }, [isOver]);

  return (
    <li
      ref={(node) => { liRef.current = node; dropRef(node as any); previewRef(node as any); }}
      className={`relative flex items-center gap-2 px-3 py-2.5 bg-card ${isDragging ? "opacity-40" : ""}`}
    >
      {/* drop indicator — mounted only while hovered, so it can't get stuck */}
      {isOver && gap && (
        <span aria-hidden className={`absolute left-0 right-0 h-[2px] z-10 ${gap === "above" ? "top-0" : "bottom-0"}`}
          style={{ background: "var(--ring)" }} />
      )}
      <button
        ref={dragRef as any}
        type="button"
        aria-label="Drag to reorder"
        disabled={isEditing}
        className="cursor-grab active:cursor-grabbing touch-none p-0.5 text-muted-foreground/50 hover:text-foreground disabled:opacity-30 shrink-0"
      >
        <GripVertical className="size-4" />
      </button>
      <Layers className="size-4 text-muted-foreground shrink-0" />
      {isEditing ? (
        <Input value={editDraft} onChange={(e) => setEditDraft(e.target.value)}
          autoFocus maxLength={50}
          onKeyDown={(e) => { if (e.key === "Enter") onSaveEdit(); if (e.key === "Escape") onCancelEdit(); }}
          className="h-8 flex-1 bg-input-background border-border" />
      ) : (
        <span className="flex-1 truncate">{w.name}</span>
      )}
      {isActive && !isEditing && (
        <span className="text-[0.65rem] font-mono uppercase tracking-wider text-muted-foreground">
          active
        </span>
      )}
      {isEditing ? (
        <>
          <Button size="icon" variant="ghost" className="size-8" onClick={onSaveEdit} aria-label="Save">
            <Check className="size-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="size-8" onClick={onCancelEdit} aria-label="Cancel">
            <X className="size-3.5" />
          </Button>
        </>
      ) : (
        <>
          {!isActive && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onSwitch}>
              Switch
            </Button>
          )}
          <Button size="icon" variant="ghost" className="size-8" onClick={onStartEdit} aria-label="Rename">
            <Pencil className="size-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="size-8 text-destructive hover:text-destructive"
            onClick={onDelete}
            aria-label="Delete"
            disabled={workspaces.length === 1}>
            <Trash2 className="size-3.5" />
          </Button>
        </>
      )}
    </li>
  );
}
