import { observable } from "@legendapp/state";
import { persistObservable } from "@legendapp/state/persist";
import { ObservablePersistMMKV } from "@legendapp/state/persist-plugins/mmkv";
import { supabase } from "./supabase";
import { authState } from "./authStore";
import { state, snapshot } from "./store";
import {
  sharedLists,
  shareProfile,
} from "./shareStore";
import { Item } from "@/models/item";
import { SharedList } from "@/models/sharedList";
import { RealtimeChannel } from "@supabase/supabase-js";

// ─── Types ──────────────────────────────────────────────────────────────────

type QueuedChange = {
  id: string;
  table: string;
  operation: "upsert" | "delete";
  payload: Record<string, unknown>;
  createdAt: number;
};

type SyncStatus = "idle" | "syncing" | "error" | "offline";

// ─── Offline Queue ──────────────────────────────────────────────────────────

export const offlineQueue = observable<QueuedChange[]>([]);
export const syncStatus = observable<SyncStatus>("idle");
export const lastSyncedAt = observable<number>(0);

persistObservable(offlineQueue, {
  local: "syncOfflineQueue",
  pluginLocal: ObservablePersistMMKV,
});

persistObservable(lastSyncedAt, {
  local: "syncLastSyncedAt",
  pluginLocal: ObservablePersistMMKV,
});

// ─── Default list ID per user (personal list) ───────────────────────────────

const DEFAULT_LIST_NAME = "Shopping List";

async function ensureDefaultList(userId: string): Promise<string> {
  const { data: existing } = await supabase
    .from("lists")
    .select("id")
    .eq("user_id", userId)
    .limit(1)
    .single();

  if (existing) return existing.id;

  const { data: created, error } = await supabase
    .from("lists")
    .insert({ user_id: userId, name: DEFAULT_LIST_NAME })
    .select("id")
    .single();

  if (error) throw error;
  return created!.id;
}

// ─── DB row ↔ local model conversions ───────────────────────────────────────

function dbRowToItem(row: Record<string, unknown>): Item {
  return {
    id: row.id as string,
    name: row.name as string,
    category: (row.category as string) || "",
    missing: row.missing as boolean,
    updatedAt: new Date(row.updated_at as string).getTime(),
    image: (row.image as string) || undefined,
    blurHash: (row.blur_hash as string) || undefined,
  };
}

function itemToDbRow(
  item: Item,
  listId: string,
  userId: string
): Record<string, unknown> {
  return {
    id: item.id,
    list_id: listId,
    user_id: userId,
    name: item.name,
    category: item.category || "",
    missing: item.missing,
    image: item.image || null,
    blur_hash: item.blurHash || null,
    updated_at: new Date(item.updatedAt).toISOString(),
  };
}

function sharedItemToDbRow(
  item: Item,
  sharedListId: string,
  userId: string
): Record<string, unknown> {
  return {
    id: item.id,
    shared_list_id: sharedListId,
    added_by: userId,
    name: item.name,
    category: item.category || "",
    missing: item.missing,
    image: item.image || null,
    blur_hash: item.blurHash || null,
    updated_at: new Date(item.updatedAt).toISOString(),
  };
}

// ─── Push local → remote ────────────────────────────────────────────────────

function enqueue(change: Omit<QueuedChange, "id" | "createdAt">) {
  const entry: QueuedChange = {
    ...change,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };
  offlineQueue.set((q) => [...q, entry]);
}

async function flushQueue(): Promise<void> {
  const queue = offlineQueue.get();
  if (queue.length === 0) return;

  syncStatus.set("syncing");
  const failed: QueuedChange[] = [];

  for (const change of queue) {
    try {
      if (change.operation === "upsert") {
        const { error } = await supabase
          .from(change.table)
          .upsert(change.payload, { onConflict: "id" });
        if (error) throw error;
      } else if (change.operation === "delete") {
        const { error } = await supabase
          .from(change.table)
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", change.payload.id);
        if (error) throw error;
      }
    } catch {
      failed.push(change);
    }
  }

  offlineQueue.set(failed);
  syncStatus.set(failed.length > 0 ? "error" : "idle");
}

// ─── Push all personal items to remote ──────────────────────────────────────

