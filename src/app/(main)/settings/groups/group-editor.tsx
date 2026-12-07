"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { GROUP_COLORS, type Group } from "@/lib/groups";
import { ConfirmButton } from "@/components/confirm-button";
import { createGroup, deleteGroup, updateGroup } from "./actions";

export function GroupEditor({ groups, counts }: { groups: Group[]; counts: Record<string, number> }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await createGroup(name);
      if (r.error) setError(r.error);
      else setName("");
    });
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <p className="px-1 text-sm text-gray-500">
        프로젝트·모임별로 사람을 묶어 두세요. 한 사람이 여러 그룹에 들어갈 수 있고, 그룹을 지워도 사람은 지워지지 않아요.
      </p>

      <form onSubmit={add} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          placeholder="새 그룹 이름 (예: 2027 사업 파트너)"
          className="h-11 min-w-0 flex-1 rounded-xl border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={pending || !name.trim()}
          className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-50"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} 추가
        </button>
      </form>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-400">
          아직 그룹이 없어요
        </p>
      ) : (
        <ul className="card divide-y divide-gray-100">
          {groups.map((g) =>
            editing === g.id ? (
              <EditRow key={g.id} group={g} onDone={() => setEditing(null)} />
            ) : (
              <li key={g.id} className="flex items-center gap-3 px-4 py-3">
                <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: g.color ?? "#9CA3AF" }} />
                <span className="min-w-0 flex-1 truncate font-medium">{g.name}</span>
                <span className="shrink-0 text-sm text-gray-400">{counts[g.id] ?? 0}명</span>
                <button
                  type="button"
                  onClick={() => setEditing(g.id)}
                  aria-label={`${g.name} 고치기`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 active:bg-gray-100"
                >
                  <Pencil size={16} />
                </button>
                <ConfirmButton
                  title={`'${g.name}' 그룹을 지울까요?`}
                  message="그룹 이름표만 없어지고, 그룹에 있던 사람들은 그대로 남아요."
                  action={() => deleteGroup(g.id)}
                  ariaLabel={`${g.name} 삭제`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 active:bg-red-50 active:text-red-600"
                >
                  <Trash2 size={16} />
                </ConfirmButton>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function EditRow({ group, onDone }: { group: Group; onDone: () => void }) {
  const [name, setName] = useState(group.name);
  const [color, setColor] = useState(group.color ?? GROUP_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await updateGroup(group.id, { name, color });
      if (r.error) setError(r.error);
      else onDone();
    });
  }

  return (
    <li className="flex flex-col gap-3 px-4 py-3">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={30}
        aria-label="그룹 이름"
        className="h-10 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="색깔">
        {GROUP_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === color}
            aria-label={c}
            onClick={() => setColor(c)}
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: c }}
          >
            {c === color && <Check size={16} className="text-white" />}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="flex h-9 items-center gap-1 rounded-lg px-3 text-sm text-gray-600 active:bg-gray-100"
        >
          <X size={15} /> 취소
        </button>
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="flex h-9 items-center gap-1 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-60"
        >
          {pending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} 저장
        </button>
      </div>
    </li>
  );
}
