"use client";

import { useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Loader2, Palette, Pencil, Plus } from "lucide-react";
import { addItem, moveItem, renameItem, setActive, setColor, type Result } from "../actions";
import { ORG_COLORS } from "../kinds";

type Item = { id: string; name: string; is_active: boolean };
type Group = Item & { color: string | null; children: Item[] };

// 서버 작업 실행 + 오류 메시지 보여 주기 (공용)
function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<Result>, onOk?: () => void) => {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else onOk?.();
    });
  };
  return { pending, error, run };
}

// ── 한 줄: 이름(누르면 고치기), 위/아래, 숨기기 ───────────────────
function ItemRow({
  kind,
  item,
  first,
  last,
  color,
  small,
}: {
  kind: string;
  item: Item;
  first: boolean;
  last: boolean;
  color?: string | null;
  small?: boolean;
}) {
  const { pending, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);

  return (
    <li className={`flex flex-col gap-1 py-2 ${small ? "pl-6" : ""}`}>
      <div className="flex items-center gap-1">
        {color !== undefined && (
          <span className="mr-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color ?? "#6B7280" }} />
        )}
        {editing ? (
          <form
            className="flex min-w-0 flex-1 gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameItem(kind, item.id, name), () => setEditing(false));
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              maxLength={40}
              className="h-9 min-w-0 flex-1 rounded-lg border border-blue-500 px-2 text-base outline-none"
            />
            <button type="submit" disabled={pending} className="h-9 rounded-lg bg-blue-600 px-3 text-sm text-white">
              저장
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setName(item.name);
              }}
              className="h-9 px-2 text-sm text-gray-500"
            >
              취소
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={`flex min-w-0 flex-1 items-center gap-1.5 text-left ${
                item.is_active ? "" : "text-gray-400 line-through"
              } ${small ? "text-sm" : "font-medium"}`}
            >
              <span className="truncate">{item.name}</span>
              <Pencil size={13} className="shrink-0 text-gray-300" />
            </button>
            {pending && <Loader2 size={16} className="animate-spin text-gray-400" />}
            <IconButton
              label="위로"
              disabled={first || pending}
              onClick={() => run(() => moveItem(kind, item.id, -1))}
            >
              <ChevronUp size={18} />
            </IconButton>
            <IconButton label="아래로" disabled={last || pending} onClick={() => run(() => moveItem(kind, item.id, 1))}>
              <ChevronDown size={18} />
            </IconButton>
            <IconButton
              label={item.is_active ? "숨기기" : "다시 보이기"}
              disabled={pending}
              onClick={() => run(() => setActive(kind, item.id, !item.is_active))}
            >
              {item.is_active ? <Eye size={18} /> : <EyeOff size={18} className="text-gray-400" />}
            </IconButton>
          </>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </li>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-600 active:bg-gray-100 disabled:opacity-25"
    >
      {children}
    </button>
  );
}

// ── 새 항목 추가 줄 ─────────────────────────────────────
function AddRow({ kind, parentId, placeholder }: { kind: string; parentId: string | null; placeholder: string }) {
  const { pending, error, run } = useAction();
  const [name, setName] = useState("");
  return (
    <form
      className={`flex flex-col gap-1 py-2 ${parentId ? "pl-6" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addItem(kind, name, parentId), () => setName(""));
      }}
    >
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={placeholder}
          maxLength={40}
          className="h-10 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-blue-600"
        />
        <button
          type="submit"
          disabled={pending || !name.trim()}
          className="flex h-10 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 text-sm font-medium text-white disabled:bg-gray-300"
        >
          {pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} 추가
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

// ── 전문 분야·역할·관계 유형 (한 줄 목록) ──────────────────────
export function FlatEditor({ kind, items }: { kind: string; items: Item[] }) {
  return (
    <div className="rounded-2xl border border-gray-200 px-4">
      <ul className="divide-y divide-gray-100">
        {items.map((item, i) => (
          <ItemRow key={item.id} kind={kind} item={item} first={i === 0} last={i === items.length - 1} />
        ))}
      </ul>
      <div className="border-t border-gray-100">
        <AddRow kind={kind} parentId={null} placeholder="새 항목 이름" />
      </div>
    </div>
  );
}

// ── 조직 유형 (대분류 + 세부 분류 + 색깔) ──────────────────────
export function OrgEditor({ groups }: { groups: Group[] }) {
  return (
    <div className="flex flex-col gap-3">
      {groups.map((g, i) => (
        <OrgGroupCard key={g.id} group={g} first={i === 0} last={i === groups.length - 1} />
      ))}
      <div className="rounded-2xl border border-dashed border-gray-300 px-4">
        <AddRow kind="org" parentId={null} placeholder="새 대분류 이름" />
      </div>
    </div>
  );
}

function OrgGroupCard({ group, first, last }: { group: Group; first: boolean; last: boolean }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const { pending, error, run } = useAction();

  return (
    <div className={`rounded-2xl border border-gray-200 px-4 ${group.is_active ? "" : "bg-gray-50"}`}>
      <ul>
        <ItemRow kind="org" item={group} first={first} last={last} color={group.color} />
      </ul>
      <div className="flex gap-3 pb-2 text-sm">
        <button type="button" onClick={() => setOpen((v) => !v)} className="text-blue-700">
          세부 분류 {group.children.length}개 {open ? "접기" : "보기·고치기"}
        </button>
        <button type="button" onClick={() => setPicking((v) => !v)} className="flex items-center gap-1 text-gray-600">
          <Palette size={14} /> 색깔 바꾸기
        </button>
        {pending && <Loader2 size={14} className="animate-spin text-gray-400" />}
      </div>
      {picking && (
        <div className="flex flex-wrap gap-2 pb-3">
          {ORG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`색깔 ${c}`}
              onClick={() => run(() => setColor(group.id, c), () => setPicking(false))}
              className={`h-8 w-8 rounded-full ${c === group.color ? "ring-2 ring-gray-900 ring-offset-2" : ""}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      )}
      {error && <p className="pb-2 text-sm text-red-600">{error}</p>}
      {open && (
        <div className="border-t border-gray-100">
          <ul className="divide-y divide-gray-50">
            {group.children.map((c, i) => (
              <ItemRow
                key={c.id}
                kind="org"
                item={c}
                first={i === 0}
                last={i === group.children.length - 1}
                small
              />
            ))}
          </ul>
          <AddRow kind="org" parentId={group.id} placeholder={`${group.name}의 새 세부 분류`} />
        </div>
      )}
    </div>
  );
}
