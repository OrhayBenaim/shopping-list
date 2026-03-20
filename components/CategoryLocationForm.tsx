import { useState } from "react";
import {
  StyleSheet,
  Switch,
  TouchableOpacity,
  View,
} from "react-native";
import { Text } from "@/components/ui/Text";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, spacing, typography } from "@/utils/theme";
import { translations } from "@/utils/translations";
import { observer } from "@legendapp/state/react";
import { settings } from "@/utils/store";
import LocationPicker from "./LocationPicker";
import {
  GetCategoryLocation,
  RemoveCategoryLocation,
  SetCategoryLocation,
} from "@/utils/locationStore";
import { CategoryLocation } from "@/models/categoryLocation";
import { requestLocationPermissions, startGeofencing } from "@/utils/geofencing";
import {
  requestNotificationPermissions,
  setupNotificationChannel,
} from "@/utils/notifications";

interface CategoryLocationFormProps {
  category: string;
  onClose: () => void;
}

const DEFAULT_RADIUS = 200; // meters

const CategoryLocationForm = observer(
  ({ category, onClose }: CategoryLocationFormProps) => {
    const existing = GetCategoryLocation(category);
    const [latitude, setLatitude] = useState<number | undefined>(
      existing?.latitude
    );
    const [longitude, setLongitude] = useState<number | undefined>(
      existing?.longitude
    );
    const [address, setAddress] = useState(existing?.address || "");
    const [radius, setRadius] = useState(existing?.radius || DEFAULT_RADIUS);
    const [notificationsEnabled, setNotificationsEnabled] = useState(
      existing?.notificationsEnabled ?? true
    );

    const isRTL = settings.get().isRTL;

    const onLocationChange = (lat: number, lng: number, addr: string) => {
      setLatitude(lat);
      setLongitude(lng);
      setAddress(addr);
    };

    const onSave = async () => {
      if (latitude === undefined || longitude === undefined) return;

      const hasLocationPerms = await requestLocationPermissions();
      if (!hasLocationPerms) return;

      if (notificationsEnabled) {
        const hasNotifPerms = await requestNotificationPermissions();
        if (!hasNotifPerms) {
          setNotificationsEnabled(false);
        }
        await setupNotificationChannel();
      }

      const location: CategoryLocation = {
        category,
        latitude,
        longitude,
        address,
        radius,
        notificationsEnabled,
      };

      SetCategoryLocation(location);
      await startGeofencing();
      onClose();
    };

    const onRemove = async () => {
      RemoveCategoryLocation(category);
      await startGeofencing();
      onClose();
    };

    const radiusOptions = [100, 200, 500, 1000];

    return (
      <View style={styles.container}>
        <View
          style={[
            styles.header,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
        >
          <Ionicons name="location" size={22} color={colors.primary} />
          <Text style={styles.title}>
            {translations.locationFor} {category}
          </Text>
        </View>

        <LocationPicker
          latitude={latitude}
          longitude={longitude}
          address={address}
          onLocationChange={onLocationChange}
        />

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{translations.notifyRadius}</Text>
          <View style={styles.radiusOptions}>
            {radiusOptions.map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  styles.radiusChip,
                  radius === r && styles.radiusChipActive,
                ]}
                onPress={() => setRadius(r)}
              >
                <Text
                  style={[
                    styles.radiusChipText,
                    radius === r && styles.radiusChipTextActive,
                  ]}
                >
                  {r >= 1000 ? `${r / 1000}km` : `${r}m`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View
          style={[
            styles.switchRow,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
        >
          <Text style={styles.switchLabel}>
            {translations.enableNotifications}
          </Text>
          <Switch
            trackColor={{ false: "#767577", true: colors.primary }}
            thumbColor="#f4f3f4"
            ios_backgroundColor="#3e3e3e"
            value={notificationsEnabled}
            onValueChange={setNotificationsEnabled}
          />
        </View>

        <View style={styles.buttons}>
          <TouchableOpacity
            style={[
              styles.saveButton,
              (!latitude || !longitude) && styles.saveButtonDisabled,
            ]}
            onPress={onSave}
            disabled={latitude === undefined || longitude === undefined}
          >
            <Text style={styles.saveButtonText}>{translations.save}</Text>
          </TouchableOpacity>

          {existing && (
            <TouchableOpacity style={styles.removeButton} onPress={onRemove}>
              <Text style={styles.removeButtonText}>
                {translations.removeLocation}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }
);

export default CategoryLocationForm;

const styles = StyleSheet.create({
  container: {
    padding: spacing.m,
    gap: spacing.m,
  },
  header: {
    gap: spacing.s,
    alignItems: "center",
  },
  title: {
    fontSize: typography.l,
    fontWeight: "bold",
    color: colors.text,
  },
  section: {
    gap: spacing.s,
  },
  sectionLabel: {
    fontSize: typography.s,
    color: colors.secondary,
  },
  radiusOptions: {
    flexDirection: "row",
    gap: spacing.s,
  },
  radiusChip: {
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.secondary,
  },
  radiusChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  radiusChipText: {
    fontSize: typography.s,
    color: colors.secondary,
  },
  radiusChipTextActive: {
    color: colors.foreground,
    fontWeight: "600",
  },
  switchRow: {
    justifyContent: "space-between",
    alignItems: "center",
  },
  switchLabel: {
    fontSize: typography.m,
    color: colors.text,
  },
  buttons: {
    gap: spacing.s,
  },
  saveButton: {
    backgroundColor: colors.primary,
    padding: spacing.m,
    borderRadius: 8,
    alignItems: "center",
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: colors.foreground,
    fontSize: typography.l,
    fontWeight: "bold",
  },
  removeButton: {
    padding: spacing.m,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.danger,
  },
  removeButtonText: {
    color: colors.danger,
    fontSize: typography.m,
  },
});
