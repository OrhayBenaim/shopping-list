import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Text } from "@/components/ui/Text";
import { TextInput } from "@/components/ui/TextInput";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, spacing, typography } from "@/utils/theme";
import { getCurrentLocation, reverseGeocode } from "@/utils/geofencing";
import { translations } from "@/utils/translations";
import { observer } from "@legendapp/state/react";
import { settings } from "@/utils/store";
import * as Location from "expo-location";

interface LocationPickerProps {
  latitude?: number;
  longitude?: number;
  address?: string;
  onLocationChange: (lat: number, lng: number, address: string) => void;
}

const LocationPicker = observer(
  ({ latitude, longitude, address, onLocationChange }: LocationPickerProps) => {
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [searching, setSearching] = useState(false);
    const isRTL = settings.get().isRTL;

    const onUseCurrentLocation = async () => {
      setLoading(true);
      try {
        const location = await getCurrentLocation();
        if (location) {
          const addr = await reverseGeocode(
            location.coords.latitude,
            location.coords.longitude
          );
          onLocationChange(
            location.coords.latitude,
            location.coords.longitude,
            addr
          );
        }
      } finally {
        setLoading(false);
      }
    };

    const onSearchAddress = async () => {
      if (!searchQuery.trim()) return;
      setSearching(true);
      try {
        const results = await Location.geocodeAsync(searchQuery);
        if (results.length > 0) {
          const { latitude: lat, longitude: lng } = results[0];
          const addr = await reverseGeocode(lat, lng);
          onLocationChange(lat, lng, addr);
          setSearchQuery("");
        }
      } finally {
        setSearching(false);
      }
    };

    return (
      <View style={styles.container}>
        <View
          style={[
            styles.searchRow,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
        >
          <View style={styles.searchInput}>
            <TextInput
              label={translations.searchAddress}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.input}
              onSubmitEditing={onSearchAddress}
              returnKeyType="search"
            />
          </View>
          <TouchableOpacity
            style={styles.searchButton}
            onPress={onSearchAddress}
            disabled={searching}
          >
            {searching ? (
              <ActivityIndicator color={colors.foreground} size="small" />
            ) : (
              <Ionicons
                name="search"
                size={20}
                color={colors.foreground}
              />
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.currentLocationButton,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
          onPress={onUseCurrentLocation}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <Ionicons
              name="navigate"
              size={18}
              color={colors.primary}
            />
          )}
          <Text style={styles.currentLocationText}>
            {translations.useCurrentLocation}
          </Text>
        </TouchableOpacity>

        {latitude !== undefined && longitude !== undefined && (
          <View style={styles.locationInfo}>
            <Ionicons
              name="location"
              size={16}
              color={colors.primary}
            />
            <Text style={styles.addressText} numberOfLines={2}>
              {address || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`}
            </Text>
          </View>
        )}
      </View>
    );
  }
);

export default LocationPicker;

const styles = StyleSheet.create({
  container: {
    gap: spacing.s,
  },
  searchRow: {
    gap: spacing.s,
    alignItems: "flex-end",
  },
  searchInput: {
    flex: 1,
  },
  input: {
    borderWidth: 2,
    borderColor: colors.secondary,
    borderRadius: 8,
    backgroundColor: colors.foreground,
    fontSize: typography.m,
    paddingHorizontal: spacing.s,
    height: 45,
    color: colors.text,
  },
  searchButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    height: 45,
    width: 45,
    alignItems: "center",
    justifyContent: "center",
  },
  currentLocationButton: {
    gap: spacing.s,
    alignItems: "center",
    paddingVertical: spacing.s,
  },
  currentLocationText: {
    color: colors.primary,
    fontSize: typography.s,
    fontWeight: "600",
  },
  locationInfo: {
    flexDirection: "row",
    gap: spacing.s,
    alignItems: "center",
    backgroundColor: "#F0F7FF",
    padding: spacing.s,
    borderRadius: 8,
  },
  addressText: {
    flex: 1,
    fontSize: typography.s,
    color: colors.text,
  },
});
