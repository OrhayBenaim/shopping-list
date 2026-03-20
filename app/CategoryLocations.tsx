import { FlatList, StyleSheet, TouchableOpacity, View } from "react-native";
import { observer } from "@legendapp/state/react";
import { GetCategories, settings } from "@/utils/store";
import { Text } from "@/components/ui/Text";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, spacing, typography } from "@/utils/theme";
import { translations } from "@/utils/translations";
import { usePopup } from "@/components/Popup";
import CategoryLocationForm from "@/components/CategoryLocationForm";
import { GetCategoryLocation } from "@/utils/locationStore";
import { usePostHog } from "posthog-react-native";
import { useScreen } from "@/hooks/useScreen";
import { useEffect } from "react";

const CategoryLocations = observer(() => {
  const categories = GetCategories();
  const isRTL = settings.get().isRTL;
  const { setContent, setOpen } = usePopup();
  const posthog = usePostHog();
  const screen = useScreen();

  useEffect(() => {
    posthog.capture("Category locations page loaded", { screen });
  }, []);

  const onCategoryPress = (category: string) => {
    posthog.capture("Opened category location form", { screen, category });
    setContent(
      <CategoryLocationForm
        category={category}
        onClose={() => setOpen(false)}
      />
    );
  };

  const renderCategory = ({ item: category }: { item: string }) => {
    const location = GetCategoryLocation(category);
    const hasLocation = !!location;

    return (
      <TouchableOpacity
        style={[
          styles.categoryRow,
          { flexDirection: isRTL ? "row-reverse" : "row" },
        ]}
        onPress={() => onCategoryPress(category)}
      >
        <View
          style={[
            styles.categoryInfo,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
        >
          <Ionicons
            name={hasLocation ? "location" : "location-outline"}
            size={22}
            color={hasLocation ? colors.primary : colors.secondary}
          />
          <View style={styles.categoryTextContainer}>
            <Text style={styles.categoryName}>{category}</Text>
            {hasLocation && (
              <Text style={styles.categoryAddress} numberOfLines={1}>
                {location.address}
              </Text>
            )}
          </View>
        </View>
        <View style={[styles.statusContainer, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          {hasLocation && location.notificationsEnabled && (
            <Ionicons
              name="notifications"
              size={16}
              color={colors.primary}
            />
          )}
          <Ionicons
            name={isRTL ? "chevron-back" : "chevron-forward"}
            size={18}
            color={colors.secondary}
          />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.description}>
        {translations.categoryLocationsDescription}
      </Text>
      {categories.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="location-outline" size={48} color={colors.secondary} />
          <Text style={styles.emptyText}>{translations.noCategories}</Text>
        </View>
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(item) => item}
          renderItem={renderCategory}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
});

export default CategoryLocations;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  description: {
    fontSize: typography.s,
    color: colors.secondary,
    paddingVertical: spacing.s,
  },
  list: {
    gap: spacing.s,
  },
  categoryRow: {
    backgroundColor: "#F8F9FA",
    borderRadius: 12,
    padding: spacing.m,
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryInfo: {
    flex: 1,
    gap: spacing.s,
    alignItems: "center",
  },
  categoryTextContainer: {
    flex: 1,
  },
  categoryName: {
    fontSize: typography.m,
    fontWeight: "600",
    color: colors.text,
  },
  categoryAddress: {
    fontSize: typography.s,
    color: colors.secondary,
    marginTop: 2,
  },
  statusContainer: {
    gap: spacing.s,
    alignItems: "center",
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.m,
  },
  emptyText: {
    fontSize: typography.m,
    color: colors.secondary,
  },
});
