import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { colors, spacing } from '../src/theme/theme';

function RootNavigator() {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isBootstrapping) {
      return;
    }

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, isBootstrapping, segments, router]);

  if (isBootstrapping) {
    return (
      <View style={styles.splash}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={colors.white} />
        <Text style={styles.splashTitle}>İmzalama</Text>
        <Text style={styles.splashSubtitle}>Oturum kontrol ediliyor...</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="analyses/[id]"
          options={{
            headerShown: true,
            title: 'Analiz Raporu',
            headerBackTitle: 'Geri',
            headerTintColor: colors.navy,
            headerStyle: { backgroundColor: colors.surface },
            headerTitleStyle: { fontWeight: '700', color: colors.navy },
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  splashTitle: {
    marginTop: spacing.lg,
    fontSize: 24,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.4,
  },
  splashSubtitle: {
    marginTop: spacing.xs,
    fontSize: 14,
    color: '#CBD5E1',
  },
});
