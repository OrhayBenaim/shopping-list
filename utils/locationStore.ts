import { observable } from "@legendapp/state";
import { ObservablePersistMMKV } from "@legendapp/state/persist-plugins/mmkv";
import { persistObservable } from "@legendapp/state/persist";
import { CategoryLocation } from "@/models/categoryLocation";

export const categoryLocations = observable<CategoryLocation[]>([]);

persistObservable(categoryLocations, {
  local: "categoryLocations",
  pluginLocal: ObservablePersistMMKV,
});

export const GetCategoryLocation = (
  category: string
): CategoryLocation | undefined => {
  return categoryLocations.get().find((cl) => cl.category === category);
};

export const SetCategoryLocation = (location: CategoryLocation) => {
  categoryLocations.set((locations) => {
    const index = locations.findIndex(
      (l) => l.category === location.category
    );
    if (index >= 0) {
      return locations.map((l, i) => (i === index ? location : l));
    }
    return [...locations, location];
  });
};

export const RemoveCategoryLocation = (category: string) => {
  categoryLocations.set((locations) =>
    locations.filter((l) => l.category !== category)
  );
};

export const GetEnabledCategoryLocations = (): CategoryLocation[] => {
  return categoryLocations.get().filter((cl) => cl.notificationsEnabled);
};
