/**
 * The country every list is filtered by ("" = everywhere). One choice for the
 * whole app, like the website's country picker: set it in the menu or in any
 * list's own filter. Kept on the device.
 */
import { create } from "zustand";
import { getItem, removeItem, setItem } from "@/lib/utils/storage";

const KEY = "country";

interface CountryFilterState {
  countryId: string;
  setCountryId: (id: string) => void;
}

const useStore = create<CountryFilterState>((set) => ({
  countryId: "",
  setCountryId: (countryId) => {
    set({ countryId });
    void (countryId ? setItem(KEY, countryId) : removeItem(KEY));
  },
}));

// Restore the saved country at startup.
void getItem(KEY).then((v) => {
  if (v) useStore.setState({ countryId: v });
});

/** Same shape as `useState("")`. */
export function useCountryFilter(): [string, (id: string) => void] {
  return [useStore((s) => s.countryId), useStore((s) => s.setCountryId)];
}
