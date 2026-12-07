export const GONE = "-";

export type Id = string | number;
export type Entity = { id: Id } & Record<string, unknown>;
export type Delta = { id: Id; [GONE]?: string[] } & Record<string, unknown>;
export type SentFields = Map<Id, Map<string, string>>;
export type KnownFields = Map<Id, Record<string, unknown>>;

export const PROFILE_KEYS: ReadonlySet<string> = new Set(["name", "look", "gear", "job", "party", "partyable", "member"]);
export const NO_KEYS: ReadonlySet<string> = new Set();

export type FieldTexts = WeakMap<Entity, Map<string, string>>;

const textsOf = (entity: Entity, passed: ReadonlySet<string>, texts: FieldTexts) => {
  const cached = texts.get(entity);
  if (cached) return cached;
  const fields = new Map<string, string>();
  for (const [key, value] of Object.entries(entity)) if (key !== "id" && value !== undefined && !passed.has(key)) fields.set(key, JSON.stringify(value));
  texts.set(entity, fields);
  return fields;
};

export const deltaOf = (sent: SentFields, entities: readonly Entity[], passed: ReadonlySet<string>, texts: FieldTexts = new WeakMap()): Delta[] => {
  const present = new Set<Id>();
  const deltas = entities.map((entity) => {
    present.add(entity.id);
    const was = sent.get(entity.id);
    const fields = textsOf(entity, passed, texts);
    const delta: Delta = { id: entity.id };
    for (const key of passed) if (entity[key] !== undefined) delta[key] = entity[key];
    for (const [key, text] of fields) if (was?.get(key) !== text) delta[key] = entity[key];
    const gone = was ? [...was.keys()].filter((key) => !fields.has(key)) : [];
    if (gone.length > 0) delta[GONE] = gone;
    sent.set(entity.id, fields);
    return delta;
  });
  for (const id of [...sent.keys()]) if (!present.has(id)) sent.delete(id);
  return deltas;
};

export const mergeDelta = <T>(known: KnownFields, deltas: readonly Delta[], passed: ReadonlySet<string>): T[] => {
  const present = new Set<Id>();
  const whole = deltas.map((delta) => {
    present.add(delta.id);
    const next: Record<string, unknown> = { ...known.get(delta.id) };
    for (const [key, value] of Object.entries(delta)) if (key !== GONE && !passed.has(key)) next[key] = value;
    for (const key of delta[GONE] ?? []) delete next[key];
    known.set(delta.id, next);
    const shown: Record<string, unknown> = { ...next };
    for (const key of passed) if (key in delta) shown[key] = delta[key];
    return shown as T;
  });
  for (const id of [...known.keys()]) if (!present.has(id)) known.delete(id);
  return whole;
};