export async function pushPersonalItems(): Promise<void> {
  const user = authState.user.get();
  if (!user) return;

  const listId = await ensureDefaultList(user.id);
  const items = state.get();

  // Upsert all current items
  if (items.length > 0) {
    const rows = items.map((item) => itemToDbRow(item, listId, user.id));
    const { error } = await supabase
      .from("list_items")
      .upsert(rows, { onConflict: "id" });
    if (error) console.error("pushPersonalItems upsert error:", error);
  }

  // Flush any queued changes
  await flushQueue();
  lastSyncedAt.set(Date.now());
}

// ─── Pull remote → local (personal items) ──────────────────────────────────

export async function pullPersonalItems(): Promise<void> {
  const user = authState.user.get();
  if (!user) return;

  const listId = await ensureDefaultList(user.id);

  const { data, error } = await supabase
    .from("list_items")
    .select("*")
    .eq("list_id", listId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("pullPersonalItems error:", error);
    return;
  }

  if (!data) return;

  const remoteItems = data.map(dbRowToItem);
  const localItems = state.get();

  // Merge: remote wins if updatedAt is newer, keep local-only items
  const merged = mergeItems(localItems, remoteItems);
  state.set(merged);
  lastSyncedAt.set(Date.now());
}

// ─── Push shared list to remote ─────────────────────────────────────────────

export async function pushSharedList(list: SharedList): Promise<void> {
  const user = authState.user.get();
  if (!user) return;

  if (list.isOwner) {
    const { error: listError } = await supabase.from("shared_lists").upsert(
      {
        id: list.id,
        owner_id: user.id,
        name: list.name,
        share_code: list.shareCode,
        default_permission: list.defaultPermission,
        updated_at: new Date(list.updatedAt).toISOString(),
      },
      { onConflict: "id" }
    );
    if (listError) console.error("pushSharedList error:", listError);

    // Ensure owner is a member
    await supabase.from("shared_list_members").upsert(
      {
        shared_list_id: list.id,
        user_id: user.id,
        permission: "edit",
      },
      { onConflict: "shared_list_id,user_id" }
    );
  }

  // Push items
  if (list.items.length > 0) {
    const rows = list.items.map((item) =>
      sharedItemToDbRow(item, list.id, user.id)
    );
    const { error } = await supabase
      .from("shared_list_items")
      .upsert(rows, { onConflict: "id" });
    if (error) console.error("pushSharedList items error:", error);
  }
}

// ─── Pull shared lists from remote ──────────────────────────────────────────

export async function pullSharedLists(): Promise<void> {
  const user = authState.user.get();
  if (!user) return;

  // Get all shared lists where user is a member
  const { data: memberships } = await supabase
    .from("shared_list_members")
    .select("shared_list_id, permission")
    .eq("user_id", user.id);

  if (!memberships || memberships.length === 0) return;

  const listIds = memberships.map((m) => m.shared_list_id);

  const { data: lists } = await supabase
    .from("shared_lists")
    .select("*, profiles:owner_id(display_name)")
    .in("id", listIds);

  if (!lists) return;

  const updatedSharedLists: SharedList[] = [];

  for (const dbList of lists) {
    const { data: items } = await supabase
      .from("shared_list_items")
      .select("*")
      .eq("shared_list_id", dbList.id)
      .is("deleted_at", null);

    const { data: members } = await supabase
      .from("shared_list_members")
      .select("*, profiles:user_id(display_name)")
      .eq("shared_list_id", dbList.id);

    const membership = memberships.find(
      (m) => m.shared_list_id === dbList.id
    );

    const ownerName =
      (dbList.profiles as { display_name: string } | null)?.display_name ||
      "Unknown";

    updatedSharedLists.push({
      id: dbList.id,
      name: dbList.name,
      ownerName,
      isOwner: dbList.owner_id === user.id,
      shareCode: dbList.share_code,
      items: (items || []).map(dbRowToItem),
      members: (members || []).map((m) => ({
        id: m.user_id,
        name:
          (m.profiles as { display_name: string } | null)?.display_name ||
          "Unknown",
        joinedAt: new Date(m.joined_at).getTime(),
        permission: m.permission as "view" | "edit",
      })),
      defaultPermission: dbList.default_permission as "view" | "edit",
      createdAt: new Date(dbList.created_at).getTime(),
      updatedAt: new Date(dbList.updated_at).getTime(),
    });
  }

  // Merge with local shared lists
  const localLists = sharedLists.get();
  const mergedLists = mergeSharedLists(localLists, updatedSharedLists);
  sharedLists.set(mergedLists);
}

