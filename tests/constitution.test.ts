import { describe, it, expect } from "vitest";
import { GAMES } from "../src/apps/arcade/games/registry";

describe("World Circuit Constitution Gates", () => {
  it("has unique IDs matching ^[a-z0-9-]+$", () => {
    const ids = new Set<string>();
    for (const game of GAMES) {
      expect(game.id).toMatch(/^[a-z0-9-]+$/);
      expect(ids.has(game.id)).toBe(false);
      ids.add(game.id);
    }
  });

  describe.each(GAMES.map((g) => [g.id, g]))("Game: %s", (_id, game) => {
    it("obeys Law 3: tagline <= 3 lines and <= 240 chars", () => {
      expect(game.tagline.length).toBeLessThanOrEqual(240);
      const lines = game.tagline.split("\n");
      expect(lines.length).toBeLessThanOrEqual(3);
    });

    it("obeys Law 3: instructions is a single line", () => {
      const lines = game.instructions.split("\n");
      expect(lines.length).toBe(1);
    });

    it("obeys Law 6: primary scoring direction is asc or desc", () => {
      expect(["asc", "desc"]).toContain(game.scoring.primary.direction);
      if (game.scoring.tiebreak) {
        expect(["asc", "desc"]).toContain(game.scoring.tiebreak.direction);
      }
    });

    it("has valid origin and creatorHandle", () => {
      expect(["core", "agent", "community"]).toContain(game.origin);
      expect(game.creatorHandle.length).toBeGreaterThan(0);
    });

    it("loads game component asynchronously", async () => {
      const loaded = await game.load();
      expect(loaded).toBeDefined();
      expect(loaded.default).toBeDefined();
    });
  });
});
