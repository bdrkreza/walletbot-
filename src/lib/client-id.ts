/**
 * A new row's id made on the phone (lib/offline-queue: something added without a connection),
 * so a second send of it, after an answer lost on the way back, saves nothing new.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `{ id }` for the insert when the phone sent a valid one, else nothing (the database makes one). */
export const rowId = (clientId: unknown): { id?: string } => (typeof clientId === "string" && UUID.test(clientId) ? { id: clientId } : {});

/** The insert failed only because that id is there already: it was saved by an earlier send. */
export const sentBefore = (error: { code?: string } | null, clientId: unknown) => !!rowId(clientId).id && error?.code === "23505";
