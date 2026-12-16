// Home Assistant removes the menu attributes when a select becomes unavailable.
// Keep the menu models in this browser, scoped to the user and machine.
import type { HomeAssistant } from "custom-card-helpers";

type Entity = HomeAssistant["states"][string];
type MenuEntry = Pick<Entity, "state" | "attributes">;

export class OfflineMenu {
  private scope = "";
  private entries: Record<string, MenuEntry> = {};
  private observed = new Map<string, Entity>();

  updateScope(scope: string, persist: boolean) {
    if (scope === this.scope) return;
    this.scope = scope;
    this.entries = {};
    this.observed.clear();
    if (persist) {
      try {
        const saved = JSON.parse(localStorage.getItem(scope) ?? "{}");
        if (saved && typeof saved === "object" && !Array.isArray(saved)) this.entries = saved;
      } catch { /* Storage is optional in private browsing. */ }
    }
  }

  observe(entities: (Entity | undefined)[], persist: boolean) {
    let changed = false;
    for (const entity of entities) {
      if (!entity || this.observed.get(entity.entity_id) === entity ||
          ["unknown", "unavailable"].includes(entity.state)) continue;
      this.observed.set(entity.entity_id, entity);
      this.entries[entity.entity_id] = { state: entity.state, attributes: entity.attributes };
      changed = true;
    }
    if (changed && persist) {
      try { localStorage.setItem(this.scope, JSON.stringify(this.entries)); }
      catch { /* The in-memory menu still works when storage is full or disabled. */ }
    }
  }

  display(entity: Entity | undefined, offline: boolean): MenuEntry | undefined {
    if (!entity || !offline || !["unknown", "unavailable"].includes(entity.state)) return entity;
    const saved = this.entries[entity.entity_id];
    return typeof saved?.state === "string" && saved.attributes && typeof saved.attributes === "object"
      ? saved : entity;
  }
}
