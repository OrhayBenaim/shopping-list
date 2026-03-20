import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { GetEnabledCategoryLocations } from "./locationStore";
import { sendLocalNotification } from "./notifications";
import { GetMissingItems } from "./store";
import { translations } from "./translations";

const GEOFENCING_TASK = "CATEGORY_GEOFENCING";

TaskManager.defineTask(GEOFENCING_TASK, ({ data, error }) => {
  if (error) {
    console.error("Geofencing error:", error.message);
    return;
  }

  const { eventType, region } = data as {
    eventType: Location.GeofencingEventType;
    region: Location.LocationRegion;
  };

  if (eventType === Location.GeofencingEventType.Enter) {
    const category = region.identifier;
    const missingItems = GetMissingItems().filter(
      (item) => item.category === category
    );

    if (missingItems.length > 0) {
      const itemNames = missingItems
        .slice(0, 3)
        .map((i) => i.name)
        .join(", ");
      const suffix =
        missingItems.length > 3
          ? ` +${missingItems.length - 3} ${translations.more}`
          : "";

      sendLocalNotification(
        `${translations.nearbyReminder}: ${category}`,
        `${translations.missingItemsNearby}: ${itemNames}${suffix}`
      );
    }
  }
});

export async function requestLocationPermissions(): Promise<boolean> {
  const { status: fgStatus } =
    await Location.requestForegroundPermissionsAsync();
  if (fgStatus !== "granted") return false;

  const { status: bgStatus } =
    await Location.requestBackgroundPermissionsAsync();
  return bgStatus === "granted";
}

export async function hasLocationPermissions(): Promise<boolean> {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  return fg.status === "granted" && bg.status === "granted";
}

export async function startGeofencing(): Promise<void> {
  const locations = GetEnabledCategoryLocations();
  if (locations.length === 0) {
    await stopGeofencing();
    return;
  }

  const regions: Location.LocationRegion[] = locations.map((loc) => ({
    identifier: loc.category,
    latitude: loc.latitude,
    longitude: loc.longitude,
    radius: loc.radius,
    notifyOnEnter: true,
    notifyOnExit: false,
  }));

  await Location.startGeofencingAsync(GEOFENCING_TASK, regions);
}

export async function stopGeofencing(): Promise<void> {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(GEOFENCING_TASK);
  if (isRegistered) {
    await Location.stopGeofencingAsync(GEOFENCING_TASK);
  }
}

export async function getCurrentLocation(): Promise<Location.LocationObject | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") return null;
  return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
}

export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<string> {
  const results = await Location.reverseGeocodeAsync({ latitude, longitude });
  if (results.length > 0) {
    const r = results[0];
    const parts = [r.street, r.city, r.region].filter(Boolean);
    return parts.join(", ") || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
  }
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}