// ─── Merge helpers ──────────────────────────────────────────────────────────

function mergeItems(local: Item[], remote: Item[]): Item[] {
  const map = new Map<string, Item>();

  // Start with remote items
  for (const item of remote) {
    map.set(item.id, item);
  }

  // Overlay local items if they're newer
  for (const item of local) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) {
      map.set(item.id, item);
    }
  }

  return Array.from(map.values());
}

function mergeSharedLists(
  local: SharedList[],
  remote: SharedList[]
): SharedList[] {
  const map = new Map<string, SharedList>();

  for (const list of remote) {
    map.set(list.id, list);
  }

  // Keep local-only lists (not yet synced)
  for (const list of local) {
    if (!map.has(list.id)) {
      map.set(list.id, list);
    } else {
      const remoteList = map.get(list.id)!;
      // Merge items within the list
      if (list.updatedAt > remoteList.updatedAt) {
        map.set(list.id, {
          ...list,
          items: mergeItems(list.items, remoteList.items),
          members: remoteList.members, // remote members are authoritative
        });
      } else {
        map.set(list.id, {
          ...remoteList,
          items: mergeItems(list.items, remoteList.items),
        });
      }
    }
  }

  return Array.from(map.values());
}

// ─── Realtime subscriptions ─────────────────────────────────────────────────

let personalChannel: RealtimeChannel | null = null;
let sharedChannels: Map<string, RealtimeChannel> = new Map();

export function subscribeToPersonalItems(listId: string): void {
  if (personalChannel) {
    supabase.removeChannel(personalChannel);
  }

  personalChannel = supabase
    .channel(`personal-items-${listId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "list_items",
        filter: `list_id=eq.${listId}`,
      },
      (payload) => {
        const localItems = state.get();

        if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
          const row = payload.new as Record<string, unknown>;

          // Skip if soft-deleted
          if (row.deleted_at) {
            state.set(localItems.filter((i) => i.id !== (row.id as string)));
            return;
          }

          const remoteItem = dbRowToItem(row);
          const existingIdx = localItems.findIndex(
            (i) => i.id === remoteItem.id
          );

          if (existingIdx >= 0) {
            // Only update if remote is newer
            if (remoteItem.updatedAt > localItems[existingIdx].updatedAt) {
              state.set(
                localItems.map((i) =>
                  i.id === remoteItem.id ? remoteItem : i
                )
              );
            }
          } else {
            state.set([...localItems, remoteItem]);
          }
        } else if (payload.eventType === "DELETE") {
          const row = payload.old as Record<string, unknown>;
          state.set(localItems.filter((i) => i.id !== (row.id as string)));
        }
      }
    )
    .subscribe();
}

export function subscribeToSharedList(sharedListId: string): void {
  // Don't double-subscribe
  if (sharedChannels.has(sharedListId)) return;

  const channel = supabase
    .channel(`shared-items-${sharedListId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "shared_list_items",
        filter: `shared_list_id=eq.${sharedListId}`,
      },
      (payload) => {
        const lists = sharedLists.get();
        const listIdx = lists.findIndex((l) => l.id === sharedListId);
        if (listIdx < 0) return;

        const list = lists[listIdx];

        if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
          const row = payload.new as Record<string, unknown>;

          if (row.deleted_at) {
            sharedLists.set(
              lists.map((l) =>
                l.id === sharedListId
                  ? {
                      ...l,
                      items: l.items.filter(
                        (i) => i.id !== (row.id as string)
                      ),
                      updatedAt: Date.now(),
                    }
                  : l
              )
            );
            return;
          }

          const remoteItem = dbRowToItem(row);
          const existingIdx = list.items.findIndex(
            (i) => i.id === remoteItem.id
          );

          if (existingIdx >= 0) {
            if (remoteItem.updatedAt > list.items[existingIdx].updatedAt) {
              sharedLists.set(
                lists.map((l) =>
                  l.id === sharedListId
                    ? {
                        ...l,
                        items: l.items.map((i) =>
                          i.id === remoteItem.id ? remoteItem : i
                        ),
                        updatedAt: Date.now(),
                      }
                    : l
                )
              );
            }
          } else {
            sharedLists.set(
              lists.map((l) =>
                l.id === sharedListId
                  ? {
                      ...l,
                      items: [...l.items, remoteItem],
                      updatedAt: Date.now(),
                    }
                  : l
              )
            );
          }
        } else if (payload.eventType === "DELETE") {
          const row = payload.old as Record<string, unknown>;
          sharedLists.set(
            lists.map((l) =>
              l.id === sharedListId
                ? {
                    ...l,
                    items: l.items.filter(
                      (i) => i.id !== (row.id as string)
                    ),
                    updatedAt: Date.now(),
                  }
                : l
            )
          );
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "shared_list_members",
        filter: `shared_list_id=eq.${sharedListId}`,
      },
      () => {
        // Re-pull the full shared list when membership changes
        pullSharedLists();
      }
    )
    .subscribe();

  sharedChannels.set(sharedListId, channel);
}

