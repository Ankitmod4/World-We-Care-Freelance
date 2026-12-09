import { Fragment } from "react";
import { Chip } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import type { PlaceTypeMeta } from "./PlaceCard";

export interface PlaceTypeTilesProps {
  tiles: readonly (PlaceTypeMeta & { value: PM.PlaceType; count: number | null; blurb?: string })[];
  selected: readonly PM.PlaceType[];
  onToggle: (t: PM.PlaceType) => void;
}

/**
 * The type filters as chips (Counselling, Food bank…), multi-select. Types the
 * server reports as empty are left out unless chosen. Renders the chips only:
 * put them in a row (the directory scrolls them sideways).
 */
export function PlaceTypeTiles({ tiles, selected, onToggle }: PlaceTypeTilesProps) {
  return (
    <>
      {tiles.map((t) => {
        const on = selected.includes(t.value);
        if (t.count === 0 && !on) return null;
        return (
          <Fragment key={t.value}>
            <Chip label={t.label} active={on} onPress={() => onToggle(t.value)} />
          </Fragment>
        );
      })}
    </>
  );
}
