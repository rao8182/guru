import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import * as Speech from "expo-speech";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { FilterChips } from "../components/FilterChips";
import { ProblemCard } from "../components/ProblemCard";
import { resolveHindiVoice, stopNarration } from "../services/audio";
import { trackEvent } from "../services/analytics";
import { RootStackParamList } from "../navigation/AppNavigator";
import { useProblemStore } from "../store/useProblemStore";
import { Problem } from "../types";

type HomeNavigation = NativeStackNavigationProp<RootStackParamList, "Home">;

export function HomeScreen() {
  const navigation = useNavigation<HomeNavigation>();
  const {
    problems,
    categories,
    selectedCategory,
    searchQuery,
    loading,
    hasMore,
    error,
    cacheTimestamp,
    initialize,
    fetchProblems,
    setCategory,
    setSearchQuery,
    likeProblem
  } = useProblemStore();

  const [searchInput, setSearchInput] = useState(searchQuery);
  const didInit = useRef(false);

  useEffect(() => {
    void initialize().finally(() => {
      didInit.current = true;
    });

    return () => {
      stopNarration();
    };
  }, [initialize]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, setSearchQuery]);

  useEffect(() => {
    if (!didInit.current) {
      return;
    }

    const timer = setTimeout(() => {
      void fetchProblems({ reset: true });
      if (searchQuery.trim()) {
        trackEvent("searched", { query: searchQuery.trim() });
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [selectedCategory, searchQuery, fetchProblems]);

  const subtitle = useMemo(() => {
    if (!cacheTimestamp) {
      return "Live feed";
    }

    return `Cached at ${new Date(cacheTimestamp).toLocaleString()}`;
  }, [cacheTimestamp]);

  const handleQuickAudio = async (problem: Problem) => {
    stopNarration();
    const voice = await resolveHindiVoice();

    Speech.speak(`${problem.title}. समाधान उपलब्ध।`, {
      language: "hi-IN",
      rate: 0.9,
      voice
    });

    trackEvent("audio_played", {
      problemId: problem.id,
      source: "feed_card"
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Text style={styles.heading}>पशु समाधान वीडियो-शॉर्ट्स</Text>
        <Text style={styles.subheading}>{subtitle}</Text>

        <TextInput
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Search by problem title"
          style={styles.searchInput}
          autoCapitalize="none"
        />

        <FilterChips
          categories={categories}
          selectedCategory={selectedCategory}
          onSelect={setCategory}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <FlatList
          data={problems}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <ProblemCard
              problem={item}
              onOpen={() => navigation.navigate("Detail", { problemId: item.id })}
              onLike={() => {
                void likeProblem(item.id);
                trackEvent("liked", { problemId: item.id });
              }}
              onAudio={() => {
                void handleQuickAudio(item);
              }}
            />
          )}
          onEndReachedThreshold={0.3}
          onEndReached={() => {
            if (!loading && hasMore) {
              void fetchProblems();
            }
          }}
          refreshing={loading && problems.length === 0}
          onRefresh={() => {
            void fetchProblems({ reset: true });
          }}
          ListFooterComponent={
            loading && problems.length > 0 ? <ActivityIndicator style={{ marginBottom: 20 }} /> : null
          }
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator style={{ marginTop: 30 }} />
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>कोई रिकॉर्ड नहीं मिला</Text>
                <Pressable onPress={() => void fetchProblems({ reset: true })} style={styles.retryButton}>
                  <Text style={styles.retryButtonText}>Retry</Text>
                </Pressable>
              </View>
            )
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F3F7FA"
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10
  },
  heading: {
    fontSize: 22,
    fontWeight: "800",
    color: "#112130"
  },
  subheading: {
    marginTop: 4,
    color: "#5D6F82",
    fontSize: 12
  },
  searchInput: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D6E0E8",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15
  },
  listContent: {
    paddingTop: 12,
    paddingBottom: 40
  },
  error: {
    marginTop: 10,
    color: "#B33A3A",
    fontSize: 12
  },
  emptyState: {
    marginTop: 40,
    alignItems: "center",
    gap: 12
  },
  emptyStateText: {
    color: "#586A7D"
  },
  retryButton: {
    backgroundColor: "#13455E",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontWeight: "700"
  }
});
