"use client";

import { useState, useTransition } from "react";
import { Check, FolderPlus, Loader2, Plus } from "lucide-react";
import type { Group } from "@/lib/groups";
import { createGroup } from "@/app/(main)/settings/groups/actions";
import { setPersonGroups } from "./actions";

// 사람 상세 "그룹": 누르면 바로 넣고 빼기, 그 자리에서 새 그룹도 만들 수 있음
export function PersonGroups({ personId, groups, selected }: { personId: string; groups: Group[]; selected: string[] }) {
  const [chosen, setChosen] = useState<string[]>(selected);
  const [editing, setEditing] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: string[]) {
    const before = chosen;
    setChosen(next);
    setError(null);
    startTransition(async () => {
      const r = await setPersonGroups(personId, next);
      if (r?.error) {
        setChosen(before);
        setError(r.error);
      }
    });
  }

  function toggle(id: string) {
    save(chosen.includes(id) ? chosen.filter((g) => g !== id) : [...chosen, id]);
  }

  function addNew(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await createGroup(newName);
      if (r.error || !r.id) return setError(r.error ?? "만들지 못했어요.");
      setNewName("");
      const next = [...chosen, r.id];
      setChosen(next);
      const s = await setPersonGroups(personId, next);
      if (s?.error) setError(s.error);
    });
  }

  const shown = groups.filter((g) => chosen.includes(g.id));

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 px-1 text-sm font-semibold text-gray-500">
          그룹 {pending && <Loader2 size={13} className="animate-spin" />}
        </h3>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="flex h-9 items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 active:bg-gray-50"
        >
          {editing ? (
            <>
              <Check size={15} /> 다 했어요
            </>
          ) : (
            <>
              <FolderPlus size={15} /> 그룹 넣기
            </>
          )}
        </button>
      </div>

      {editing ? (
        <div className="card flex flex-col gap-3 p-4">
          {groups.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {groups.map((g) => {
                const on = chosen.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggle(g.id)}
                    aria-pressed={on}
                    className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm ${
                      on ? "border-transparent text-white" : "border-gray-200 bg-white text-gray-600"
                    }`}
                    style={on ? { backgroundColor: g.color ?? "#6B7280" } : undefined}
                  >
                    {on ? <Check size={14} /> : <span className="h-2 w-2 rounded-full" style={{ backgroundColor: g.color ?? "#9CA3AF" }} />}
                    {g.name}
                  </button>
                );
              })}
            </div>
          )}
          <form onSubmit={addNew} className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={30}
              placeholder="새 그룹 이름"
              className="h-10 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            />
            <button
              type="submit"
              disabled={pending || !newName.trim()}
              className="flex h-10 shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-50"
            >
              <Plus size={15} /> 만들고 넣기
            </button>
          </form>
        </div>
      ) : shown.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 px-1">
          {shown.map((g) => (
            <span
              key={g.id}
              className="rounded-full px-3 py-1 text-sm font-medium text-white"
              style={{ backgroundColor: g.color ?? "#6B7280" }}
            >
              {g.name}
            </span>
          ))}
        </div>
      ) : (
        <p className="px-1 text-sm text-gray-400">어느 그룹에도 없어요</p>
      )}
      {error && <p className="mt-2 px-1 text-sm text-red-600">{error}</p>}
    </section>
  );
}
