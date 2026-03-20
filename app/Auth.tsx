import { useState } from "react";
import {
  Alert,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { observer } from "@legendapp/state/react";
import { Text } from "@/components/ui/Text";
import { TextInput } from "@/components/ui/TextInput";
import { colors, spacing, typography } from "@/utils/theme";
import { translations } from "@/utils/translations";
import {
  authState,
  signIn,
  signUp,
  signOut,
  signInAnonymously,
} from "@/utils/authStore";
import { shareProfile } from "@/utils/shareStore";
import { usePostHog } from "posthog-react-native";
import { useScreen } from "@/hooks/useScreen";
import { useEffect } from "react";

const Auth = observer(() => {
  const screen = useScreen();
  const posthog = usePostHog();
  const { user, loading } = authState.get();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    posthog.capture("Auth page loaded", { screen });
  }, []);

  const handleSignIn = async () => {
    const { error } = await signIn(email, password);
    if (error) {
      Alert.alert(translations.authError, error.message);
    } else {
      posthog.capture("Signed in", { screen, method: "email" });
    }
  };

  const handleSignUp = async () => {
    const { error } = await signUp(email, password, displayName || undefined);
    if (error) {
      Alert.alert(translations.authError, error.message);
    } else {
      posthog.capture("Signed up", { screen, method: "email" });
    }
  };

  const handleAnonymous = async () => {
    const { error } = await signInAnonymously();
    if (error) {
      Alert.alert(translations.authError, error.message);
    } else {
      posthog.capture("Signed in", { screen, method: "anonymous" });
    }
  };

  const handleSignOut = async () => {
    const { error } = await signOut();
    if (error) {
      Alert.alert(translations.authError, error.message);
    } else {
      posthog.capture("Signed out", { screen });
    }
  };

  if (user) {
    const profile = shareProfile.get();
    return (
      <View style={StyleSheet.absoluteFill}>
        <ScrollView style={styles.container}>
          <Text style={styles.title}>{translations.account}</Text>

          <View style={styles.profileCard}>
            <Text style={styles.label}>{translations.signedInAs}</Text>
            <Text style={styles.profileValue}>
              {user.email || translations.anonymous}
            </Text>

            <Text style={[styles.label, { marginTop: spacing.m }]}>
              {translations.displayName}
            </Text>
            <Text style={styles.profileValue}>
              {profile.displayName || "-"}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.dangerButton}
            onPress={handleSignOut}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.foreground} />
            ) : (
              <Text style={styles.buttonText}>{translations.signOut}</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>
          {mode === "signIn" ? translations.signIn : translations.signUp}
        </Text>

        <View style={styles.form}>
          {mode === "signUp" && (
            <TextInput
              autoCapitalize="words"
              label={translations.displayName}
              value={displayName}
              onChangeText={setDisplayName}
              style={styles.input}
            />
          )}

          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            label={translations.email}
            value={email}
            onChangeText={setEmail}
            style={styles.input}
          />

          <TextInput
            autoCapitalize="none"
            secureTextEntry
            label={translations.password}
            value={password}
            onChangeText={setPassword}
            style={styles.input}
          />

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={mode === "signIn" ? handleSignIn : handleSignUp}
            disabled={loading || !email || !password}
          >
            {loading ? (
              <ActivityIndicator color={colors.foreground} />
            ) : (
              <Text style={styles.buttonText}>
                {mode === "signIn" ? translations.signIn : translations.signUp}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => setMode(mode === "signIn" ? "signUp" : "signIn")}
          >
            <Text style={styles.linkText}>
              {mode === "signIn"
                ? translations.noAccount
                : translations.haveAccount}
            </Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={handleAnonymous}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text style={styles.secondaryButtonText}>
                {translations.continueAnonymously}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
});

export default Auth;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  title: {
    fontSize: typography.xxl,
    fontWeight: "bold",
    color: colors.text,
    marginBottom: spacing.l,
  },
  form: {
    gap: spacing.m,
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
  primaryButton: {
    padding: spacing.s,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: colors.primary,
    height: 45,
    justifyContent: "center",
    marginTop: spacing.s,
  },
  dangerButton: {
    padding: spacing.s,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: colors.danger,
    height: 45,
    justifyContent: "center",
    marginTop: spacing.l,
  },
  secondaryButton: {
    padding: spacing.s,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 2,
    borderColor: colors.primary,
    height: 45,
    justifyContent: "center",
  },
  buttonText: {
    fontSize: typography.l,
    fontWeight: "bold",
    color: colors.foreground,
  },
  secondaryButtonText: {
    fontSize: typography.l,
    fontWeight: "bold",
    color: colors.primary,
  },
  linkButton: {
    alignItems: "center",
  },
  linkText: {
    color: colors.primary,
    fontSize: typography.m,
  },
  divider: {
    height: 1,
    backgroundColor: colors.secondary,
    opacity: 0.3,
    marginVertical: spacing.s,
  },
  profileCard: {
    backgroundColor: colors.foreground,
    borderWidth: 2,
    borderColor: colors.secondary,
    borderRadius: 8,
    padding: spacing.m,
  },
  label: {
    fontSize: typography.s,
    color: colors.secondary,
  },
  profileValue: {
    fontSize: typography.l,
    color: colors.text,
    marginTop: 4,
  },
});