export function unsubscribeFromSharedList(sharedListId: string): void {
  const channel = sharedChannels.get(sharedListId);
  if (channel) {
    supabase.removeChannel(channel);
    sharedChannels.delete(sharedListId);
  }
}

// ─── Enqueue helpers (called from store mutations) ──────────────────────────

export function enqueueItemUpsert(item: Item, listId: string, userId: string) {
  enqueue({
    table: "list_items",
    operation: "upsert",
    payload: itemToDbRow(item, listId, userId),
  });
}

export function enqueueItemDelete(itemId: string) {
  enqueue({
    table: "list_items",
    operation: "delete",
    payload: { id: itemId },
  });
}

export function enqueueSharedItemUpsert(
  item: Item,
  sharedListId: string,
  userId: string
) {
  enqueue({
    table: "shared_list_items",
    operation: "upsert",
    payload: sharedItemToDbRow(item, sharedListId, userId),
  });
}

export function enqueueSharedItemDelete(itemId: string) {
  enqueue({
    table: "shared_list_items",
    operation: "delete",
    payload: { id: itemId },
  });
}

// ─── Full sync (initial + periodic) ─────────────────────────────────────────

let syncInterval: NodeJS.Timeout | undefined;

export async function fullSync(): Promise<void> {
  const user = authState.user.get();
  if (!user) return;

  syncStatus.set("syncing");

  try {
    // Flush offline queue first
    await flushQueue();

    // Push then pull personal items
    await pushPersonalItems();
    await pullPersonalItems();

    // Push then pull shared lists
    const lists = sharedLists.get();
    for (const list of lists) {
      if (list.isOwner) {
        await pushSharedList(list);
      }
    }
    await pullSharedLists();

    // Ensure profile exists
    const profile = shareProfile.get();
    await supabase.from("profiles").upsert({
      id: user.id,
      display_name: profile.displayName || user.email?.split("@")[0] || "",
    });

    syncStatus.set("idle");
    lastSyncedAt.set(Date.now());
  } catch (error) {
    console.error("fullSync error:", error);
    syncStatus.set("error");
  }
}

export async function startSync(): Promise<void> {
  const user = authState.user.get();
  if (!user) return;

  // Initial full sync
  await fullSync();

  // Subscribe to personal items realtime
  try {
    const listId = await ensureDefaultList(user.id);
    subscribeToPersonalItems(listId);
  } catch (error) {
    console.error("Failed to subscribe to personal items:", error);
  }

  // Subscribe to all shared lists
  const lists = sharedLists.get();
  for (const list of lists) {
    subscribeToSharedList(list.id);
  }

  // Periodic sync every 30 seconds as fallback
  if (syncInterval) clearInterval(syncInterval);
  syncInterval = setInterval(() => {
    flushQueue();
  }, 30_000);
}

export function stopSync(): void {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = undefined;
  }

  if (personalChannel) {
    supabase.removeChannel(personalChannel);
    personalChannel = null;
  }

  for (const [id, channel] of sharedChannels) {
    supabase.removeChannel(channel);
  }
  sharedChannels.clear();

  syncStatus.set("idle");
}
